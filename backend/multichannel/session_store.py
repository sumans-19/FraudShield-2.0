"""
session_store.py

In-memory, TTL-based session store for multi-channel chat sessions.
Conversations are kept in memory and automatically discarded after inactivity
to protect citizen privacy.
"""

import time
import uuid
import os
from typing import Dict, Any, Optional

# Default TTL of 30 minutes
TTL_MINUTES = int(os.getenv("CHANNEL_SESSION_TTL_MINUTES", "30"))
TTL_SECONDS = TTL_MINUTES * 60

# In-memory session database: session_id (str) -> session_data (dict)
_sessions: Dict[str, Dict[str, Any]] = {}
_total_high_risk = 0

def increment_high_risk() -> None:
    """Increment the total count of high-risk scams detected."""
    global _total_high_risk
    _total_high_risk += 1

def get_session(session_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve a session by ID, performing a lazy expiry check."""
    cleanup_expired()
    if session_id not in _sessions:
        return None
    
    session = _sessions[session_id]
    # Update last active timestamp
    session["last_active"] = time.time()
    return session

def create_session(channel: str, meta: Optional[Dict[str, Any]] = None) -> str:
    """Create a new session and return its unique session_id."""
    cleanup_expired()
    session_id = str(uuid.uuid4())
    now = time.time()
    
    _sessions[session_id] = {
        "session_id": session_id,
        "channel": channel,
        "history": [],
        "created_at": now,
        "last_active": now,
        "city": None,
        "lang": "en",
        "meta": meta or {}
    }
    return session_id

def cleanup_expired() -> None:
    """Remove sessions that have exceeded the TTL limit."""
    now = time.time()
    expired_ids = [
        sid for sid, data in _sessions.items()
        if now - data.get("last_active", 0) > TTL_SECONDS
    ]
    for sid in expired_ids:
        _sessions.pop(sid, None)

def get_stats() -> Dict[str, Any]:
    """Calculate channel stats from currently active sessions."""
    cleanup_expired()
    stats = {"web": 0, "telegram": 0, "whatsapp": 0}
    total_sessions = len(_sessions)
    for data in _sessions.values():
        chan = data.get("channel", "web")
        if chan in stats:
            stats[chan] += 1
            
    return {
        "by_channel": stats,
        "total_sessions": total_sessions,
        "total_high_risk": _total_high_risk
    }
