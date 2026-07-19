"""
channel_router.py

FastAPI router exposing multi-channel access endpoints. Handles session initialization,
incoming message routing, scam classification wrapping, entity extraction,
guided report generation, and regional language translations.
"""

import os
import time
import logging
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Request, Body, Form
from pydantic import BaseModel, Field

from multichannel import session_store
from multichannel import entity_extractor
from multichannel import report_generator
from multichannel import language
import scam_classifier

log = logging.getLogger("channel_router")

router = APIRouter()

class SessionRequest(BaseModel):
    channel: str = Field(..., description="Channel name: 'web', 'telegram', or 'whatsapp'")
    meta: Optional[Dict[str, Any]] = Field(default=None, description="Optional metadata (e.g. telegram chat ID)")

class MessageRequest(BaseModel):
    session_id: str = Field(..., description="Active session UUID")
    text: str = Field(..., description="Message text from citizen")

@router.post("/session")
def create_channel_session(payload: SessionRequest):
    """Initializes a new session for a channel."""
    channel = payload.channel.strip().lower()
    if channel not in ["web", "telegram", "whatsapp"]:
        raise HTTPException(status_code=400, detail="Invalid channel. Must be 'web', 'telegram', or 'whatsapp'")
        
    session_id = session_store.create_session(channel=channel, meta=payload.meta)
    return {
        "session_id": session_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    }

