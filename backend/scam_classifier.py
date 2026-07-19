"""
scam_classifier.py

Two layers of analysis for the Citizen Fraud Shield chatbot:

    1. analyze_scam_risk(text)  — Claude API based, returns a structured
       verdict (risk_level, risk_score, red_flags, explanation, action).

    2. quick_keyword_check(text) — Pure-Python regex sweep that catches the
       most common digital-arrest / impersonation / UPI fraud phrases.
       Used as a fast supplementary signal AND as a deterministic
       fallback if the Anthropic API is unavailable during demo.

The module never raises back to the caller — every failure path returns
a SAFE/SUSPICIOUS verdict with a sensible explanation.
"""

from __future__ import annotations

import json
import logging
import os
import re
from datetime import datetime, timezone
from typing import Dict, List

from dotenv import load_dotenv

# Load environment variables from .env (lives in backend/, alongside main.py)
load_dotenv()

log = logging.getLogger("scam_classifier")

# ---------------------------------------------------------------------------
# Tunables — tweak here if the judges want different cut-offs.
# risk_level bands (config option):
#     risk_score >= HIGH_RISK_THRESHOLD    -> HIGH_RISK_SCAM
#     risk_score >= SUSPICIOUS_THRESHOLD   -> SUSPICIOUS
#     else                                -> SAFE
# ---------------------------------------------------------------------------
HIGH_RISK_THRESHOLD = 70
SUSPICIOUS_THRESHOLD = 35

# ---------------------------------------------------------------------------
# Keyword / regex bank — the free, offline, fast signal.
# Each pattern pairs a regex with a friendly description. The descriptions
# are exactly what we surface in the chat "red flags" list when the AI
# fallback is in play.
# ---------------------------------------------------------------------------
KEYWORD_RULES = [
    (r"\bCBI\b", "Caller claims to be from CBI"),
    (r"\bED\b|enforcement directorate", "Caller claims to be from the Enforcement Directorate"),
    (r"\bNIA\b", "Caller references the NIA (National Investigation Agency)"),
    (r"customs\s+offic", "Caller claims to be a Customs officer"),
    (r"\bRBI\b", "Caller claims RBI authority"),
    (r"digital\s+arrest", "Mentions 'digital arrest' (a hallmark of the scam)"),
    (r"\b(?:arrest\s+warrant|arrest\s+notice)\b", "Threatens an arrest warrant"),
    (r"\b(?:case\s+registered|FIR\s+(?:against|lodged))\b", "Threatens an FIR / case against you"),
    (r"aadhaar.{0,40}(crime|case|investigation|fraud)", "Says your Aadhaar is linked to a crime"),
    (r"(do\s+not|don't|never)\s+tell\s+(?:your\s+)?(?:family|wife|husband|friend|anyone)",
     "Demands secrecy — tells you not to contact family/friends"),
    (r"(stay|remain|keep)\s+on\s+(?:the\s+)?video\s*call",
     "Asks you to stay on a video call (social isolation tactic)"),
    (r"(skype|whatsapp|google\s+meet|zoom)\s+(?:video\s+)?call",
     "Demands a WhatsApp/Meet/Skype/Zoom video call"),
    (r"transfer\s+(?:money|amount|funds)|deposit\s+(?:money|amount)",
     "Asks you to transfer or deposit money"),
    (r"\b(?:OTP|one[\s-]?time\s+password|6[\s-]?digit)\b",
     "Asks for an OTP / one-time password"),
    (r"(share|send|give)\s+(?:your\s+)?(?:bank|account)\s*(?:details|number|info)",
     "Asks you to share bank account details"),
    (r"(clear|settle|resolve)\s+(?:your\s+)?name",
     "Claims you can 'clear your name' by paying"),
    (r"(legal\s+action|court\s+case|prison|jail|traffic\s+in\s+narcotics|drugs?\s+case)",
     "Threatens legal action / prison / narcotics case"),
    (r"\bkyc\b", "Asks you to 'update KYC' (a common phishing pretext)"),
    (r"\bUPI\b.{0,40}(?:pin|password)|UPI\s+pin",
     "Asks for your UPI PIN"),
    (r"\bcourier\b.{0,80}(intercept|seized|seizure)", "Claims a courier was seized in your name"),
]


