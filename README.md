# ForgeSight

**AI-Powered Factory Quality & Production Intelligence Platform**

ForgeSight is an AI-assisted industrial quality and production monitoring prototype. The first vertical slice models an automotive metal-part inspection line with an interactive 3D factory view, production KPIs, inspection events and a Python API.

> Prototype boundary: the 3D line and production metrics are simulated. The upload endpoint currently validates image files but does not make predictions until a trained model is installed. This repository is not connected to physical factory equipment and must not be used for production control.

## Stack
- Frontend: React, Vite, Three.js, React Three Fiber, Drei
- Backend: Python, FastAPI
- Model training: PyTorch, Torchvision MobileNetV3-Small, scikit-learn
- Planned: PostgreSQL, model registry, inference monitoring and production-grade authentication

## Repository layout
- `frontend/` — dashboard, interactive 3D scene and inspection image workspace
- `backend/app/` — REST API, image validation and simulation endpoints
- `backend/training/` — reproducible baseline classifier training script
- `backend/tests/` — backend API and image-upload tests

## Run in GitHub Codespaces
From the repository root:

```bash
bash scripts/start-dev.sh
```

It installs the backend/frontend dependencies, starts the API on port 8000 and starts Vite on port 5173. Open forwarded port 5173.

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

If the backend forwarded URL differs, create `frontend/.env.local` with `VITE_API_URL=https://YOUR-FORWARDED-8000-URL` and restart Vite.

## Train the baseline defect classifier

The training pipeline uses transfer learning with MobileNetV3-Small. It expects a labelled dataset already split into train, validation and test sets:

```text
dataset/
  train/
    defect_class_a/
    defect_class_b/
  val/
    defect_class_a/
    defect_class_b/
  test/
    defect_class_a/
    defect_class_b/
```

Every split must contain the same class-folder names. Keep images from the same physical specimen or production batch in only one split to reduce data leakage.

Install the optional training stack (separate from the API requirements):

```bash
pip install -r backend/requirements-training.txt
python backend/training/train_classifier.py --data ./dataset --epochs 12 --batch-size 32
```

The script selects the checkpoint with the best validation macro-F1, then evaluates that checkpoint once on the held-out test split. It saves:
- `artifacts/forgesight_mobilenet_v3.pt` — model weights, class mapping and preprocessing metadata
- `artifacts/forgesight_mobilenet_v3.metrics.json` — measured test metrics and per-class report

The script uses ImageNet pretrained weights on first run, so an internet connection is needed to download them. Use a GPU when available; CPU training may be slow. Do not report metrics until the script has run on a documented dataset split. This baseline is image classification, not object localization or pixel-level segmentation.

## Current milestone
- Responsive industrial operations dashboard and interactive 3D conveyor scene
- Simulated production KPIs, line status and inspection events
- FastAPI health, overview and image-upload validation endpoints
- Image preview, upload feedback and SHA-256 integrity metadata
- Reproducible MobileNetV3 training pipeline with validation-based checkpoint selection and held-out test metrics

## Next milestones
1. Connect trained-model inference to the image inspection endpoint.
2. Persist inspection events, dataset versions and model versions.
3. Add model monitoring, confidence thresholds and human review.
4. Sync verified inspection outcomes with the 3D twin and traceable automation rules.
5. Validate against representative factory data before any real-world deployment.
