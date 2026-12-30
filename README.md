# ForgeSight Automotive

**Automotive plant digital twin · Vehicle production simulation · Industrial operations intelligence**

ForgeSight Automotive is a customer-demonstration and pilot-development platform for exploring a vehicle manufacturing plant in 3D. Its prototype workflow covers body-in-white handling, paint and surface inspection, powertrain assembly, final vehicle quality checks, vehicle-model work orders, simulated shift operations and industrial telemetry foundations.

It combines an interactive React Three Fiber digital twin, a React operations workspace, a FastAPI backend, organization-scoped records, an authenticated read-only telemetry ingestion API and an optional MobileNetV3-Small image-classification adapter.

**Commercial positioning:** portfolio / demonstration prototype suitable for discovery workshops and scoped, read-only pilot discussions. It is not yet a commissioned or certified production system.

> **Operational boundary:** The supplied dashboard and line metrics are simulation data. No physical PLC, robot, camera, OPC UA server, MQTT broker or production equipment is connected. The platform is not approved for production control or unsupervised quality decisions.

## What is implemented

- Interactive 3D automotive plant scene with selectable production cells, a detailed low-poly vehicle body, camera controls and simulated vehicle movement.
- Simulated vehicle-body tracking with visible IDs, quality-hold routing and finished-vehicle output zones.
- Explicit simulation labels for line KPIs, asset telemetry and event records.
- FastAPI health, readiness, line-status, inspection-event and image-upload endpoints.
- Image type/size/signature validation and SHA-256 integrity metadata.
- Optional MobileNetV3-Small checkpoint inference, enabled only when an operator supplies a trained checkpoint and the optional runtime packages.
- Human-review-required classification output. The classifier does not provide object localization or pixel-level defect segmentation.
- CSV export of the currently displayed demo metrics and inspection events.
- CI checks for frontend build, backend tests and API smoke tests.

## Automotive production scope

- Body-in-white robotic handling / welding cell (simulation).
- Paint shop and surface-inspection cell (simulation).
- Powertrain marriage / assembly cell (simulation).
- Final vehicle quality gate (simulation).
- Sample vehicle catalogue: Astra City Hatchback, Eon Electric Sedan, Terra Urban SUV and Volt X Electric Crossover.
- Product work orders, sample BOM/specification data, shift operations, downtime records and PDF reports.

See [Customer Demo Walkthrough](docs/CUSTOMER_DEMO.md), [Commercial Pilot Readiness](docs/PILOT_READINESS.md) and [Automotive 3D Asset Pipeline](docs/3D_ASSET_PIPELINE.md) before presenting or scoping a customer engagement.

## Current integration readiness

The API exposes `GET /api/v1/readiness`. It reports the configured state of the model runtime and explicitly identifies integrations that are not yet implemented.

| Capability | Current state |
|---|---|
| 3D factory twin | Interactive simulation |
| Production KPIs / line events | Deterministic demo data |
| Image upload validation | Implemented |
| Trained image classifier | Optional; requires a supplied checkpoint |
| Human-reviewed model output | Implemented when a compatible model is configured |
| Tenant-scoped inspection / audit records | Implemented with SQLAlchemy |
| Database persistence / retention | SQLite demo by default; configure managed PostgreSQL for durable deployments |
| Authentication / role-based access | Organization registration, JWT access tokens, Argon2 password hashes and five RBAC roles; requires secret configuration |
| PLC / OPC UA / MQTT integration | Not connected |
| Closed-loop machine control | Disabled |
| Customer-site validation | Not completed |

Do not present demo telemetry as live sensor readings, or classifier output as a certified inspection decision.

## Stack

- Frontend: React, Vite, Three.js, React Three Fiber and Drei
- API: Python and FastAPI
- Baseline model training: PyTorch, Torchvision, MobileNetV3-Small and scikit-learn
- CI: GitHub Actions
- Hosting: Render static site and Python web service

## Run locally

From the repository root:

```bash
bash scripts/start-dev.sh
```

Manual setup:

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

If the API is hosted at a different address, set `VITE_API_URL` in `frontend/.env.local` and restart Vite.

## Train an image classifier

Use a labelled dataset split by physical specimen or production batch to avoid data leakage:

```text
dataset/
  train/
    good/
    surface_scratch/
    surface_dent/
  val/
    good/
    surface_scratch/
    surface_dent/
  test/
    good/
    surface_scratch/
    surface_dent/
```

Install the optional training/runtime dependencies:

```bash
pip install -r backend/requirements-training.txt
python backend/training/train_classifier.py --data ./dataset --epochs 12 --batch-size 32
```

The training script selects the checkpoint with the best validation macro-F1, evaluates the selected checkpoint once on the held-out test set and writes:

- `artifacts/forgesight_mobilenet_v3.pt` — weights, class mapping and preprocessing metadata
- `artifacts/forgesight_mobilenet_v3.metrics.json` — measured test metrics

The optional API inference adapter expects the checkpoint to be available to the API process. Configure:

```bash
FORGESIGHT_MODEL_PATH=/absolute/path/to/forgesight_mobilenet_v3.pt
FORGESIGHT_MODEL_CONFIDENCE_THRESHOLD=0.85
```

The API process must also have the optional dependencies from `backend/requirements-training.txt` installed. Do not enable inference with an unreviewed dataset or a checkpoint whose test report and intended classes are unknown. A class prediction is advisory and always requires human review.


## Industrial gateway telemetry

The backend exposes an authenticated, tenant-scoped HTTP ingestion endpoint for a customer-side edge gateway. A gateway can collect from a plant-approved PLC/OPC UA/MQTT adapter and forward validated readings to ForgeSight. ForgeSight does **not** connect directly to factory hardware until that customer-side connector is configured and commissioned.

1. An Owner/Admin creates a gateway credential using `POST /api/v1/integrations/gateway-keys`.
2. The API returns the secret once. Store it in the plant gateway's secret manager; the database stores only its SHA-256 digest.
3. Send readings to `POST /api/v1/telemetry/ingest` with the `X-ForgeSight-Key` header.
4. An authenticated organization user can read latest sensor values from `GET /api/v1/telemetry/latest`.
5. Revoke a credential through `DELETE /api/v1/integrations/gateway-keys/{credential_id}`.

Supported sensor metrics and expected units: `temperature_c` (°C), `vibration_mm_s` (mm/s), `current_a` (A), `pressure_bar` (bar), `cycle_time_ms` (ms) and `spindle_rpm` (rpm), `motor_load_pct` (%) and `operating_hours` (h). Readings are range-checked, require a known machine ID, include a source identifier and timezone-aware event timestamp, and use an organization-scoped event ID for idempotency.

Example ingestion request:

```bash
curl -X POST "$FORGESIGHT_API_URL/api/v1/telemetry/ingest" \
  -H "X-ForgeSight-Key: $FORGESIGHT_GATEWAY_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "event_id": "press-01-telemetry-000001",
    "machine_id": "ST-01",
    "metric_name": "temperature_c",
    "value": 64.2,
    "unit": "°C",
    "source_id": "edge-gateway-press-01",
    "occurred_at": "2026-12-30T08:00:00Z"
  }'
```

The endpoint stores readings but does not directly control machines or automatically trigger rejects. Configure approved network controls, certificate-based transport, gateway key rotation, rate limiting, retention/partitioning and customer site security review before production deployment.

## API endpoints

- `GET /` — service metadata
- `GET /api/v1/health` — liveness check
- `GET /api/v1/readiness` — model, persistence, identity and hardware integration status
- `GET /api/v1/overview` — clearly marked simulated metrics
- `GET /api/v1/line/status` — simulated station state
- `GET /api/v1/inspection/events?limit=12` — simulated inspection records
- `POST /api/v1/integrations/gateway-keys` — issue a one-time gateway key (Owner/Admin)
- `GET /api/v1/integrations/gateway-keys` / `DELETE /api/v1/integrations/gateway-keys/{credential_id}` — list or revoke gateway keys
- `POST /api/v1/telemetry/ingest` — validated sensor ingestion using `X-ForgeSight-Key`
- `GET /api/v1/telemetry/latest` — latest per-machine sensor values for the signed-in organization
- `POST /api/v1/inspection/image` — image validation and optional configured model inference

Set `CORS_ALLOWED_ORIGINS` to a comma-separated allowlist when deploying under a different frontend origin. The default allowlist contains the local Vite origin and the current ForgeSight Render dashboard domain.



## Responsive 3D experience

