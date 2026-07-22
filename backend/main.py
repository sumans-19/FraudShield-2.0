from datetime import datetime, timezone
from typing import List, Optional

import random
import os
from fastapi import FastAPI, HTTPException, Depends, Header, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from data_generator import generate_fraud_network
from graph_analysis import build_graph, detect_fraud_clusters, find_central_nodes
from scam_classifier import analyze_scam_risk, quick_keyword_check, now_iso
from geo_data_generator import (
    generate_city_fraud_data,
    generate_incident_points,
    city_stripped,
    INDIAN_CITIES,
)
from auth import (
    register_user,
    authenticate,
    decode_token,
    user_summary,
    backend_label as auth_backend_label,
    get_status as auth_get_status,
)

# ---------- currency-detection proxy (Feature 3) -----------------------
# The actual model + inference live in a separate FastAPI service on
# :8001 (currency-detection/currency_api.py). The main backend forwards
# uploads + reads the metrics so the frontend only needs ONE base URL.
import httpx
CURRENCY_API = os.getenv("CURRENCY_API_URL", "http://127.0.0.1:8001")

app = FastAPI(title="FraudShield AI Backend")

# CORS — wide open so the React frontend on localhost:3000 / 5173 can call
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# In-memory state (graph + geo live feed)
# ---------------------------------------------------------------------------
network_data = None
graph = None
scam_history: list = []
live_incidents: list = []  # populated by /api/analyze-scam
city_cache: Optional[list] = None
incident_cache: Optional[list] = None


def get_or_create_data():
    global network_data, graph
    if network_data is None:
        network_data = generate_fraud_network()
        graph = build_graph(network_data)
    return network_data, graph


def get_geo_caches():
    global city_cache, incident_cache
    if city_cache is None:
        city_cache = generate_city_fraud_data()
    if incident_cache is None:
        incident_cache = generate_incident_points(city_cache)
    return city_cache, incident_cache


@app.on_event("startup")
async def startup_event():
    get_or_create_data()
    get_geo_caches()


# ---------------------------------------------------------------------------
# Auth dependency — extracts the current user from the Authorization header
# (informational; routes are still callable, but auth-gated routes use it)
# ---------------------------------------------------------------------------
def current_user(authorization: Optional[str] = Header(default=None)) -> Optional[dict]:
    if not authorization:
        return None
    token = authorization.replace("Bearer ", "").strip()
    payload = decode_token(token)
    return payload  # already contains email, name, role, sub


# ---------------------------------------------------------------------------
# Pydantic request models
# ---------------------------------------------------------------------------
class ScamAnalysisRequest(BaseModel):
    conversation_text: str = Field(..., min_length=1)


class AnalyzeResponse(BaseModel):
    ai_analysis: dict
    keyword_matches: list
    timestamp: str


class MobileReportRequest(BaseModel):
    """Request from the mobile app to add a completed scam analysis to the fraud network."""
    caller_type: str = Field(..., description="Who the caller claimed to be")
    answers: List[str] = Field(default=[], description="User observations from the questionnaire")
    notes: str = Field(default="", description="Free-text notes about the call")
    risk: int = Field(..., ge=0, le=100, description="Risk score 0-100")
    risk_level: str = Field(..., description="LOW / MEDIUM / HIGH / CRITICAL")
    classification: str = Field(..., description="Scam classification label")
    confidence: int = Field(..., ge=0, le=100, description="AI confidence 0-100")
    summary: str = Field(..., description="Human-readable assessment summary")
    reasons: List[str] = Field(default=[], description="Risk indicators identified")
    actions: List[str] = Field(default=[], description="Recommended actions")


class SignupRequest(BaseModel):
    email: str
    password: str
    name: str
    phone: str = ""
    role: str = "analyst"


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    ok: bool
    user: dict
    token: str
    auth_backend: str


# ===========================================================================
# Core endpoints
# ===========================================================================
@app.get("/")
def read_root():
    return {
        "status": "FraudShield AI backend running",
        "auth_backend": auth_backend_label(),
        "live_incidents": len(live_incidents),
    }


@app.get("/api/fraud-network")
def get_fraud_network():
    data, _ = get_or_create_data()
    return data


