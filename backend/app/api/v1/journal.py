"""Skin Health Journal and Side-by-Side Image Comparison endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import record_audit
from app.core.deps import get_current_user
from app.db.base import get_db
from app.db.models import SkinImageSubmission, User, UserJournalEntry
from app.schemas.schemas import JournalCreateRequest


router = APIRouter(prefix="/journal", tags=["Skin Health Journal"])


@router.get("")
def list_journal_entries(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    entries = db.scalars(
        select(UserJournalEntry)
        .where(UserJournalEntry.user_id == current_user.id)
        .order_by(UserJournalEntry.entry_date.desc())
    ).all()
    results = []
    for e in entries:
        sub = db.get(SkinImageSubmission, e.submission_id) if e.submission_id else None
        has_active_image = bool(sub and not sub.is_deleted)
        results.append(
            {
                "id": e.id,
                "title": e.title,
                "body_area": e.body_area,
                "notes": e.notes,
                "comfort_tag": e.comfort_tag,
                "entry_date": e.entry_date,
                "submission_id": e.submission_id if has_active_image else None,
                "submission_ref": sub.reference_code if has_active_image else None,
            }
        )
    return results


@router.post("", status_code=status.HTTP_201_CREATED)
def create_journal_entry(
    payload: JournalCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.submission_id:
        sub = db.get(SkinImageSubmission, payload.submission_id)
        if not sub or sub.user_id != current_user.id or sub.is_deleted:
            raise HTTPException(status_code=404, detail="Referenced image submission not found.")

    entry = UserJournalEntry(
        user_id=current_user.id,
        submission_id=payload.submission_id,
        title=payload.title.strip(),
        body_area=payload.body_area.strip(),
        notes=payload.notes.strip(),
        comfort_tag=payload.comfort_tag.strip(),
    )
    db.add(entry)
    db.flush()
    record_audit(
        db,
        action="JOURNAL_ENTRY_CREATED",
        resource_type="user_journal_entry",
        resource_id=entry.id,
        actor_user_id=current_user.id,
        request=request,
    )
    db.commit()
    db.refresh(entry)
    return {
        "id": entry.id,
        "title": entry.title,
        "body_area": entry.body_area,
        "notes": entry.notes,
        "comfort_tag": entry.comfort_tag,
        "entry_date": entry.entry_date,
        "submission_id": entry.submission_id,
    }


@router.delete("/{entry_id}")
def delete_journal_entry(
    entry_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = db.get(UserJournalEntry, entry_id)
    if not entry or entry.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Journal entry not found.")
    db.delete(entry)
    record_audit(
        db,
        action="JOURNAL_ENTRY_DELETED",
        resource_type="user_journal_entry",
        resource_id=entry_id,
        actor_user_id=current_user.id,
        request=request,
    )
    db.commit()
    return {"status": "deleted", "id": entry_id}