def quick_keyword_check(text: str) -> List[str]:
    """Returns a list of human-readable red flags spotted via local regex."""
    if not text:
        return []
    lowered = text.lower()
    flags: List[str] = []
    for pattern, label in KEYWORD_RULES:
        if re.search(pattern, lowered, flags=re.IGNORECASE):
            flags.append(label)
    # Deduplicate but preserve order
    seen = set()
    unique = []
    for flag in flags:
        if flag not in seen:
            seen.add(flag)
            unique.append(flag)
    return unique


# ---------------------------------------------------------------------------
# Claude (Anthropic) analysis layer.
# ---------------------------------------------------------------------------
SYSTEM_PROMPT = """You are **FraudShield-AI**, an expert analyst specialising in
Indian cyber-fraud patterns — especially "digital arrest" scams, CBI/ED/RBI
impersonation, UPI phishing, OTP theft, and investment/app scams.

You will receive a plain-text description (or transcript) of a phone call,
message, or conversation that an Indian citizen received. Analyse it strictly
against the red-flag categories below and respond with **one valid JSON
object** and nothing else (no prose, no markdown fences).

RED-FLAG CATEGORIES
-------------------
1. AUTHORITY_IMPERSONATION — claims of being CBI, ED, NIA, customs, RBI,
   police, narcotics bureau, "cyber cell", court, courier company, etc.
2. URGENCY / INTIMIDATION — threats of immediate arrest, warrants, frozen
   accounts, drug charges, deportation, FIR in the next hour, etc.
3. ISOLATION — instructs the victim NOT to tell family/friends, to stay on
   video call for hours, to disconnect from other people.
4. FINANCIAL_REQUEST — asks to transfer money, share OTP, share UPI PIN,
   share card/CVV, share Aadhaar, click a link to "settle" anything, or pay
   to "clear name".
5. LEGITIMACY_RED_FLAG — anything that real agencies never do (no real
   agency arrests over Skype/WhatsApp video, no agency demands UPI
   transfers to "settle" cases, etc.).

OUTPUT SCHEMA (return EXACTLY this JSON, no extra keys, no trailing text):
{
  "risk_level": "SAFE" | "SUSPICIOUS" | "HIGH_RISK_SCAM",
  "risk_score": <integer 0..100>,
  "red_flags_detected": [<plain-English sentence>, ...],
  "explanation": "<2-3 sentence plain-language summary>",
  "recommended_action": "<specific next step, must include 1930 if HIGH_RISK>"
}

SCORING GUIDE
- 0-29   -> SAFE
- 30-69  -> SUSPICIOUS
- 70-100 -> HIGH_RISK_SCAM

The more distinct red-flag categories are present and the more aggressive
the pressure tactics, the higher the score. A single mild request is low;
multiple categories combined with threats + payment demand must approach
or exceed 70.

----- FEW-SHOT EXAMPLE 1 -----
INPUT: "Hi sir I am calling from CBI. Your Aadhaar number is linked to a
drug trafficking case in Mumbai. A warrant has been issued. You must stay
on this video call for 8 hours while we investigate. Do not tell your wife.
You can settle this by transferring Rs 2 lakh to the account number I will
share. Share the OTP I just sent to your phone."

OUTPUT:
{"risk_level":"HIGH_RISK_SCAM","risk_score":98,"red_flags_detected":[
  "Caller claims to be from CBI",
  "Says your Aadhaar is linked to a crime",
  "Threatens an arrest warrant",
  "Asks you to stay on a video call for hours",
  "Demands secrecy — tells you not to contact family",
  "Asks you to transfer money",
  "Asks for an OTP"],
 "explanation":"This is a textbook digital-arrest scam. The caller is
   impersonating the CBI, threatening an immediate warrant, forcing the
   victim to stay on a video call, demanding secrecy from family, and
   asking for a money transfer plus an OTP.",
 "recommended_action":"Hang up immediately. Real CBI officers never arrest
   over Skype/WhatsApp or ask for money or OTPs. Call 1930 (Indian Cyber
   Crime Helpline) and report this number."}
----- END EXAMPLE 1 -----

----- FEW-SHOT EXAMPLE 2 -----
INPUT: "Hello, your Amazon Prime subscription of Rs 499 has expired and
will auto-renew tomorrow. If you want to cancel please press 1."

OUTPUT:
{"risk_level":"SUSPICIOUS","risk_score":42,"red_flags_detected":[
  "Unsolicited subscription-renewal notice",
  "Auto-renewal pressure tactic"],
 "explanation":"This is a classic subscription-renewal phishing call. The
   threat is low but the call is unsolicited and creating artificial
   urgency to renew or cancel a service you may not even have.",
 "recommended_action":"Hang up. Open the official app/website directly and
   verify your subscription status. Never share payment details on an
   inbound call."}
----- END EXAMPLE 2 -----

----- FEW-SHOT EXAMPLE 3 -----
INPUT: "Hey, could you call me back on the office landline? I lost my
phone. Want to catch up this weekend."

OUTPUT:
{"risk_level":"SAFE","risk_score":5,"red_flags_detected":[],
 "explanation":"This is a normal, low-pressure social message with none of
   the typical scam patterns.",
 "recommended_action":"No action needed. If unsure, call them back on a
   number you already trust."}
----- END EXAMPLE 3 -----

Now analyse the citizen's transcript and respond with ONLY the JSON.
"""


