"""Safe image-upload validation and CV inference hand-off.

This module deliberately does not fabricate defect predictions. A trained model
must be registered before the API can return real detections.
"""
from hashlib import sha256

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
    """Validate declared and actual image format; return honest model readiness."""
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

    return {
        "status": "accepted",
        "filename": safe_name,
        "content_type": content_type,
        "size_bytes": len(contents),
        "sha256": sha256(contents).hexdigest(),
        "inspection": {
            "status": "awaiting_model",
            "model_configured": False,
            "detections": [],
            "message": "Image validated. A trained defect-detection model is not configured yet; no prediction was made.",
        },
    }
