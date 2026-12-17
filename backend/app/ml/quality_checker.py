"""Computer Vision Image Quality Assessment for skin photographs."""

from __future__ import annotations

import io
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from scipy.ndimage import convolve


SUPPORTED_FORMATS = {"JPEG", "PNG"}
MIN_WIDTH = 224
MIN_HEIGHT = 224
RECOMMENDED_DIM = 400


@dataclass
class QualityAssessmentResult:
    is_valid_image: bool
    quality_status: str  # suitable | borderline | unsuitable
    mime_format: str
    width: int
    height: int
    file_size_bytes: int
    blur_score: float
    brightness_score: float
    contrast_score: float
    framing_score: float
    issues: list[str]
    recommendations: list[str]
    normalized_rgb_bytes: bytes | None = None


def _laplacian_variance(gray: np.ndarray) -> float:
    """Compute discrete 2D Laplacian variance as a sharp-focus / blur metric."""
    kernel = np.array([[0.0, 1.0, 0.0], [1.0, -4.0, 1.0], [0.0, 1.0, 0.0]], dtype=np.float32)
    lap = convolve(gray.astype(np.float32), kernel, mode="reflect")
    return float(np.var(lap))


def _framing_center_ratio(gray: np.ndarray) -> float:
    """Estimate whether the main subject detail lies in the central region vs borders."""
    h, w = gray.shape
    cy0, cy1 = int(h * 0.2), int(h * 0.8)
    cx0, cx1 = int(w * 0.2), int(w * 0.8)
    gx = np.abs(np.diff(gray.astype(np.float32), axis=1, prepend=gray[:, :1]))
    gy = np.abs(np.diff(gray.astype(np.float32), axis=0, prepend=gray[:1, :]))
    grad = gx + gy
    total_energy = float(np.mean(grad)) + 1e-6
    center_energy = float(np.mean(grad[cy0:cy1, cx0:cx1]))
    ratio = center_energy / total_energy
    # Normalize around 0..100 where >= 45 indicates subject detail is reasonably centered
    return round(min(100.0, max(0.0, ratio * 65.0)), 2)


