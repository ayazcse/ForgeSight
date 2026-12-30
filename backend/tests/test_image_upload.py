import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.cv_inspection import inspect_image_upload

client = TestClient(app)
PNG = b"\x89PNG\r\n\x1a\n" + b"fake-png-payload"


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
    assert payload["persistence"]["configured"] is False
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