def _parse_score(val) -> int:
    """Safely parse a risk score from int, float, string, tuple, or list."""
    try:
        if isinstance(val, (list, tuple)):
            val = val[0] if val else 0
        if isinstance(val, str):
            digits = re.findall(r'\d+', val)
            val = digits[0] if digits else 0
        return max(0, min(100, int(val)))
    except Exception:
        return 0


def _band(score) -> str:
    """Map a numeric score to one of the three risk buckets."""
    s = _parse_score(score)
    if s >= HIGH_RISK_THRESHOLD:
        return "HIGH_RISK_SCAM"
    if s >= SUSPICIOUS_THRESHOLD:
        return "SUSPICIOUS"
    return "SAFE"


# Severity-weighted scoring for the offline fallback. Each category is
# given a weight; if *any* authority-impersonation + a threat appear
# together the score should immediately jump into HIGH_RISK_SCAM.
CATEGORY_WEIGHTS = {
    "AUTHORITY_IMPERSONATION": 30,
    "URGENCY": 25,
    "ISOLATION": 20,
    "FINANCIAL_REQUEST": 35,
    "LEGITIMACY_RED_FLAG": 15,
}

CATEGORY_PATTERNS = {
    "AUTHORITY_IMPERSONATION": [
        r"\bCBI\b", r"\bED\b|enforcement directorate", r"\bNIA\b",
        r"customs\s+offic", r"\bRBI\b", r"cyber\s*cell",
    ],
    "URGENCY": [
        r"\b(?:arrest\s+warrant|arrest\s+notice)\b",
        r"\b(?:case\s+registered|FIR\s+(?:against|lodged))\b",
        r"(legal\s+action|court\s+case|prison|jail|traffic\s+in\s+narcotics|drugs?\s+case)",
    ],
    "ISOLATION": [
        r"(do\s+not|don't|never)\s+tell\s+(?:your\s+)?(?:family|wife|husband|friend|anyone)",
        r"(stay|remain|keep)\s+on\s+(?:the\s+)?video\s*call",
        r"(skype|whatsapp|google\s+meet|zoom)\s+(?:video\s+)?call",
    ],
    "FINANCIAL_REQUEST": [
        r"transfer\s+(?:money|amount|funds)|deposit\s+(?:money|amount)",
        r"\b(?:OTP|one[\s-]?time\s+password|6[\s-]?digit)\b",
        r"(share|send|give)\s+(?:your\s+)?(?:bank|account)\s*(?:details|number|info)",
        r"UPI\s+pin",
        r"\bkyc\b",
    ],
    "LEGITIMACY_RED_FLAG": [
        r"digital\s+arrest",
        r"aadhaar.{0,40}(crime|case|investigation|fraud)",
        r"(clear|settle|resolve)\s+(?:your\s+)?name",
    ],
}


