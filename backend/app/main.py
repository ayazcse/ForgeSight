import os
from datetime import datetime, timezone
from importlib.util import find_spec
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .cv_inspection import inspect_image_upload, predict_image
from .simulation import build_inspection_events, build_line_status
from .database import database_status
from .auth import router as auth_router, organization_router
from .records import router as records_router
from .telemetry import keys_router as gateway_keys_router, telemetry_router
from .operations import router as operations_router
from .analytics import router as analytics_router
from .agents import router as agents_router

app = FastAPI(
    title="ForgeSight API",
    description="Industrial quality and production intelligence API",
    version="0.6.0",
)

_allowed_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]
if not _allowed_origins:
    _allowed_origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://forgesight-dashboard-cuch.onrender.com",
    ]

app.include_router(auth_router)
app.include_router(organization_router)
app.include_router(records_router)
app.include_router(gateway_keys_router)
app.include_router(telemetry_router)
app.include_router(operations_router)
app.include_router(analytics_router)
app.include_router(agents_router)


app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "Authorization", "X-ForgeSight-Key"],
)


@app.get("/")
def root():
    return {
        "service": "ForgeSight API",
        "version": app.version,
        "status": "operational",
        "mode": "simulation",
    }


@app.get("/api/v1/health")
def health():
    return {
        "status": "healthy",
        "service": "forgesight-api",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/v1/readiness")
def readiness():
    """Report integration boundaries without treating placeholders as ready systems."""
    configured_path = os.getenv("FORGESIGHT_MODEL_PATH", "").strip()
    model_file_exists = bool(configured_path and Path(configured_path).expanduser().is_file())
    inference_runtime = all(
        find_spec(module) is not None for module in ("torch", "torchvision", "PIL")
    )
    model_ready = model_file_exists and inference_runtime
    jwt_secret = os.getenv("FORGESIGHT_JWT_SECRET", "").strip()
    auth_ready = len(jwt_secret) >= 32
    database = database_status()

    return {
        "mode": "simulation" if not model_ready else "model_assisted_simulation",
        "commercial_readiness": "not_ready",
        "model": {
            "checkpoint_configured": bool(configured_path),
            "checkpoint_found": model_file_exists,
            "runtime_available": inference_runtime,
            "inference_enabled": model_ready,
            "task_type": "image_classification",
            "human_review_required": True,
        },
        "persistence": {
            "configured": database["connected"],
            "durable": database["durable"],
            "dialect": database["dialect"],
            "note": database["note"],
        },
        "identity_access": {
            "configured": auth_ready and database["connected"],
            "jwt_secret_configured": auth_ready,
            "organization_scoped_roles": ["owner", "admin", "engineer", "operator", "viewer"],
            "note": (
                "Organization accounts and RBAC APIs are enabled."
                if auth_ready and database["connected"]
                else "Set FORGESIGHT_JWT_SECRET (minimum 32 characters) and connect the database to enable production authentication."
            ),
            "email_verification": False,
            "password_reset": False,
        },
        "hardware": {
            "connected": False,
            "protocols": ["authenticated HTTP gateway ingestion"],
            "note": "No direct PLC, OPC UA or MQTT broker connection is configured. A tenant-scoped HTTP gateway ingestion API is available for a customer-side connector.",
        },
        "production_control_enabled": False,
    }


@app.get("/api/v1/overview")
def overview():
    return {
        "mode": "simulation",
        "source": "deterministic_demo_data",
        "metrics": {
            "production": 1284,
            "yield": 98.4,
            "defects": 21,
            "uptime": 96.8,
        },
    }


@app.get("/api/v1/line/status")
def line_status():
    return build_line_status()


@app.get("/api/v1/inspection/events")
def inspection_events(limit: int = Query(default=12, ge=1, le=100)):
    return {
        "mode": "simulation",
        "source": "deterministic_demo_data",
        "items": build_inspection_events(limit),
    }


@app.post("/api/v1/inspection/image")
async def inspect_uploaded_image(file: UploadFile = File(...)):
    """Validate an image, then infer only when an explicit model is configured."""
    contents = await file.read(8 * 1024 * 1024 + 1)
    if len(contents) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image exceeds the 8 MB upload limit.")

    try:
        result = inspect_image_upload(
            filename=file.filename or "uploaded-image",
            content_type=file.content_type or "",
            contents=contents,
        )
        prediction = predict_image(contents)
    except ValueError as exc:
        raise HTTPException(status_code=415, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    if prediction is not None:
        result["inspection"] = prediction
    return result
