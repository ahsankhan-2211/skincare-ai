"""Administrator Portal endpoints (strictly role='admin' via RBAC)."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.audit import record_audit
from app.core.deps import require_roles
from app.db.base import get_db
from app.db.models import (
    AIAnalysisResult,
    AIModel,
    Appointment,
    AuditLog,
    Dermatologist,
    EducationalArticle,
    SkinImageSubmission,
    User,
)
from app.schemas.schemas import (
    AIModelCreateRequest,
    ArticleCreateRequest,
    UserStatusUpdateRequest,
)


router = APIRouter(
    prefix="/admin",
    tags=["Admin Console"],
    dependencies=[Depends(require_roles("admin"))],
)


@router.get("/analytics")
def get_system_analytics(db: Session = Depends(get_db)):
    total_users = db.scalar(select(func.count(User.id))) or 0
    patients_count = db.scalar(select(func.count(User.id)).where(User.role == "patient")) or 0
    derms_count = db.scalar(select(func.count(Dermatologist.id))) or 0
    total_submissions = (
        db.scalar(select(func.count(SkinImageSubmission.id)).where(SkinImageSubmission.is_deleted.is_(False)))
        or 0
    )
    total_analyses = db.scalar(select(func.count(AIAnalysisResult.id))) or 0
    total_appointments = db.scalar(select(func.count(Appointment.id))) or 0
    total_articles = db.scalar(select(func.count(EducationalArticle.id))) or 0

    quality_dist = [
        {
            "name": status_label,
            "value": db.scalar(
                select(func.count(SkinImageSubmission.id)).where(
                    SkinImageSubmission.quality_status == status_label,
                    SkinImageSubmission.is_deleted.is_(False),
                )
            )
            or 0,
        }
        for status_label in ("suitable", "borderline", "unsuitable")
    ]

    return {
        "totals": {
            "users": int(total_users),
            "patients": int(patients_count),
            "dermatologists": int(derms_count),
            "active_submissions": int(total_submissions),
            "ai_analyses": int(total_analyses),
            "appointments": int(total_appointments),
            "educational_articles": int(total_articles),
        },
        "quality_distribution": quality_dist,
    }


@router.get("/users")
def list_users(db: Session = Depends(get_db)):
    users = db.scalars(select(User).order_by(User.created_at.desc())).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "role": u.role,
            "is_active": u.is_active,
            "full_name": u.profile.full_name if u.profile else u.email,
            "city": u.profile.city if u.profile else None,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.put("/users/{user_id}/status")
def update_user_status(
    user_id: str,
    payload: UserStatusUpdateRequest,
    request: Request,
    admin_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.id == admin_user.id:
        raise HTTPException(status_code=400, detail="Admin cannot deactivate own account.")
    user.is_active = payload.is_active
    record_audit(
        db,
        action="ADMIN_USER_STATUS_CHANGED",
        resource_type="user",
        resource_id=user_id,
        actor_user_id=admin_user.id,
        details={"is_active": payload.is_active},
        request=request,
    )
    db.commit()
    return {"id": user.id, "is_active": user.is_active}


@router.get("/dermatologists")
def list_all_dermatologists(db: Session = Depends(get_db)):
    rows = db.scalars(select(Dermatologist).order_by(Dermatologist.created_at.desc())).all()
    return [
        {
            "id": d.id,
            "full_name": d.full_name,
            "license_number": d.license_number,
            "qualifications": d.qualifications,
            "city": d.city,
            "clinic_name": d.clinic_name,
            "is_verified": d.is_verified,
        }
        for d in rows
    ]


@router.put("/dermatologists/{derm_id}/verify")
def toggle_verify_dermatologist(
    derm_id: str,
    verified: bool,
    request: Request,
    admin_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    derm = db.get(Dermatologist, derm_id)
    if not derm:
        raise HTTPException(status_code=404, detail="Dermatologist not found.")
    derm.is_verified = verified
    record_audit(
        db,
        action="ADMIN_DERMATOLOGIST_VERIFICATION",
        resource_type="dermatologist",
        resource_id=derm_id,
        actor_user_id=admin_user.id,
        details={"is_verified": verified},
        request=request,
    )
    db.commit()
    return {"id": derm.id, "is_verified": derm.is_verified}


@router.get("/articles")
def list_all_articles(db: Session = Depends(get_db)):
    rows = db.scalars(select(EducationalArticle).order_by(EducationalArticle.created_at.desc())).all()
    return [
        {
            "id": a.id,
            "slug": a.slug,
            "title": a.title,
            "category": a.category,
            "reviewer_name": a.reviewer_name,
            "review_status": a.review_status,
            "reviewed_at": a.reviewed_at,
        }
        for a in rows
    ]


@router.post("/articles", status_code=status.HTTP_201_CREATED)
def create_article(
    payload: ArticleCreateRequest,
    request: Request,
    admin_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    slug_base = re.sub(r"[^a-z0-9]+", "-", payload.title.lower()).strip("-")[:90]
    slug = f"{slug_base}-{uuid.uuid4().hex[:6]}"
    art = EducationalArticle(
        slug=slug,
        title=payload.title.strip(),
        category=payload.category.strip(),
        summary=payload.summary.strip(),
        content_markdown=payload.content_markdown.strip(),
        faqs=payload.faqs,
        video_url=payload.video_url,
        video_title=payload.video_title,
        reading_minutes=payload.reading_minutes,
        author_id=admin_user.id,
        reviewed_by_id=admin_user.id if payload.review_status in {"reviewed", "published"} else None,
        reviewer_name=payload.reviewer_name.strip(),
        review_status=payload.review_status,
        reviewed_at=datetime.now(timezone.utc) if payload.review_status in {"reviewed", "published"} else None,
    )
    db.add(art)
    db.flush()
    record_audit(
        db,
        action="ADMIN_ARTICLE_CREATED",
        resource_type="educational_article",
        resource_id=art.id,
        actor_user_id=admin_user.id,
        details={"review_status": art.review_status},
        request=request,
    )
    db.commit()
    return {"id": art.id, "slug": art.slug, "review_status": art.review_status}


@router.get("/models")
def list_ai_models(db: Session = Depends(get_db)):
    rows = db.scalars(select(AIModel).order_by(AIModel.created_at.desc())).all()
    return [
        {
            "id": m.id,
            "version": m.version,
            "name": m.name,
            "architecture": m.architecture,
            "supported_task": m.supported_task,
            "mode": m.mode,
            "is_active": m.is_active,
            "validation_metrics": m.validation_metrics,
            "limitations": m.limitations,
            "created_at": m.created_at,
        }
        for m in rows
    ]


@router.post("/models", status_code=status.HTTP_201_CREATED)
def register_ai_model(
    payload: AIModelCreateRequest,
    request: Request,
    admin_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    if db.scalar(select(AIModel).where(AIModel.version == payload.version)):
        raise HTTPException(status_code=409, detail="AI model version already exists.")
    if payload.activate:
        existing = db.scalars(select(AIModel).where(AIModel.is_active.is_(True))).all()
        for m in existing:
            m.is_active = False

    model = AIModel(
        version=payload.version.strip(),
        name=payload.name.strip(),
        architecture=payload.architecture.strip(),
        supported_task=payload.supported_task.strip(),
        mode=payload.mode,
        is_active=payload.activate,
        validation_metrics=payload.validation_metrics,
        limitations=payload.limitations.strip(),
    )
    db.add(model)
    db.flush()
    record_audit(
        db,
        action="ADMIN_MODEL_REGISTERED",
        resource_type="ai_model",
        resource_id=model.id,
        actor_user_id=admin_user.id,
        details={"version": model.version, "mode": model.mode},
        request=request,
    )
    db.commit()
    return {"id": model.id, "version": model.version, "is_active": model.is_active}


@router.get("/audit-logs")
def get_recent_audit_logs(db: Session = Depends(get_db)):
    logs = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(60)).all()
    return [
        {
            "id": l.id,
            "actor_user_id": l.actor_user_id,
            "action": l.action,
            "resource_type": l.resource_type,
            "resource_id": l.resource_id,
            "details": l.details,
            "ip_address": l.ip_address,
            "created_at": l.created_at,
        }
        for l in logs
    ]