@app.post("/api/fraud-network/add-report")
def add_mobile_report(payload: MobileReportRequest):
    """
    Receives a completed scam analysis from the FraudShield mobile app and
    injects a new victim node (plus edges) into the in-memory fraud network
    graph so it appears on the web dashboard's network visualization.
    """
    data, g = get_or_create_data()

    # Generate a unique victim node ID
    existing_victim_ids = [n["id"] for n in data["nodes"] if n["type"] == "victim"]
    next_index = len(existing_victim_ids)
    node_id = f"victim_{next_index}"
    # Ensure uniqueness in case of collisions
    while g.has_node(node_id):
        next_index += 1
        node_id = f"victim_{next_index}"

    ts = now_iso()

    # Build the victim node
    # Use the caller_type + first few answers to build a descriptive label
    city = "Unknown"
    name = f"Mobile Report #{next_index}"
    victim_node = {
        "id": node_id,
        "label": f"{name}\n(Mobile Report)",
        "name": name,
        "city": city,
        "type": "victim",
        "amount_lost": 0,
        "val": 1.0,
        "reports_filed": 1,
        "first_seen": ts,
        # Mobile-app analysis metadata
        "source": "mobile_app",
        "caller_type": payload.caller_type,
        "risk_score": payload.risk,
        "risk_level": payload.risk_level,
        "classification": payload.classification,
        "confidence": payload.confidence,
        "summary": payload.summary,
        "reasons": payload.reasons,
        "actions": payload.actions,
        "answers": payload.answers,
        "notes": payload.notes,
        "reported_at": ts,
    }

    # Position the node in the victim layer (y ≈ 30..70)
    victim_node["x"] = random.uniform(-600, 600)
    victim_node["y"] = random.uniform(30, 70)

    # Add the node to both the raw data store and the NetworkX graph
    data["nodes"].append(victim_node)
    g.add_node(node_id, **victim_node)

    # --- Create edges ---
    edges_created = []

    # 1. Link to a random scammer number (the caller)
    scammer_ids = [n["id"] for n in data["nodes"] if n["type"] == "scammer_number"]
    if scammer_ids:
        scammer = random.choice(scammer_ids)
        edge_called = {
            "source": scammer,
            "target": node_id,
            "relationship_type": "called",
            "calls": 1,
            "duration_sec": random.randint(60, 600),
            "timestamp": ts,
        }
        data["edges"].append(edge_called)
        g.add_edge(scammer, node_id, **edge_called)
        edges_created.append(edge_called)

    # 2. For HIGH / CRITICAL risk, also link to a mule account
    if payload.risk_level in ("HIGH", "CRITICAL"):
        mule_ids = [n["id"] for n in data["nodes"] if n["type"] == "mule_account"]
        if mule_ids:
            mule = random.choice(mule_ids)
            edge_transfer = {
                "source": node_id,
                "target": mule,
                "relationship_type": "transferred_to",
                "amount": random.randint(10000, 200000),
                "txn_id": f"UPI/MOBILE-{int(datetime.now(timezone.utc).timestamp())}",
                "timestamp": ts,
            }
            data["edges"].append(edge_transfer)
            g.add_edge(node_id, mule, **edge_transfer)
            edges_created.append(edge_transfer)

    return {
        "ok": True,
        "node_id": node_id,
        "edges_created": len(edges_created),
        "message": f"Report added to fraud network as {node_id}",
    }


@app.get("/api/fraud-clusters")
def get_fraud_clusters():
    _, g = get_or_create_data()
    return {"clusters": detect_fraud_clusters(g)}


@app.get("/api/central-nodes")
def get_central_nodes():
    _, g = get_or_create_data()
    return {"central_nodes": find_central_nodes(g)}


@app.get("/api/node/{node_id}")
def get_node_details(node_id: str):
    data, g = get_or_create_data()
    if not g.has_node(node_id):
        raise HTTPException(status_code=404, detail="Node not found")
    node_data = g.nodes[node_id]
    incoming = [
        {
            "source": u,
            "source_data": g.nodes[u],
            "relationship_type": g[u][node_id].get("relationship_type"),
            "amount": g[u][node_id].get("amount"),
        }
        for u, _ in g.in_edges(node_id)
    ]
    outgoing = [
        {
            "target": v,
            "target_data": g.nodes[v],
            "relationship_type": g[node_id][v].get("relationship_type"),
            "amount": g[node_id][v].get("amount"),
        }
        for _, v in g.out_edges(node_id)
    ]
    return {"node": node_data, "connections": {"incoming": incoming, "outgoing": outgoing}}


