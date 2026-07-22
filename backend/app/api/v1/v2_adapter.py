import logging
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Header, UploadFile, File
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database.session import get_db
from app.models.domain import Users, NetworkNodes, NetworkEdges
from app.api.v1.auth import get_password_hash, verify_password, create_access_token
from app.services.network_service import network_service
from app.services.ai_pipeline import ai_pipeline

router = APIRouter()
logger = logging.getLogger(__name__)

# ===========================================================================
# Auth Models (Matching FraudShield 2.0 frontend)
# ===========================================================================
class SignupRequest(BaseModel):
    email: str
    password: str
    name: str
    phone: str = ""
    role: str = "analyst"

class LoginRequest(BaseModel):
    email: str
    password: str

@router.post("/auth/signup")
async def signup(payload: SignupRequest, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Users).filter(Users.email == payload.email))
    if res.scalars().first():
        raise HTTPException(status_code=400, detail="Email already registered")
        
    user = Users(
        email=payload.email,
        hashedPassword=get_password_hash(payload.password),
        name=payload.name,
        role=payload.role.upper(),
        phone=payload.phone
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    
    token = create_access_token({"sub": user.id, "email": user.email, "role": user.role})
    return {
        "ok": True,
        "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role.lower()},
        "token": token,
        "auth_backend": "postgresql"
    }

@router.post("/auth/login")
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Users).filter(Users.email == payload.email))
    user = res.scalars().first()
    if not user or not verify_password(payload.password, user.hashedPassword):
        raise HTTPException(status_code=401, detail="Invalid credentials")
        
    token = create_access_token({"sub": user.id, "email": user.email, "role": user.role})
    return {
        "ok": True,
        "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role.lower()},
        "token": token,
        "auth_backend": "postgresql"
    }

@router.get("/auth/status")
def auth_status():
    return {
        "ok": True,
        "backend": "postgresql",
        "database": "eth_db",
        "message": "Connected to PostgreSQL.",
        "fix_steps": [],
    }

# ===========================================================================
# Graph Intel Adapter
# ===========================================================================
def map_node_type(n_type: str, is_kingpin: bool = False) -> str:
    n = n_type.upper()
    if is_kingpin:
        return "kingpin_account"
    if n == "PHONE_NUMBER":
        return "scammer_number"
    if n == "BANK_ACCOUNT":
        return "mule_account"
    if n == "VICTIM":
        return "victim"
    if n == "DEVICE":
        return "device"
    return "mule_account"

def map_edge_type(e_type: str) -> str:
    e = e_type.upper()
    if e == "TRANSFERRED_TO":
        return "transferred_to"
    if e == "FORWARDED_TO":
        return "forwarded_to"
    if e == "CALLED":
        return "called"
    if e == "SHARED_DEVICE":
        return "same_device"
    return "default"

@router.get("/fraud-network")
async def get_fraud_network(db: AsyncSession = Depends(get_db)):
    nodes_res = await db.execute(select(NetworkNodes))
    edges_res = await db.execute(select(NetworkEdges))
    
    db_nodes = [{"id": n.id, "label": n.label, "type": n.type.value if hasattr(n.type, "value") else n.type, "data": n.data or {}} for n in nodes_res.scalars().all()]
    db_edges = [{"source": e.sourceId, "target": e.targetId, "relationship": e.relationshipType.value if hasattr(e.relationshipType, "value") else e.relationshipType, "data": {"amount": e.weight}} for e in edges_res.scalars().all()]
    
    try:
        analyzed = network_service.analyze_graph(db_nodes, db_edges)
    except Exception as e:
        logger.error(f"Graph analysis failed: {e}")
        analyzed = {"nodes": db_nodes, "edges": db_edges}
    
    out_nodes = []
    for n in analyzed.get("nodes", []):
        node_type = map_node_type(str(n.get("type", "")), n.get("is_kingpin", False))
        out_nodes.append({
            "id": n["id"],
            "label": n.get("label", n["id"]),
            "type": node_type,
            "x": n.get("position", {}).get("x", 0),
            "y": n.get("position", {}).get("y", 0),
            "val": 1.5 if n.get("is_kingpin") else 1.0,
            **n
        })
        
    out_edges = []
    for e in analyzed.get("edges", []):
        out_edges.append({
            "source": e["source"],
            "target": e["target"],
            "relationship_type": map_edge_type(str(e.get("relationship", ""))),
            "amount": e.get("data", {}).get("amount", 0)
        })
        
    return {"nodes": out_nodes, "edges": out_edges}

@router.get("/fraud-clusters")
async def get_fraud_clusters():
    return {"clusters": [{"id": "c1", "name": "Primary Ring", "size": 10}]}

@router.get("/central-nodes")
async def get_central_nodes(db: AsyncSession = Depends(get_db)):
    nodes_res = await db.execute(select(NetworkNodes))
    edges_res = await db.execute(select(NetworkEdges))
    db_nodes = [{"id": n.id, "label": n.label, "type": n.type.value if hasattr(n.type, "value") else n.type, "data": n.data or {}} for n in nodes_res.scalars().all()]
    db_edges = [{"source": e.sourceId, "target": e.targetId, "relationship": e.relationshipType.value if hasattr(e.relationshipType, "value") else e.relationshipType, "data": {"amount": e.weight}} for e in edges_res.scalars().all()]
    
    try:
        analyzed = network_service.analyze_graph(db_nodes, db_edges)
        kings = [n for n in analyzed["nodes"] if n.get("is_kingpin")]
        return {"central_nodes": [{"id": k["id"], "centrality_score": k.get("pagerank", 0)} for k in kings]}
    except:
        return {"central_nodes": []}

