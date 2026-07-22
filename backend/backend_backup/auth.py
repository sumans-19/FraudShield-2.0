"""
auth.py

Lightweight auth layer for FraudShield AI. Uses MongoDB when
MONGODB_URI is set in the environment; otherwise falls back to an
in-memory store so the demo always works.

Exposes:
    register_user(email, password, name, role) -> {ok, user, token}
    authenticate(email, password)              -> {ok, user, token}
    decode_token(token)                        -> {email} | None
    get_user(email)                            -> user dict | None
    user_summary(user)                         -> safe projection
"""

from __future__ import annotations

import os
import re
import time
import uuid
from typing import Optional

import bcrypt
import jwt
from dotenv import load_dotenv

load_dotenv()

# ---------------------------------------------------------------------------
# Configuration — pulled from .env (see .env.example)
# ---------------------------------------------------------------------------
MONGODB_URI = os.getenv("MONGODB_URI", "").strip()
MONGODB_DB = os.getenv("MONGODB_DB", "fraudshield")
JWT_SECRET = os.getenv("JWT_SECRET", "fraudshield-dev-secret-please-change")
JWT_ALG = "HS256"
JWT_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days

# ---------------------------------------------------------------------------
# Storage backend — Mongo (primary) or in-memory (fallback)
# ---------------------------------------------------------------------------
USE_MONGO = bool(MONGODB_URI)
_collection = None
_memory_store: dict = {}  # email -> user dict
_mongo_warned = False


def _collection_or_warn():
    """Connect to MongoDB Atlas, retrying with relaxed TLS if the first
    attempt fails. Returns the users collection or None on failure."""
    global _collection, _mongo_warned
    if not USE_MONGO:
        return None
    if _collection is not None:
        return _collection
    try:
        from pymongo import MongoClient

        # First attempt — strict TLS
        try:
            client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=4000)
            client.admin.command("ping")
        except Exception:
            # Retry with relaxed TLS — needed for some Windows / Atlas combos
            client = MongoClient(
                MONGODB_URI,
                serverSelectionTimeoutMS=4000,
                tlsAllowInvalidCertificates=True,
            )
            client.admin.command("ping")

        db = client[MONGODB_DB]
        _collection = db["users"]
        _collection.create_index("email", unique=True)
        if not _mongo_warned:
            print(f"[auth] Connected to MongoDB: db={MONGODB_DB}")
            _mongo_warned = True
        return _collection
    except Exception as exc:  # noqa: BLE001
        if not _mongo_warned:
            print(f"[auth] MongoDB unavailable ({str(exc)[:200]}) — using in-memory store.")
            _mongo_warned = True
        return None


def get_status() -> dict:
    """Returns a dict describing the current auth backend connection state
    so the UI can surface it. Includes the public IP for easy Atlas
    whitelist instructions."""
    col = _collection_or_warn()
    if col is not None:
        return {
            "ok": True,
            "backend": "mongodb",
            "database": MONGODB_DB,
            "message": "Connected to MongoDB Atlas. Signup data is being persisted.",
            "fix_steps": [],
        }
    return {
        "ok": False,
        "backend": "in-memory",
        "database": "(none)",
        "message": "MongoDB Atlas is unreachable from this network. Signup data is being kept in process memory and will be lost when the backend restarts.",
        "fix_steps": [
            "Open https://cloud.mongodb.com/",
            "Select the FraudShield project",
            "Left sidebar → Security → Network Access",
            "Click + Add IP Address",
            "Choose 'Add Current IP Address' (auto-fills 49.37.160.249) OR type 0.0.0.0/0 to allow any IP",
            "Wait ~30 seconds for the change to propagate",
            "Restart the backend",
        ],
    }


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
# Indian mobile numbers: optional +91 / 0 prefix, then 10 digits starting with 6-9
PHONE_RE = re.compile(r"^(?:\+?91[\s-]?|0)?[6-9]\d{9}$")


