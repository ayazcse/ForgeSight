# ForgeSight pilot acceptance checklist

This checklist is a release gate, not a claim that the current demo has passed it. Record evidence, owner, date and result for every item before a customer pilot.

## 1. Hosting and persistence

- [ ] Provision a dedicated managed PostgreSQL database for ForgeSight.
- [ ] Configure the API's `DATABASE_URL` using the provider's internal connection string; never commit credentials.
- [ ] Configure a unique `FORGESIGHT_JWT_SECRET` of at least 32 random characters in the hosting secret manager.
- [ ] Restrict `CORS_ALLOWED_ORIGINS` to the actual dashboard origin(s).
- [ ] Run Alembic migrations against the target database and verify the schema revision.
- [ ] Verify restart/redeploy persistence by creating a test organization, inspection record and audit event, then reading them after a restart.
- [ ] Configure automated backups, retention, restore procedure and a tested recovery point.
- [ ] Confirm production logs do not expose passwords, bearer tokens, gateway keys, uploaded image contents or database URLs.

**Pass evidence:** database provider/resource ID (not its credentials), migration revision, backup/restore test record and post-restart persistence test.

## 2. Identity, tenant isolation and application security

- [ ] Run an independent security review of registration, login, JWT validation, membership changes and every tenant-scoped query.
- [ ] Verify cross-tenant access is denied for records, audit events, members, gateway credentials and telemetry.
- [ ] Verify role permissions for Owner, Admin, Engineer, Operator and Viewer, including denied actions.
- [ ] Add and test email verification, password reset, account recovery and refresh-token/session revocation before external customer onboarding.
- [ ] Add request rate limits and abuse controls for authentication, image uploads and gateway ingestion.
- [ ] Define gateway credential rotation, storage, revocation and incident-response procedures.
- [ ] Confirm TLS is enforced end-to-end and customer network access is allowlisted.

**Pass evidence:** dated security test report, role/tenant test matrix, rate-limit test and credential rotation/revocation record.

## 3. AI quality inspection

- [ ] Obtain customer-approved, representative images covering all target part variants, cameras, lighting conditions and defect modes.
- [ ] Split train/validation/test data by physical specimen or production batch to prevent leakage.
- [ ] Document class definitions, labelling instructions, class balance and adjudication process.
- [ ] Train the model and retain the exact checkpoint, code revision, dataset version and preprocessing configuration.
- [ ] Evaluate once on a held-out test set; report per-class precision, recall, F1, confusion matrix and confidence calibration.
- [ ] Measure false-accept and false-reject rates against customer-defined limits; include confidence intervals and sample sizes.
- [ ] Test out-of-distribution, blurred, occluded, empty and corrupt images; define a safe manual-review fallback.
- [ ] Obtain customer quality-owner approval before using predictions in an operational workflow.

**Pass evidence:** dataset/model card, test report, threshold rationale and signed quality-owner acceptance. Demo or synthetic images are not acceptable evidence of industrial accuracy.

## 4. Plant integration and operational safety

- [ ] Identify the customer's PLC/SCADA/OPC UA/MQTT source and approved edge gateway architecture.
- [ ] Commission a read-only connector first; document tags, units, sampling rates, clock synchronization and machine mapping.
- [ ] Test reconnects, duplicate/out-of-order events, stale values, invalid units, network loss and gateway restart.
- [ ] Validate sensor values against calibrated reference instruments and the plant historian.
- [ ] Define alarm ownership, escalation, retention and downtime procedures.
- [ ] Keep machine actuation and reject-gate control outside ForgeSight until a separate, customer-approved safety engineering process is completed.
- [ ] Complete site acceptance testing with production, quality, IT/OT security and safety stakeholders.

**Pass evidence:** approved tag map, commissioning report, data reconciliation results and signed site acceptance. HTTP gateway ingestion alone does not mean a PLC or machine is connected.

## 5. Reliability, usability and release

- [ ] Run backend tests, migration tests, frontend production build and API smoke tests on the release commit.
- [ ] Run dependency and container vulnerability scans; review and document accepted exceptions.
- [ ] Run load, soak, concurrency and failure-recovery tests using expected customer traffic.
- [ ] Test Chrome, Edge, Safari, Firefox, iOS and Android on representative screen sizes and touch devices.
- [ ] Verify 3D frame rate, memory use, context-loss recovery and graceful fallback on lower-powered devices.
- [ ] Verify keyboard navigation, contrast, readable labels and accessible machine-selection controls.
- [ ] Publish operator/admin runbooks, support contacts, release notes and rollback procedure.

## Current known boundary

The public demo uses simulated production KPIs and scene activity. SQLite on an ephemeral hosting filesystem is not durable customer storage. No customer-trained model or commissioned PLC/OPC UA/MQTT connector is currently supplied. The readiness endpoint must continue to report `commercial_readiness: not_ready` until the required evidence is available and verified.