@router.post("/message")
def process_channel_message(payload: MessageRequest):
    """Processes a message from a channel: classifies it, extracts entities, and generates reports."""
    text = (payload.text or "").strip()
    
    # 422 mirror validation
    if len(text) < 10:
        raise HTTPException(
            status_code=422,
            detail="Please describe the call/message in at least a couple of sentences (10+ chars)."
        )
        
    session = session_store.get_session(payload.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Active session not found or expired.")
        
    # 1. Run classifier (reusing teammate's public functions)
    ai_analysis = scam_classifier.analyze_scam_risk(text)
    keyword_matches = scam_classifier.quick_keyword_check(text)
    ts = scam_classifier.now_iso()
    
    # 2. Regional language translation wrapper (P1 stretch goal)
    lang_code, translated_explanation = language.detect_and_respond(text, ai_analysis.get("explanation", ""))
    _, translated_action = language.detect_and_respond(text, ai_analysis.get("recommended_action", ""))
    if lang_code in ["hi", "kn"]:
        ai_analysis["explanation"] = translated_explanation
        ai_analysis["recommended_action"] = translated_action
        session["lang"] = lang_code

    # 3. Append to session history
    session["history"].append({"role": "user", "text": text, "ts": ts})
    session["history"].append({"role": "assistant", "text": ai_analysis.get("explanation", ""), "ts": ts})
    
    # 4. Handle high risk verdict: guided report & geo live feed
    guided_report = None
    if ai_analysis.get("risk_level") == "HIGH_RISK_SCAM":
        # Increment high-risk stats counter
        session_store.increment_high_risk()
        
        # Entity extraction
        entities = entity_extractor.extract_all_entities(text)
        
        # Guided NCRP report generation
        guided_report = report_generator.build_report(
            text=text,
            ai_analysis=ai_analysis,
            entities=entities,
            channel=session["channel"]
        )
        
        # Dynamically append to main backend's geo live feed list
        try:
            import main
            import random
            from geo_data_generator import INDIAN_CITIES
            
            # Match city name from text if possible
            city_name, lat, lng = random.choice(INDIAN_CITIES)
            for c_name, c_lat, c_lng in INDIAN_CITIES:
                if c_name.lower() in text.lower():
                    city_name, lat, lng = c_name, c_lat, c_lng
                    session["city"] = city_name
                    break
            
            # Parse rupee amount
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
                        amount_lakh = num / 100000.0
                except Exception:
                    pass
            
            incident = {
                "id": f"live-channel-{int(time.time() * 1000)}",
                "lat": lat + random.uniform(-0.05, 0.05),
                "lng": lng + random.uniform(-0.05, 0.05),
                "city": city_name,
                "incident_type": "digital_arrest",
                "severity": "HIGH",
                "amount_lost_lakh": round(amount_lakh, 2),
                "amount_lost_inr": int(amount_lakh * 100000),
                "reported_at": ts,
                "status": "live_report",
                "source": f"citizen_{session['channel']}",
                "snippet": text[:140]
            }
            main.live_incidents.insert(0, incident)
            del main.live_incidents[100:]
        except Exception as e:
            log.warning("Could not link channel message to main geo feed: %s", e)

    return {
        "ai_analysis": ai_analysis,
        "keyword_matches": keyword_matches,
        "guided_report": guided_report,
        "timestamp": ts
    }

@router.get("/stats")
def get_channel_statistics():
    """Returns channel usage statistics."""
    return session_store.get_stats()

@router.post("/whatsapp/webhook")
def whatsapp_webhook(
    From: Optional[str] = Form(None),
    Body: Optional[str] = Form(None)
):
    """
    Twilio WhatsApp webhook stub. Wired to accept a standard Twilio payload contract.
    Gated behind WHATSAPP_ENABLED env flag.
    """
    from fastapi import Response
    
    whatsapp_enabled = os.getenv("WHATSAPP_ENABLED", "false").lower() == "true"
    if not whatsapp_enabled:
        twiml_response = (
            "<Response>\n"
            "  <Message>FraudShield AI WhatsApp Integration is currently offline. "
            "Please use our Web Widget or Telegram Bot for analysis.</Message>\n"
            "</Response>"
        )
        return Response(content=twiml_response, media_type="text/xml")
    
    # If enabled, execute pipeline:
    # 1. From (e.g. 'whatsapp:+919876543210') -> Session
    # 2. Body -> analyze_scam_risk()
    # 3. Form TwiML with result
    sender = From or "Unknown"
    text = Body or ""
    print(f"[whatsapp-webhook] Received message from: {sender}, body: {text}")
    
    if len(text) < 10:
        twiml_response = (
            "<Response>\n"
            "  <Message>Please describe the suspicious message or call in detail "
            "(at least 10 characters) so we can analyze it.</Message>\n"
            "</Response>"
        )
        print(f"[whatsapp-webhook] Returning short text error: {twiml_response}")
        return Response(content=twiml_response, media_type="text/xml")
        
    # Get or create WhatsApp session
    session = session_store.get_session(sender)
    if not session:
        now = time.time()
        session_store._sessions[sender] = {
            "session_id": sender,
            "channel": "whatsapp",
            "history": [],
            "created_at": now,
            "last_active": now,
            "city": None,
            "lang": "en",
            "meta": {}
        }
        session = session_store._sessions[sender]
        
    ai_analysis = scam_classifier.analyze_scam_risk(text)
    risk_level = ai_analysis.get("risk_level", "SAFE")
    explanation = ai_analysis.get("explanation", "")
    action = ai_analysis.get("recommended_action", "")
    ts = scam_classifier.now_iso()
    
    # Append to history
    session["history"].append({"role": "user", "text": text, "ts": ts})
    session["history"].append({"role": "assistant", "text": explanation, "ts": ts})
    
    # Log incident to main map and dashboard if high risk
    if risk_level == "HIGH_RISK_SCAM":
        session_store.increment_high_risk()
        try:
            import main
            import random
            from geo_data_generator import INDIAN_CITIES
            
            # match city
            city_name, lat, lng = random.choice(INDIAN_CITIES)
            for c_name, c_lat, c_lng in INDIAN_CITIES:
                if c_name.lower() in text.lower():
                    city_name, lat, lng = c_name, c_lat, c_lng
                    session["city"] = city_name
                    break
            
            # Parse rupee amount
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
                       amount_lakh = num / 100000.0
                except Exception:
                    pass
            
            incident = {
                "id": f"live-channel-{int(time.time() * 1000)}",
                "lat": lat + random.uniform(-0.05, 0.05),
                "lng": lng + random.uniform(-0.05, 0.05),
                "city": city_name,
                "incident_type": "digital_arrest",
                "severity": "HIGH",
                "amount_lost_lakh": round(amount_lakh, 2),
                "amount_lost_inr": int(amount_lakh * 100000),
                "reported_at": ts,
                "status": "live_report",
                "source": "citizen_whatsapp",
                "snippet": text[:140]
            }
            main.live_incidents.insert(0, incident)
            del main.live_incidents[100:]
        except Exception as e:
            log.warning("Could not link whatsapp message to main geo feed: %s", e)
            
    import html
    risk_emoji = "🔴" if risk_level == "HIGH_RISK_SCAM" else "🟡" if risk_level == "SUSPICIOUS" else "🟢"
    
    reply = (
        f"{risk_emoji} *FraudShield AI Verdict:* {risk_level}\n\n"
        f"ℹ️ *Analysis:* {explanation}\n\n"
        f"🚨 *Next Steps:* {action}"
    )
    
    escaped_reply = html.escape(reply)
    twiml_response = (
        f"<Response>\n"
        f"  <Message>{escaped_reply}</Message>\n"
        f"</Response>"
    )
    return Response(content=twiml_response, media_type="text/xml")

class IncidentLogRequest(BaseModel):
    channel: str
    text: str
    session_id: str
    risk_level: str
    ts: str

@router.post("/log-incident")
def log_channel_incident(payload: IncidentLogRequest):
    # Get or create session
    session = session_store.get_session(payload.session_id)
    if not session:
        now = time.time()
        session_store._sessions[payload.session_id] = {
            "session_id": payload.session_id,
            "channel": payload.channel,
            "history": [],
            "created_at": now,
            "last_active": now,
            "city": None,
            "lang": "en",
            "meta": {}
        }
        session = session_store._sessions[payload.session_id]
        
    # Increment high risk stats
    if payload.risk_level == "HIGH_RISK_SCAM":
        session_store.increment_high_risk()
        
        # log to live incidents list
        try:
            import main
            import random
            from geo_data_generator import INDIAN_CITIES
            
            # match city
            city_name, lat, lng = random.choice(INDIAN_CITIES)
            for c_name, c_lat, c_lng in INDIAN_CITIES:
                if c_name.lower() in payload.text.lower():
                    city_name, lat, lng = c_name, c_lat, c_lng
                    session["city"] = city_name
                    break
            
            # Parse rupee amount
            amount_match = None
            for pat in [
                r"(?:rs\.?|inr|₹)\s*(\d[\d,]*)\s*(lakh|lac|crore|cr)?",
                r"(\d[\d,]*)\s*(lakh|lac|crore|cr)\b",
            ]:
                import re as _re
                m = _re.search(pat, payload.text, _re.IGNORECASE)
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
                       amount_lakh = num / 100000.0
                except Exception:
                    pass
            
            incident = {
                "id": f"live-channel-{int(time.time() * 1000)}",
                "lat": lat + random.uniform(-0.05, 0.05),
                "lng": lng + random.uniform(-0.05, 0.05),
                "city": city_name,
                "incident_type": "digital_arrest",
                "severity": "HIGH",
                "amount_lost_lakh": round(amount_lakh, 2),
                "amount_lost_inr": int(amount_lakh * 100000),
                "reported_at": payload.ts,
                "status": "live_report",
                "source": f"citizen_{payload.channel}",
                "snippet": payload.text[:140]
            }
            main.live_incidents.insert(0, incident)
            del main.live_incidents[100:]
        except Exception as e:
            log.warning("Could not link channel message to main geo feed: %s", e)
            
    return {"status": "success"}


@router.post("/clear-incidents")
def clear_channel_incidents():
    """Clears all citizen and demo channel incidents from the live feed."""
    import main
    main.live_incidents = [
        inc for inc in main.live_incidents 
        if not (inc.get("source", "").startswith("citizen_") or inc.get("source", "").startswith("demo_"))
    ]
    return {"status": "cleared", "remaining": len(main.live_incidents)}