# ===========================================================================
# Auth endpoints
# ===========================================================================
@app.post("/api/auth/signup", response_model=TokenResponse)
def signup(payload: SignupRequest):
    res = register_user(
        email=payload.email,
        password=payload.password,
        name=payload.name,
        phone=payload.phone,
        role=payload.role,
    )
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("error", "Signup failed"))
    return {**res, "auth_backend": auth_backend_label()}


@app.post("/api/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest):
    res = authenticate(payload.email, payload.password)
    if not res.get("ok"):
        raise HTTPException(status_code=401, detail=res.get("error", "Invalid credentials"))
    return {**res, "auth_backend": auth_backend_label()}


@app.get("/api/auth/me")
def auth_me(user=Depends(current_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return {"user": user, "auth_backend": auth_backend_label()}


@app.get("/api/auth/status")
def auth_status():
    """Returns the current auth backend connection state and a fix recipe
    if MongoDB is unreachable."""
    return auth_get_status()


# ===========================================================================
# Scam classifier (Feature 2) — also feeds the geo live feed
# ===========================================================================
@app.post("/api/analyze-scam", response_model=AnalyzeResponse)
def analyze_scam(payload: ScamAnalysisRequest):
    text = (payload.conversation_text or "").strip()
    if len(text) < 10:
        raise HTTPException(
            status_code=422,
            detail="Please describe the call/message in at least a couple of sentences (10+ chars).",
        )

    ai = analyze_scam_risk(text)
    keywords = quick_keyword_check(text)
    ts = now_iso()

    scam_history.insert(0, {
        "timestamp": ts,
        "risk_level": ai.get("risk_level"),
        "risk_score": ai.get("risk_score"),
        "red_flags": ai.get("red_flags_detected", []),
        "explanation": ai.get("explanation"),
        "snippet": text[:160],
    })
    del scam_history[50:]

    # FEED THE GEO LIVE INCIDENTS for HIGH_RISK_SCAM verdicts — this is
    # the "citizen report → live map dot" loop the demo hinges on.
    if ai.get("risk_level") == "HIGH_RISK_SCAM":
        city_name, lat, lng = random.choice(INDIAN_CITIES)
        # Try to parse a Rs amount from the text (e.g. "transfer 2 lakh")
        amount_match = None
        for pat in [
            r"(?:rs\.?|inr|₹)\s*(\d[\d,]*)\s*(lakh|lac|crore|cr)?",
            r"(\d[\d,]*)\s*(lakh|lac|crore|cr)\b",
        ]:
            import re as _re
            m = _re.search(pat, text, _re.IGNORECASE)
            if m:
                amount_match = m
                break
        amount_lakh = 5.0
        if amount_match:
            try:
                num = float(amount_match.group(1).replace(",", ""))
                unit = (amount_match.group(2) or "").lower()
                if unit in ("crore", "cr"):
                    amount_lakh = num * 100
                elif unit in ("lakh", "lac"):
                    amount_lakh = num
                else:
                    amount_lakh = num / 100000.0  # raw rupees → lakh
            except Exception:
                pass
        live_incidents.insert(0, {
            "id": f"live-{int(datetime.now(timezone.utc).timestamp() * 1000)}",
            "lat": lat + random.uniform(-0.05, 0.05),
            "lng": lng + random.uniform(-0.05, 0.05),
            "city": city_name,
            "incident_type": "digital_arrest",
            "severity": "HIGH",
            "amount_lost_lakh": round(amount_lakh, 2),
            "amount_lost_inr": int(amount_lakh * 100000),
            "reported_at": ts,
            "status": "live_report",
            "source": "citizen_chatbot",
            "snippet": text[:140],
        })
        del live_incidents[100:]

    return {"ai_analysis": ai, "keyword_matches": keywords, "timestamp": ts}


@app.get("/api/scam-history")
def get_scam_history():
    return {"history": scam_history, "count": len(scam_history)}


# ===========================================================================
# Geospatial endpoints (Feature 3)
# ===========================================================================
@app.get("/api/geo/city-stats")
def geo_city_stats():
    cities, _ = get_geo_caches()
    return {
        "cities": cities,
        "national_summary": {
            "total_national_complaints": sum(c["total_complaints"] for c in cities),
            "total_national_amount_crore": round(
                sum(c["total_amount_lost_crore"] for c in cities), 2
            ),
            "cities_at_critical_risk": sum(1 for c in cities if c["risk_level"] == "CRITICAL"),
            "total_active_fraud_rings": sum(c["active_fraud_rings"] for c in cities),
            "cities_monitored": len(cities),
        },
    }


@app.get("/api/geo/incident-points")
def geo_incident_points(city: Optional[str] = None, severity: Optional[str] = None):
    _, pts = get_geo_caches()
    combined = list(pts) + list(live_incidents)
    if city:
        combined = [p for p in combined if p.get("city", "").lower() == city.lower()]
    if severity:
        combined = [p for p in combined if p.get("severity", "").upper() == severity.upper()]
    return {"points": combined, "count": len(combined)}


@app.get("/api/geo/live-incidents")
def geo_live_incidents():
    return {"incidents": live_incidents, "count": len(live_incidents)}


@app.get("/api/geo/priority-dispatch")
def geo_priority_dispatch():
    cities, _ = get_geo_caches()
    top = sorted(cities, key=lambda c: c["priority_rank"])[:5]
    return {"dispatch": [city_stripped(c) for c in top]}


@app.post("/api/geo/simulate-incident")
def geo_simulate_incident():
    """Test-only helper: drops a fake HIGH_RISK_SCAM into the live feed so
    judges can see the live map tick without typing in the chatbot."""
    city_name, lat, lng = random.choice(INDIAN_CITIES)
    ts = now_iso()
    snippet = random.choice([
        "CBI officer demanding Rs 4 lakh to clear Aadhaar-linked money laundering case.",
        "WhatsApp video call from 'cyber cell' asking for OTP to stop arrest warrant.",
        "Customs officer seized a parcel in my name — must pay Rs 1.2 lakh penalty.",
        "Police 'investigation' — transfer Rs 2 lakh to the provided account within 1 hour.",
    ])
    incident = {
        "id": f"sim-{int(datetime.now(timezone.utc).timestamp() * 1000)}",
        "lat": lat + random.uniform(-0.05, 0.05),
        "lng": lng + random.uniform(-0.05, 0.05),
        "city": city_name,
        "incident_type": "digital_arrest",
        "severity": "HIGH",
        "amount_lost_lakh": round(random.uniform(1, 15), 2),
        "amount_lost_inr": int(random.uniform(1, 15) * 100000),
        "reported_at": ts,
        "status": "live_report",
        "source": "demo_simulation",
        "snippet": snippet,
    }
    live_incidents.insert(0, incident)
    del live_incidents[100:]
    return {"ok": True, "incident": incident}


# ===========================================================================
# Currency detection proxy — forwards to the :8001 microservice
# ===========================================================================
@app.post("/api/currency/analyze")
async def currency_analyze(file: UploadFile = File(...)):
    """Forwards the uploaded image to the currency-detection service
    (running on :8001) and returns its full response. The frontend never
    needs to know the second service exists."""
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            files = {"file": (file.filename, await file.read(), file.content_type)}
            r = await client.post(f"{CURRENCY_API}/api/currency/analyze", files=files)
        return r.json()
    except Exception as exc:
        print(f"[currency] Error in proxy: {exc}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=503, detail=f"Currency service unavailable: {exc}")


@app.get("/api/currency/health")
async def currency_health():
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            r = await client.get(f"{CURRENCY_API}/api/currency/health")
        return r.json()
    except Exception as exc:
        return {"ok": False, "error": str(exc), "demo_mode": True}


@app.get("/api/currency/metrics")
async def currency_metrics():
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            r = await client.get(f"{CURRENCY_API}/api/currency/metrics")
        return r.json()
    except Exception as exc:
        return {"ok": False, "error": str(exc)}
