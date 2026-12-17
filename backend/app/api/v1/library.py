"""Skin Health Education Library & Smart Topic-Based Recommendations."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.base import get_db
from app.db.models import EducationalArticle, SavedArticle, User


router = APIRouter(prefix="/library", tags=["Educational Library"])

EDUCATION_CATEGORIES = [
    "Acne education",
    "Dry skin",
    "Eczema information",
    "Sun protection",
    "Skin hygiene",
    "General skin irritation",
    "Hair and scalp health",
    "Skin aging",
    "Dermatologist consultation guidance",
]


def _serialize_article(art: EducationalArticle, saved_ids: set[str]) -> dict:
    return {
        "id": art.id,
        "slug": art.slug,
        "title": art.title,
        "category": art.category,
        "summary": art.summary,
        "content_markdown": art.content_markdown,
        "faqs": art.faqs,
        "video_url": art.video_url,
        "video_title": art.video_title,
        "reading_minutes": art.reading_minutes,
        "reviewer_name": art.reviewer_name,
        "review_status": art.review_status,
        "reviewed_at": art.reviewed_at,
        "is_saved": art.id in saved_ids,
    }


@router.get("/categories")
def get_categories():
    return EDUCATION_CATEGORIES


@router.get("/articles")
def list_articles(
    category: str | None = Query(default=None),
    q: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    saved_ids = set(
        db.scalars(select(SavedArticle.article_id).where(SavedArticle.user_id == current_user.id)).all()
    )
    rows = db.scalars(
        select(EducationalArticle)
        .where(EducationalArticle.review_status == "published")
        .order_by(EducationalArticle.category.asc(), EducationalArticle.title.asc())
    ).all()

    out = []
    for a in rows:
        if category and a.category.lower() != category.lower():
            continue
        if q:
            needle = q.lower()
            if needle not in a.title.lower() and needle not in a.summary.lower() and needle not in a.category.lower():
                continue
        out.append(_serialize_article(a, saved_ids))
    return out


@router.get("/recommendations")
def smart_topic_recommendations(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Recommend articles strictly from user-selected learning interests—never unverified AI predictions."""
    interests = current_user.profile.learning_interests if current_user.profile else []
    saved_ids = set(
        db.scalars(select(SavedArticle.article_id).where(SavedArticle.user_id == current_user.id)).all()
    )
    rows = db.scalars(
        select(EducationalArticle).where(EducationalArticle.review_status == "published")
    ).all()

    interest_lower = {i.lower() for i in interests}
    matched = [a for a in rows if a.category.lower() in interest_lower]
    if not matched:
        matched = rows[:3]
    return [_serialize_article(a, saved_ids) for a in matched[:4]]


@router.post("/articles/{article_id}/save")
def toggle_save_article(
    article_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    art = db.get(EducationalArticle, article_id)
    if not art or art.review_status != "published":
        raise HTTPException(status_code=404, detail="Published educational article not found.")

    existing = db.scalar(
        select(SavedArticle).where(
            SavedArticle.user_id == current_user.id,
            SavedArticle.article_id == article_id,
        )
    )
    if existing:
        db.delete(existing)
        db.commit()
        return {"saved": False, "article_id": article_id}

    db.add(SavedArticle(user_id=current_user.id, article_id=article_id))
    db.commit()
    return {"saved": True, "article_id": article_id}
