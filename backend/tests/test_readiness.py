from fastapi.testclient import TestClient

from backend.app import main


client = TestClient(main.app)


def test_readiness_never_marks_demo_integrations_as_production_ready(monkeypatch):
    monkeypatch.delenv("FORGESIGHT_MODEL_PATH", raising=False)
    monkeypatch.delenv("FORGESIGHT_JWT_SECRET", raising=False)
    monkeypatch.setattr(
        main,
        "database_status",
        lambda: {
            "connected": True,
            "durable": False,
            "dialect": "sqlite",
            "note": "SQLite demo storage is ephemeral on the hosting filesystem.",
        },
    )

    response = client.get("/api/v1/readiness")

    assert response.status_code == 200
    payload = response.json()
    assert payload["commercial_readiness"] == "not_ready"
    assert payload["mode"] == "simulation"
    assert payload["model"]["inference_enabled"] is False
    assert payload["persistence"]["configured"] is True
    assert payload["persistence"]["durable"] is False
    assert payload["hardware"]["connected"] is False
    assert payload["production_control_enabled"] is False


def test_jwt_secret_alone_does_not_make_identity_production_ready(monkeypatch):
    monkeypatch.setenv("FORGESIGHT_JWT_SECRET", "x" * 40)
    monkeypatch.delenv("FORGESIGHT_MODEL_PATH", raising=False)
    monkeypatch.setattr(
        main,
        "database_status",
        lambda: {
            "connected": False,
            "durable": False,
            "dialect": "sqlite",
            "note": "Database is unavailable.",
        },
    )

    response = client.get("/api/v1/readiness")

    assert response.status_code == 200
    payload = response.json()
    assert payload["identity_access"]["jwt_secret_configured"] is True
    assert payload["identity_access"]["configured"] is False
    assert payload["commercial_readiness"] == "not_ready"
