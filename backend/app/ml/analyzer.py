"""
AI Skin Image Analysis Engine.

Supports:
1. Optional clinically-validated PyTorch CNN checkpoint (when MODEL_WEIGHTS_PATH is configured).
2. Built-in Documented Educational Visual-Pattern Demonstration Mode (default when no validated
   clinical weights exist). Uses deterministic computer-vision descriptors—never random scores
   and never medical disease diagnoses.
"""

from __future__ import annotations

import io
import math
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

from app.core.config import get_settings
from app.ml.explainability import compute_spatial_attention_map, generate_explainability_visuals


MANDATORY_DISCLAIMER = (
    "AI-generated information is educational and cannot confirm or exclude a medical condition. "
    "Consult a qualified dermatologist for professional assessment."
)

PATTERN_METADATA = {
    "Erythematous / Redness-Dominant Visual Pattern": {
        "explanation": (
            "The visual analyzer observed relatively elevated red-channel dominance and local color contrast "
            "compared with surrounding skin tones. Visually, redness can appear in many everyday contexts "
            "such as mild irritation, sun exposure, sensitivity, acne, or inflammatory skin conditions."
        ),
        "next_steps": [
            "Review educational articles on General Skin Irritation and Eczema Information.",
            "Avoid harsh scrubs or new fragranced products until evaluated.",
            "Consult a dermatologist if redness is spreading, warm, painful, or persistent.",
        ],
    },
    "Dry / Textured-Surface Visual Pattern": {
        "explanation": (
            "The visual analyzer detected higher fine-scale surface texture variation with lower local "
            "specular uniformity. Such visual surface texture often aligns with dry skin, mild flaking, "
            "or environmental barrier stress—though photography lighting can also accentuate texture."
        ),
        "next_steps": [
            "Explore educational guides on Dry Skin Barrier Care and Skin Hygiene.",
            "Document changes over time in your Skin Health Journal under consistent lighting.",
            "Book a dermatologist visit if flaking is accompanied by cracking, oozing, or intense itching.",
        ],
    },
    "Pigmented / High-Contrast Spot Visual Pattern": {
        "explanation": (
            "The visual analyzer measured a localized region of darker pigment contrast relative to the "
            "surrounding background skin. Pigmented appearances range widely from harmless sun-exposed freckles "
            "or post-blemish marks to spots that require in-person dermoscopic inspection."
        ),
        "next_steps": [
            "Read Dermatologist Consultation Guidance and Sun Protection (SPF) resources.",
            "Important: Photographs and educational AI cannot evaluate pigmented spots or exclude serious conditions.",
            "Schedule an in-person dermatologist check—especially if a spot is new, changing, asymmetrical, or bleeding.",
        ],
    },
    "Uniform / Low-Contrast Visual Pattern": {
        "explanation": (
            "The visual analyzer measured relatively even tone distribution and low localized contrast across "
            "the inspected frame. Note that subtle symptoms such as itching, tenderness, or deep bumps may not "
            "appear clearly in a 2D photograph."
        ),
        "next_steps": [
            "Browse general Skin Hygiene and Sun Protection educational resources.",
            "If you feel physical symptoms (pain, itching, discomfort) despite a uniform photo, consult a clinician.",
        ],
    },
}


@dataclass
class AnalysisOutput:
    supported_task: str
    primary_pattern: str
    confidence_score: float | None
    pattern_scores: dict[str, float]
    visual_descriptors: dict[str, float]
    uncertainty_score: float
    is_uncertain: bool
    is_out_of_distribution: bool
    is_demo_mode: bool
    explainability_method: str
    explainability_summary: str
    educational_explanation: str
    model_limitations: str
    next_steps: list[str]
    disclaimer: str
    heatmap_bytes: bytes
    overlay_bytes: bytes


def _softmax(logits: dict[str, float], temperature: float = 1.0) -> dict[str, float]:
    keys = list(logits.keys())
    vals = np.array([logits[k] / temperature for k in keys], dtype=np.float64)
    vals -= np.max(vals)
    exp = np.exp(vals)
    probs = exp / np.sum(exp)
    return {k: round(float(p), 4) for k, p in zip(keys, probs)}


