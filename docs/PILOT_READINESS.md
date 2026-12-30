# ForgeSight Automotive — Commercial Pilot Readiness

This document separates implemented capabilities from deployment evidence still required. It is not a certification or claim of production readiness.

## Current product maturity

| Workstream | Prototype state | Evidence needed before customer production use |
|---|---|---|
| 3D factory experience | Interactive simulation | Customer-approved CAD/BIM geometry, dimensions and asset mapping |
| Vehicle flow | Simulated cycle | Verified process routing, takt/cycle definitions and exception handling |
| Machine telemetry | Authenticated HTTP gateway ingestion API | Commissioned OPC UA/MQTT/PLC edge adapter, tag mapping, time sync and reconnect tests |
| Persistence | SQLAlchemy database layer; SQLite demo default | Managed PostgreSQL, migration rehearsal, backups, restore and retention verification |
| Identity | JWT and organization role foundations | Secret rotation, account recovery, MFA/SSO policy, penetration test and independent authorization review |
| Quality AI | Optional MobileNetV3-Small adapter and training script | Customer-labelled representative dataset, held-out validation, class-wise precision/recall, false-accept/false-reject review and human sign-off |
| Maintenance intelligence | Rule-based screening | Sensor baselines, domain-reviewed thresholds and validation; no predictive RUL claim |
| Operations records | Shift/production/downtime API and PDF workflow | Authenticated end-to-end tests, data reconciliation and audit review |
| Availability | Hosted demo | Load, soak, monitoring, alerting, incident response and recovery objectives |
| Safety | No production control | Formal hazard analysis and customer-approved safety engineering; keep actuation disabled |

## Pilot deployment sequence

### Gate 0 — Scope and discovery
- Select one production cell and one business outcome.
- Identify system owners, OT/IT boundary, network zones and approved data access.
- Agree KPI definitions, data ownership, retention and acceptance criteria.

### Gate 1 — Data and infrastructure
- Provision managed PostgreSQL and test migrations.
- Configure strong JWT secret and exact CORS allowlist.
- Configure TLS, secrets handling, gateway key rotation and network restrictions.
- Verify backups and perform a restore exercise.
- Confirm tenant isolation and role permissions with automated tests.

### Gate 2 — Read-only integration
- Deploy an approved customer-side edge connector.
- Start with read-only telemetry; no write/control path.
- Validate units, tag mappings, event IDs, timestamps, duplicate handling, gaps and reconnects.
- Reconcile a sample of readings against PLC/SCADA source values.

### Gate 3 — AI and quality workflow (optional)
- Collect customer-approved images across shifts, products, lighting and defect conditions.
- Split by physical part / batch to avoid leakage.
- Train and evaluate on a held-out test set.
- Review per-class precision/recall and false acceptance / rejection with quality engineers.
- Keep model output advisory and require authorized human disposition.

### Gate 4 — Customer acceptance
- Run a documented pilot period.
- Measure availability, data completeness, dashboard latency and KPI reconciliation.
- Complete security, performance, recovery and user acceptance tests.
- Obtain written customer sign-off and operational handover.

## Release blockers

Do not market or deploy as production-ready until all applicable blockers are closed:
- A persistent managed database is confirmed and backups/restores tested.
- Independent security review confirms tenant isolation and role authorization.
- Hardware telemetry adapters are commissioned and source provenance is visible.
- Customer-specific model validation is complete if AI inspection is enabled.
- Monitoring, support, incident response and recovery procedures exist.
- Safety review confirms no unapproved control path is exposed.

## Honest commercial positioning

**Current:** portfolio and customer-demonstration prototype; suitable for discovery workshops and scoped PoC discussions.

**Next commercial step:** paid, read-only pilot for one customer-selected cell, with a defined integration scope and acceptance plan.

**Not currently claimed:** certified quality inspection, predictive maintenance, production control, real-time physical robot control, guaranteed uptime or validated industrial deployment.
