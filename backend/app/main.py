import importlib.util
import os
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware


ROOT = Path(__file__).resolve().parents[2]
CHECKPOINT = Path(
    os.environ.get(
        "IMAGETO3D_CHECKPOINT",
        str(ROOT / "backend" / "checkpoints" / "latest.pt"),
    )
)
MAX_IMAGE_BYTES = 15 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}

app = FastAPI(
    title="ImageTo3D AI",
    description="Local API for the independently trained ImageTo3D model.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


def _hardware_status() -> dict[str, Any]:
    if importlib.util.find_spec("torch") is None:
        return {
            "pytorch": False,
            "cuda_available": False,
            "device": "unavailable",
            "gpu": None,
            "detail": "PyTorch is not installed in this Python environment.",
        }

    try:
        import torch
    except (ImportError, OSError) as exc:
        return {
            "pytorch": False,
            "cuda_available": False,
            "device": "unavailable",
            "gpu": None,
            "detail": f"PyTorch could not be loaded: {exc}",
        }

    if not torch.cuda.is_available():
        return {
            "pytorch": True,
            "cuda_available": False,
            "device": "cpu",
            "gpu": None,
            "detail": "CUDA is not available; training and inference would use CPU.",
        }

    return {
        "pytorch": True,
        "cuda_available": True,
        "device": "cuda",
        "gpu": torch.cuda.get_device_name(0),
        "gpu_memory_bytes": torch.cuda.get_device_properties(0).total_memory,
        "detail": "CUDA is available.",
    }


@app.get("/api/health")
def health() -> dict[str, Any]:
    hardware = _hardware_status()
    checkpoint_exists = CHECKPOINT.is_file()
    return {
        "status": "model_not_ready",
        "ready": False,
        "service": "ImageTo3D AI local backend",
        "inference_implemented": False,
        "checkpoint_exists": checkpoint_exists,
        "checkpoint_path": str(CHECKPOINT),
        "hardware": hardware,
        "unimplemented": [
            "image preprocessing network",
            "depth estimation network",
            "3D geometry reconstruction network",
            "texture generation network",
            "mesh refinement module",
            "trained model checkpoint",
        ],
        "message": (
            "No trained ImageTo3D model is available. Conversion is disabled; "
            "no sample or third-party model will be returned."
        ),
    }


@app.post("/api/convert", status_code=503)
async def convert(image: UploadFile = File(...)) -> None:
    if image.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Upload a JPG, PNG, or WEBP image.",
        )

    size = 0
    while chunk := await image.read(1024 * 1024):
        size += len(chunk)
        if size > MAX_IMAGE_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Image exceeds the 15 MB upload limit.",
            )

    raise HTTPException(
        status_code=503,
        detail=(
            "Image-to-3D inference is not implemented yet. A model trained "
            "from our own licensed image/mesh dataset is required before "
            "conversion can be enabled."
        ),
    )


@app.get("/api/status/{job_id}")
def conversion_status(job_id: str) -> None:
    raise HTTPException(
        status_code=404,
        detail=f"Conversion job '{job_id}' does not exist.",
    )


@app.get("/api/result/{job_id}")
def conversion_result(job_id: str) -> None:
    raise HTTPException(
        status_code=404,
        detail=f"Conversion result '{job_id}' does not exist.",
    )
