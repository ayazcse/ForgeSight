import pytest
from io import BytesIO
from PIL import Image
from fastapi.testclient import TestClient

from app.main import app
from app.cv_inspection import inspect_image_upload

client = TestClient(app)
def make_png(width=32, height=32):
    output = BytesIO()
    Image.new("RGB", (width, height), color=(120, 140, 160)).save(output, format="PNG")
    return output.getvalue()


PNG = make_png()


def test_valid_png_upload_is_accepted_without_fake_prediction():
    response = client.post(
        "/api/v1/inspection/image",
        files={"file": ("part.png", PNG, "image/png")},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "accepted"
    assert payload["inspection"]["model_configured"] is False
    assert payload["inspection"]["detections"] == []


def test_rejects_content_type_spoofing():
    response = client.post(
        "/api/v1/inspection/image",
        files={"file": ("part.png", b"not an image", "image/png")},
    )
    assert response.status_code == 415


def test_rejects_unsupported_file_type():
    response = client.post(
        "/api/v1/inspection/image",
        files={"file": ("part.txt", b"hello", "text/plain")},
    )
    assert response.status_code == 415


def test_rejects_empty_file():
    with pytest.raises(ValueError, match="empty"):
        inspect_image_upload("empty.png", "image/png", b"")


def test_rejects_oversized_image():
    with pytest.raises(ValueError, match="8 MB"):
        inspect_image_upload("large.png", "image/png", b"x" * (8 * 1024 * 1024 + 1))


def test_readiness_marks_unintegrated_enterprise_services_honestly():
    response = client.get("/api/v1/readiness")
    assert response.status_code == 200
    payload = response.json()
    assert payload["commercial_readiness"] == "not_ready"
    assert payload["persistence"]["configured"] is True
    assert payload["persistence"]["durable"] is False
    assert payload["persistence"]["dialect"] == "sqlite"
    assert payload["identity_access"]["configured"] is False
    assert payload["hardware"]["connected"] is False
    assert payload["production_control_enabled"] is False


def test_line_status_matches_digital_twin_asset_register():
    response = client.get("/api/v1/line/status")
    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "simulation"
    assert [station["id"] for station in payload["stations"]] == [
        "ST-01", "RB-02", "CV-03", "QG-04"
    ]


def test_no_checkpoint_means_no_prediction(monkeypatch):
    monkeypatch.delenv("FORGESIGHT_MODEL_PATH", raising=False)
    from app.cv_inspection import predict_image
    assert predict_image(b"image bytes") is None


def test_organization_auth_rbac_tenant_isolation_and_audit(monkeypatch):
    import uuid

    monkeypatch.setenv("FORGESIGHT_JWT_SECRET", "ci-test-secret-with-at-least-32-characters-long")
    suffix = uuid.uuid4().hex[:10]

    owner_one = client.post("/api/v1/auth/register", json={
        "full_name": "Plant One Owner",
        "email": f"owner-one-{suffix}@example.com",
        "organization_name": f"Plant One {suffix}",
        "password": "Secure-Test-Password-123!",
    })
    owner_two = client.post("/api/v1/auth/register", json={
        "full_name": "Plant Two Owner",
        "email": f"owner-two-{suffix}@example.com",
        "organization_name": f"Plant Two {suffix}",
        "password": "Secure-Test-Password-456!",
    })
    assert owner_one.status_code == 201
    assert owner_two.status_code == 201

    token_one = owner_one.json()["access_token"]
    token_two = owner_two.json()["access_token"]
    org_one = owner_one.json()["organization"]["id"]
    headers_one = {"Authorization": f"Bearer {token_one}"}
    headers_two = {"Authorization": f"Bearer {token_two}"}

    me_response = client.get("/api/v1/auth/me", headers=headers_one)
    assert me_response.status_code == 200
    assert me_response.json()["role"] == "owner"

    created = client.post("/api/v1/inspection/records", headers=headers_one, json={
        "part_id": f"P-{suffix}",
        "station_id": "CV-03",
        "decision": "REVIEW",
        "confidence": 0.74,
        "result_payload": {"source": "integration-test"},
    })
    assert created.status_code == 201
    record_id = created.json()["id"]

    missing_rejection_reason = client.post(
        f"/api/v1/inspection/records/{record_id}/review",
        headers=headers_one,
        json={"decision": "REJECT"},
    )
    assert missing_rejection_reason.status_code == 422

    human_review = client.post(
        f"/api/v1/inspection/records/{record_id}/review",
        headers=headers_one,
        json={"decision": "PASS", "notes": "Visual recheck completed by operator."},
    )
    assert human_review.status_code == 200
    assert human_review.json()["human_decision"] == "PASS"
    assert human_review.json()["reviewed_by"] == owner_one.json()["user"]["id"]

    duplicate_review = client.post(
        f"/api/v1/inspection/records/{record_id}/review",
        headers=headers_one,
        json={"decision": "REJECT", "notes": "Attempted second review."},
    )
    assert duplicate_review.status_code == 409

    own_records = client.get("/api/v1/inspection/records", headers=headers_one)
    other_records = client.get("/api/v1/inspection/records", headers=headers_two)
    assert own_records.status_code == 200
    assert len(own_records.json()["items"]) == 1
    assert other_records.status_code == 200
    assert other_records.json()["items"] == []

    add_member = client.post("/api/v1/organization/members", headers=headers_one, json={
        "email": f"owner-two-{suffix}@example.com",
        "role": "viewer",
    })
    assert add_member.status_code == 201

    viewer_login = client.post("/api/v1/auth/login", json={
        "email": f"owner-two-{suffix}@example.com",
        "password": "Secure-Test-Password-456!",
        "organization_id": org_one,
    })
    assert viewer_login.status_code == 200
    viewer_headers = {"Authorization": f"Bearer {viewer_login.json()['access_token']}"}
    viewer_read = client.get("/api/v1/inspection/records", headers=viewer_headers)
    viewer_write = client.post("/api/v1/inspection/records", headers=viewer_headers, json={
        "part_id": "P-VIEWER",
        "station_id": "CV-03",
        "decision": "REVIEW",
    })
    assert viewer_read.status_code == 200
    assert len(viewer_read.json()["items"]) == 1
    assert viewer_read.json()["items"][0]["human_decision"] == "PASS"
    assert viewer_write.status_code == 403
    viewer_review = client.post(
        f"/api/v1/inspection/records/{record_id}/review",
        headers=viewer_headers,
        json={"decision": "REJECT", "notes": "Viewer must not adjudicate."},
    )
    assert viewer_review.status_code == 403

    audit = client.get("/api/v1/audit", headers=headers_one)
    assert audit.status_code == 200
    actions = {item["action"] for item in audit.json()["items"]}
    assert "organization.registered" in actions
    assert "inspection.record_created" in actions
    assert "membership.created" in actions
    assert "inspection.record_reviewed" in actions


def test_auth_requires_long_configured_jwt_secret(monkeypatch):
    monkeypatch.delenv("FORGESIGHT_JWT_SECRET", raising=False)
    response = client.post("/api/v1/auth/register", json={
        "full_name": "Missing Secret",
        "email": "missing-secret@example.com",
        "organization_name": "Missing Secret Org",
        "password": "Secure-Test-Password-789!",
    })
    assert response.status_code == 503


def test_cors_allows_role_management_preflight():
    headers = {
        "Origin": "http://localhost:5173",
        "Access-Control-Request-Method": "DELETE",
        "Access-Control-Request-Headers": "authorization,content-type",
    }
    response = client.options("/api/v1/organization/members/test-membership", headers=headers)
    assert response.status_code == 200
    allowed = response.headers.get("access-control-allow-methods", "").upper()
    assert "PATCH" in allowed
    assert "DELETE" in allowed


def test_gateway_key_telemetry_ingestion_deduplication_and_tenant_isolation(monkeypatch):
    import uuid

    monkeypatch.setenv("FORGESIGHT_JWT_SECRET", "ci-gateway-test-secret-with-at-least-32-characters")
    suffix = uuid.uuid4().hex[:10]
    owner = client.post("/api/v1/auth/register", json={
        "full_name": "Gateway Plant Owner",
        "email": f"gateway-owner-{suffix}@example.com",
        "organization_name": f"Gateway Plant {suffix}",
        "password": "Secure-Gateway-Password-123!",
    })
    other = client.post("/api/v1/auth/register", json={
        "full_name": "Other Plant Owner",
        "email": f"other-owner-{suffix}@example.com",
        "organization_name": f"Other Plant {suffix}",
        "password": "Secure-Other-Password-123!",
    })
    assert owner.status_code == 201
    assert other.status_code == 201

    owner_headers = {"Authorization": f"Bearer {owner.json()['access_token']}"}
    other_headers = {"Authorization": f"Bearer {other.json()['access_token']}"}
    key_response = client.post(
        "/api/v1/integrations/gateway-keys",
        headers=owner_headers,
        json={"name": "Press line edge gateway"},
    )
    assert key_response.status_code == 201
    key_data = key_response.json()
    assert key_data["api_key"].startswith("fs_live_")
    gateway_headers = {"X-ForgeSight-Key": key_data["api_key"]}

    event = {
        "event_id": f"press-event-{suffix}",
        "machine_id": "ST-01",
        "metric_name": "temperature_c",
        "value": 64.2,
        "unit": "°C",
        "source_id": "edge-gateway-press-01",
        "occurred_at": "2026-12-30T08:00:00Z",
    }
    ingested = client.post("/api/v1/telemetry/ingest", headers=gateway_headers, json=event)
    assert ingested.status_code == 201
    assert ingested.json()["accepted"] is True
    assert ingested.json()["duplicate"] is False

    duplicate = client.post("/api/v1/telemetry/ingest", headers=gateway_headers, json=event)
    assert duplicate.status_code == 201
    assert duplicate.json()["duplicate"] is True

    motor_load = client.post("/api/v1/telemetry/ingest", headers=gateway_headers, json={
        **event,
        "event_id": f"press-load-{suffix}",
        "metric_name": "motor_load_pct",
        "value": 73.5,
        "unit": "%",
    })
    operating_hours = client.post("/api/v1/telemetry/ingest", headers=gateway_headers, json={
        **event,
        "event_id": f"press-hours-{suffix}",
        "metric_name": "operating_hours",
        "value": 1842,
        "unit": "h",
    })
    assert motor_load.status_code == 201
    assert operating_hours.status_code == 201

    bad_unit = client.post(
        "/api/v1/telemetry/ingest",
        headers=gateway_headers,
        json={**event, "event_id": f"bad-unit-{suffix}", "unit": "F"},
    )
    assert bad_unit.status_code == 422

    bad_machine = client.post(
        "/api/v1/telemetry/ingest",
        headers=gateway_headers,
        json={**event, "event_id": f"bad-machine-{suffix}", "machine_id": "UNKNOWN"},
    )
    assert bad_machine.status_code == 422

    latest = client.get("/api/v1/telemetry/latest", headers=owner_headers)
    isolated = client.get("/api/v1/telemetry/latest", headers=other_headers)
    assert latest.status_code == 200
    assert any(item["event_id"] == event["event_id"] for item in latest.json()["items"])
    assert isolated.status_code == 200
    assert isolated.json()["items"] == []

    listed = client.get("/api/v1/integrations/gateway-keys", headers=owner_headers)
    assert listed.status_code == 200
    assert listed.json()["items"][0]["key_prefix"] == key_data["key_prefix"]
    assert "api_key" not in listed.json()["items"][0]

    revoked = client.delete(
        f"/api/v1/integrations/gateway-keys/{key_data['id']}",
        headers=owner_headers,
    )
    assert revoked.status_code == 204
    after_revoke = client.post("/api/v1/telemetry/ingest", headers=gateway_headers, json={
        **event, "event_id": f"after-revoke-{suffix}"
    })
    assert after_revoke.status_code == 401


def test_gateway_key_creation_is_owner_admin_only(monkeypatch):
    import uuid

    monkeypatch.setenv("FORGESIGHT_JWT_SECRET", "ci-gateway-role-test-secret-with-at-least-32-chars")
    suffix = uuid.uuid4().hex[:10]
    owner = client.post("/api/v1/auth/register", json={
        "full_name": "Read Only Owner",
        "email": f"readonly-owner-{suffix}@example.com",
        "organization_name": f"Read Only Plant {suffix}",
        "password": "Secure-Readonly-Password-123!",
    })
    assert owner.status_code == 201
    owner_headers = {"Authorization": f"Bearer {owner.json()['access_token']}"}

    viewer = client.post("/api/v1/auth/register", json={
        "full_name": "Second Account",
        "email": f"second-account-{suffix}@example.com",
        "organization_name": f"Second Plant {suffix}",
        "password": "Secure-Second-Password-123!",
    })
    assert viewer.status_code == 201
    add = client.post("/api/v1/organization/members", headers=owner_headers, json={
        "email": f"second-account-{suffix}@example.com",
        "role": "viewer",
    })
    assert add.status_code == 201
    viewer_login = client.post("/api/v1/auth/login", json={
        "email": f"second-account-{suffix}@example.com",
        "password": "Secure-Second-Password-123!",
        "organization_id": owner.json()["organization"]["id"],
    })
    assert viewer_login.status_code == 200
    viewer_headers = {"Authorization": f"Bearer {viewer_login.json()['access_token']}"}
    denied = client.post("/api/v1/integrations/gateway-keys", headers=viewer_headers, json={
        "name": "Not allowed"
    })
    assert denied.status_code == 403


def test_cors_allows_gateway_telemetry_key_header():
    headers = {
        "Origin": "http://localhost:5173",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "x-forgesight-key,content-type",
    }
    response = client.options("/api/v1/telemetry/ingest", headers=headers)
    assert response.status_code == 200
    allowed = response.headers.get("access-control-allow-headers", "").lower()
    assert "x-forgesight-key" in allowed


def test_rejects_header_only_fake_png():
    response = client.post(
        "/api/v1/inspection/image",
        files={"file": ("part.png", b"\\x89PNG\\r\\n\\x1a\\n" + b"fake-png-payload", "image/png")},
    )
    assert response.status_code == 415


def test_rejects_image_dimensions_over_limit():
    oversized_dimensions = make_png(width=4097, height=10)
    response = client.post(
        "/api/v1/inspection/image",
        files={"file": ("large.png", oversized_dimensions, "image/png")},
    )
    assert response.status_code == 415
