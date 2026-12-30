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
    ideal_cycle_seconds: float | None = Query(default=None, gt=0, le=86400),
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

    reject_reasons = defaultdict(lambda: {"reason": "", "count": 0})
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
            if record.human_decision == "REJECT":
                reason_text = " ".join((record.review_notes or "Unspecified rejection reason").split())
                reason_key = reason_text.casefold()
                reason_item = reject_reasons[reason_key]
                reason_item["reason"] = reason_item["reason"] or reason_text[:140]
                reason_item["count"] += 1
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
    pareto_rows = sorted(reject_reasons.values(), key=lambda item: item["count"], reverse=True)
    cumulative_rejects = 0
    for item in pareto_rows:
        cumulative_rejects += item["count"]
        item["cumulative_pct"] = round(cumulative_rejects / max(1, quality["human_reject_count"]) * 100.0, 1)
    quality["reject_reason_pareto"] = pareto_rows

    sensor_groups = defaultdict(list)
    for row in telemetry:
        sensor_groups[(row.machine_id, row.metric_name)].append(row)
    sensors = []
    daily_sensor_groups = defaultdict(list)
    for row in telemetry:
        day = _as_utc(row.occurred_at).date().isoformat()
        daily_sensor_groups[(day, row.machine_id, row.metric_name)].append(float(row.value))
    daily_sensor_trends = []
    for (day, machine_id, metric_name), values in sorted(daily_sensor_groups.items()):
        daily_sensor_trends.append({
            "date": day,
            "machine_id": machine_id,
            "metric_name": metric_name,
            "samples": len(values),
            "average": round(sum(values) / len(values), 3),
            "minimum": round(min(values), 3),
            "maximum": round(max(values), 3),
        })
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

    production_by_shift = defaultdict(lambda: {"good": 0, "rejected": 0})
    for event in production:
        bucket = production_by_shift[event.shift_id]
        bucket["good"] += int(event.good_units or 0)
        bucket["rejected"] += int(event.rejected_units or 0)
    downtime_by_shift = defaultdict(list)
    for event in downtime:
        downtime_by_shift[event.shift_id].append((_as_utc(event.started_at), _as_utc(event.ended_at) or now))

    planned_seconds = 0.0
    operating_seconds = 0.0
    oee_good = 0
    oee_rejected = 0
    oee_shift_count = 0
    for shift in shifts:
        shift_start = _as_utc(shift.started_at)
        shift_end = min(_as_utc(shift.ended_at) or now, now)
        elapsed = max(0.0, (shift_end - shift_start).total_seconds())
        planned = max(0.0, elapsed - max(0, int(shift.planned_break_minutes or 0)) * 60.0)
        if planned <= 0:
            continue
        intervals = []
        for stop_start, stop_end in downtime_by_shift.get(shift.id, []):
            start = max(shift_start, stop_start)
            end = min(shift_end, stop_end)
            if end > start:
                intervals.append((start, end))
        intervals.sort(key=lambda pair: pair[0])
        merged_seconds = 0.0
        if intervals:
            merged_start, merged_end = intervals[0]
            for next_start, next_end in intervals[1:]:
                if next_start <= merged_end:
                    merged_end = max(merged_end, next_end)
                else:
                    merged_seconds += (merged_end - merged_start).total_seconds()
                    merged_start, merged_end = next_start, next_end
            merged_seconds += (merged_end - merged_start).total_seconds()
        planned_seconds += planned
        operating_seconds += max(0.0, planned - min(planned, merged_seconds))
        totals_for_shift = production_by_shift.get(shift.id, {"good": 0, "rejected": 0})
        oee_good += totals_for_shift["good"]
        oee_rejected += totals_for_shift["rejected"]
        oee_shift_count += 1

    oee_total = oee_good + oee_rejected
    availability_pct = (operating_seconds / planned_seconds * 100.0) if planned_seconds else None
    performance_pct = (ideal_cycle_seconds * oee_total / operating_seconds * 100.0) if ideal_cycle_seconds and operating_seconds > 0 and oee_total > 0 else None
    quality_pct = (oee_good / oee_total * 100.0) if oee_total else None
    oee_pct = (availability_pct * performance_pct * quality_pct / 10000.0) if availability_pct is not None and performance_pct is not None and quality_pct is not None else None
    oee_result = {
        "available": oee_pct is not None,
        "ideal_cycle_seconds": ideal_cycle_seconds,
        "shift_count": oee_shift_count,
        "good_units": oee_good,
        "rejected_units": oee_rejected,
        "planned_production_minutes": round(planned_seconds / 60.0, 1),
        "operating_minutes": round(operating_seconds / 60.0, 1),
        "availability_pct": round(availability_pct, 1) if availability_pct is not None else None,
        "performance_pct": round(performance_pct, 1) if performance_pct is not None else None,
        "quality_pct": round(quality_pct, 1) if quality_pct is not None else None,
        "oee_pct": round(oee_pct, 1) if oee_pct is not None else None,
        "performance_over_100_warning": performance_pct is not None and performance_pct > 100.0,
        "method": "Shift elapsed time minus planned breaks and unioned logged downtime intervals; performance uses the operator-supplied ideal cycle time; quality uses operator-entered good/rejected production counts.",
    }
    if ideal_cycle_seconds is None:
        oee_result["missing_reason"] = "Enter an ideal cycle time in seconds per vehicle to calculate indicative OEE."
    elif not shifts:
        oee_result["missing_reason"] = "No shift records exist in this period."
    elif not oee_total:
        oee_result["missing_reason"] = "No good/rejected production counts are recorded against the selected shifts."
    elif not operating_seconds:
        oee_result["missing_reason"] = "No operating time is available after logged downtime."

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
        "oee": oee_result,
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
            "daily_sensor_trends": daily_sensor_trends,
        },
    }