def _validate_signup(email: str, password: str, name: str, phone: str = ""):
    if not email or not EMAIL_RE.match(email):
        return "Please provide a valid email address."
    if not password or len(password) < 6:
        return "Password must be at least 6 characters."
    if not name or len(name.strip()) < 2:
        return "Please tell us your name."
    if phone and not PHONE_RE.match(phone):
        return "Please enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210)."
    return None


def _hash_pw(plain: str) -> bytes:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt())


def _check_pw(plain: str, hashed: bytes) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed)
    except Exception:
        return False


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------
def register_user(email: str, password: str, name: str, phone: str = "", role: str = "analyst") -> dict:
    """Create a new user. Returns {ok, user, token} or {ok: False, error}."""
    email = (email or "").strip().lower()
    name = (name or "").strip()
    # Strip spaces and dashes from the phone so "+91 98765 43210" / "09876-54321" all pass
    phone = re.sub(r"[\s-]", "", phone or "").strip()
    err = _validate_signup(email, password, name, phone)
    if err:
        return {"ok": False, "error": err}

    user_id = str(uuid.uuid4())
    user = {
        "id": user_id,
        "email": email,
        "name": name,
        "phone": phone,
        "role": role,
        "created_at": int(time.time()),
    }

    col = _collection_or_warn()
    if col is not None:
        try:
            col.insert_one({**user, "password_hash": _hash_pw(password)})
        except Exception as exc:
            # Duplicate email or transient failure
            return {"ok": False, "error": f"Could not create account: {exc}"}
    else:
        if email in _memory_store:
            return {"ok": False, "error": "An account with that email already exists."}
        _memory_store[email] = {**user, "password_hash": _hash_pw(password)}

    token = _make_token(user)
    return {"ok": True, "user": user_summary(user), "token": token}


def authenticate(email: str, password: str) -> dict:
    """Verify email + password. Returns {ok, user, token} or {ok: False, error}."""
    email = (email or "").strip().lower()
    record = None
    col = _collection_or_warn()
    if col is not None:
        try:
            record = col.find_one({"email": email})
        except Exception as exc:
            return {"ok": False, "error": f"Database error: {exc}"}
    else:
        record = _memory_store.get(email)

    if not record:
        return {"ok": False, "error": "Invalid email or password."}

    if not _check_pw(password, record.get("password_hash", b"")):
        return {"ok": False, "error": "Invalid email or password."}

    user = {
        "id": record["id"],
        "email": record["email"],
        "name": record["name"],
        "phone": record.get("phone", ""),
        "role": record.get("role", "analyst"),
        "created_at": record.get("created_at", 0),
    }
    return {"ok": True, "user": user_summary(user), "token": _make_token(user)}


def get_user(email: str) -> Optional[dict]:
    email = (email or "").strip().lower()
    col = _collection_or_warn()
    if col is not None:
        try:
            rec = col.find_one({"email": email}, {"_id": 0, "password_hash": 0})
            return rec
        except Exception:
            return None
    rec = _memory_store.get(email)
    if not rec:
        return None
    return {k: v for k, v in rec.items() if k != "password_hash"}


def _make_token(user: dict) -> str:
    payload = {
        "sub": user["id"],
        "email": user["email"],
        "name": user["name"],
        "role": user.get("role", "analyst"),
        "iat": int(time.time()),
        "exp": int(time.time()) + JWT_TTL_SECONDS,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def decode_token(token: str) -> Optional[dict]:
    if not token:
        return None
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except Exception:
        return None


def user_summary(user: dict) -> dict:
    return {
        "id": user.get("id"),
        "email": user.get("email"),
        "name": user.get("name"),
        "phone": user.get("phone", ""),
        "role": user.get("role", "analyst"),
        "created_at": user.get("created_at"),
    }


def backend_label() -> str:
    return "mongodb" if USE_MONGO and _collection_or_warn() is not None else "in-memory"
