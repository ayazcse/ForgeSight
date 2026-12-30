"""Tenant-scoped inspection record and audit APIs."""
import re
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import Actor, get_current_actor, require_roles, write_audit
from .database import get_db
from .models import AuditLog, InspectionRecord, User

router = APIRouter(prefix="/api/v1", tags=["records"])
DECISIONS = {"PASS_CANDIDATE", "REJECT_CANDIDATE", "REVIEW", "NOT_EVALUATED"}


class InspectionReviewRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    decision: str
    notes: str | None = Field(default=None, max_length=1000)


class InspectionRecordCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    part_id: str = Field(min_length=1, max_length=80)
    station_id: str = Field(min_length=1, max_length=40)
    decision: str
    image_sha256: str | None = Field(default=None, min_length=64, max_length=64)
    model_name: str | None = Field(default=None, max_length=100)
    confidence: float | None = Field(default=None, ge=0, le=1)
    result_payload: dict[str, Any] = Field(default_factory=dict)


def _serialize(record: InspectionRecord) -> dict:
    return {
        "id": record.id,
        "part_id": record.part_id,
        "station_id": record.station_id,
        "decision": record.decision,
        "image_sha256": record.image_sha256,
        "model_name": record.model_name,
        "confidence": record.confidence,
        "result": record.result_payload,
        "human_decision": record.human_decision,
        "reviewed_by": record.reviewed_by,
        "reviewed_at": record.reviewed_at.isoformat() if record.reviewed_at else None,
        "review_notes": record.review_notes,
        "created_at": record.created_at.isoformat(),
    }


@router.post("/inspection/records", status_code=201)
def create_inspection_record(
    payload: InspectionRecordCreate,
    actor: Actor = Depends(require_roles("owner", "admin", "engineer", "operator")),
    db: Session = Depends(get_db),
):
    if payload.decision not in DECISIONS:
        raise HTTPException(status_code=422, detail="Unsupported inspection decision.")
    if payload.image_sha256 and not re.fullmatch(r"[a-fA-F0-9]{64}", payload.image_sha256):
        raise HTTPException(status_code=422, detail="image_sha256 must be a 64-character hexadecimal SHA-256 digest.")
    record = InspectionRecord(
        organization_id=actor.organization_id,
        created_by=actor.user_id,
        part_id=payload.part_id,
        station_id=payload.station_id,
        decision=payload.decision,
        image_sha256=payload.image_sha256.lower() if payload.image_sha256 else None,
        model_name=payload.model_name,
        confidence=payload.confidence,
        result_payload=payload.result_payload,
    )
    db.add(record)
    db.flush()
    write_audit(
        db, actor.organization_id, actor.user_id,
        "inspection.record_created", "inspection_record", record.id,
        {"part_id": record.part_id, "station_id": record.station_id, "decision": record.decision},
    )
    db.commit()
    db.refresh(record)
    return _serialize(record)



@router.post("/inspection/records/{record_id}/review")
def review_inspection_record(
    record_id: str,
    payload: InspectionReviewRequest,
    actor: Actor = Depends(require_roles("owner", "admin", "engineer", "operator")),
    db: Session = Depends(get_db),
):
    if payload.decision not in {"PASS", "REJECT"}:
        raise HTTPException(status_code=422, detail="Human decision must be PASS or REJECT.")
    notes = payload.notes.strip() if payload.notes else None
    if payload.decision == "REJECT" and not notes:
        raise HTTPException(status_code=422, detail="A rejection reason is required.")
    record = db.scalar(select(InspectionRecord).where(
        InspectionRecord.id == record_id,
        InspectionRecord.organization_id == actor.organization_id,
    ))
    if not record:
        raise HTTPException(status_code=404, detail="Inspection record was not found.")
    if record.reviewed_at is not None:
        raise HTTPException(status_code=409, detail="This inspection has already been reviewed.")
    record.human_decision = payload.decision
    record.reviewed_by = actor.user_id
    record.reviewed_at = datetime.now(timezone.utc)
    record.review_notes = notes
    write_audit(
        db, actor.organization_id, actor.user_id,
        "inspection.record_reviewed", "inspection_record", record.id,
        {"decision": payload.decision, "notes": notes},
    )
    db.commit()
    db.refresh(record)
    return _serialize(record)


@router.get("/inspection/records")
def list_inspection_records(
    decision: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    actor: Actor = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    query = select(InspectionRecord).where(
        InspectionRecord.organization_id == actor.organization_id
    )
    if decision:
        if decision not in DECISIONS:
            raise HTTPException(status_code=422, detail="Unsupported inspection decision.")
        query = query.where(InspectionRecord.decision == decision)
    rows = db.scalars(query.order_by(InspectionRecord.created_at.desc()).limit(limit)).all()
    return {"items": [_serialize(row) for row in rows], "count": len(rows)}


@router.get("/audit")
def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    actor: Actor = Depends(require_roles("owner", "admin")),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(AuditLog)
        .where(AuditLog.organization_id == actor.organization_id)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    ).all()
    return {
        "items": [
            {
                "id": row.id,
                "actor_id": row.actor_id,
                "action": row.action,
                "entity_type": row.entity_type,
                "entity_id": row.entity_id,
                "details": row.details,
                "created_at": row.created_at.isoformat(),
            }
            for row in rows
        ],
        "count": len(rows),
    }
