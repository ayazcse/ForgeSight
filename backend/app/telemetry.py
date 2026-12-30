"""Tenant-scoped gateway credentials and validated read-only telemetry ingestion."""
import hashlib
import hmac
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .auth import Actor, get_current_actor, require_roles, utc_iso, write_audit
from .database import get_db
from .models import GatewayCredential, TelemetryRecord

router = APIRouter(tags=["industrial telemetry"])
keys_router = APIRouter(prefix="/api/v1/integrations/gateway-keys", tags=["gateway credentials"])
telemetry_router = APIRouter(prefix="/api/v1/telemetry", tags=["industrial telemetry"])

METRIC_UNITS = {
    "temperature_c": ("°C", -40.0, 300.0),
    "vibration_mm_s": ("mm/s", 0.0, 200.0),
    "current_a": ("A", 0.0, 5000.0),
    "pressure_bar": ("bar", 0.0, 1000.0),
    "cycle_time_ms": ("ms", 0.0, 3600000.0),
    "spindle_rpm": ("rpm", 0.0, 100000.0),
    "motor_load_pct": ("%", 0.0, 100.0),
    "operating_hours": ("h", 0.0, 1000000.0),
}
MACHINE_IDS = {"ST-01", "RB-02", "CV-03", "QG-04"}


class GatewayKeyCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=2, max_length=100)


class TelemetryIngestRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    event_id: str = Field(min_length=8, max_length=80)
    machine_id: str = Field(min_length=5, max_length=40)
    metric_name: str = Field(min_length=3, max_length=40)
    value: float
    unit: str = Field(min_length=1, max_length=20)
    source_id: str = Field(min_length=2, max_length=100)
    occurred_at: datetime | None = None


