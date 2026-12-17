"""Password hashing, JWT authentication, and Fernet encrypted media storage."""

from __future__ import annotations

import hashlib
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import bcrypt
import jwt
from cryptography.fernet import Fernet, InvalidToken

from app.core.config import get_settings


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt with an automatic salt."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(
    subject: str, role: str, expires_delta: timedelta | None = None
) -> str:
    """Create a signed JWT access token carrying user ID and role."""
    settings = get_settings()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    payload: dict[str, Any] = {
        "sub": subject,
        "role": role,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
        "jti": str(uuid.uuid4()),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT access token."""
    settings = get_settings()
    return jwt.decode(
        token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM]
    )


def _get_fernet() -> Fernet:
    settings = get_settings()
    return Fernet(settings.IMAGE_ENCRYPTION_KEY.encode("utf-8"))


def encrypt_and_store_bytes(data: bytes, subdir: str, ext: str = "bin") -> tuple[str, str]:
    """
    Encrypt binary image bytes at rest using Fernet (AES-128-CBC + HMAC-SHA256)
    and return (relative_storage_path, sha256_hex).
    """
    settings = get_settings()
    target_dir = settings.PRIVATE_STORAGE_DIR / subdir
    target_dir.mkdir(parents=True, exist_ok=True)
    sha256_hex = hashlib.sha256(data).hexdigest()
    filename = f"{uuid.uuid4().hex}.{ext}.enc"
    rel_path = f"{subdir}/{filename}"
    full_path = settings.PRIVATE_STORAGE_DIR / rel_path
    encrypted = _get_fernet().encrypt(data)
    full_path.write_bytes(encrypted)
    return rel_path, sha256_hex


def read_decrypted_bytes(rel_path: str) -> bytes:
    """Decrypt and return binary bytes for an authorized caller only."""
    settings = get_settings()
    safe_root = settings.PRIVATE_STORAGE_DIR.resolve()
    full_path = (safe_root / rel_path).resolve()
    if safe_root not in full_path.parents:
        raise PermissionError("Invalid encrypted storage path traversal attempt.")
    if not full_path.exists():
        raise FileNotFoundError("Encrypted media object no longer exists.")
    try:
        return _get_fernet().decrypt(full_path.read_bytes())
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt stored media object.") from exc


def delete_encrypted_file(rel_path: str | None) -> bool:
    """Securely remove an encrypted media file from private storage."""
    if not rel_path:
        return False
    settings = get_settings()
    safe_root = settings.PRIVATE_STORAGE_DIR.resolve()
    full_path = (safe_root / rel_path).resolve()
    if safe_root not in full_path.parents:
        return False
    if full_path.exists():
        full_path.unlink()
        return True
    return False
