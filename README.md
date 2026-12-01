# ImageTo3D AI

A responsive React, Tailwind CSS, and Three.js frontend for an AI-powered image-to-3D conversion workflow.

## Run locally

```sh
npm install
npm run dev
```

The frontend development server proxies `/api` to the local FastAPI backend at `http://127.0.0.1:8000`. Start the backend in a second terminal:

```sh
py -3.12 -m venv .venv
.venv\Scripts\activate
python -m pip install -r backend\requirements.txt
python -m pip install torch
python -m uvicorn backend.app.main:app --reload --port 8000
```

Install the PyTorch build that matches the NVIDIA driver and CUDA runtime on the training PC; use the official PyTorch installation selector rather than assuming a CUDA version. The current development PC has Intel integrated graphics, so it cannot use CUDA.

## Current AI implementation status

The backend is intentionally honest and fail-closed. `GET /api/health` reports hardware and missing model components; `POST /api/convert` returns HTTP 503 until our own trained model and inference pipeline exist. No third-party generator or placeholder model is used as conversion output.

The API routes `GET /api/status/{job_id}` and `GET /api/result/{job_id}` are reserved for the asynchronous conversion flow and currently return 404 because jobs are not created until inference is implemented.

## Dataset and training requirements

- Build a curated, license-tracked collection of 3D meshes, then render paired RGB images, masks, camera poses, depth maps, and surface normals from multiple views. Keep object-level train/validation/test splits to prevent views of the same mesh leaking across splits.
- A small, narrow-category dataset can validate the pipeline; broad, realistic reconstruction needs a large and diverse collection. Single-image back surfaces are inherently ambiguous, so dataset coverage and category limits must be explicit.
- From-scratch CUDA training needs a compatible NVIDIA GPU. Rough planning targets are 12–16 GB VRAM for constrained prototypes, 24 GB or more for useful geometry experiments, and additional VRAM or multiple GPUs for higher-resolution geometry and textures. These are estimates, not guarantees; architecture, resolution, and batch size matter.
- The current PC reports 15.7 GB system RAM and an Intel Core i5-14400 with Intel UHD 730 graphics. NVIDIA/CUDA is unavailable here. You reported access to another NVIDIA PC, but its GPU model and VRAM still need verification there before training.
- This workspace uses Python 3.14.2 and currently has no PyTorch, OpenCV, or Trimesh installation. Use an isolated Python environment and select a Python/PyTorch/CUDA combination supported by the target GPU before installing training dependencies.

## Production notes

- `npm run build` creates the static frontend bundle in `dist/`.
- The sample pricing cards are presentation only; no billing integration is included.
- The training pipeline and trained checkpoint have not been implemented. Never expose private datasets, API credentials, or model checkpoints in the frontend.