The 3D scene adapts to desktop, tablet and mobile layouts. In the viewport, select a machine by clicking/tapping its model or its station row. The companion panel shows that machine's temperature, vibration, motor load and operating hours. When a signed-in organization's gateway has supplied those values, the panel uses its latest received sensor samples; otherwise it labels fallback readings as simulated.

Use the expand icon at the top-right of the 3D viewport for native fullscreen. Escape exits fullscreen on supported browsers; browsers without the Fullscreen API use an immersive fixed-viewport fallback. Touch orbit/zoom controls remain available on mobile.

## Organization accounts, RBAC and records

The API now includes tenant-scoped organization and operator identity foundations:

- `POST /api/v1/auth/register` — create an organization and its first Owner account.
- `POST /api/v1/auth/login` — sign in and receive a 30-minute bearer access token.
- `GET /api/v1/auth/me` — read the authenticated account and organization.
- `GET /api/v1/organization/members` — list members in the active organization.
- `POST /api/v1/organization/members` — add an existing account to the organization.
- `PATCH /api/v1/organization/members/{membership_id}` and `DELETE ...` — manage member roles and access.
- `POST /api/v1/inspection/records` / `GET /api/v1/inspection/records` — persist and list organization-scoped inspection records.
- `POST /api/v1/inspection/records/{record_id}/review` — record a human PASS/REJECT decision, reviewer identity, timestamp and notes. Rejection requires a reason; a record can only be reviewed once.
- `GET /api/v1/audit` — read the organization audit trail (Owner/Admin).

The dashboard includes an Access & Audit workspace for Owners/Admins to add existing accounts, change roles, remove membership and review the latest 20 audit events. It also manages one-time gateway keys, revocation and latest received sensor readings. New accounts must register first; outbound invitation email is not configured.

Roles are Owner, Admin, Engineer, Operator and Viewer. Quality classification remains advisory: a saved candidate is not a final disposition until an authorized human operator records PASS or REJECT. Human decisions are immutable in the current workflow; corrections require a new inspection record and audit entry. All record and audit queries are scoped to the organization in the validated token; access checks reload the current membership from the database so a revoked membership stops working even before the token expires.

### Environment configuration

Set the following on the API service:

```bash
FORGESIGHT_JWT_SECRET=<random-secret-at-least-32-characters>
DATABASE_URL=postgresql+psycopg://<user>:<password>@<host>:5432/<database>
CORS_ALLOWED_ORIGINS=https://your-dashboard.example.com
```

Generate the JWT secret with a cryptographically secure random generator, store it as a secret in the hosting provider and never commit it. Access tokens expire after 30 minutes. Email verification, password reset, refresh-token rotation and account recovery are not yet implemented.

For local development, ForgeSight uses SQLite at `./forgesight.db`. SQLite on a typical Render service filesystem is ephemeral; use a managed PostgreSQL database for durable customer data. The app creates missing tables on first use for a fresh pilot install. Versioned Alembic migrations `0001_tenant_records`, `0002_human_review` and `0003_gateway_telemetry` are provided for controlled schema deployment; apply them from the repository root with `alembic -c backend/alembic.ini upgrade head` after setting `DATABASE_URL`. Tenant scoping and role checks are application-level and still need an independent security review before a paid production rollout.

## Before a paid customer deployment

1. Integrate a managed PostgreSQL database, migrations, tenant isolation, backups and retention policies.
2. Add authentication, RBAC, tenant-scoped authorization, secret management and an auditable operator workflow.
3. Train and independently validate the model on representative customer parts, lighting, camera positions and defect distributions. Establish per-class precision/recall, false-accept and false-reject tolerances.
4. Add real camera ingestion and PLC / OPC UA / MQTT adapters in read-only mode first; validate timestamps, data quality, reconnect behavior and fail-safe states.
5. Complete cybersecurity, load, reliability, recovery and customer-site acceptance tests.
6. Keep production control interlocked and under the customer's approved safety engineering process. Do not enable autonomous machine actions from a demo classifier.

**Commercial status:** ForgeSight Automotive is a portfolio / customer-demonstration prototype. A scoped paid discovery or read-only pilot can be proposed with explicit boundaries and customer acceptance criteria. It must not be represented as production-ready, certified, connected to physical factory equipment or running validated AI until the relevant integrations and evidence are complete.