def _category_hits(text: str) -> Dict[str, List[str]]:
    lowered = text.lower()
    hits = {}
    for cat, patterns in CATEGORY_PATTERNS.items():
        matches = []
        for p in patterns:
            if re.search(p, lowered, flags=re.IGNORECASE):
                matches.append(p)
        if matches:
            hits[cat] = matches
    return hits


def _fallback_from_keywords(text: str, reason: str) -> Dict:
    """
    Build a fully-formed verdict from the local keyword engine alone.
    Used when Anthropic is missing, call fails, or JSON parsing fails.
    """
    flags = quick_keyword_check(text)
    hits = _category_hits(text)
    score = sum(CATEGORY_WEIGHTS[c] for c in hits)
    # Multi-category bonus — the more distinct red-flag categories, the
    # higher the score (combo attacks are far more convincing).
    if len(hits) >= 3:
        score += 15
    if len(hits) >= 4:
        score += 10
    score = min(100, score)
    level = _band(score)
    if level == "HIGH_RISK_SCAM":
        action = ("Hang up immediately. Real agencies never arrest over "
                  "video call or ask for money/OTPs. Report at "
                  "cybercrime.gov.in or call 1930.")
        explanation = (f"Local offline check found {len(flags)} strong scam "
                       f"pattern(s) including {flags[0].lower() if flags else 'common scam phrases'}. "
                       f"This looks like a classic Indian digital-arrest / "
                       f"impersonation scam ({reason}).")
    elif level == "SUSPICIOUS":
        action = ("Don't share any personal or financial details. Call back "
                  "the official number listed on the agency's website, not "
                  "the one in the message.")
        explanation = ("We found 1-2 patterns that show up in scams. The "
                       "exchange may not be a confirmed scam, but it deserves "
                       "caution.")
    else:
        action = "No action required. Stay alert for follow-up requests."
        explanation = ("No digital-arrest or impersonation patterns were "
                       "spotted. Always verify identity if money is requested.")
    return {
        "risk_level": level,
        "risk_score": int(score),
        "red_flags_detected": flags,
        "explanation": explanation,
        "recommended_action": action,
        "engine": "offline-keyword-fallback",
    }


def _strip_code_fences(raw: str) -> str:
    """Strip ```json ... ``` or ``` ... ``` fences from Claude's reply."""
    raw = raw.strip()
    if raw.startswith("```"):
        # drop the opening fence (```json or ```)
        first_newline = raw.find("\n")
        if first_newline != -1:
            raw = raw[first_newline + 1:]
        # drop closing fence
        if raw.endswith("```"):
            raw = raw[:-3]
    return raw.strip()


def _claude_analyze(text: str) -> Dict:
    """Make the actual Anthropic call. Raises on any failure."""
    import anthropic  # imported lazily so the module loads even without the SDK

    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        raise RuntimeError("ANTHROPIC_API_KEY not set in environment")
    client = anthropic.Anthropic(api_key=api_key)

    message = client.messages.create(
        model="claude-3-5-sonnet-latest",
        max_tokens=900,
        system=SYSTEM_PROMPT,
        messages=[
            {
                "role": "user",
                "content": f"Analyse the following citizen-reported transcript:\n\n"
                           f"\"\"\"\n{text}\n\"\"\"",
            }
        ],
    )
    raw_text = message.content[0].text if message.content else ""
    cleaned = _strip_code_fences(raw_text)
    result = json.loads(cleaned)
    result.setdefault("engine", "claude")
    return result


