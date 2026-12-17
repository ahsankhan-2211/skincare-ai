"""Normalized relational database models for SkinCare AI (13 core tables + supporting tables)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )


# 1. Users
class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(
        String(32), nullable=False, default="patient", index=True
    )  # patient | dermatologist | admin
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    preferred_language: Mapped[str] = mapped_column(
        String(16), default="en", nullable=False
    )  # en | ur | roman_ur

    profile: Mapped[UserProfile | None] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    dermatologist_profile: Mapped[Dermatologist | None] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    submissions: Mapped[list[SkinImageSubmission]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    journal_entries: Mapped[list[UserJournalEntry]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    notifications: Mapped[list[Notification]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


# 2. User Profiles
class UserProfile(Base, TimestampMixin):
    __tablename__ = "user_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    age_band: Mapped[str | None] = mapped_column(String(32), nullable=True)
    city: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    skin_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    learning_interests: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    data_retention_days: Mapped[int] = mapped_column(Integer, default=365, nullable=False)
    allow_research_opt_in: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    user: Mapped[User] = relationship(back_populates="profile")


# 3. Dermatologists
class Dermatologist(Base, TimestampMixin):
    __tablename__ = "dermatologists"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    license_number: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    qualifications: Mapped[str] = mapped_column(String(255), nullable=False)
    specialties: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    clinic_name: Mapped[str] = mapped_column(String(160), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    clinic_address: Mapped[str] = mapped_column(String(255), nullable=False)
    bio: Mapped[str] = mapped_column(Text, nullable=False)
    years_experience: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    consultation_fee_pkr: Mapped[int] = mapped_column(Integer, default=3000, nullable=False)
    languages_spoken: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    availability_slots: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)

    user: Mapped[User] = relationship(back_populates="dermatologist_profile")
    appointments: Mapped[list[Appointment]] = relationship(back_populates="dermatologist")


# 4. Skin Image Submissions
class SkinImageSubmission(Base, TimestampMixin):
    __tablename__ = "skin_image_submissions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    reference_code: Mapped[str] = mapped_column(String(24), unique=True, nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    encrypted_image_path: Mapped[str] = mapped_column(String(512), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    body_region: Mapped[str] = mapped_column(String(80), default="unspecified", nullable=False)
    user_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    capture_source: Mapped[str] = mapped_column(String(32), default="desktop", nullable=False)
    quality_status: Mapped[str] = mapped_column(
        String(24), default="pending", nullable=False, index=True
    )  # suitable | borderline | unsuitable
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)

    user: Mapped[User] = relationship(back_populates="submissions")
    image_metadata: Mapped[ImageMetadata | None] = relationship(
        back_populates="submission", uselist=False, cascade="all, delete-orphan"
    )
    analysis_results: Mapped[list[AIAnalysisResult]] = relationship(
        back_populates="submission", cascade="all, delete-orphan"
    )


# 5. Image Metadata
class ImageMetadata(Base, TimestampMixin):
    __tablename__ = "image_metadata"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    submission_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("skin_image_submissions.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    width: Mapped[int] = mapped_column(Integer, nullable=False)
    height: Mapped[int] = mapped_column(Integer, nullable=False)
    mime_format: Mapped[str] = mapped_column(String(24), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    blur_score: Mapped[float] = mapped_column(Float, nullable=False)
    brightness_score: Mapped[float] = mapped_column(Float, nullable=False)
    contrast_score: Mapped[float] = mapped_column(Float, nullable=False)
    framing_score: Mapped[float] = mapped_column(Float, nullable=False)
    quality_issues: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    recommendations: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)

    submission: Mapped[SkinImageSubmission] = relationship(back_populates="image_metadata")


# 6. AI Models
class AIModel(Base, TimestampMixin):
    __tablename__ = "ai_models"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    version: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    architecture: Mapped[str] = mapped_column(String(80), nullable=False)
    supported_task: Mapped[str] = mapped_column(String(255), nullable=False)
    mode: Mapped[str] = mapped_column(
        String(32), default="demonstration", nullable=False
    )  # demonstration | validated
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    validation_metrics: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    limitations: Mapped[str] = mapped_column(Text, nullable=False)

    analyses: Mapped[list[AIAnalysisResult]] = relationship(back_populates="model")


# 7. AI Analysis Results
class AIAnalysisResult(Base, TimestampMixin):
    __tablename__ = "ai_analysis_results"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    submission_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("skin_image_submissions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    model_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("ai_models.id", ondelete="RESTRICT"), nullable=False
    )
    supported_task: Mapped[str] = mapped_column(String(255), nullable=False)
    primary_pattern: Mapped[str] = mapped_column(String(160), nullable=False)
    confidence_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    pattern_scores: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    visual_descriptors: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    uncertainty_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    is_uncertain: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_out_of_distribution: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_demo_mode: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    heatmap_encrypted_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    overlay_encrypted_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    explainability_method: Mapped[str] = mapped_column(String(80), nullable=False)
    explainability_summary: Mapped[str] = mapped_column(Text, nullable=False)
    educational_explanation: Mapped[str] = mapped_column(Text, nullable=False)
    model_limitations: Mapped[str] = mapped_column(Text, nullable=False)
    next_steps: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    disclaimer: Mapped[str] = mapped_column(Text, nullable=False)

    submission: Mapped[SkinImageSubmission] = relationship(back_populates="analysis_results")
    model: Mapped[AIModel] = relationship(back_populates="analyses")


# 8. Educational Articles
class EducationalArticle(Base, TimestampMixin):
    __tablename__ = "educational_articles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    slug: Mapped[str] = mapped_column(String(140), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    content_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    faqs: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    video_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    video_title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    reading_minutes: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    author_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_by_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    review_status: Mapped[str] = mapped_column(
        String(24), default="published", nullable=False, index=True
    )  # draft | reviewed | published
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


# Supporting table: Saved Articles
class SavedArticle(Base, TimestampMixin):
    __tablename__ = "saved_articles"
    __table_args__ = (UniqueConstraint("user_id", "article_id", name="uq_user_saved_article"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    article_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("educational_articles.id", ondelete="CASCADE"), nullable=False
    )


# 9. User Journal Entries
class UserJournalEntry(Base, TimestampMixin):
    __tablename__ = "user_journal_entries"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    submission_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("skin_image_submissions.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    body_area: Mapped[str] = mapped_column(String(80), default="general", nullable=False)
    notes: Mapped[str] = mapped_column(Text, nullable=False)
    comfort_tag: Mapped[str] = mapped_column(String(40), default="documenting", nullable=False)
    entry_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False, index=True
    )

    user: Mapped[User] = relationship(back_populates="journal_entries")


# 10. Appointments
class Appointment(Base, TimestampMixin):
    __tablename__ = "appointments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    patient_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    dermatologist_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("dermatologists.id", ondelete="CASCADE"), nullable=False, index=True
    )
    shared_submission_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("skin_image_submissions.id", ondelete="SET NULL"), nullable=True
    )
    slot_datetime: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    consultation_mode: Mapped[str] = mapped_column(
        String(24), default="in_person", nullable=False
    )  # in_person | video
    status: Mapped[str] = mapped_column(
        String(24), default="confirmed", nullable=False, index=True
    )  # pending | confirmed | completed | cancelled
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    patient_health_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    share_image_consent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    dermatologist_observations: Mapped[str | None] = mapped_column(Text, nullable=True)
    observation_added_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    dermatologist: Mapped[Dermatologist] = relationship(back_populates="appointments")


# 11. Notifications
class Notification(Base, TimestampMixin):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category: Mapped[str] = mapped_column(String(40), default="system", nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    link_path: Mapped[str | None] = mapped_column(String(160), nullable=True)

    user: Mapped[User] = relationship(back_populates="notifications")


# 12. User Consent Records
class UserConsentRecord(Base, TimestampMixin):
    __tablename__ = "user_consent_records"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    submission_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("skin_image_submissions.id", ondelete="SET NULL"), nullable=True
    )
    appointment_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True
    )
    consent_type: Mapped[str] = mapped_column(
        String(64), nullable=False, index=True
    )  # ai_processing | dermatologist_image_share | data_retention
    granted: Mapped[bool] = mapped_column(Boolean, nullable=False)
    consent_text_version: Mapped[str] = mapped_column(String(32), default="v1.0", nullable=False)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)


# 13. Audit Logs
class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    actor_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    action: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    resource_type: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    details: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False, index=True
    )


# Supporting table: Persisted AI Assistant chat messages
class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    sender: Mapped[str] = mapped_column(String(16), nullable=False)  # user | assistant
    language: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    sources: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    urgent_flag: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False, index=True
    )


Index("ix_submissions_user_active", SkinImageSubmission.user_id, SkinImageSubmission.is_deleted)
Index("ix_appointments_derm_status", Appointment.dermatologist_id, Appointment.status)
