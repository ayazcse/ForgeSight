# ForgeSight

**AI-Powered Factory Quality & Production Intelligence Platform**

ForgeSight is an AI-assisted industrial quality and production monitoring prototype. The first vertical slice models an automotive metal-part inspection line with an interactive 3D factory view, production KPIs, inspection events and a Python API.

> Prototype boundary: the current 3D line and metrics are simulated. This repository is not connected to physical factory equipment and must not be used for production control.

## Stack
- Frontend: React, Vite, Three.js, React Three Fiber, Drei
- Backend: Python, FastAPI
- Planned: PostgreSQL, OpenCV/PyTorch computer vision, event pipeline and production-grade authentication

## Repository layout
- `frontend/` — dashboard and interactive 3D scene
- `backend/` — REST API and simulation seed endpoints

## Run in GitHub Codespaces
From the repository root, run the one-command launcher:

```bash
bash scripts/start-dev.sh
```

It installs the backend/frontend dependencies, starts the API on port 8000 and starts Vite on port 5173. Codespaces port forwarding is configured automatically when its environment variables are available. Open forwarded port 5173.

For manual startup, open two terminals.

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

Forward port 5173 in Codespaces and open it in the browser. If the backend forwarded URL differs, create `frontend/.env.local` with `VITE_API_URL=https://YOUR-FORWARDED-8000-URL` and restart Vite.

## Initial milestone
- Responsive industrial operations dashboard
- Interactive Three.js conveyor and metal-part scene
- Simulated quality events and KPIs
- FastAPI health and overview endpoints

## Next milestones
1. Typed simulation data model and PostgreSQL persistence.
2. Inspection image ingestion and dataset/version tracking.
3. Baseline defect classifier/detector with evaluation metrics.
4. Connect inference results to quality events and the 3D twin.
5. Traceable automation rules, tests, deployment and operational documentation.
