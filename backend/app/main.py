from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="ForgeSight API", description="Factory quality and production intelligence API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict to the deployed frontend origin before production.
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def root():
    return {"service": "ForgeSight API", "version": "0.1.0", "status": "operational"}

@app.get("/api/v1/health")
def health():
    return {"status": "healthy", "service": "forgesight-api", "timestamp": datetime.now(timezone.utc).isoformat()}

@app.get("/api/v1/overview")
def overview():
    return {"mode": "simulation", "metrics": {"production": 1284, "yield": 98.4, "defects": 21, "uptime": 96.8}}

@app.get("/api/v1/inspection/events")
def inspection_events():
    return {"items": [
        {"id": "FS-2048", "type": "surface_scratch", "status": "review", "station": "Camera 02"},
        {"id": "FS-2047", "type": "pass", "status": "accepted", "station": "Camera 02"},
        {"id": "FS-2046", "type": "surface_dent", "status": "flagged", "station": "Camera 01"},
    ]}