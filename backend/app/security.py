"""Password hashing and short-lived JWT access tokens."""
import os
from datetime import datetime, timedelta, timezone

import jwt
from pwdlib import PasswordHash

_password_hash = PasswordHash.recommended()
ALGORITHM = "HS256"
ISSUER = "forgesight-api"
ACCESS_TOKEN_MINUTES = 30


class SecurityConfigurationError(RuntimeError):
    pass


def get_jwt_secret() -> str:
    secret = os.getenv("FORGESIGHT_JWT_SECRET", "").strip()
    if len(secret) < 32:
        raise SecurityConfigurationError(
            "Authentication is not configured. Set FORGESIGHT_JWT_SECRET to a random value of at least 32 characters."
        )
    return secret


def hash_password(password: str) -> str:
    if len(password) < 12 or len(password) > 256:
        raise ValueError("Password must contain 12–256 characters.")
    return _password_hash.hash(password)


def verify_password(password: str, encoded_hash: str) -> bool:
    try:
        return _password_hash.verify(password, encoded_hash)
    except (ValueError, TypeError):
        return False


def create_access_token(*, user_id: str, email: str, organization_id: str, role: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "iss": ISSUER,
        "sub": user_id,
        "email": email,
        "org": organization_id,
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=ACCESS_TOKEN_MINUTES),
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    return jwt.decode(
        token,
        get_jwt_secret(),
        algorithms=[ALGORITHM],
        issuer=ISSUER,
        options={"require": ["exp", "iat", "sub", "org", "role"]},
    )
