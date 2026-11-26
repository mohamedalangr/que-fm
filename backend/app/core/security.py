import hashlib
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.core.config import settings

ph = PasswordHasher()
ALGORITHM = "HS256"


def get_password_hash(password: str) -> str:
    return ph.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return ph.verify(hashed_password, plain_password)
    except VerifyMismatchError:
        return False
    except Exception:
        return False


def create_access_token(subject: str, extra_claims: Optional[dict[str, Any]] = None) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode: dict[str, Any] = {"sub": str(subject), "exp": expire}
    if extra_claims:
        to_encode.update(extra_claims)
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> Optional[dict[str, Any]]:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except jwt.PyJWTError:
        return None


def compute_sender_fingerprint(ip_address: str, user_agent: str, client_token: str = "") -> str:
    """
    Computes a privacy-preserving 64-character SHA-256 sender fingerprint from IP + User-Agent + optional client device ID.
    Used for Zero-Bot rate limiting and allowing creators to block abusive anonymous askers without exposing identity.
    """
    raw = f"{ip_address}|{user_agent}|{client_token}|{settings.SECRET_KEY[:12]}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()
