# 🛡️ Multi-Channel Access & Guided Reporting (Feature 5)

This module implements the **Multi-Channel Access Layer & Guided Report Generator** for FraudShield AI. It allows citizens to access the scam-detection engine wherever they are (Vite Web Chat Widget & Standalone Telegram Bot) and generates structured, pre-filled NCRP/1930 compliant incident reports for copy-pasting or PDF downloading.

---

## ⚙️ Environment Variables

Add the following environment variables to your `backend/.env` file:

```env
# ---------- Multi-channel (Feature 5) -------------------------------
TELEGRAM_BOT_TOKEN=your_bot_token_from_botfather
TELEGRAM_BOT_USERNAME=your_bot_username
CHANNEL_SESSION_TTL_MINUTES=30
WHATSAPP_ENABLED=false
```

---

## 🚀 Setup & Execution

### 1. Install Dependencies
Make sure you have `python-telegram-bot` installed:
```bash
pip install python-telegram-bot
```

### 2. Run the Standalone Telegram Bot Process
The Telegram bot runs as its own standalone process, parallel to the FastAPI web server. From the repository root directory, run:
```bash
cd backend
python -m multichannel.telegram_bot
```

### 3. Run the Backend API
Start the main FastAPI gateway (port `8002` or `8000` depending on your Vite configurations):
```bash
cd backend
uvicorn main:app --reload --port 8002
```

---

## 🛠️ REST API Endpoints

### 1. Initialize Channel Session
- **Endpoint**: `POST /api/channel/session`
- **Payload**:
  ```json
  {
    "channel": "web",
    "meta": { "user_agent": "Mozilla/5.0..." }
  }
  ```
- **Response (`200`)**:
  ```json
  {
    "session_id": "a6b82c3c-89de-4f01-8b22-123456789abc",
    "created_at": "2026-07-12T00:25:00.000Z"
  }
  ```

### 2. Process Channel Message
- **Endpoint**: `POST /api/channel/message`
- **Payload**:
  ```json
  {
    "session_id": "a6b82c3c-89de-4f01-8b22-123456789abc",
    "text": "Hello, CBI calling. Your Aadhaar number is linked to a money laundering case. Settle this by transferring Rs 2 Lakh to suspicious@ybl."
  }
  ```
- **Response (`200`)**:
  ```json
  {
    "ai_analysis": {
      "risk_level": "HIGH_RISK_SCAM",
      "risk_score": 95,
      "red_flags_detected": ["Caller claims to be from CBI", "Threatens Aadhaar linked to crime"],
      "explanation": "This is a digital arrest scam impersonating CBI...",
      "recommended_action": "Hang up and call 1930..."
    },
    "keyword_matches": ["CBI", "Aadhaar"],
    "guided_report": {
      "report_id": "NCRP-829183",
      "generated_at": "2026-07-12T00:25:10Z",
      "incident": {
        "date_time": "2026-07-12T00:25:10Z",
        "mode_of_contact": "WEB",
        "impersonated_agency": "CBI",
        "scammer_numbers": []
      },
      "financial": {
        "amount_demanded_inr": 200000.0,
        "amount_paid_inr": 0.0,
        "payment_mode": "UPI",
        "upi_ids": ["suspicious@ybl"],
        "bank_accounts": []
      },
      "plain_text": "... copyable string ..."
    },
    "timestamp": "2026-07-12T00:25:10Z"
  }
  ```

### 3. Retrieve Channel Statistics
- **Endpoint**: `GET /api/channel/stats`
- **Response (`200`)**:
  ```json
  {
    "by_channel": {
      "web": 4,
      "telegram": 2,
      "whatsapp": 0
    },
    "total_sessions": 6,
    "total_high_risk": 3
  }
  ```

---

## 🔒 Privacy & Safety Guards

1. **In-Memory Session Store**: Raw transcripts are stored strictly in-process memory and automatically cleared after 30 minutes of inactivity. They are never written to any database.
2. **Citizen-Approved Reports**: No reports are submitted automatically to authorities. The user must manually review, edit, and click "File on cybercrime.gov.in" to report the incident.
3. **Graceful Failures**: If any channel connection fails (e.g. Telegram network dropout), it will not crash the core FastAPI service.