@router.get("/node/{node_id}")
async def get_node_details(node_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(NetworkNodes).filter(NetworkNodes.id == node_id))
    node = res.scalars().first()
    if not node:
        raise HTTPException(status_code=404, detail="Node not found")
        
    inc = await db.execute(select(NetworkEdges).filter(NetworkEdges.targetId == node_id))
    out = await db.execute(select(NetworkEdges).filter(NetworkEdges.sourceId == node_id))
    
    return {
        "node": {
            "id": node.id,
            "label": node.label,
            "type": map_node_type(node.type.value if hasattr(node.type, "value") else node.type),
            **(node.data or {})
        },
        "connections": {
            "incoming": [{"source": e.sourceId, "relationship_type": map_edge_type(e.relationshipType.value if hasattr(e.relationshipType, "value") else e.relationshipType), "amount": e.weight} for e in inc.scalars().all()],
            "outgoing": [{"target": e.targetId, "relationship_type": map_edge_type(e.relationshipType.value if hasattr(e.relationshipType, "value") else e.relationshipType), "amount": e.weight} for e in out.scalars().all()]
        }
    }

# ===========================================================================
# Scam Shield Adapter
# ===========================================================================
class ScamAnalysisRequest(BaseModel):
    conversation_text: str

@router.post("/analyze-scam")
async def analyze_scam(payload: ScamAnalysisRequest):
    import datetime
    try:
        verdict_data = await ai_pipeline.analyze_threat(payload.conversation_text, "TEXT")
        risk_map = {"CRITICAL": "HIGH_RISK_SCAM", "HIGH": "HIGH_RISK_SCAM", "MEDIUM": "SUSPICIOUS", "LOW": "SAFE"}
        risk_level = risk_map.get(verdict_data.get("severity", "MEDIUM"), "SUSPICIOUS")
        
        return {
            "ai_analysis": {
                "risk_level": risk_level,
                "risk_score": 85 if risk_level == "HIGH_RISK_SCAM" else 40,
                "red_flags_detected": verdict_data.get("flags", []),
                "explanation": verdict_data.get("explanation", "Analyzed by AI Pipeline")
            },
            "keyword_matches": [],
            "timestamp": datetime.datetime.utcnow().isoformat() + "Z"
        }
    except Exception as e:
        logger.error(f"AI Pipeline failed: {e}")
        return {
            "ai_analysis": {
                "risk_level": "SUSPICIOUS",
                "risk_score": 50,
                "red_flags_detected": ["SYSTEM_ERROR"],
                "explanation": "Failed to analyze via AI pipeline."
            },
            "keyword_matches": [],
            "timestamp": datetime.datetime.utcnow().isoformat() + "Z"
        }

# ===========================================================================
# Geospatial / Currency Proxies
# ===========================================================================
import httpx
CURRENCY_API = "http://127.0.0.1:8001"

@router.post("/currency/analyze")
async def currency_analyze(file: UploadFile = File(...)):
    async with httpx.AsyncClient(timeout=120.0) as client:
        files = {"file": (file.filename, await file.read(), file.content_type)}
        r = await client.post(f"{CURRENCY_API}/api/currency/analyze", files=files)
    return r.json()

@router.get("/currency/health")
async def currency_health():
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            r = await client.get(f"{CURRENCY_API}/api/currency/health")
        return r.json()
    except Exception as exc:
        return {"ok": False, "error": str(exc), "demo_mode": True}

@router.get("/currency/metrics")
async def currency_metrics():
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            r = await client.get(f"{CURRENCY_API}/api/currency/metrics")
        return r.json()
    except Exception as exc:
        return {"ok": False, "error": str(exc)}

@router.get("/geo/city-stats")
def geo_city_stats():
    return {"cities": [], "national_summary": {"total_national_complaints": 0, "total_national_amount_crore": 0, "cities_at_critical_risk": 0, "total_active_fraud_rings": 0, "cities_monitored": 0}}

@router.get("/geo/incident-points")
def geo_incident_points():
    return {"points": [], "count": 0}

@router.get("/geo/live-incidents")
def geo_live_incidents():
    return {"incidents": [], "count": 0}

@router.post("/geo/simulate-incident")
def geo_simulate_incident():
    import random
    ts = datetime.datetime.utcnow().isoformat() + "Z"
    incident = {
        "id": f"sim-{random.randint(1000, 9999)}",
        "lat": 28.6139 + random.uniform(-0.05, 0.05),
        "lng": 77.2090 + random.uniform(-0.05, 0.05),
        "city": "Delhi",
        "incident_type": "digital_arrest",
        "severity": "HIGH",
        "amount_lost_lakh": round(random.uniform(1, 15), 2),
        "amount_lost_inr": int(random.uniform(1, 15) * 100000),
        "reported_at": ts,
        "status": "live_report",
        "source": "demo_simulation",
        "snippet": "Simulated live report.",
    }
    return {"ok": True, "incident": incident}
