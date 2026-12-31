"""Seven specialist decision agents for ForgeSight.

These are deterministic, data-grounded agents (not LLM calls). They only read
organization-scoped operational records and never issue machine commands.
"""
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import Actor, get_current_actor
from .database import get_db
from .models import DowntimeEvent, InspectionRecord, ProductionEvent, ShiftRun, TelemetryRecord

router = APIRouter(prefix="/api/v1/agents", tags=["agent command centre"])


def _agent(agent_id, name, domain, status, summary, findings, actions, evidence):
    return {
        "id": agent_id, "name": name, "domain": domain, "status": status,
        "summary": summary, "findings": findings, "recommended_actions": actions,
        "evidence": evidence,
        "execution_mode": "deterministic_data_agent",
    }


@router.get("/run")
def run_agent_team(
    days: int = Query(default=30, ge=7, le=90),
    actor: Actor = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    """Run seven read-only specialist agents over the current organization's records."""
    now = datetime.now(timezone.utc)
    since = now - timedelta(days=days)

    shifts = db.scalars(select(ShiftRun).where(
        ShiftRun.organization_id == actor.organization_id, ShiftRun.started_at >= since
    ).limit(1000)).all()
    production = db.scalars(select(ProductionEvent).where(
        ProductionEvent.organization_id == actor.organization_id, ProductionEvent.occurred_at >= since
    ).limit(10000)).all()
    downtime = db.scalars(select(DowntimeEvent).where(
        DowntimeEvent.organization_id == actor.organization_id,
        DowntimeEvent.started_at >= since
    ).limit(5000)).all()
    inspections = db.scalars(select(InspectionRecord).where(
        InspectionRecord.organization_id == actor.organization_id, InspectionRecord.created_at >= since
    ).limit(5000)).all()
    telemetry = db.scalars(select(TelemetryRecord).where(
        TelemetryRecord.organization_id == actor.organization_id, TelemetryRecord.occurred_at >= since
    ).order_by(TelemetryRecord.occurred_at.desc()).limit(10000)).all()

    good = sum(int(row.good_units or 0) for row in production)
    rejected = sum(int(row.rejected_units or 0) for row in production)
    total = good + rejected
    target = sum(int(row.target_units or 0) for row in shifts)
    attainment = round(total / target * 100, 1) if target else None

    # 1. Production planning agent
    production_findings = [f"{total} units recorded ({good} good, {rejected} rejected)."]
    production_actions = []
    production_status = "monitoring" if production else "waiting_for_data"
    if target:
        production_findings.append(f"{attainment}% of the recorded shift target ({target} units).")
        if attainment < 80:
            production_status = "attention"
            production_actions.append("Review shift-level output, staffing and station bottlenecks before changing the plan.")
    else:
        production_findings.append("No shift target is recorded in this window.")
        production_actions.append("Start a shift and record its target to enable target-attainment analysis.")
    if not production:
        production_actions.append("Record production events to give this agent a real operating signal.")
    a1 = _agent("production", "Production Planner", "Throughput & shift planning",
        production_status, "Production output and shift target review.", production_findings,
        production_actions or ["Continue monitoring recorded shift output."],
        {"shifts": len(shifts), "production_events": len(production), "target_units": target, "total_units": total})

    # 2. Quality agent
    reviewed = [row for row in inspections if row.human_decision in {"PASS", "REJECT"}]
    human_rejects = sum(1 for row in reviewed if row.human_decision == "REJECT")
    pending = len(inspections) - len(reviewed)
    reject_rate = round(human_rejects / len(reviewed) * 100, 1) if reviewed else None
    q_status = "monitoring" if inspections else "waiting_for_data"
    q_actions = []
    q_findings = [f"{len(inspections)} inspection records; {len(reviewed)} human-reviewed; {pending} awaiting review."]
    if reviewed:
        q_findings.append(f"Human-reviewed rejection rate: {reject_rate}%.")
        if reject_rate >= 5:
            q_status = "attention"
            q_actions.append("Review rejected samples and standardize defect codes before changing process settings.")
    else:
        q_actions.append("Record inspections and human PASS/REJECT decisions to establish a quality baseline.")
    a2 = _agent("quality", "Quality Analyst", "Inspection & defect trends", q_status,
        "Separates human decisions from machine/model candidates.", q_findings,
        q_actions or ["Continue human review and monitor station-level defect patterns."],
        {"inspection_records": len(inspections), "human_reviewed": len(reviewed),
         "human_rejects": human_rejects, "pending_review": pending, "human_reject_rate_pct": reject_rate})

    # 3. Predictive maintenance / condition agent (threshold screening only)
    latest = {}
    thresholds = {"temperature_c": (70.0, 85.0), "vibration_mm_s": (4.5, 7.1), "motor_load_pct": (90.0, 97.0)}
    for row in telemetry:
        key = (row.machine_id, row.metric_name)
        if key not in latest:
            latest[key] = row
    condition_flags = []
    for (machine, metric), row in latest.items():
        limits = thresholds.get(metric)
        if limits and float(row.value) >= limits[0]:
            condition_flags.append({"machine": machine, "metric": metric, "value": float(row.value),
                                    "unit": row.unit, "severity": "critical" if float(row.value) >= limits[1] else "warning"})
    m_status = "attention" if condition_flags else ("monitoring" if telemetry else "waiting_for_data")
    m_actions = ([f"Inspect {item['machine']} readings for {item['metric']} and verify with site procedures." for item in condition_flags[:4]]
                 or (["Connect a sensor gateway and collect repeated readings; no failure prediction is available yet."] if not telemetry
                     else ["No configured condition threshold is breached in the latest readings."]))
    a3 = _agent("maintenance", "Maintenance Analyst", "Asset condition monitoring", m_status,
        "Screens latest connected readings against configured thresholds; not ML failure prediction.",
        [f"{len(telemetry)} telemetry records scanned; {len(condition_flags)} threshold flags."],
        m_actions, {"telemetry_records": len(telemetry), "latest_metrics": len(latest), "flags": condition_flags})

    # 4. Supply chain agent — no ERP/stock tables are currently connected.
    a4 = _agent("supply", "Materials Planner", "BOM & inventory readiness", "data_gap",
        "Inventory analysis is unavailable because live stock and ERP data are not connected.",
        ["The current materials planner uses manually entered browser-side stock, not a tenant-scoped inventory feed."],
        ["Connect an inventory source or persist stock counts and BOM demand before issuing shortage recommendations."],
        {"inventory_feed_connected": False, "erp_connected": False})

    # 5. Energy agent — no energy meter metric is configured in the telemetry schema.
    a5 = _agent("energy", "Energy Optimizer", "Energy & utilities", "data_gap",
        "Energy optimization is waiting for metered energy data.",
        ["No configured kWh, power or energy-consumption telemetry is available to this agent."],
        ["Add validated meter readings (kW/kWh) by machine and production interval before calculating energy per vehicle."],
        {"energy_meter_data_available": False})

    # 6. Safety agent — reports operational threshold flags, not safety certification.
    safety_flags = [flag for flag in condition_flags if flag["severity"] == "critical"]
    s_status = "attention" if safety_flags else ("monitoring" if telemetry else "waiting_for_data")
    a6 = _agent("safety", "Operational Risk Watch", "Operational risk indicators", s_status,
        "Highlights critical sensor thresholds for qualified human review; not a safety system.",
        [f"{len(safety_flags)} critical sensor threshold flags found."] if telemetry else ["No connected sensor data is available."],
        ([f"Escalate {item['machine']} {item['metric']} reading for qualified site review." for item in safety_flags]
         or ["Follow approved site safety procedures; do not use this prototype as a safety alarm."]),
        {"critical_sensor_flags": safety_flags, "certified_safety_system": False})

    # 7. Supervisor agent coordinates the specialist outputs.
    agents = [a1, a2, a3, a4, a5, a6]
    attention_count = sum(1 for item in agents if item["status"] == "attention")
    data_gaps = sum(1 for item in agents if item["status"] in {"data_gap", "waiting_for_data"})
    critical_count = sum(1 for item in condition_flags if item["severity"] == "critical")
    supervisor_status = "attention" if attention_count or critical_count else ("data_gap" if data_gaps else "monitoring")
    priorities = []
    if critical_count:
        priorities.append("Escalate critical machine readings for qualified human review.")
    if attention_count:
        priorities.append("Review production, quality and asset findings before adjusting operations.")
    if data_gaps:
        priorities.append("Connect inventory and energy data sources; add production/inspection/telemetry records where missing.")
    if not priorities:
        priorities.append("No immediate rule-based priority detected; continue monitoring.")
    a7 = _agent("supervisor", "Factory Supervisor", "Cross-agent coordination", supervisor_status,
        "Combines specialist findings into a read-only operations brief.",
        [f"{attention_count} specialist areas need attention; {data_gaps} areas have data gaps.",
         f"{critical_count} critical sensor flags; {len(agents)} specialist agents reviewed."],
        priorities, {"specialist_agents_reviewed": 6, "attention_areas": attention_count,
                     "data_gap_areas": data_gaps, "critical_sensor_flags": critical_count})

    return {
        "generated_at": now.isoformat(), "window_days": days,
        "organization": actor.organization_name,
        "mode": "deterministic_multi_agent_decision_support",
        "llm_connected": False,
        "agents": [a1, a2, a3, a4, a5, a6, a7],
        "summary": {"specialist_agents": 6, "total_agents": 7,
                    "attention_areas": attention_count, "data_gap_areas": data_gaps,
                    "critical_sensor_flags": critical_count,
                    "source_records": {"shifts": len(shifts), "production": len(production),
                                       "inspections": len(inspections), "downtime": len(downtime),
                                       "telemetry": len(telemetry)}},
        "guardrails": ["Read-only analysis; no PLC or machine commands.",
                       "Recommendations require human review.",
                       "Rule-based agents; no LLM reasoning or trained AI model is connected.",
                       "Energy and inventory agents remain data-limited until sources are integrated."]
    }
