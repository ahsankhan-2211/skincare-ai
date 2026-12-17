"""Skin Image Upload, Quality Assessment, AI Educational Analysis & Protected Media Streaming."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import push_notification, record_audit
from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.security import delete_encrypted_file, encrypt_and_store_bytes, read_decrypted_bytes
from app.db.base import get_db
from app.db.models import (
    AIAnalysisResult,
    AIModel,
    Appointment,
    ImageMetadata,
    SkinImageSubmission,
    User,
    UserConsentRecord,
)
from app.ml.analyzer import analyze_skin_image
from app.ml.quality_checker import assess_image_quality


router = APIRouter(prefix="/submissions", tags=["Skin Image Submissions & Analysis"])


def _serialize_submission(sub: SkinImageSubmission) -> dict:
    meta = sub.image_metadata
    latest_analysis = sub.analysis_results[-1] if sub.analysis_results else None
    return {
        "id": sub.id,
        "reference_code": sub.reference_code,
        "original_filename": sub.original_filename,
        "body_region": sub.body_region,
        "user_notes": sub.user_notes,
        "capture_source": sub.capture_source,
        "quality_status": sub.quality_status,
        "created_at": sub.created_at,
        "metadata": (
            {
                "width": meta.width,
                "height": meta.height,
                "mime_format": meta.mime_format,
                "file_size_bytes": meta.file_size_bytes,
                "blur_score": meta.blur_score,
                "brightness_score": meta.brightness_score,
                "contrast_score": meta.contrast_score,
                "framing_score": meta.framing_score,
                "quality_issues": meta.quality_issues,
                "recommendations": meta.recommendations,
            }
            if meta
            else None
        ),
        "analysis": (
            {
                "id": latest_analysis.id,
                "model_version": latest_analysis.model.version if latest_analysis.model else "unknown",
                "model_mode": latest_analysis.model.mode if latest_analysis.model else "demonstration",
                "supported_task": latest_analysis.supported_task,
                "primary_pattern": latest_analysis.primary_pattern,
                "confidence_score": latest_analysis.confidence_score,
                "pattern_scores": latest_analysis.pattern_scores,
                "visual_descriptors": latest_analysis.visual_descriptors,
                "uncertainty_score": latest_analysis.uncertainty_score,
                "is_uncertain": latest_analysis.is_uncertain,
                "is_out_of_distribution": latest_analysis.is_out_of_distribution,
                "is_demo_mode": latest_analysis.is_demo_mode,
                "explainability_method": latest_analysis.explainability_method,
                "explainability_summary": latest_analysis.explainability_summary,
                "educational_explanation": latest_analysis.educational_explanation,
                "model_limitations": latest_analysis.model_limitations,
                "next_steps": latest_analysis.next_steps,
                "disclaimer": latest_analysis.disclaimer,
                "analyzed_at": latest_analysis.created_at,
                "has_heatmap": bool(latest_analysis.heatmap_encrypted_path),
            }
            if latest_analysis
            else None
        ),
    }


def _authorize_submission_access(
    db: Session, sub: SkinImageSubmission, current_user: User
) -> bool:
    """Only the owning patient OR a dermatologist with explicit appointment consent may view images."""
    if sub.is_deleted:
        return False
    if sub.user_id == current_user.id:
        return True
    if current_user.role == "dermatologist" and current_user.dermatologist_profile:
        consented_appt = db.scalar(
            select(Appointment).where(
                Appointment.dermatologist_id == current_user.dermatologist_profile.id,
                Appointment.shared_submission_id == sub.id,
                Appointment.share_image_consent.is_(True),
            )
        )
        return consented_appt is not None
    return False


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_and_assess(
    request: Request,
    file: UploadFile = File(...),
    body_region: str = Form(default="unspecified"),
    user_notes: str = Form(default=""),
    capture_source: str = Form(default="desktop"),
    consent_granted: bool = Form(...),
    run_analysis_if_suitable: bool = Form(default=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not consent_granted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit consent is required before uploading or processing skin images.",
        )

    settings = get_settings()
    raw_bytes = await file.read()
    if len(raw_bytes) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Image exceeds maximum allowed size ({settings.MAX_UPLOAD_BYTES // (1024 * 1024)} MB).",
        )

    quality = assess_image_quality(raw_bytes, filename=file.filename or "")
    if not quality.is_valid_image or quality.normalized_rgb_bytes is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "message": "Unsupported or unreadable image format. Please upload a valid JPG, JPEG, or PNG.",
                "quality_status": quality.quality_status,
                "issues": quality.issues,
                "recommendations": quality.recommendations,
            },
        )

    ext = "png" if quality.mime_format == "PNG" else "jpg"
    enc_path, sha256_hex = encrypt_and_store_bytes(
        quality.normalized_rgb_bytes, subdir=f"users/{current_user.id}", ext=ext
    )

    ref_code = f"SKN-{uuid.uuid4().hex[:8].upper()}"
    submission = SkinImageSubmission(
        reference_code=ref_code,
        user_id=current_user.id,
        encrypted_image_path=enc_path,
        original_filename=(file.filename or f"upload.{ext}")[:240],
        body_region=body_region[:80],
        user_notes=user_notes[:2000] if user_notes else None,
        capture_source=capture_source[:32],
        quality_status=quality.quality_status,
    )
    db.add(submission)
    db.flush()

    db.add(
        ImageMetadata(
            submission_id=submission.id,
            width=quality.width,
            height=quality.height,
            mime_format=quality.mime_format,
            file_size_bytes=quality.file_size_bytes,
            sha256_checksum=sha256_hex,
            blur_score=quality.blur_score,
            brightness_score=quality.brightness_score,
            contrast_score=quality.contrast_score,
            framing_score=quality.framing_score,
            quality_issues=quality.issues,
            recommendations=quality.recommendations,
        )
    )

    db.add(
        UserConsentRecord(
            user_id=current_user.id,
            submission_id=submission.id,
            consent_type="ai_processing",
            granted=True,
            consent_text_version="v1.0",
            ip_address=request.client.host if request.client else None,
        )
    )

    # Gate AI inference on image quality: NEVER force AI result on unsuitable images
    if run_analysis_if_suitable and quality.quality_status in {"suitable", "borderline"}:
        active_model = db.scalar(
            select(AIModel).where(AIModel.is_active.is_(True)).order_by(AIModel.created_at.desc())
        )
        if not active_model:
            raise HTTPException(status_code=500, detail="No active AI model configured.")

        ai_out = analyze_skin_image(quality.normalized_rgb_bytes)
        hm_path, _ = encrypt_and_store_bytes(
            ai_out.heatmap_bytes, subdir=f"heatmaps/{current_user.id}", ext="png"
        )
        ov_path, _ = encrypt_and_store_bytes(
            ai_out.overlay_bytes, subdir=f"heatmaps/{current_user.id}", ext="png"
        )
        db.add(
            AIAnalysisResult(
                submission_id=submission.id,
                model_id=active_model.id,
                supported_task=ai_out.supported_task,
                primary_pattern=ai_out.primary_pattern,
                confidence_score=ai_out.confidence_score,
                pattern_scores=ai_out.pattern_scores,
                visual_descriptors=ai_out.visual_descriptors,
                uncertainty_score=ai_out.uncertainty_score,
                is_uncertain=ai_out.is_uncertain,
                is_out_of_distribution=ai_out.is_out_of_distribution,
                is_demo_mode=ai_out.is_demo_mode,
                heatmap_encrypted_path=hm_path,
                overlay_encrypted_path=ov_path,
                explainability_method=ai_out.explainability_method,
                explainability_summary=ai_out.explainability_summary,
                educational_explanation=ai_out.educational_explanation,
                model_limitations=ai_out.model_limitations,
                next_steps=ai_out.next_steps,
                disclaimer=ai_out.disclaimer,
            )
        )
        push_notification(
            db,
            user_id=current_user.id,
            category="analysis",
            title=f"Educational Analysis Ready ({ref_code})",
            message="Your encrypted skin photo passed quality verification and educational visual analysis is ready.",
            link_path=f"/analysis/{submission.id}",
        )
    else:
        push_notification(
            db,
            user_id=current_user.id,
            category="quality",
            title=f"Photo Quality Review ({ref_code})",
            message="Image quality was unsuitable for AI analysis. Please review tips to retake a clearer photo or consult a dermatologist.",
            link_path=f"/quality/{submission.id}",
        )

    record_audit(
        db,
        action="IMAGE_UPLOADED",
        resource_type="skin_image_submission",
        resource_id=submission.id,
        actor_user_id=current_user.id,
        details={"quality_status": quality.quality_status, "reference_code": ref_code},
        request=request,
    )
    db.commit()
    db.refresh(submission)
    return _serialize_submission(submission)


@router.get("")
def list_my_submissions(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    rows = db.scalars(
        select(SkinImageSubmission)
        .where(
            SkinImageSubmission.user_id == current_user.id,
            SkinImageSubmission.is_deleted.is_(False),
        )
        .order_by(SkinImageSubmission.created_at.desc())
    ).all()
    return [_serialize_submission(s) for s in rows]


@router.get("/{submission_id}")
def get_submission(
    submission_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sub = db.get(SkinImageSubmission, submission_id)
    if not sub or not _authorize_submission_access(db, sub, current_user):
        raise HTTPException(status_code=404, detail="Submission not found or access denied.")

    if sub.user_id != current_user.id:
        record_audit(
            db,
            action="DERMATOLOGIST_VIEWED_SUBMISSION",
            resource_type="skin_image_submission",
            resource_id=sub.id,
            actor_user_id=current_user.id,
            request=request,
        )
        db.commit()
    return _serialize_submission(sub)


@router.get("/{submission_id}/media/{kind}")
def get_protected_media(
    submission_id: str,
    kind: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Stream decrypted original, heatmap, or overlay image ONLY after RBAC + consent verification."""
    if kind not in {"original", "heatmap", "overlay"}:
        raise HTTPException(status_code=400, detail="Media kind must be original, heatmap, or overlay.")

    sub = db.get(SkinImageSubmission, submission_id)
    if not sub or not _authorize_submission_access(db, sub, current_user):
        raise HTTPException(status_code=403, detail="Unauthorized media access.")

    if kind == "original":
        rel_path = sub.encrypted_image_path
        media_type = "image/png" if (sub.image_metadata and sub.image_metadata.mime_format == "PNG") else "image/jpeg"
    else:
        latest = sub.analysis_results[-1] if sub.analysis_results else None
        if not latest:
            raise HTTPException(status_code=404, detail="No analysis visualization exists for this submission.")
        rel_path = latest.heatmap_encrypted_path if kind == "heatmap" else latest.overlay_encrypted_path
        media_type = "image/png"

    if not rel_path:
        raise HTTPException(status_code=404, detail="Requested visualization not found.")

    raw = read_decrypted_bytes(rel_path)
    return Response(
        content=raw,
        media_type=media_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.delete("/{submission_id}")
def delete_submission(
    submission_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sub = db.get(SkinImageSubmission, submission_id)
    if not sub or sub.user_id != current_user.id or sub.is_deleted:
        raise HTTPException(status_code=404, detail="Submission not found.")

    delete_encrypted_file(sub.encrypted_image_path)
    for res in sub.analysis_results:
        delete_encrypted_file(res.heatmap_encrypted_path)
        delete_encrypted_file(res.overlay_encrypted_path)

    sub.is_deleted = True
    record_audit(
        db,
        action="SUBMISSION_DELETED",
        resource_type="skin_image_submission",
        resource_id=sub.id,
        actor_user_id=current_user.id,
        details={"reference_code": sub.reference_code},
        request=request,
    )
    db.commit()
    return {"status": "deleted", "id": submission_id}
