from datetime import datetime, timezone
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

from app.simulation import build_inspection_events, build_line_status

app = FastAPI(
    title="ForgeSight API",
    description="Factory quality and production intelligence API",
    version="0.2.0",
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