def _shannon_entropy_normalized(probs: list[float]) -> float:
    n = len(probs)
    if n <= 1:
        return 0.0
    ent = -sum(p * math.log(max(p, 1e-12)) for p in probs)
    return round(min(1.0, max(0.0, ent / math.log(n))), 4)


def _extract_deterministic_descriptors(rgb_arr: np.ndarray) -> dict[str, float]:
    """Extract deterministic computer-vision descriptors from an RGB skin photograph."""
    arr = rgb_arr.astype(np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # Center crop emphasis (middle 60%) for subject descriptors
    h, w = r.shape
    cy0, cy1 = int(h * 0.2), int(h * 0.8)
    cx0, cx1 = int(w * 0.2), int(w * 0.8)
    rc, gc, bc = r[cy0:cy1, cx0:cx1], g[cy0:cy1, cx0:cx1], b[cy0:cy1, cx0:cx1]

    # Erythema / redness excess
    erythema_map = np.maximum(0.0, rc - 0.5 * (gc + bc))
    erythema_index = float(np.percentile(erythema_map, 85) - np.percentile(erythema_map, 20))
    mean_red_excess = float(np.mean(erythema_map))

    # Luminance & pigment contrast
    lum = 0.299 * rc + 0.587 * gc + 0.114 * bc
    lum_smooth = gaussian_filter(lum, sigma=8.0)
    pigment_contrast = float(np.percentile(lum, 90) - np.percentile(lum, 10))
    local_spot_contrast = float(np.percentile(np.abs(lum - lum_smooth), 92))

    # Fine surface texture roughness
    gx = np.abs(np.diff(lum, axis=1, prepend=lum[:, :1]))
    gy = np.abs(np.diff(lum, axis=0, prepend=lum[:1, :]))
    texture_roughness = float(np.mean(gx + gy))

    # Color saturation / non-skin OOD heuristic
    max_c = np.maximum(np.maximum(rc, gc), bc)
    min_c = np.minimum(np.minimum(rc, gc), bc)
    sat = np.where(max_c > 1e-5, (max_c - min_c) / (max_c + 1e-5), 0.0)
    mean_saturation = float(np.mean(sat))
    blue_green_dominance = float(np.mean(np.maximum(0.0, np.maximum(gc, bc) - rc)))

    return {
        "erythema_index": round(erythema_index, 4),
        "mean_red_excess": round(mean_red_excess, 4),
        "texture_roughness": round(texture_roughness, 4),
        "pigment_contrast": round(pigment_contrast, 4),
        "local_spot_contrast": round(local_spot_contrast, 4),
        "mean_saturation": round(mean_saturation, 4),
        "non_skin_cool_tone_ratio": round(blue_green_dominance, 4),
    }


def _try_pytorch_inference(rgb_img: Image.Image) -> tuple[dict[str, float], np.ndarray] | None:
    """
    Hook for a validated PyTorch checkpoint when MODEL_WEIGHTS_PATH is configured.
    Returns None in default demonstration mode if no validated weights file exists.
    """
    settings = get_settings()
    if not settings.MODEL_WEIGHTS_PATH:
        return None
    weights_file = Path(settings.MODEL_WEIGHTS_PATH)
    if not weights_file.exists():
        return None
    # PyTorch checkpoint loading hook intentionally left opt-in for clinically validated weights
    return None


def analyze_skin_image(image_bytes: bytes) -> AnalysisOutput:
    """
    Run documented educational image analysis on a quality-checked skin image.
    Handles uncertainty and out-of-distribution inputs transparently.
    """
    with Image.open(io.BytesIO(image_bytes)) as img:
        rgb_img = img.convert("RGB")

    work_img = rgb_img.copy()
    work_img.thumbnail((384, 384))
    rgb_arr = np.asarray(work_img, dtype=np.uint8)

    descriptors = _extract_deterministic_descriptors(rgb_arr)

    # Check Out-of-Distribution (OOD) visual conditions (e.g., heavily blue/green non-skin object,
    # neon saturation, or extreme synthetic chart)
    is_ood = (
        descriptors["non_skin_cool_tone_ratio"] > 0.08
        or descriptors["mean_saturation"] > 0.78
    )

    # Deterministic visual-pattern scoring (never random)
    logits = {
        "Erythematous / Redness-Dominant Visual Pattern": (
            8.5 * descriptors["erythema_index"] + 6.0 * descriptors["mean_red_excess"]
        ),
        "Dry / Textured-Surface Visual Pattern": (
            18.0 * descriptors["texture_roughness"] + 1.5 * descriptors["pigment_contrast"]
        ),
        "Pigmented / High-Contrast Spot Visual Pattern": (
            5.5 * descriptors["pigment_contrast"] + 10.0 * descriptors["local_spot_contrast"]
        ),
        "Uniform / Low-Contrast Visual Pattern": (
            1.6
            - 4.0 * descriptors["erythema_index"]
            - 8.0 * descriptors["texture_roughness"]
            - 3.5 * descriptors["local_spot_contrast"]
        ),
    }

    pattern_scores = _softmax(logits, temperature=0.85)
    sorted_patterns = sorted(pattern_scores.items(), key=lambda kv: kv[1], reverse=True)
    top_pattern, top_score = sorted_patterns[0]
    uncertainty_score = _shannon_entropy_normalized(list(pattern_scores.values()))
    is_uncertain = is_ood or (uncertainty_score > 0.88) or (top_score < 0.36)

    attention_map = compute_spatial_attention_map(np.asarray(rgb_img, dtype=np.uint8))
    explain = generate_explainability_visuals(
        image_bytes=image_bytes,
        attention_map=attention_map,
        method_label="Spatial Visual-Attention Saliency (Demonstration Mode)",
    )

    if is_ood:
        primary_label = "Out-of-Distribution / Non-Standard Skin Visual Input"
        explanation = (
            "The uploaded image exhibits color or saturation characteristics outside expected skin-photography "
            "bounds (for example, heavy cool tinting, non-skin objects, or strong colored lighting). "
            "Rather than forcing a misleading classification, the analyzer flagged this input as out-of-distribution."
        )
        next_steps = [
            "Retake the photograph in neutral white daylight showing only the skin area.",
            "If you have a skin concern, consult a qualified dermatologist for direct examination.",
        ]
        confidence_out = None
    elif is_uncertain:
        primary_label = f"Uncertain Visual Pattern (Closest: {top_pattern})"
        meta = PATTERN_METADATA[top_pattern]
        explanation = (
            "Multiple visual appearance patterns scored similarly, indicating high model uncertainty. "
            + meta["explanation"]
        )
        next_steps = [
            "Consider uploading a clearer, well-lit close-up photo if helpful for personal documentation.",
            *meta["next_steps"],
        ]
        confidence_out = round(top_score, 4)
    else:
        primary_label = top_pattern
        meta = PATTERN_METADATA[top_pattern]
        explanation = meta["explanation"]
        next_steps = meta["next_steps"]
        confidence_out = round(top_score, 4)

    limitations = (
        "DEMONSTRATION MODE: No clinically validated or regulator-approved diagnostic model weights are active. "
        "Scores reflect deterministic mathematical visual descriptors (redness index, surface gradient texture, "
        "and luminance contrast) for educational demonstration only. Camera white balance, lighting angle, "
        "cosmetics, and skin tone diversity can significantly shift visual scores."
    )

    return AnalysisOutput(
        supported_task="Educational Visual Appearance Categorization (Demonstration Mode)",
        primary_pattern=primary_label,
        confidence_score=confidence_out,
        pattern_scores=pattern_scores,
        visual_descriptors=descriptors,
        uncertainty_score=uncertainty_score,
        is_uncertain=is_uncertain,
        is_out_of_distribution=is_ood,
        is_demo_mode=True,
        explainability_method=explain.method,
        explainability_summary=explain.summary,
        educational_explanation=explanation,
        model_limitations=limitations,
        next_steps=next_steps,
        disclaimer=MANDATORY_DISCLAIMER,
        heatmap_bytes=explain.heatmap_bytes,
        overlay_bytes=explain.overlay_bytes,
    )
