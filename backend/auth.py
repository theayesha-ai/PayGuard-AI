"""Tiny dependency-free auth: PBKDF2 password hashes + HMAC-signed expiring tokens."""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from pathlib import Path

from fastapi import Header, HTTPException

DATA_DIR = Path(os.environ.get("PAYGUARD_DATA", Path(__file__).resolve().parents[1] / "data"))
TOKEN_TTL = 60 * 60 * 8  # 8 hours


def _secret() -> bytes:
    env = os.environ.get("PAYGUARD_SECRET")
    if env:
        return env.encode()
    DATA_DIR.mkdir(exist_ok=True)
    f = DATA_DIR / ".secret"
    if not f.exists():
        f.write_text(secrets.token_hex(32))
    return f.read_text().encode()


def hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 200_000)
    return salt, digest.hex()


def verify_password(password: str, salt: str, expected: str) -> bool:
    return hmac.compare_digest(hash_password(password, salt)[1], expected)


def make_token(username: str) -> str:
    payload = base64.urlsafe_b64encode(json.dumps({"u": username, "exp": int(time.time()) + TOKEN_TTL}).encode()).decode()
    sig = hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def read_token(token: str) -> str | None:
    try:
        payload, sig = token.split(".")
        good = hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, good):
            return None
        data = json.loads(base64.urlsafe_b64decode(payload.encode()))
        return data["u"] if data["exp"] > time.time() else None
    except Exception:  # noqa: BLE001
        return None


def current_user(authorization: str = Header(default="")) -> str:
    """FastAPI dependency: add `user=Depends(current_user)` to protect an endpoint."""
    token = authorization.removeprefix("Bearer ").strip()
    username = read_token(token) if token else None
    if not username:
        raise HTTPException(status_code=401, detail="Please log in again.")
    return username
