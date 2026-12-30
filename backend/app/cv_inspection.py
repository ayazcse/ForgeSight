"""Image validation and optional MobileNetV3 inference adapter.

The API never manufactures defect predictions. A checkpoint must be trained on a
documented, representative dataset and explicitly configured with
FORGESIGHT_MODEL_PATH before inference is enabled.
"""
from functools import lru_cache
from hashlib import sha256
from io import BytesIO
import os
from pathlib import Path

MAX_IMAGE_BYTES = 8 * 1024 * 1024
SUPPORTED_FORMATS = {
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
    "image/webp": (".webp",),
}
MAGIC_BYTES = {
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/webp": (b"RIFF",),
}


def inspect_image_upload(filename: str, content_type: str, contents: bytes) -> dict:
    """Validate the declared and actual image type and return integrity metadata."""
    if not contents:
        raise ValueError("The uploaded image is empty.")
    if len(contents) > MAX_IMAGE_BYTES:
        raise ValueError("Image exceeds the 8 MB upload limit.")
    if content_type not in SUPPORTED_FORMATS:
        raise ValueError("Unsupported image type. Upload a JPEG, PNG, or WebP image.")

    safe_name = filename.replace("\\", "/").rsplit("/", 1)[-1]
    if not safe_name.lower().endswith(SUPPORTED_FORMATS[content_type]):
        raise ValueError("File extension does not match the declared image type.")

    signatures = MAGIC_BYTES[content_type]
    if not any(contents.startswith(signature) for signature in signatures):
        raise ValueError("File content does not match the declared image type.")
    if content_type == "image/webp" and (len(contents) < 12 or contents[8:12] != b"WEBP"):
        raise ValueError("Invalid WebP image signature.")

    # A matching file header is not proof that the upload is a valid image.
    try:
        from PIL import Image, UnidentifiedImageError
        with Image.open(BytesIO(contents)) as source:
            expected_format = {
                "image/jpeg": "JPEG",
                "image/png": "PNG",
                "image/webp": "WEBP",
            }[content_type]
            if source.format != expected_format:
                raise ValueError("Decoded image format does not match the declared content type.")
            if source.width < 1 or source.height < 1 or source.width > 4096 or source.height > 4096:
                raise ValueError("Image dimensions must be between 1 and 4096 pixels.")
            source.verify()
        with Image.open(BytesIO(contents)) as decoded:
            decoded.load()
    except ImportError as exc:
        raise RuntimeError("Pillow is required to validate uploaded image contents.") from exc
    except ValueError:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ValueError("The uploaded file is not a valid, decodable image.") from exc

    return {
        "status": "accepted",
        "filename": safe_name,
        "content_type": content_type,
        "size_bytes": len(contents),
        "sha256": sha256(contents).hexdigest(),
        "inspection": {
            "status": "awaiting_model",
            "model_configured": False,
            "task_type": "image_classification",
            "detections": [],
            "prediction": None,
            "confidence": None,
            "decision": "NOT_EVALUATED",
            "requires_human_review": True,
            "message": "Image validated. No trained model is configured; no prediction was made.",
        },
    }


@lru_cache(maxsize=2)
def _load_classifier(model_path: str, modified_ns: int):
    """Load a trusted operator-provided checkpoint once per file version."""
    try:
        import torch
        from torch import nn
        from torchvision import models, transforms
    except ImportError as exc:
        raise RuntimeError(
            "A model checkpoint is configured, but PyTorch, Torchvision and Pillow "
            "are not installed. Install the optional training/runtime dependencies."
        ) from exc

    try:
        checkpoint = torch.load(model_path, map_location="cpu", weights_only=True)
    except Exception as exc:
        raise RuntimeError("The configured model checkpoint could not be loaded safely.") from exc
    if not isinstance(checkpoint, dict):
        raise RuntimeError("The configured model checkpoint has an invalid format.")
    class_names = checkpoint.get("class_names")
    state_dict = checkpoint.get("state_dict")
    if not isinstance(class_names, list) or len(class_names) < 2 or not isinstance(state_dict, dict):
        raise RuntimeError("The model checkpoint is missing class_names or state_dict.")

    model = models.mobilenet_v3_small(weights=None)
    model.classifier[-1] = nn.Linear(model.classifier[-1].in_features, len(class_names))
    model.load_state_dict(state_dict)
    model.eval()

    image_size = int(checkpoint.get("image_size", 224))
    normalization = checkpoint.get("normalization") or {}
    mean = normalization.get("mean", [0.485, 0.456, 0.406])
    std = normalization.get("std", [0.229, 0.224, 0.225])
    if image_size < 32 or len(mean) != 3 or len(std) != 3:
        raise RuntimeError("The model checkpoint has invalid preprocessing metadata.")

    preprocess = transforms.Compose([
        transforms.Resize((image_size, image_size)),
        transforms.ToTensor(),
        transforms.Normalize(mean=mean, std=std),
    ])
    return torch, model, class_names, preprocess, checkpoint.get("model_name", "mobilenet_v3_small")


def predict_image(contents: bytes) -> dict | None:
    """Run classification when an explicit, compatible model checkpoint is present.

    A classifier result is advisory only. Every result remains subject to human
    review; this adapter does not claim object localization or pixel segmentation.
    """
    configured_path = os.getenv("FORGESIGHT_MODEL_PATH", "").strip()
    if not configured_path:
        return None

    model_file = Path(configured_path).expanduser()
    if not model_file.is_file():
        raise RuntimeError("FORGESIGHT_MODEL_PATH is set, but the checkpoint file does not exist.")

    try:
        from PIL import Image, UnidentifiedImageError
    except ImportError as exc:
        raise RuntimeError("Pillow is required for model inference but is not installed.") from exc

    try:
        with Image.open(BytesIO(contents)) as source:
            if source.width > 4096 or source.height > 4096:
                raise ValueError("Image dimensions exceed the 4096-pixel inference limit.")
            image = source.convert("RGB")
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("The uploaded bytes are not a decodable image.") from exc

    torch, model, class_names, preprocess, model_name = _load_classifier(
        str(model_file.resolve()), model_file.stat().st_mtime_ns
    )
    tensor = preprocess(image).unsqueeze(0)
    with torch.inference_mode():
        probabilities = torch.softmax(model(tensor), dim=1)[0]
        confidence, class_index = probabilities.max(dim=0)

    label = class_names[int(class_index.item())]
    score = float(confidence.item())
    try:
        threshold = float(os.getenv("FORGESIGHT_MODEL_CONFIDENCE_THRESHOLD", "0.85"))
    except ValueError as exc:
        raise RuntimeError("FORGESIGHT_MODEL_CONFIDENCE_THRESHOLD must be numeric.") from exc
    threshold = min(0.99, max(0.50, threshold))
    normal_labels = {"good", "normal", "pass", "ok", "no_defect", "no defect"}
    is_normal = label.strip().lower() in normal_labels

    if score < threshold:
        decision = "REVIEW"
    elif is_normal:
        decision = "PASS_CANDIDATE"
    else:
        decision = "REJECT_CANDIDATE"

    return {
        "status": "prediction_available",
        "model_configured": True,
        "model_name": model_name,
        "task_type": "image_classification",
        "detections": [],
        "prediction": label,
        "confidence": round(score, 5),
        "confidence_threshold": threshold,
        "decision": decision,
        "requires_human_review": True,
        "message": (
            "Classifier output is advisory. Verify the part using an approved "
            "inspection procedure before accepting or rejecting it."
        ),
    }
