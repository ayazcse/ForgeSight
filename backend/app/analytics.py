"""Tenant-scoped operational analytics built from recorded ForgeSight data.

Simulation-only UI values are deliberately excluded from this API.
"""
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .auth import Actor, get_current_actor, utc_iso
from .database import get_db
from .models import DowntimeEvent, InspectionRecord, ProductionEvent, ShiftRun, TelemetryRecord

router = APIRouter(prefix="/api/v1/analytics", tags=["plant analytics"])


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _sensor_status(metric: str, value: float) -> str:
    thresholds = {
        "temperature_c": (70.0, 85.0),
        "vibration_mm_s": (4.5, 7.1),
        "motor_load_pct": (90.0, 97.0),
    }
    warning, critical = thresholds.get(metric, (float("inf"), float("inf")))
    if value >= critical:
        return "critical"
    if value >= warning:
        return "warning"
    return "normal"


@router.get("/overview")
def analytics_overview(
    days: int = Query(default=30, ge=7, le=90),
    actor: Actor = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    """Return bounded, organization-scoped production, quality, downtime and sensor aggregates."""
    now = datetime.now(timezone.utc)
    since = now - timedelta(days=days)

    shifts = db.scalars(
        select(ShiftRun)
        .where(ShiftRun.organization_id == actor.organization_id, ShiftRun.started_at >= since)
        .order_by(ShiftRun.started_at.desc())
        .limit(1000)
    ).all()
    production = db.scalars(
        select(ProductionEvent)
        .where(
            ProductionEvent.organization_id == actor.organization_id,
            ProductionEvent.occurred_at >= since,
        )
        .order_by(ProductionEvent.occurred_at.desc())
        .limit(10000)
    ).all()
    production = list(reversed(production))
    downtime = db.scalars(
        select(DowntimeEvent)
        .where(
            DowntimeEvent.organization_id == actor.organization_id,
            or_(
                DowntimeEvent.started_at >= since,
                DowntimeEvent.ended_at >= since,
                (DowntimeEvent.started_at < since) & DowntimeEvent.ended_at.is_(None),
            ),
        )
        .order_by(DowntimeEvent.started_at.desc())
        .limit(5000)
    ).all()
    inspections = db.scalars(
        select(InspectionRecord)
        .where(
            InspectionRecord.organization_id == actor.organization_id,
            InspectionRecord.created_at >= since,
        )
        .order_by(InspectionRecord.created_at.desc())
        .limit(5000)
    ).all()
    telemetry = db.scalars(
        select(TelemetryRecord)
        .where(
            TelemetryRecord.organization_id == actor.organization_id,
            TelemetryRecord.occurred_at >= since,
        )
        .order_by(TelemetryRecord.occurred_at.desc())
        .limit(10000)
    ).all()

    telemetry = list(reversed(telemetry))

    daily = {}
    for offset in range(days - 1, -1, -1):
        key = (now - timedelta(days=offset)).date().isoformat()
        daily[key] = {"date": key, "good_units": 0, "rejected_units": 0, "total_units": 0}
    good_units = 0
    rejected_units = 0
    for event in production:
        day = _as_utc(event.occurred_at).date().isoformat()
        good = int(event.good_units or 0)
        rejected = int(event.rejected_units or 0)
        good_units += good
        rejected_units += rejected
        if day in daily:
            daily[day]["good_units"] += good
            daily[day]["rejected_units"] += rejected
            daily[day]["total_units"] += good + rejected

    target_units = sum(int(row.target_units or 0) for row in shifts)
    total_units = good_units + rejected_units
    active_shifts = sum(1 for row in shifts if row.ended_at is None)

    downtime_by_machine = defaultdict(lambda: {"machine_id": "", "event_count": 0, "minutes": 0.0})
    downtime_by_reason = defaultdict(lambda: {"reason": "", "event_count": 0, "minutes": 0.0})
    downtime_minutes = 0.0
    active_downtime = 0
    for event in downtime:
        started = _as_utc(event.started_at)
        ended = _as_utc(event.ended_at) or now
        effective_start = max(started, since)
        effective_end = min(ended, now)
        minutes = max(0.0, (effective_end - effective_start).total_seconds() / 60.0)
        downtime_minutes += minutes
        if event.ended_at is None:
            active_downtime += 1
        machine = downtime_by_machine[event.machine_id]
        machine["machine_id"] = event.machine_id
        machine["event_count"] += 1
        machine["minutes"] += minutes
        reason_text = (event.reason or "Unspecified reason").strip() or "Unspecified reason"
        reason = downtime_by_reason[reason_text]
        reason["reason"] = reason_text
        reason["event_count"] += 1
        reason["minutes"] += minutes

    quality = {
        "inspection_count": len(inspections),
        "human_reviewed_count": 0,
        "pending_human_review_count": 0,
        "human_pass_count": 0,
        "human_reject_count": 0,
        "pass_candidate_count": 0,
        "reject_candidate_count": 0,
        "review_candidate_count": 0,
        "not_evaluated_count": 0,
    }
    station_quality = defaultdict(
        lambda: {
            "station_id": "",
            "inspection_count": 0,
            "human_pass": 0,
            "human_reject": 0,
            "pass_candidates": 0,
            "reject_candidates": 0,
            "pending_review": 0,
        }
    )
    for record in inspections:
        station_id = record.station_id or "Unassigned"
        station = station_quality[station_id]
        station["station_id"] = station_id
        station["inspection_count"] += 1
        if record.human_decision in {"PASS", "REJECT"}:
            quality["human_reviewed_count"] += 1
            quality["human_pass_count" if record.human_decision == "PASS" else "human_reject_count"] += 1
            station["human_pass" if record.human_decision == "PASS" else "human_reject"] += 1
        else:
            quality["pending_human_review_count"] += 1
            station["pending_review"] += 1
            if record.decision == "PASS_CANDIDATE":
                quality["pass_candidate_count"] += 1
                station["pass_candidates"] += 1
            elif record.decision == "REJECT_CANDIDATE":
                quality["reject_candidate_count"] += 1
                station["reject_candidates"] += 1
            elif record.decision == "REVIEW":
                quality["review_candidate_count"] += 1
            else:
                quality["not_evaluated_count"] += 1

    reviewed = quality["human_reviewed_count"]
    quality["human_review_pass_rate_pct"] = round(
        quality["human_pass_count"] / reviewed * 100.0, 1
    ) if reviewed else None

    sensor_groups = defaultdict(list)
    for row in telemetry:
        sensor_groups[(row.machine_id, row.metric_name)].append(row)
    sensors = []
    for (machine_id, metric_name), readings in sorted(sensor_groups.items()):
        values = [float(row.value) for row in readings]
        latest = readings[-1]
        sensors.append({
            "machine_id": machine_id,
            "metric_name": metric_name,
            "unit": latest.unit,
            "samples": len(values),
            "minimum": round(min(values), 3),
            "average": round(sum(values) / len(values), 3),
            "maximum": round(max(values), 3),
            "last_value": round(float(latest.value), 3),
            "occurred_at": utc_iso(latest.occurred_at),
            "status": _sensor_status(metric_name, float(latest.value)),
        })

    return {
        "window_days": days,
        "generated_at": utc_iso(now),
        "sources": {
            "shift_records": len(shifts),
            "production_events": len(production),
            "downtime_events": len(downtime),
            "inspection_records": len(inspections),
            "telemetry_samples": len(telemetry),
            "limits": {
                "shifts": 1000,
                "production_events": 10000,
                "downtime_events": 5000,
                "inspection_records": 5000,
                "telemetry_samples": 10000,
            },
        },
        "production": {
            "good_units": good_units,
            "rejected_units": rejected_units,
            "total_recorded_units": total_units,
            "target_units": target_units,
            "target_attainment_pct": round(good_units / target_units * 100.0, 1) if target_units else None,
            "shift_count": len(shifts),
            "active_shift_count": active_shifts,
            "daily": list(daily.values()),
        },
        "quality": {
            **quality,
            "by_station": sorted(station_quality.values(), key=lambda item: item["inspection_count"], reverse=True),
        },
        "reliability": {
            "downtime_event_count": len(downtime),
            "active_downtime_count": active_downtime,
            "downtime_minutes": round(downtime_minutes, 1),
            "by_machine": sorted(
                [{**item, "minutes": round(item["minutes"], 1)} for item in downtime_by_machine.values()],
                key=lambda item: item["minutes"], reverse=True,
            ),
            "by_reason": sorted(
                [{**item, "minutes": round(item["minutes"], 1)} for item in downtime_by_reason.values()],
                key=lambda item: item["minutes"], reverse=True,
            ),
            "sensors": sensors,
        },
    }