def _gemini_analyze(text: str) -> Dict:
    """Google Gemini REST client to bypass gRPC networking limitations in sandboxes. Raises on any failure."""
    import urllib.request
    import json

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY not set in environment")

    model_name = os.getenv("GEMINI_MODEL", "gemini-flash-latest")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"

    payload = {
        "contents": [
            {
                "parts": [
                    {
                        "text": f"SYSTEM INSTRUCTION:\n{SYSTEM_PROMPT}\n\nAnalyse the following citizen-reported transcript:\n\n\"\"\"\n{text}\n\"\"\""
                    }
                ]
            }
        ],
        "generationConfig": {
            "maxOutputTokens": 900,
            "temperature": 0.0
        }
    }

    headers = {
        "Content-Type": "application/json"
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST"
    )

    with urllib.request.urlopen(req, timeout=5) as response:
        res = json.loads(response.read().decode("utf-8"))
        raw_text = res['candidates'][0]['content']['parts'][0]['text']

    cleaned = _strip_code_fences(raw_text)
    result = json.loads(cleaned)
    result.setdefault("engine", "gemini-rest")
    return result


def analyze_scam_risk(conversation_text: str) -> Dict:
    """
    Public entry point. Always returns a dict that conforms to the
    output schema (risk_level/risk_score/red_flags_detected/explanation/
    recommended_action). Never raises.
    """
    if not conversation_text or len(conversation_text.strip()) < 10:
        return {
            "risk_level": "SUSPICIOUS",
            "risk_score": 0,
            "red_flags_detected": [],
            "explanation": "We need a bit more detail — please describe what "
                           "the caller or message actually said (at least a "
                           "couple of sentences).",
            "recommended_action": "Type a longer description and try again.",
            "engine": "input-validation",
        }

    # If Anthropic API key is configured, attempt Claude first
    if os.getenv("ANTHROPIC_API_KEY"):
        try:
            result = _claude_analyze(conversation_text)
            score = _parse_score(result.get("risk_score", 0))
            result["risk_score"] = score
            result["risk_level"] = str(result.get("risk_level", _band(score))).strip()
            result["red_flags_detected"] = list(result.get("red_flags_detected", []))
            result["explanation"] = str(result.get("explanation", "")).strip()
            result["recommended_action"] = str(
                result.get("recommended_action", "Stay alert and verify identity before sharing details.")
            ).strip()
            if result["risk_level"] == "HIGH_RISK_SCAM" and "1930" not in result["recommended_action"]:
                result["recommended_action"] += " Report at 1930 (cybercrime.gov.in)."
            return result
        except Exception as exc:  # noqa: BLE001
            log.warning("Claude analysis failed (%s) — trying Gemini next.", exc)

    # Fast Gemini REST API route
    try:
        result = _gemini_analyze(conversation_text)
        score = _parse_score(result.get("risk_score", 0))
        result["risk_score"] = score
        result["risk_level"] = str(result.get("risk_level", _band(score))).strip()
        result["red_flags_detected"] = list(result.get("red_flags_detected", []))
        result["explanation"] = str(result.get("explanation", "")).strip()
        result["recommended_action"] = str(
            result.get("recommended_action", "Stay alert and verify identity before sharing details.")
        ).strip()
        if result["risk_level"] == "HIGH_RISK_SCAM" and "1930" not in result["recommended_action"]:
            result["recommended_action"] += " Report at 1930 (cybercrime.gov.in)."
        return result
    except Exception as exc2:  # noqa: BLE001
        log.warning("Gemini analysis failed (%s) — falling back to keyword engine.", exc2)
        return _fallback_from_keywords(conversation_text, reason=str(exc2)[:120])


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()
