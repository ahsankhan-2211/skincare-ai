"""Authentication, Profile, and Notification endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import push_notification, record_audit
from app.core.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.db.base import get_db
from app.db.models import Dermatologist, Notification, User, UserProfile
from app.schemas.schemas import LoginRequest, ProfileUpdateRequest, RegisterRequest


router = APIRouter(prefix="/auth", tags=["Authentication & Profile"])


def _serialize_user(user: User) -> dict:
    profile = user.profile
    derm = user.dermatologist_profile
    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "is_active": user.is_active,
        "preferred_language": user.preferred_language,
        "created_at": user.created_at,
        "profile": {
            "full_name": profile.full_name if profile else user.email,
            "phone": profile.phone if profile else None,
            "age_band": profile.age_band if profile else None,
            "city": profile.city if profile else None,
            "skin_type": profile.skin_type if profile else None,
            "learning_interests": profile.learning_interests if profile else [],
            "data_retention_days": profile.data_retention_days if profile else 365,
            "allow_research_opt_in": profile.allow_research_opt_in if profile else False,
        },
        "dermatologist_id": derm.id if derm else None,
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        preferred_language=payload.preferred_language,
    )
    db.add(user)
    db.flush()

    profile = UserProfile(
        user_id=user.id,
        full_name=payload.full_name.strip(),
        city=payload.city,
        learning_interests=["Sun protection", "Skin hygiene"],
    )
    db.add(profile)

    if payload.role == "dermatologist":
        lic = (payload.license_number or f"PENDING-{uuid.uuid4().hex[:8].upper()}").strip()
        if db.scalar(select(Dermatologist).where(Dermatologist.license_number == lic)):
            raise HTTPException(status_code=409, detail="License number already registered.")
        db.add(
            Dermatologist(
                user_id=user.id,
                full_name=payload.full_name.strip(),
                license_number=lic,
                qualifications=payload.qualifications or "MBBS, Dermatology Specialist",
                specialties=payload.specialties or ["General Dermatology"],
                clinic_name=payload.clinic_name or "SkinCare Partner Clinic",
                city=payload.city or "Lahore",
                clinic_address=payload.clinic_address or "To be updated",
                bio="Registered dermatologist awaiting administrator verification.",
                languages_spoken=["English", "Urdu"],
                availability_slots=[],
                is_verified=False,
            )
        )

    push_notification(
        db,
        user_id=user.id,
        category="account",
        title="Account Created",
        message="Welcome to SkinCare AI. Review our privacy controls anytime in Settings & Privacy.",
        link_path="/privacy",
    )
    record_audit(
        db,
        action="USER_REGISTERED",
        resource_type="user",
        resource_id=user.id,
        actor_user_id=user.id,
        details={"role": user.role},
        request=request,
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if not user or not verify_password(payload.password, user.password_hash):
        record_audit(
            db,
            action="LOGIN_FAILED",
            resource_type="user",
            details={"email": email},
            request=request,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated by an administrator.",
        )

    record_audit(
        db,
        action="USER_LOGIN",
        resource_type="user",
        resource_id=user.id,
        actor_user_id=user.id,
        details={"role": user.role},
        request=request,
    )
    db.commit()

    token = create_access_token(user.id, user.role)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)


@router.put("/profile")
def update_profile(
    payload: ProfileUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = current_user.profile
    if not profile:
        profile = UserProfile(user_id=current_user.id, full_name=current_user.email)
        db.add(profile)

    if payload.full_name is not None:
        profile.full_name = payload.full_name.strip()
    if payload.phone is not None:
        profile.phone = payload.phone.strip()
    if payload.age_band is not None:
        profile.age_band = payload.age_band
    if payload.city is not None:
        profile.city = payload.city.strip()
    if payload.skin_type is not None:
        profile.skin_type = payload.skin_type.strip()
    if payload.learning_interests is not None:
        profile.learning_interests = payload.learning_interests
    if payload.preferred_language is not None:
        current_user.preferred_language = payload.preferred_language

    record_audit(
        db,
        action="PROFILE_UPDATED",
        resource_type="user_profile",
        resource_id=current_user.id,
        actor_user_id=current_user.id,
        request=request,
    )
    db.commit()
    db.refresh(current_user)
    return _serialize_user(current_user)


@router.get("/notifications")
def list_notifications(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    rows = db.scalars(
        select(Notification)
        .where(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(30)
    ).all()
    return [
        {
            "id": n.id,
            "category": n.category,
            "title": n.title,
            "message": n.message,
            "is_read": n.is_read,
            "link_path": n.link_path,
            "created_at": n.created_at,
        }
        for n in rows
    ]


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = db.get(Notification, notification_id)
    if not notif or notif.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Notification not found.")
    notif.is_read = True
    db.commit()
    return {"status": "ok"}
