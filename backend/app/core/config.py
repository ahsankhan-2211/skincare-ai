"""Application configuration and secure key management."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from cryptography.fernet import Fernet


BASE_DIR = Path(__file__).resolve().parents[2]
STORAGE_ROOT = BASE_DIR / "storage"
STORAGE_ROOT.mkdir(parents=True, exist_ok=True)


def _load_or_create_secret(filename: str, generator) -> str:
    """Persist a generated local secret so encrypted assets remain readable across restarts."""
    secret_path = STORAGE_ROOT / filename
    if secret_path.exists():
        val = secret_path.read_text(encoding="utf-8").strip()
        if val:
            return val
    val = generator()
    secret_path.write_text(val, encoding="utf-8")
    return val


class Settings:
    """Runtime settings loaded from environment variables with safe local defaults."""

    def __init__(self) -> None:
        self.APP_NAME: str = os.getenv("APP_NAME", "SkinCare AI")
        self.APP_ENV: str = os.getenv("APP_ENV", "development")
        self.DEBUG: bool = os.getenv("DEBUG", "true").lower() == "true"

        default_db = f"sqlite:///{(STORAGE_ROOT / 'skincare_ai.db').as_posix()}"
        self.DATABASE_URL: str = os.getenv("DATABASE_URL", default_db)

        self.JWT_SECRET_KEY: str = os.getenv(
            "JWT_SECRET_KEY",
            _load_or_create_secret(".jwt_secret", lambda: os.urandom(32).hex()),
        )
        self.JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
        self.ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
            os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440")
        )

        env_fernet = os.getenv("IMAGE_ENCRYPTION_KEY", "").strip()
        self.IMAGE_ENCRYPTION_KEY: str = env_fernet or _load_or_create_secret(
            ".fernet_key", lambda: Fernet.generate_key().decode("utf-8")
        )

        media_dir = os.getenv(
            "PRIVATE_STORAGE_DIR", str(STORAGE_ROOT / "encrypted_media")
        )
        self.PRIVATE_STORAGE_DIR: Path = Path(media_dir)
        self.PRIVATE_STORAGE_DIR.mkdir(parents=True, exist_ok=True)

        self.MODEL_WEIGHTS_PATH: str = os.getenv("MODEL_WEIGHTS_PATH", "").strip()
        self.MODEL_ARCHITECTURE: str = os.getenv(
            "MODEL_ARCHITECTURE", "Visual-Pattern-Demo"
        )
        self.MODEL_VERSION: str = os.getenv("MODEL_VERSION", "skincare-vis-demo-v1.0")
        self.OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "").strip()

        raw_origins = os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000",
        )
        self.CORS_ORIGINS: list[str] = [
            o.strip() for o in raw_origins.split(",") if o.strip()
        ]
        self.MAX_UPLOAD_BYTES: int = int(os.getenv("MAX_UPLOAD_BYTES", str(10 * 1024 * 1024)))


@lru_cache
def get_settings() -> Settings:
    return Settings()
