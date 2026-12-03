# ImageTo3D AI

A React, Tailwind CSS, and Three.js app with a local FastAPI image-to-3D backend. The first inference model is [TripoSR](https://github.com/VAST-AI-Research/TripoSR), released under the MIT license. It is a pretrained starting point, not a model trained by this project.

## Run the frontend

```powershell
npm install
npm run dev
```

Vite proxies `/api` to FastAPI at `http://127.0.0.1:8000`.

## Set up local inference

Use Python 3.11 for the legacy TripoSR dependency stack. Create an isolated environment outside OneDrive to avoid file locking, then install the API dependencies:

```powershell
$modelEnv = Join-Path $env:LOCALAPPDATA 'ImageTo3D\venv'
py -3.11 -m venv $modelEnv
& "$modelEnv\Scripts\python.exe" -m pip install -r backend\requirements.txt
```

For laptop inference, install the CPU-only PyTorch build:

```powershell
& "$modelEnv\Scripts\python.exe" -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
```

Get the MIT-licensed TripoSR source and its runtime dependencies:

```powershell
git clone --depth 1 https://github.com/VAST-AI-Research/TripoSR backend\vendor\TripoSR
& "$modelEnv\Scripts\python.exe" -m pip install -r backend\requirements-model.txt
```

Start the API in a second terminal:

```powershell
& "$env:LOCALAPPDATA\ImageTo3D\venv\Scripts\python.exe" -m uvicorn backend.app.main:app --reload --port 8000
```

The pretrained checkpoint downloads from Hugging Face the first time a conversion is requested; it is about 1.68 GB. Keep the downloaded model cache private and out of source control. The local backend defaults to CPU when no NVIDIA GPU is visible or the detected GPU has less than 6 GB VRAM. CPU generation can be slow. The backend lowers mesh resolution and renderer chunk size for this initial hardware-conscious setup. Input background removal uses rembg's lightweight `u2netp` model to avoid the high CPU memory use of rembg's default BRIA model. On Windows, the backend uses its included scikit-image marching-cubes fallback rather than compiling TripoSR's optional `torchmcubes` native extension. The Trimesh dependency is kept current within major version 4 to work with NumPy 2.

The RTX 3050 Laptop GPU has 4 GB VRAM, below TripoSR's documented default of about 6 GB. Reduced chunk sizes lower some memory use but do not guarantee that the model will fit in 4 GB. The backend therefore selects CPU locally by default. You can override this with `IMAGETO3D_DEVICE=cpu` or `IMAGETO3D_DEVICE=cuda`, but forcing CUDA can cause out-of-memory errors.

## Optional cloud GPU

The same FastAPI backend can run on a Linux cloud GPU instance. Install the API and TripoSR dependencies there, install a CUDA-enabled PyTorch build compatible with that host using the [official PyTorch selector](https://pytorch.org/get-started/locally/), clone the TripoSR repository, then set:

```text
IMAGETO3D_DEVICE=cuda
IMAGETO3D_API_KEY=<a-long-random-secret>
```

Start the backend on that host. In the local backend process, set:

```text
IMAGETO3D_CLOUD_URL=https://your-private-backend.example
IMAGETO3D_CLOUD_API_KEY=<the-same-secret>
```

The local API sends uploaded images to the configured cloud URL and copies the generated GLB back to the local app. If cloud inference is unavailable and the local TripoSR runtime is installed, conversion falls back to local inference and reports that in the UI. Do not expose the cloud backend publicly without TLS and a strong API key. Cloud use can incur charges and sends images to that service; configure it only if that is acceptable.

For configuration, see [.env.example](./.env.example). Environment variables must be set in the backend process; the example file is documentation and is not loaded automatically.

## Model and fine-tuning status

- TripoSR is the MIT-licensed pretrained baseline. Its official repository documents single-image mesh reconstruction and a default inference footprint of about 6 GB VRAM.
- This project currently integrates inference only. It does not fine-tune or train TripoSR, and generated meshes are not guaranteed to be production-ready game assets.
- A custom game-asset fine-tune requires a suitable training recipe, licensed image/mesh pairs, and substantially more VRAM than this laptop has. 4 GB is not a realistic target for broad 3D model training.
- Before using any training data, track the license and redistribution terms for each mesh and its rendered images.

## Development checks

```powershell
npm run build
python -m unittest discover -s backend\tests
```

New files under `backend/generated` and the local TripoSR checkout under `backend/vendor` are ignored by Git. The generated GLB files currently present are included in this repository.