def assess_image_quality(raw_bytes: bytes, filename: str = "") -> QualityAssessmentResult:
    """
    Validate file format and evaluate blur, lighting, resolution, contrast, and framing.
    Unsuitable images are flagged so the platform refuses forced/unreliable AI analysis.
    """
    file_size = len(raw_bytes)
    if file_size == 0:
        return QualityAssessmentResult(
            is_valid_image=False,
            quality_status="unsuitable",
            mime_format="UNKNOWN",
            width=0,
            height=0,
            file_size_bytes=0,
            blur_score=0.0,
            brightness_score=0.0,
            contrast_score=0.0,
            framing_score=0.0,
            issues=["Uploaded file is empty."],
            recommendations=["Please select a valid JPG, JPEG, or PNG photograph."],
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            if fmt not in SUPPORTED_FORMATS:
                return QualityAssessmentResult(
                    is_valid_image=False,
                    quality_status="unsuitable",
                    mime_format=fmt or "UNSUPPORTED",
                    width=img.width,
                    height=img.height,
                    file_size_bytes=file_size,
                    blur_score=0.0,
                    brightness_score=0.0,
                    contrast_score=0.0,
                    framing_score=0.0,
                    issues=[
                        f"Unsupported image format '{fmt or filename}'. Only JPG, JPEG, and PNG are supported."
                    ],
                    recommendations=["Convert or capture the photo in JPG/JPEG or PNG format."],
                )

            img_oriented = ImageOps.exif_transpose(img).convert("RGB")
            width, height = img_oriented.size
            # Re-encode clean stripped RGB JPEG/PNG (removes EXIF GPS/device privacy metadata)
            clean_buf = io.BytesIO()
            save_fmt = "PNG" if fmt == "PNG" else "JPEG"
            img_oriented.save(clean_buf, format=save_fmt, quality=92)
            clean_bytes = clean_buf.getvalue()

    except (UnidentifiedImageError, OSError):
        return QualityAssessmentResult(
            is_valid_image=False,
            quality_status="unsuitable",
            mime_format="INVALID",
            width=0,
            height=0,
            file_size_bytes=file_size,
            blur_score=0.0,
            brightness_score=0.0,
            contrast_score=0.0,
            framing_score=0.0,
            issues=["The file could not be decoded as a valid JPG or PNG image."],
            recommendations=["Upload an uncorrupted JPG, JPEG, or PNG photograph."],
        )

    # Resize working copy for consistent CV metric scaling (preserving aspect ratio)
    work_img = img_oriented.copy()
    work_img.thumbnail((512, 512))
    rgb = np.asarray(work_img, dtype=np.float32)
    gray = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]

    blur_var = _laplacian_variance(gray)
    brightness_mean = float(np.mean(gray))
    contrast_std = float(np.std(gray))
    dark_ratio = float(np.mean(gray < 28.0))
    bright_ratio = float(np.mean(gray > 235.0))
    framing_score = _framing_center_ratio(gray)

    issues: list[str] = []
    recommendations: list[str] = []
    severe_fail = False

    # 1. Resolution check
    if width < MIN_WIDTH or height < MIN_HEIGHT:
        severe_fail = True
        issues.append(
            f"Low resolution ({width}x{height}px). Minimum required is {MIN_WIDTH}x{MIN_HEIGHT}px."
        )
        recommendations.append(
            f"Capture or upload a sharper image at least {RECOMMENDED_DIM}x{RECOMMENDED_DIM}px."
        )
    elif width < RECOMMENDED_DIM or height < RECOMMENDED_DIM:
        issues.append(
            f"Moderate resolution ({width}x{height}px); {RECOMMENDED_DIM}x{RECOMMENDED_DIM}px+ is recommended."
        )

    # 2. Blur check
    if blur_var < 18.0:
        severe_fail = True
        issues.append(f"Image appears noticeably blurry (sharpness score {blur_var:.1f} < 18.0).")
        recommendations.append("Hold the camera steady, tap to focus on the skin area, and avoid motion blur.")
    elif blur_var < 40.0:
        issues.append(f"Mild softness detected (sharpness score {blur_var:.1f}).")
        recommendations.append("For clearer detail, retake with steady focus in good light.")

    # 3. Lighting & Exposure check
    if brightness_mean < 45.0 or dark_ratio > 0.55:
        severe_fail = True
        issues.append("Poor lighting: image is too dark or underexposed.")
        recommendations.append("Move to bright, indirect natural lighting without harsh shadows.")
    elif brightness_mean > 225.0 or bright_ratio > 0.55:
        severe_fail = True
        issues.append("Overexposed lighting: glare or flash washes out skin detail.")
        recommendations.append("Turn off direct camera flash and use soft, even daylight.")
    elif brightness_mean < 65.0 or brightness_mean > 205.0:
        issues.append("Suboptimal lighting balance detected.")
        recommendations.append("Soft, indirect daylight improves image clarity.")

    # 4. Contrast check (blank/solid/occluded frames)
    if contrast_std < 8.0:
        severe_fail = True
        issues.append("Very low visual contrast; skin surface detail is not distinguishable.")
        recommendations.append("Ensure the camera is not covered and the skin region is clearly visible.")

    # 5. Framing check
    if framing_score < 28.0:
        issues.append("Subject framing appears off-center or lacks focused central detail.")
        recommendations.append("Center the skin area of interest within the middle 60% of the frame.")

    if severe_fail:
        status = "unsuitable"
        recommendations.append(
            "If you are concerned about a skin change and cannot capture a clear photo, consult a qualified dermatologist directly."
        )
    elif issues:
        status = "borderline"
    else:
        status = "suitable"
        recommendations.append("Image quality meets requirements for educational visual-pattern analysis.")

    return QualityAssessmentResult(
        is_valid_image=True,
        quality_status=status,
        mime_format=save_fmt,
        width=width,
        height=height,
        file_size_bytes=file_size,
        blur_score=round(blur_var, 2),
        brightness_score=round(brightness_mean, 2),
        contrast_score=round(contrast_std, 2),
        framing_score=framing_score,
        issues=issues,
        recommendations=recommendations,
        normalized_rgb_bytes=clean_bytes,
    )
