import numpy as np
import torch
from skimage.measure import marching_cubes as skimage_marching_cubes


def marching_cubes(volume, level=0.0):
    source = volume.detach().to(device="cpu", dtype=torch.float32).numpy()
    vertices, faces, _, _ = skimage_marching_cubes(source, level=float(level))
    vertices = np.ascontiguousarray(vertices[:, ::-1])
    faces = np.ascontiguousarray(faces, dtype=np.int64)
    return torch.from_numpy(vertices), torch.from_numpy(faces)
