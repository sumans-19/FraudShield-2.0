"""
language.py

Language detection and translation helper for FraudShield AI.
Translates guidance responses into Hindi (hi) and Kannada (kn) using Claude/Gemini,
with a fallback to the original English content.
"""

import os
import json
import logging

log = logging.getLogger("language")

TRANSLATION_PROMPT = """You are a calm, professional translator.
Translate the following cyber-fraud safety advisory text into the target language.
Keep the tone reassuring, simple, and direct. Do not add any extra explanations or formatting.
Only return the translated text.

Target Language: {target_lang}
Advisory to Translate:
\"\"\"{advisory_text}\"\"\"

Translation:"""

DETECTION_PROMPT = """Analyze the following text and determine its language.
Supported language codes:
- "hi" for Hindi
- "kn" for Kannada
- "en" for English (or any other language)

Only return one of these language codes as a raw string (e.g., "hi", "kn", "en"). Do not write anything else.

Text:
\"\"\"{text}\"\"\""""

def _claude_call(prompt: str, max_tokens: int = 400) -> str:
    """Invokes Claude (Anthropic) with the given prompt."""
    import anthropic
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        raise RuntimeError("ANTHROPIC_API_KEY not set")
    
    client = anthropic.Anthropic(api_key=api_key)
    message = client.messages.create(
        model="claude-3-5-sonnet-latest",
        max_tokens=max_tokens,
        messages=[{"role": "user", "content": prompt}]
    )
    return message.content[0].text.strip() if message.content else ""

def _gemini_call(prompt: str, max_tokens: int = 400) -> str:
    """Invokes Gemini as a fallback with the given prompt via REST API."""
    import urllib.request
    import json

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY not set")

    model_name = os.getenv("GEMINI_MODEL", "gemini-flash-latest")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"

    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt}
                ]
            }
        ],
        "generationConfig": {
            "maxOutputTokens": max_tokens,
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

    with urllib.request.urlopen(req, timeout=10) as response:
        res = json.loads(response.read().decode("utf-8"))
        return res['candidates'][0]['content']['parts'][0]['text'].strip()

def detect_language(text: str) -> str:
    """
    Detects if the text is Hindi (hi), Kannada (kn), or English (en).
    Defaults to 'en' on failure.
    """
    if not text or len(text.strip()) < 5:
        return "en"
        
    prompt = DETECTION_PROMPT.format(text=text[:500])
    
    try:
        lang = _claude_call(prompt, max_tokens=10)
        lang = lang.strip().lower()
        if lang in ["hi", "kn", "en"]:
            return lang
    except Exception as exc:
        log.warning("Claude language detection failed (%s) — trying Gemini fallback.", exc)
        try:
            lang = _gemini_call(prompt, max_tokens=10)
            lang = lang.strip().lower()
            if lang in ["hi", "kn", "en"]:
                return lang
        except Exception as exc2:
            log.warning("Gemini language detection failed (%s) — defaulting to English.", exc2)
            
    return "en"

def translate_response(text_to_translate: str, target_lang_code: str) -> str:
    """
    Translates the advisory text into Hindi or Kannada.
    Returns the original text on failure or if target language is English.
    """
    if target_lang_code not in ["hi", "kn"] or not text_to_translate:
        return text_to_translate
        
    target_lang = "Hindi" if target_lang_code == "hi" else "Kannada"
    prompt = TRANSLATION_PROMPT.format(target_lang=target_lang, advisory_text=text_to_translate)
    
    try:
        return _claude_call(prompt, max_tokens=400)
    except Exception as exc:
        log.warning("Claude translation failed (%s) — trying Gemini fallback.", exc)
        try:
            return _gemini_call(prompt, max_tokens=400)
        except Exception as exc2:
            log.warning("Gemini translation failed (%s) — returning original English.", exc2)
            return text_to_translate

def detect_and_respond(user_text: str, reply_text: str) -> tuple[str, str]:
    """
    Detects language of incoming user message and translates
    the reply into the same language if supported (Hindi or Kannada).
    Returns (lang_code, translated_reply).
    """
    lang_code = detect_language(user_text)
    if lang_code in ["hi", "kn"]:
        translated = translate_response(reply_text, lang_code)
        return lang_code, translated
    return "en", reply_text
