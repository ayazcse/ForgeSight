from datetime import datetime, timezone
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .cv_inspection import inspect_image_upload
from .simulation import build_inspection_events, build_line_status

app = FastAPI(
    title="ForgeSight API",
    description="Factory quality and production intelligence API",
    version="0.3.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict to the deployed frontend origin before production.
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"service": "ForgeSight API", "version": app.version, "status": "operational"}


@app.get("/api/v1/health")
def health():
    return {
        "status": "healthy",
        "service": "forgesight-api",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/v1/overview")
def overview():
    return {
        "mode": "simulation",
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
        "items": build_inspection_events(limit),
    }


@app.post("/api/v1/inspection/image")
async def inspect_uploaded_image(file: UploadFile = File(...)):
    """Validate an image upload and prepare metadata for the CV inference adapter."""
    contents = await file.read(8 * 1024 * 1024 + 1)
    if len(contents) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image exceeds the 8 MB upload limit.")
    try:
        result = inspect_image_upload(
            filename=file.filename or "uploaded-image",
            content_type=file.content_type or "",
            contents=contents,
        )
    except ValueError as exc:
        raise HTTPException(status_code=415, detail=str(exc)) from exc
    return result