def _key_digest(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def get_gateway_credential(
    x_forgesight_key: str | None = Header(default=None, alias="X-ForgeSight-Key"),
    db: Session = Depends(get_db),
) -> GatewayCredential:
    if not x_forgesight_key or not x_forgesight_key.startswith("fs_live_"):
        raise HTTPException(status_code=401, detail="A valid X-ForgeSight-Key is required.")
    prefix = x_forgesight_key[:24]
    credential = db.scalar(select(GatewayCredential).where(GatewayCredential.key_prefix == prefix))
    if not credential or credential.revoked_at is not None:
        raise HTTPException(status_code=401, detail="Gateway credential is invalid or revoked.")
    if not hmac.compare_digest(credential.secret_hash, _key_digest(x_forgesight_key)):
        raise HTTPException(status_code=401, detail="Gateway credential is invalid or revoked.")
    credential.last_used_at = datetime.now(timezone.utc)
    db.commit()
    return credential


@keys_router.post("", status_code=status.HTTP_201_CREATED)
def create_gateway_key(
    payload: GatewayKeyCreate,
    actor: Actor = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
):
    secret = "fs_live_" + secrets.token_urlsafe(36)
    credential = GatewayCredential(
        organization_id=actor.organization_id,
        created_by=actor.user_id,
        name=payload.name,
        key_prefix=secret[:24],
        secret_hash=_key_digest(secret),
    )
    db.add(credential)
    db.flush()
    write_audit(
        db, actor.organization_id, actor.user_id,
        "gateway_key.created", "gateway_credential", credential.id,
        {"name": credential.name, "prefix": credential.key_prefix},
    )
    db.commit()
    db.refresh(credential)
    return {
        "id": credential.id,
        "name": credential.name,
        "key_prefix": credential.key_prefix,
        "api_key": secret,
        "created_at": utc_iso(credential.created_at),
        "warning": "Copy this key now. It is shown only once and cannot be recovered.",
    }


@keys_router.get("")
def list_gateway_keys(
    actor: Actor = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(GatewayCredential)
        .where(GatewayCredential.organization_id == actor.organization_id)
        .order_by(GatewayCredential.created_at.desc())
    ).all()
    return {
        "items": [
            {
                "id": row.id,
                "name": row.name,
                "key_prefix": row.key_prefix,
                "created_at": utc_iso(row.created_at),
                "last_used_at": utc_iso(row.last_used_at),
                "revoked_at": utc_iso(row.revoked_at),
                "active": row.revoked_at is None,
            }
            for row in rows
        ]
    }


@keys_router.delete("/{credential_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_gateway_key(
    credential_id: str,
    actor: Actor = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
):
    credential = db.scalar(select(GatewayCredential).where(
        GatewayCredential.id == credential_id,
        GatewayCredential.organization_id == actor.organization_id,
    ))
    if not credential:
        raise HTTPException(status_code=404, detail="Gateway credential was not found.")
    if credential.revoked_at is not None:
        raise HTTPException(status_code=409, detail="Gateway credential is already revoked.")
    credential.revoked_at = datetime.now(timezone.utc)
    write_audit(
        db, actor.organization_id, actor.user_id,
        "gateway_key.revoked", "gateway_credential", credential.id,
        {"name": credential.name, "prefix": credential.key_prefix},
    )
    db.commit()


@telemetry_router.post("/ingest", status_code=status.HTTP_201_CREATED)
def ingest_telemetry(
    payload: TelemetryIngestRequest,
    credential: GatewayCredential = Depends(get_gateway_credential),
    db: Session = Depends(get_db),
):
    metric = payload.metric_name
    if metric not in METRIC_UNITS:
        raise HTTPException(status_code=422, detail="Unsupported telemetry metric.")
    expected_unit, minimum, maximum = METRIC_UNITS[metric]
    if payload.unit != expected_unit:
        raise HTTPException(status_code=422, detail=f"{metric} must use unit {expected_unit}.")
    if not minimum <= payload.value <= maximum:
        raise HTTPException(status_code=422, detail=f"{metric} is outside the accepted engineering range.")
    if payload.machine_id not in MACHINE_IDS:
        raise HTTPException(status_code=422, detail="Unknown ForgeSight machine ID.")
    occurred_at = payload.occurred_at or datetime.now(timezone.utc)
    if occurred_at.tzinfo is None or occurred_at.utcoffset() is None:
        raise HTTPException(status_code=422, detail="occurred_at must include a timezone offset.")
    if occurred_at > datetime.now(timezone.utc):
        raise HTTPException(status_code=422, detail="occurred_at cannot be in the future.")
    occurred_at = occurred_at.astimezone(timezone.utc)

    existing = db.scalar(select(TelemetryRecord).where(
        TelemetryRecord.organization_id == credential.organization_id,
        TelemetryRecord.event_id == payload.event_id,
    ))
    if existing:
        return {"accepted": True, "duplicate": True, "record_id": existing.id}

    record = TelemetryRecord(
        organization_id=credential.organization_id,
        gateway_id=credential.id,
        event_id=payload.event_id,
        machine_id=payload.machine_id,
        metric_name=metric,
        value=payload.value,
        unit=payload.unit,
        source_id=payload.source_id,
        occurred_at=occurred_at,
    )
    db.add(record)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(select(TelemetryRecord).where(
            TelemetryRecord.organization_id == credential.organization_id,
            TelemetryRecord.event_id == payload.event_id,
        ))
        if existing:
            return {"accepted": True, "duplicate": True, "record_id": existing.id}
        raise
    db.refresh(record)
    return {"accepted": True, "duplicate": False, "record_id": record.id}


@telemetry_router.get("/latest")
def latest_telemetry(
    limit: int = Query(default=100, ge=1, le=500),
    actor: Actor = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(TelemetryRecord)
        .where(TelemetryRecord.organization_id == actor.organization_id)
        .order_by(TelemetryRecord.occurred_at.desc())
        .limit(500)
    ).all()
    latest_by_sensor = {}
    for row in rows:
        key = (row.machine_id, row.metric_name)
        if key not in latest_by_sensor:
            latest_by_sensor[key] = row
    items = sorted(latest_by_sensor.values(), key=lambda row: row.occurred_at, reverse=True)[:limit]
    return {
        "items": [
            {
                "id": row.id,
                "event_id": row.event_id,
                "machine_id": row.machine_id,
                "metric_name": row.metric_name,
                "value": row.value,
                "unit": row.unit,
                "source_id": row.source_id,
                "occurred_at": utc_iso(row.occurred_at),
                "received_at": utc_iso(row.received_at),
            }
            for row in items
        ],
        "count": len(items),
        "source": "authenticated_gateway_ingestion",
    }


@telemetry_router.get("/history")
def telemetry_history(
    machine_id: str = Query(min_length=5, max_length=40),
    metric_name: str = Query(min_length=3, max_length=40),
    limit: int = Query(default=60, ge=2, le=500),
    actor: Actor = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    if machine_id not in MACHINE_IDS:
        raise HTTPException(status_code=422, detail="Unknown ForgeSight machine ID.")
    if metric_name not in METRIC_UNITS:
        raise HTTPException(status_code=422, detail="Unsupported telemetry metric.")
    rows = db.scalars(
        select(TelemetryRecord)
        .where(
            TelemetryRecord.organization_id == actor.organization_id,
            TelemetryRecord.machine_id == machine_id,
            TelemetryRecord.metric_name == metric_name,
        )
        .order_by(TelemetryRecord.occurred_at.desc())
        .limit(limit)
    ).all()
    items = list(reversed(rows))
    return {
        "items": [
            {
                "id": row.id,
                "machine_id": row.machine_id,
                "metric_name": row.metric_name,
                "value": row.value,
                "unit": row.unit,
                "occurred_at": utc_iso(row.occurred_at),
            }
            for row in items
        ],
        "count": len(items),
        "source": "authenticated_gateway_history",
    }
