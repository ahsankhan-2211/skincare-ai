"""Multilingual RAG AI Skin Health Assistant endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.assistant.rag_engine import get_rag_engine
from app.core.deps import get_current_user
from app.db.base import get_db
from app.db.models import ChatMessage, User
from app.schemas.schemas import ChatRequest


router = APIRouter(prefix="/assistant", tags=["AI Skin Health Assistant"])


@router.get("/history")
def get_chat_history(
    session_id: str = Query(default="default"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(ChatMessage)
        .where(
            ChatMessage.user_id == current_user.id,
            ChatMessage.session_id == session_id,
        )
        .order_by(ChatMessage.created_at.asc())
        .limit(100)
    ).all()
    return [
        {
            "id": m.id,
            "sender": m.sender,
            "language": m.language,
            "content": m.content,
            "sources": m.sources,
            "urgent_flag": m.urgent_flag,
            "created_at": m.created_at,
        }
        for m in rows
    ]


@router.post("/chat")
def chat_with_assistant(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rag = get_rag_engine()
    reply = rag.answer_question(payload.message, requested_lang=payload.language)

    user_msg = ChatMessage(
        user_id=current_user.id,
        session_id=payload.session_id,
        sender="user",
        language=reply.language,
        content=payload.message.strip(),
        sources=[],
        urgent_flag=False,
    )
    bot_msg = ChatMessage(
        user_id=current_user.id,
        session_id=payload.session_id,
        sender="assistant",
        language=reply.language,
        content=reply.answer,
        sources=reply.sources,
        urgent_flag=reply.urgent_flag,
    )
    db.add(user_msg)
    db.add(bot_msg)
    db.commit()
    db.refresh(bot_msg)

    return {
        "id": bot_msg.id,
        "language": reply.language,
        "answer": reply.answer,
        "sources": reply.sources,
        "urgent_flag": reply.urgent_flag,
        "disclaimer": reply.disclaimer,
        "created_at": bot_msg.created_at,
    }


@router.delete("/history")
def clear_chat_history(
    session_id: str = Query(default="default"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(ChatMessage).where(
            ChatMessage.user_id == current_user.id,
            ChatMessage.session_id == session_id,
        )
    ).all()
    for row in rows:
        db.delete(row)
    db.commit()
    return {"status": "cleared"}
