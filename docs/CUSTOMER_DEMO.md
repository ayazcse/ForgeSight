# ForgeSight Automotive — Customer Demonstration

## Product in one sentence

ForgeSight Automotive is an interactive digital-twin prototype for exploring a vehicle production line, visualizing simulated operations, and demonstrating how real factory telemetry and quality workflows could be brought into one workspace.

## Demonstration journey (8–10 minutes)

1. **Plant overview** — introduce the automotive plant layout and clearly identify the environment as a simulation.
2. **3D production line** — orbit and zoom the facility; select Body-in-White, Paint & Vision, Powertrain Assembly and Final Quality Gate assets.
3. **Vehicle movement** — start the line and follow the same vehicle mesh from the pickup pallet into the robot gripper, onto the conveyor, through paint/surface scan, powertrain marriage and final inspection. The illustrative takt is 42 vehicles/hour at 1×; speed changes scale the simulated takt.
4. **Quality scenario** — toggle the defect scenario before a vehicle is picked. That vehicle carries its captured scenario flag through the line and is diverted to the quality-hold lane only at final inspection; normal vehicles continue to the finished-vehicle lane. This is scenario logic, not a trained inspection result.
5. **Asset condition** — inspect the machine cards and explain the distinction between sample baselines and authenticated gateway readings.
6. **Maintenance & alerts** — show rule-based indicators, historical telemetry charts when customer gateway data exists, and the local-session acknowledgement limitation.
7. **Shift operations** — demonstrate shift setup, operator-entered production counts, downtime records and PDF report workflow.
8. **Product studio** — select a vehicle model, review its sample BOM/specification and create a simulated work order.
9. **Customer integration path** — show the gateway API and readiness endpoint; explain how a plant-approved edge connector can send read-only telemetry.

## What is real in the current prototype

- React / Three.js interactive 3D application and UI interactions.
- FastAPI endpoints for authentication foundations, tenant-scoped records, gateway credentials and telemetry ingestion.
- Optional image-classifier adapter and training pipeline; inference is not active without a customer-validated checkpoint.
- Persistent operations API design, subject to verified database configuration and customer environment testing.
- Simulation controls and sample vehicle product data.

## What is simulated or not commissioned

- Vehicle production cycle, machine state, conveyor movement, quality fault routing and KPI values.
- Sample vehicle models, BOM and specifications.
- Machine-health rule scoring and fault indicators.
- No physical PLC, robot, camera, paint booth, MES or ERP is connected.
- No autonomous machine actuation or certified safety function is provided.

## Customer discovery questions

- Which vehicle or component line is in scope?
- What CAD/BIM formats and factory layout are available?
- Which PLC/SCADA/MES/ERP systems and protocols are used?
- Which tags and KPIs can be exposed read-only?
- What quality defects, camera images and ground-truth labels are available?
- What identity provider, network boundary, retention and audit requirements apply?
- What measurable pilot outcome matters: visibility, downtime analysis, traceability, training or quality review?

## Recommended first paid pilot

Start with one non-critical production cell in **read-only mode**. Import an approved layout, map a small set of assets, connect a plant-approved edge gateway, validate data quality and timestamps, then compare dashboard readings against the customer's source system. Do not connect closed-loop control during the initial pilot.

## Acceptance evidence

A pilot should not be called successful until the customer signs off on:
- Asset/tag mapping and data-source provenance.
- Timestamp accuracy, missing-data behaviour and reconnect handling.
- KPI definitions and reconciliation against source records.
- User roles, tenant boundaries and audit records.
- Backup/restore, retention, performance and security tests.
- Documented limitations and handover procedures.
