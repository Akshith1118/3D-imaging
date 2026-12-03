import hmac
import importlib.util
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile
import uuid
from io import BytesIO
from math import ceil
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("imageto3d")

ROOT = Path(__file__).resolve().parents[2]
TRIPOSR_DIR = Path(
    os.getenv("TRIPOSR_DIR", str(ROOT / "backend" / "vendor" / "TripoSR"))
).resolve()
OUTPUT_DIR = Path(
    os.getenv("IMAGETO3D_OUTPUT_DIR", str(ROOT / "backend" / "generated"))
).resolve()
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_IMAGE_DIMENSION = 8192
MIN_GPU_MEMORY_MIB = 6144
MODEL_ID_PATTERN = re.compile(r"^[0-9a-f]{32}$")
REQUIRED_MODEL_MODULES = (
    "torch",
    "numpy",
    "omegaconf",
    "einops",
    "transformers",
    "trimesh",
    "rembg",
    "onnxruntime",
    "moderngl",
    "skimage",
    "xatlas",
    "imageio",
)

app = FastAPI(title="ImageTo3D local inference API", version="1.0.0")


def _cloud_url():
    return os.getenv("IMAGETO3D_CLOUD_URL", "").strip().rstrip("/")


def _cloud_headers():
    token = os.getenv("IMAGETO3D_CLOUD_API_KEY", "").strip()
    return {"Authorization": f"Bearer {token}"} if token else {}


def _authorized(authorization):
    expected = os.getenv("IMAGETO3D_API_KEY", "").strip()
    if expected and (
        not authorization
        or not hmac.compare_digest(authorization, f"Bearer {expected}")
    ):
        raise HTTPException(status_code=401, detail="Invalid or missing API key.")


def _module_is_available(module_name):
    try:
        return importlib.util.find_spec(module_name) is not None
    except (ImportError, ValueError):
        return False


def _local_model_ready():
    return (TRIPOSR_DIR / "run.py").is_file() and all(
        _module_is_available(module) for module in REQUIRED_MODEL_MODULES
    )


def _gpu_memory_mib():
    executable = shutil.which("nvidia-smi")
    if not executable:
        return None
    try:
        result = subprocess.run(
            [
                executable,
                "--id=0",
                "--query-gpu=memory.total",
                "--format=csv,noheader,nounits",
            ],
            check=True,
            capture_output=True,
            text=True,
            timeout=5,
        )
    except (OSError, subprocess.SubprocessError):
        logger.info("Could not query NVIDIA GPU memory; using CPU inference.")
        return None
    try:
        memory_lines = [line.strip() for line in result.stdout.splitlines() if line.strip()]
        return int(memory_lines[0]) if memory_lines else None
    except ValueError:
        logger.warning("nvidia-smi returned an unrecognized memory value.")
        return None


def _select_device():
    requested = os.getenv("IMAGETO3D_DEVICE", "auto").strip().lower()
    if requested == "cpu":
        return "cpu"
    if requested in ("cuda", "cuda:0"):
        return "cuda:0"
    if requested != "auto":
        raise RuntimeError("IMAGETO3D_DEVICE must be auto, cpu, or cuda.")
    memory_mib = _gpu_memory_mib()
    return "cuda:0" if memory_mib and memory_mib >= MIN_GPU_MEMORY_MIB else "cpu"


def _validate_image(data):
    if not data:
        raise HTTPException(status_code=400, detail="Choose a non-empty image.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image must be 15 MB or smaller.")
    try:
        with Image.open(BytesIO(data)) as image:
            if image.format not in ("JPEG", "PNG", "WEBP"):
                raise HTTPException(
                    status_code=415, detail="Use a JPG, PNG, or WEBP image."
                )
            if image.width > MAX_IMAGE_DIMENSION or image.height > MAX_IMAGE_DIMENSION:
                raise HTTPException(
                    status_code=400,
                    detail="Image dimensions must be 8192 pixels or smaller.",
                )
            image.verify()
    except UnidentifiedImageError as error:
        raise HTTPException(status_code=415, detail="The uploaded file is not a valid image.") from error
    except Image.DecompressionBombError as error:
        raise HTTPException(status_code=400, detail="The image dimensions are too large.") from error


