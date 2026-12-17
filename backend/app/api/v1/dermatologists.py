"""Dermatologist Directory, Recommendations, Availability & Consented Appointments."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import push_notification, record_audit
from app.core.deps import get_current_user, require_roles
from app.db.base import get_db
from app.db.models import (
    Appointment,
    Dermatologist,
    SkinImageSubmission,
    User,
    UserConsentRecord,
)
from app.schemas.schemas import (
    AppointmentCreateRequest,
    AvailabilityUpdateRequest,
    DermatologistObservationRequest,
)


router = APIRouter(prefix="/dermatologists", tags=["Dermatologists & Appointments"])


def _serialize_derm(d: Dermatologist) -> dict:
    return {
        "id": d.id,
        "full_name": d.full_name,
        "license_number": d.license_number,
        "qualifications": d.qualifications,
        "specialties": d.specialties,
        "clinic_name": d.clinic_name,
        "city": d.city,
        "clinic_address": d.clinic_address,
        "bio": d.bio,
        "years_experience": d.years_experience,
        "consultation_fee_pkr": d.consultation_fee_pkr,
        "languages_spoken": d.languages_spoken,
        "availability_slots": d.availability_slots,
        "is_verified": d.is_verified,
    }


def _serialize_appointment(a: Appointment, db: Session) -> dict:
    derm = db.get(Dermatologist, a.dermatologist_id)
    patient = db.get(User, a.patient_id)
    patient_name = patient.profile.full_name if patient and patient.profile else "Patient"
    sub = db.get(SkinImageSubmission, a.shared_submission_id) if a.shared_submission_id else None
    has_shared_image = bool(a.share_image_consent and sub and not sub.is_deleted)
    return {
        "id": a.id,
        "patient_id": a.patient_id,
        "patient_name": patient_name,
        "dermatologist_id": a.dermatologist_id,
        "dermatologist_name": derm.full_name if derm else "Dermatologist",
        "clinic_name": derm.clinic_name if derm else "",
        "city": derm.city if derm else "",
        "slot_datetime": a.slot_datetime,
        "consultation_mode": a.consultation_mode,
        "status": a.status,
        "reason": a.reason,
        "patient_health_summary": a.patient_health_summary,
        "share_image_consent": a.share_image_consent,
        "shared_submission_id": a.shared_submission_id if has_shared_image else None,
        "shared_submission_ref": sub.reference_code if has_shared_image else None,
        "dermatologist_observations": a.dermatologist_observations,
        "observation_added_at": a.observation_added_at,
        "created_at": a.created_at,
    }


@router.get("")
def list_dermatologists(
    city: str | None = Query(default=None),
    specialty: str | None = Query(default=None),
    only_available: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(Dermatologist)
        .where(Dermatologist.is_verified.is_(True))
        .order_by(Dermatologist.years_experience.desc())
    ).all()

    filtered = []
    for d in rows:
        if city and city.lower() not in d.city.lower():
            continue
        if specialty and not any(specialty.lower() in s.lower() for s in d.specialties):
            continue
        if only_available and not any(slot.get("available", False) for slot in d.availability_slots):
            continue
        filtered.append(_serialize_derm(d))
    return filtered


@router.get("/appointments/me")
def my_appointments(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    if current_user.role == "dermatologist" and current_user.dermatologist_profile:
        appts = db.scalars(
            select(Appointment)
            .where(Appointment.dermatologist_id == current_user.dermatologist_profile.id)
            .order_by(Appointment.created_at.desc())
        ).all()
    else:
        appts = db.scalars(
            select(Appointment)
            .where(Appointment.patient_id == current_user.id)
            .order_by(Appointment.created_at.desc())
        ).all()
    return [_serialize_appointment(a, db) for a in appts]


@router.post("/appointments", status_code=status.HTTP_201_CREATED)
def book_appointment(
    payload: AppointmentCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    derm = db.get(Dermatologist, payload.dermatologist_id)
    if not derm or not derm.is_verified:
        raise HTTPException(status_code=404, detail="Verified dermatologist not found.")

    shared_sub_id = None
    if payload.shared_submission_id:
        if not payload.share_image_consent:
            raise HTTPException(
                status_code=400,
                detail="Explicit consent is required to share an uploaded image with a dermatologist.",
            )
        sub = db.get(SkinImageSubmission, payload.shared_submission_id)
        if not sub or sub.user_id != current_user.id or sub.is_deleted:
            raise HTTPException(status_code=404, detail="Selected skin image submission not found.")
        shared_sub_id = sub.id

    appt = Appointment(
        patient_id=current_user.id,
        dermatologist_id=derm.id,
        shared_submission_id=shared_sub_id,
        slot_datetime=payload.slot_datetime,
        consultation_mode=payload.consultation_mode,
        status="confirmed",
        reason=payload.reason.strip(),
        patient_health_summary=payload.patient_health_summary,
        share_image_consent=bool(shared_sub_id and payload.share_image_consent),
    )
    db.add(appt)
    db.flush()

    # Mark slot as booked if matching in availability_slots
    updated_slots = []
    for slot in derm.availability_slots:
        if slot.get("slot") == payload.slot_datetime and slot.get("available"):
            updated_slots.append({**slot, "available": False})
        else:
            updated_slots.append(slot)
    derm.availability_slots = updated_slots

    if shared_sub_id:
        db.add(
            UserConsentRecord(
                user_id=current_user.id,
                submission_id=shared_sub_id,
                appointment_id=appt.id,
                consent_type="dermatologist_image_share",
                granted=True,
                consent_text_version="v1.0",
                ip_address=request.client.host if request.client else None,
            )
        )

    push_notification(
        db,
        user_id=current_user.id,
        category="appointment",
        title=f"Appointment Confirmed with {derm.full_name}",
        message=f"Scheduled for {payload.slot_datetime} ({payload.consultation_mode}).",
        link_path="/appointments",
    )
    push_notification(
        db,
        user_id=derm.user_id,
        category="appointment",
        title="New Patient Appointment Scheduled",
        message=f"Consultation requested for {payload.slot_datetime}.",
        link_path="/appointments",
    )
    record_audit(
        db,
        action="APPOINTMENT_BOOKED",
        resource_type="appointment",
        resource_id=appt.id,
        actor_user_id=current_user.id,
        details={"dermatologist_id": derm.id, "image_shared": bool(shared_sub_id)},
        request=request,
    )
    db.commit()
    db.refresh(appt)
    return _serialize_appointment(appt, db)


@router.put("/appointments/{appointment_id}/observations")
def add_dermatologist_observation(
    appointment_id: str,
    payload: DermatologistObservationRequest,
    request: Request,
    current_user: User = Depends(require_roles("dermatologist")),
    db: Session = Depends(get_db),
):
    appt = db.get(Appointment, appointment_id)
    if (
        not appt
        or not current_user.dermatologist_profile
        or appt.dermatologist_id != current_user.dermatologist_profile.id
    ):
        raise HTTPException(status_code=404, detail="Appointment not found for this dermatologist.")

    appt.dermatologist_observations = payload.observations.strip()
    appt.status = payload.status
    appt.observation_added_at = datetime.now(timezone.utc)

    push_notification(
        db,
        user_id=appt.patient_id,
        category="consultation",
        title="Dermatologist Observation Added",
        message=f"{current_user.dermatologist_profile.full_name} added professional consultation notes.",
        link_path="/appointments",
    )
    record_audit(
        db,
        action="DERMATOLOGIST_OBSERVATION_ADDED",
        resource_type="appointment",
        resource_id=appt.id,
        actor_user_id=current_user.id,
        request=request,
    )
    db.commit()
    db.refresh(appt)
    return _serialize_appointment(appt, db)


@router.put("/me/availability")
def update_my_availability(
    payload: AvailabilityUpdateRequest,
    current_user: User = Depends(require_roles("dermatologist")),
    db: Session = Depends(get_db),
):
    derm = current_user.dermatologist_profile
    if not derm:
        raise HTTPException(status_code=404, detail="Dermatologist profile not found.")
    derm.availability_slots = payload.availability_slots
    db.commit()
    db.refresh(derm)
    return _serialize_derm(derm)
