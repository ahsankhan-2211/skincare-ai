"""User Dashboard (Real DB Aggregations) & Privacy / Consent Management endpoints."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session
from fastapi import APIRouter, Depends, Request

from app.core.audit import record_audit
from app.core.deps import get_current_user
from app.db.base import get_db
from app.db.models import (
    Appointment,
    AuditLog,
    Dermatologist,
    EducationalArticle,
    SavedArticle,
    SkinImageSubmission,
    User,
    UserConsentRecord,
    UserJournalEntry,
)
from app.schemas.schemas import PrivacyUpdateRequest


router = APIRouter(tags=["Dashboard & Privacy"])


@router.get("/dashboard/summary")
def get_dashboard_summary(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Compute real-time user dashboard statistics and recent activity directly from SQL tables."""
    submissions = db.scalars(
        select(SkinImageSubmission)
        .where(
            SkinImageSubmission.user_id == current_user.id,
            SkinImageSubmission.is_deleted.is_(False),
        )
        .order_by(SkinImageSubmission.created_at.desc())
    ).all()

    total_submissions = len(submissions)
    suitable_count = sum(1 for s in submissions if s.quality_status in {"suitable", "borderline"})
    analyzed_count = sum(1 for s in submissions if len(s.analysis_results) > 0)

    journal_count = db.scalar(
        select(func.count(UserJournalEntry.id)).where(UserJournalEntry.user_id == current_user.id)
    ) or 0

    appointments = db.scalars(
        select(Appointment)
        .where(Appointment.patient_id == current_user.id)
        .order_by(Appointment.created_at.desc())
        .limit(5)
    ).all()

    saved_articles_rows = db.scalars(
        select(EducationalArticle)
        .join(SavedArticle, SavedArticle.article_id == EducationalArticle.id)
        .where(SavedArticle.user_id == current_user.id)
    ).all()

    quality_breakdown = [
        {"status": "Suitable", "count": sum(1 for s in submissions if s.quality_status == "suitable")},
        {"status": "Borderline", "count": sum(1 for s in submissions if s.quality_status == "borderline")},
        {"status": "Unsuitable", "count": sum(1 for s in submissions if s.quality_status == "unsuitable")},
    ]

    recent_submissions = []
    for s in submissions[:5]:
        latest = s.analysis_results[-1] if s.analysis_results else None
        recent_submissions.append(
            {
                "id": s.id,
                "reference_code": s.reference_code,
                "body_region": s.body_region,
                "quality_status": s.quality_status,
                "created_at": s.created_at,
                "primary_pattern": latest.primary_pattern if latest else None,
                "is_demo_mode": latest.is_demo_mode if latest else True,
            }
        )

    upcoming_appointments = []
    for a in appointments:
        derm = db.get(Dermatologist, a.dermatologist_id)
        upcoming_appointments.append(
            {
                "id": a.id,
                "dermatologist_name": derm.full_name if derm else "Dermatologist",
                "clinic_name": derm.clinic_name if derm else "",
                "slot_datetime": a.slot_datetime,
                "consultation_mode": a.consultation_mode,
                "status": a.status,
            }
        )

    return {
        "metrics": {
            "total_submissions": total_submissions,
            "quality_passed": suitable_count,
            "analyses_completed": analyzed_count,
            "journal_entries": int(journal_count),
            "upcoming_appointments": len([a for a in appointments if a.status in {"confirmed", "pending"}]),
            "saved_articles": len(saved_articles_rows),
        },
        "quality_breakdown": quality_breakdown,
        "recent_submissions": recent_submissions,
        "upcoming_appointments": upcoming_appointments,
        "saved_articles": [
            {"id": a.id, "title": a.title, "category": a.category, "reading_minutes": a.reading_minutes}
            for a in saved_articles_rows
        ],
    }


@router.get("/privacy/overview")
def get_privacy_overview(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    consents = db.scalars(
        select(UserConsentRecord)
        .where(UserConsentRecord.user_id == current_user.id)
        .order_by(UserConsentRecord.created_at.desc())
        .limit(30)
    ).all()
    logs = db.scalars(
        select(AuditLog)
        .where(AuditLog.actor_user_id == current_user.id)
        .order_by(AuditLog.created_at.desc())
        .limit(25)
    ).all()
    profile = current_user.profile
    return {
        "data_retention_days": profile.data_retention_days if profile else 365,
        "allow_research_opt_in": profile.allow_research_opt_in if profile else False,
        "consents": [
            {
                "id": c.id,
                "consent_type": c.consent_type,
                "granted": c.granted,
                "consent_text_version": c.consent_text_version,
                "submission_id": c.submission_id,
                "appointment_id": c.appointment_id,
                "created_at": c.created_at,
            }
            for c in consents
        ],
        "audit_logs": [
            {
                "id": l.id,
                "action": l.action,
                "resource_type": l.resource_type,
                "created_at": l.created_at,
            }
            for l in logs
        ],
    }


@router.put("/privacy/settings")
def update_privacy_settings(
    payload: PrivacyUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.profile:
        current_user.profile.data_retention_days = payload.data_retention_days
        current_user.profile.allow_research_opt_in = payload.allow_research_opt_in

    db.add(
        UserConsentRecord(
            user_id=current_user.id,
            consent_type="data_retention",
            granted=payload.allow_research_opt_in,
            consent_text_version="v1.0",
            ip_address=request.client.host if request.client else None,
        )
    )
    record_audit(
        db,
        action="PRIVACY_SETTINGS_UPDATED",
        resource_type="user_profile",
        resource_id=current_user.id,
        actor_user_id=current_user.id,
        details={
            "data_retention_days": payload.data_retention_days,
            "allow_research_opt_in": payload.allow_research_opt_in,
        },
        request=request,
    )
    db.commit()
    return {"status": "updated"}
