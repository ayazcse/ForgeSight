"""Deterministic factory-line simulation used until real sensors and a vision model are integrated."""
from datetime import datetime, timezone
from random import Random

_rng = Random(42)

PART_TYPES = ("bracket", "mounting_plate", "housing")
DEFECT_TYPES = ("surface_scratch", "surface_dent", "edge_crack", "deformation")


def build_inspection_events(limit: int = 12) -> list[dict]:
    """Return reproducible sample inspection events for the dashboard."""
    events = []
    for index in range(limit):
        defective = index in {1, 5, 8}
        events.append({
            "id": f"FS-{2048-index}",
            "part_type": PART_TYPES[index % len(PART_TYPES)],
            "type": DEFECT_TYPES[index % len(DEFECT_TYPES)] if defective else "pass",
            "status": "review" if defective else "accepted",
            "station": f"Camera {1 + index % 2:02d}",
            "confidence": round(0.91 + (index % 7) * 0.01, 2) if defective else None,
            "simulated": True,
        })
    return events


def build_line_status() -> dict:
    """Provide a clearly labelled simulated line snapshot."""
    return {
        "line_id": "LINE-A",
        "line_name": "Automotive metal-part inspection",
        "state": "running",
        "mode": "simulation",
        "stations": [
            {"id": "ST-01", "name": "Servo stamping press", "state": "running"},
            {"id": "RB-02", "name": "Robotic handling cell", "state": "running"},
            {"id": "CV-03", "name": "Vision inspection station", "state": "warning"},
            {"id": "QG-04", "name": "Pneumatic reject gate", "state": "standby"},
        ],
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