def _validate_model_path(model_url):
    parsed = urlsplit(model_url)
    if (
        parsed.scheme
        or parsed.netloc
        or parsed.query
        or parsed.fragment
        or not re.fullmatch(r"/api/result/[0-9a-f]{32}\.glb", parsed.path)
    ):
        raise ValueError("Cloud inference returned an invalid model URL.")
    return parsed.path


def _prepare_model_image(image_data, input_path):
    from rembg import new_session, remove

    with Image.open(BytesIO(image_data)) as image:
        image = image.convert("RGBA")
        alpha = image.getchannel("A")
        if alpha.getextrema()[0] == 255:
            session = new_session("u2netp")
            image = remove(image, session=session)

        bounds = image.getchannel("A").getbbox()
        if bounds is None:
            raise HTTPException(
                status_code=400, detail="The image has no visible foreground."
            )

        foreground = image.crop(bounds)
        side = max(foreground.size)
        square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        square.alpha_composite(
            foreground,
            ((side - foreground.width) // 2, (side - foreground.height) // 2),
        )

        padded_size = ceil(side / 0.85)
        padded = Image.new("RGBA", (padded_size, padded_size), (0, 0, 0, 0))
        padded.alpha_composite(
            square,
            ((padded_size - side) // 2, (padded_size - side) // 2),
        )
        background = Image.new("RGBA", padded.size, (127, 127, 127, 255))
        background.alpha_composite(padded)
        background.convert("RGB").save(input_path, format="PNG")


def _run_local_inference(image_data):
    run_script = TRIPOSR_DIR / "run.py"
    if not _local_model_ready():
        raise HTTPException(
            status_code=503,
            detail=(
                "The local TripoSR runtime is not installed. Follow the backend setup "
                "steps in README.md or configure a cloud inference URL."
            ),
        )

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="imageto3d-") as work_dir:
        work_path = Path(work_dir)
        input_path = work_path / "input.png"
        output_path = work_path / "output"
        (output_path / "0").mkdir(parents=True)
        _prepare_model_image(image_data, input_path)

        device = _select_device()
        command = [
            os.getenv("IMAGETO3D_MODEL_PYTHON", sys.executable),
            str(run_script),
            str(input_path),
            "--device",
            device,
            "--chunk-size",
            os.getenv("IMAGETO3D_CHUNK_SIZE", "8192"),
            "--mc-resolution",
            os.getenv("IMAGETO3D_MESH_RESOLUTION", "256"),
            "--model-save-format",
            "glb",
            "--output-dir",
            str(output_path),
            "--no-remove-bg",
        ]
        compatibility_path = str(ROOT / "backend" / "app" / "compat")
        environment = os.environ.copy()
        current_python_path = environment.get("PYTHONPATH", "")
        environment["PYTHONPATH"] = os.pathsep.join(
            part for part in (compatibility_path, current_python_path) if part
        )
        logger.info("Running TripoSR locally on %s.", device)
        try:
            result = subprocess.run(
                command,
                cwd=TRIPOSR_DIR,
                env=environment,
                check=True,
                capture_output=True,
                text=True,
                timeout=int(os.getenv("IMAGETO3D_INFERENCE_TIMEOUT", "1800")),
            )
        except subprocess.TimeoutExpired as error:
            raise HTTPException(
                status_code=504,
                detail="Local 3D generation timed out. Try a smaller image or use a cloud GPU.",
            ) from error
        except subprocess.CalledProcessError as error:
            details = (error.stderr or error.stdout or "TripoSR failed.").strip()
            logger.error("TripoSR failed: %s", details[-4000:])
            if "out of memory" in details.lower() and device != "cpu":
                raise HTTPException(
                    status_code=503,
                    detail="The GPU ran out of memory. Set IMAGETO3D_DEVICE=cpu or use a cloud GPU.",
                ) from error
            raise HTTPException(
                status_code=500,
                detail=f"TripoSR could not generate a model: {details[-1000:]}",
            ) from error

        source_model = output_path / "0" / "mesh.glb"
        if not source_model.is_file() or source_model.stat().st_size == 0:
            logger.error("TripoSR completed without producing a GLB model.")
            raise HTTPException(
                status_code=500, detail="TripoSR finished without producing a 3D model."
            )
        model_data = source_model.read_bytes()
        if not model_data.startswith(b"glTF"):
            logger.error("TripoSR produced a file without the GLB header.")
            raise HTTPException(
                status_code=500, detail="TripoSR produced an invalid GLB model."
            )
        return model_data


def _run_cloud_inference(image_data, filename, content_type):
    base_url = _cloud_url()
    headers = _cloud_headers()
    timeout = httpx.Timeout(1800, connect=15)
    try:
        with httpx.Client(timeout=timeout) as client:
            response = client.post(
                f"{base_url}/api/convert",
                files={"image": (filename, image_data, content_type)},
                headers=headers,
            )
            response.raise_for_status()
            body = response.json()
            if not isinstance(body, dict):
                raise ValueError("Cloud inference returned an invalid response.")
            model_path = _validate_model_path(body.get("modelUrl", ""))
            model_response = client.get(
                f"{base_url}{model_path}",
                headers=headers,
            )
            model_response.raise_for_status()
    except (httpx.HTTPError, ValueError, KeyError) as error:
        raise RuntimeError(f"Cloud inference failed: {error}") from error
    model_data = model_response.content
    if not model_data.startswith(b"glTF"):
        raise RuntimeError("Cloud inference returned an invalid GLB file.")
    return model_data


def _store_model(model_data):
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    model_id = uuid.uuid4().hex
    model_path = OUTPUT_DIR / f"{model_id}.glb"
    temporary_path = OUTPUT_DIR / f"{model_id}.tmp"
    temporary_path.write_bytes(model_data)
    temporary_path.replace(model_path)
    return f"/api/result/{model_id}.glb"


@app.get("/api/health")
def health():
    cloud_url = _cloud_url()
    local_ready = _local_model_ready()
    local_device = _select_device() if local_ready else None
    cloud_ready = False
    if cloud_url:
        try:
            response = httpx.get(f"{cloud_url}/api/health", timeout=3)
            cloud_ready = response.is_success and response.json().get("ready") is True
        except (httpx.HTTPError, ValueError):
            cloud_ready = False

    ready = cloud_ready or local_ready
    if cloud_ready and local_ready:
        message = f"Cloud GPU and local TripoSR inference are ready; local device is {local_device}."
    elif cloud_ready:
        message = "Cloud GPU inference is ready; local TripoSR is not installed."
    elif local_ready:
        message = f"Local TripoSR is ready on {local_device}."
    elif cloud_url:
        message = "Cloud inference is unavailable and local TripoSR is not installed."
    else:
        message = (
            "TripoSR is not installed yet. Follow the backend setup instructions "
            "in README.md."
        )
    return {
        "ready": ready,
        "inference_implemented": True,
        "backend": "cloud" if cloud_ready else "local",
        "device": local_device,
        "message": message,
    }


@app.post("/api/convert")
def convert(image: UploadFile = File(...), authorization: str = Header(default="")):
    _authorized(authorization)
    if image.content_type not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(status_code=415, detail="Use a JPG, PNG, or WEBP image.")
    image_data = image.file.read(MAX_UPLOAD_BYTES + 1)
    _validate_image(image_data)

    warning = None
    model_data = None
    if _cloud_url():
        try:
            model_data = _run_cloud_inference(
                image_data,
                image.filename or "image.png",
                image.content_type,
            )
        except RuntimeError as error:
            logger.warning("%s; trying local inference.", error)
            if not _local_model_ready():
                raise HTTPException(
                    status_code=503,
                    detail=(
                        f"{error}. Local fallback is unavailable because TripoSR is "
                        "not installed."
                    ),
                ) from error
            warning = "Cloud generation was unavailable; using local inference instead."

    if model_data is None:
        model_data = _run_local_inference(image_data)

    result = {
        "modelUrl": _store_model(model_data),
        "name": Path(image.filename or "model").stem,
    }
    if warning:
        result["warning"] = warning
    return result


@app.get("/api/result/{model_id}.glb")
def get_result(model_id: str, authorization: str = Header(default="")):
    _authorized(authorization)
    if not MODEL_ID_PATTERN.fullmatch(model_id):
        raise HTTPException(status_code=404, detail="Model not found.")
    model_path = OUTPUT_DIR / f"{model_id}.glb"
    if not model_path.is_file():
        raise HTTPException(status_code=404, detail="Model not found.")
    return FileResponse(model_path, media_type="model/gltf-binary", filename="model.glb")
