"""Audit logging and user notification helpers."""

from __future__ import annotations

from fastapi import Request
from sqlalchemy.orm import Session

from app.db.models import AuditLog, Notification


def record_audit(
    db: Session,
    *,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    actor_user_id: str | None = None,
    details: dict | None = None,
    request: Request | None = None,
) -> AuditLog:
    """Append an immutable audit log entry for security and compliance tracking."""
    ip_addr = request.client.host if request and request.client else None
    entry = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        details=details or {},
        ip_address=ip_addr,
    )
    db.add(entry)
    return entry


def push_notification(
    db: Session,
    *,
    user_id: str,
    category: str,
    title: str,
    message: str,
    link_path: str | None = None,
) -> Notification:
    """Create an in-app notification for a user."""
    notif = Notification(
        user_id=user_id,
        category=category,
        title=title,
        message=message,
        link_path=link_path,
    )
    db.add(notif)
    return notif
