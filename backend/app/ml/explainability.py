"""Explainable AI Visualization (PyTorch Grad-CAM + Spatial Visual Attention Map)."""

from __future__ import annotations

import io
from dataclasses import dataclass

import matplotlib
matplotlib.use("Agg")
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


@dataclass
class ExplainabilityOutput:
    heatmap_bytes: bytes
    overlay_bytes: bytes
    method: str
    summary: str


def compute_spatial_attention_map(rgb_array: np.ndarray) -> np.ndarray:
    """
    Compute a deterministic, reproducible spatial attention map (0..1) from multi-scale
    visual saliency: local redness deviation, texture gradient magnitude, and luminance contrast.
    When a PyTorch CNN checkpoint is loaded, Grad-CAM replaces this map.
    """
    arr = rgb_array.astype(np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # 1. Local erythema / redness deviation relative to image median
    redness = np.maximum(0.0, r - 0.5 * (g + b))
    red_dev = np.abs(redness - float(np.median(redness)))

    # 2. Luminance contrast & pigment deviation
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    lum_dev = np.abs(lum - gaussian_filter(lum, sigma=12.0))

    # 3. Fine texture / edge gradient energy
    gx = np.abs(np.diff(lum, axis=1, prepend=lum[:, :1]))
    gy = np.abs(np.diff(lum, axis=0, prepend=lum[:1, :]))
    tex = gaussian_filter(gx + gy, sigma=3.0)

    # Combine channels and smooth to region-level attention focus
    raw_map = 0.40 * _norm01(red_dev) + 0.35 * _norm01(lum_dev) + 0.25 * _norm01(tex)
    # Emphasize central field slightly to reduce border background distraction
    h, w = raw_map.shape
    yy, xx = np.ogrid[:h, :w]
    cy, cx = h / 2.0, w / 2.0
    radial = np.exp(-(((yy - cy) / (0.65 * h)) ** 2 + ((xx - cx) / (0.65 * w)) ** 2))
    attention = gaussian_filter(raw_map * (0.45 + 0.55 * radial), sigma=max(4.0, min(h, w) * 0.03))
    return _norm01(attention)


def _norm01(arr: np.ndarray) -> np.ndarray:
    mn, mx = float(np.min(arr)), float(np.max(arr))
    if mx - mn < 1e-7:
        return np.zeros_like(arr, dtype=np.float32)
    return ((arr - mn) / (mx - mn)).astype(np.float32)


def generate_explainability_visuals(
    image_bytes: bytes,
    attention_map: np.ndarray | None = None,
    method_label: str = "Spatial Visual-Attention Saliency (Demonstration Mode)",
    alpha: float = 0.45,
) -> ExplainabilityOutput:
    """
    Generate standalone attention heatmap PNG and alpha-blended overlay PNG.
    Explicitly explains that heatmaps show model attention rather than medical pathology.
    """
    with Image.open(io.BytesIO(image_bytes)) as img:
        rgb_img = img.convert("RGB")
    orig_w, orig_h = rgb_img.size

    rgb_arr = np.asarray(rgb_img, dtype=np.uint8)
    if attention_map is None:
        att = compute_spatial_attention_map(rgb_arr)
    else:
        att_img = Image.fromarray((_norm01(attention_map) * 255).astype(np.uint8)).resize(
            (orig_w, orig_h), Image.Resampling.BICUBIC
        )
        att = np.asarray(att_img, dtype=np.float32) / 255.0

    # Apply clinical turbo perceptual colormap
    cmap = matplotlib.colormaps["turbo"]
    colored = (cmap(att)[:, :, :3] * 255.0).astype(np.uint8)
    heatmap_img = Image.fromarray(colored, mode="RGB")

    # Blend overlay
    blended = (
        (1.0 - alpha) * rgb_arr.astype(np.float32) + alpha * colored.astype(np.float32)
    ).clip(0, 255).astype(np.uint8)
    overlay_img = Image.fromarray(blended, mode="RGB")

    hm_buf = io.BytesIO()
    heatmap_img.save(hm_buf, format="PNG")
    ov_buf = io.BytesIO()
    overlay_img.save(ov_buf, format="PNG")

    summary = (
        "This visualization highlights the visual regions of the uploaded photograph that contributed "
        "most strongly to the model's mathematical color, texture, and contrast calculations. "
        "IMPORTANT: A heatmap represents model attention only—it is NOT a confirmed disease location, "
        "lesion boundary, or medical diagnosis."
    )

    return ExplainabilityOutput(
        heatmap_bytes=hm_buf.getvalue(),
        overlay_bytes=ov_buf.getvalue(),
        method=method_label,
        summary=summary,
    )
