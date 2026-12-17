"""Pydantic v2 request and response schemas for SkinCare AI."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)
    role: str = Field(default="patient", pattern="^(patient|dermatologist)$")
    city: str | None = Field(default=None, max_length=80)
    preferred_language: str = Field(default="en", pattern="^(en|ur|roman_ur)$")
    # Optional dermatologist fields when role == 'dermatologist'
    license_number: str | None = None
    qualifications: str | None = None
    specialties: list[str] = Field(default_factory=list)
    clinic_name: str | None = None
    clinic_address: str | None = None


class LoginRequest(BaseModel):
    email: str
    password: str


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = None
    age_band: str | None = None
    city: str | None = None
    skin_type: str | None = None
    learning_interests: list[str] | None = None
    preferred_language: str | None = Field(default=None, pattern="^(en|ur|roman_ur)$")


class PrivacyUpdateRequest(BaseModel):
    data_retention_days: int = Field(..., ge=30, le=1825)
    allow_research_opt_in: bool


class JournalCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    body_area: str = Field(default="general", max_length=80)
    notes: str = Field(..., min_length=2)
    comfort_tag: str = Field(default="documenting", max_length=40)
    submission_id: str | None = None


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    language: str = Field(default="auto", pattern="^(auto|en|ur|roman_ur)$")
    session_id: str = Field(default="default", max_length=64)


class AppointmentCreateRequest(BaseModel):
    dermatologist_id: str
    slot_datetime: str
    consultation_mode: str = Field(default="in_person", pattern="^(in_person|video)$")
    reason: str = Field(..., min_length=4, max_length=1000)
    patient_health_summary: str | None = None
    shared_submission_id: str | None = None
    share_image_consent: bool = False


class DermatologistObservationRequest(BaseModel):
    observations: str = Field(..., min_length=4, max_length=4000)
    status: str = Field(default="completed", pattern="^(confirmed|completed|cancelled)$")


class AvailabilityUpdateRequest(BaseModel):
    availability_slots: list[dict[str, Any]]


class ArticleCreateRequest(BaseModel):
    title: str = Field(..., min_length=4, max_length=200)
    category: str = Field(..., min_length=2, max_length=80)
    summary: str = Field(..., min_length=10)
    content_markdown: str = Field(..., min_length=20)
    reviewer_name: str = Field(..., min_length=3, max_length=120)
    review_status: str = Field(default="published", pattern="^(draft|reviewed|published)$")
    reading_minutes: int = Field(default=4, ge=1, le=60)
    video_url: str | None = None
    video_title: str | None = None
    faqs: list[dict[str, str]] = Field(default_factory=list)


class AIModelCreateRequest(BaseModel):
    version: str = Field(..., min_length=3, max_length=64)
    name: str = Field(..., min_length=3, max_length=120)
    architecture: str = Field(..., min_length=3, max_length=80)
    supported_task: str = Field(..., min_length=5, max_length=255)
    mode: str = Field(default="demonstration", pattern="^(demonstration|validated)$")
    limitations: str = Field(..., min_length=10)
    validation_metrics: dict[str, Any] = Field(default_factory=dict)
    activate: bool = True


class UserStatusUpdateRequest(BaseModel):
    is_active: bool


class ConsentResponse(BaseModel):
    id: str
    consent_type: str
    granted: bool
    consent_text_version: str
    created_at: datetime
