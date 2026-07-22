<div align="center">
  
  # 🛡️ FraudShield (Raksha-Setu)
  
  **Next-Generation AI Cybercrime Investigation & Network Analysis Platform**
  
</div>


FraudShield 2.0 is an intelligent, multi-layered platform designed to detect, track, and prevent financial fraud. It bridges the gap between citizen reporting and law enforcement action using AI, graph intelligence, and computer vision.

## 🚀 Key Features

### 1. Citizen Fraud Shield: Scam Classifier & Chatbot
* **What it is:** A secure, citizen-facing chatbot (Telegram/Web) to report suspicious interactions without sharing sensitive data like OTPs or bank details.
* **How it works:** Powered by the **Anthropic Claude API**, it detects patterns across five red-flag categories (authority impersonation, urgency, financial demand, etc.). Outputs a safe, suspicious, or high-risk verdict with clear guidance (e.g., "Hang up. Call 1930"). 

### 2. Fraud Network Graph Intelligence
* **What it is:** A real-time, auditable intelligence graph built with **Python** and **NetworkX**.
* **How it works:** Automatically maps scammers, victims, mule accounts, and devices from high-risk reports. Uses connected-component analysis to surface emerging fraud rings and degree-centrality to identify kingpins for priority investigation. 

### 3. Geospatial Crime Pattern Intelligence Dashboard
* **What it is:** A live command-centre map for law enforcement, built with **React**, **Leaflet**, and **FastAPI**.
* **How it works:** Aggregates complaints at the city/district level to preserve privacy while providing a real-time incident feed and a ranked "Priority Dispatch" list to optimise patrol deployments.

### 4. Counterfeit Currency Identification Agent
* **What it is:** A fast computer-vision screening layer for bank tellers and field officers.
* **How it works:** Uses a fine-tuned CNN (**MobileNetV2/ResNet**) to analyse print quality and security features. Optimised for high recall to ensure suspicious notes are flagged for full forensic hardware verification. Images are processed in-memory ensuring strict privacy.

### 5. Multi-Channel Citizen Access & Guided Reporting
* **What it is:** Frictionless access via Telegram bots and web chat widgets, with WhatsApp and IVR on the roadmap.
* **How it works:** Uses session-only memory—discarding conversations immediately after extracting anonymised fraud signals. Automatically generates structured incident reports for high-risk verdicts and links victims directly to official portals (cybercrime.gov.in / 1930).

---

## 🛠 Tech Stack

* **Frontend:** Next.js 14, React 18, TailwindCSS, React Flow, Recharts
* **Backend:** Python, FastAPI, WebSockets, Uvicorn, SQLAlchemy
* **Tchnology:** CV(Computer Vision), CNN, MobileNetV2/ResNet
* **Database:** Postgres, MongoDB
* **Graph Intelligence:** NetworkX
* **AI & Machine Learning:** Anthropic Claude API, MobileNetV2/ResNet CNN
* **Multi-Channel Access:** Twilio(whatsapp) , Telegram Bot

---

## 🚦 Getting Started

### Prerequisites
* Node.js & npm
* Python 3.8+
* API keys for Anthropic Claude (if required by environment) , Groq Or Gemini

### Installation & Setup

1. **Clone the repository:**
   ```bash
   git clone <your-repository-url>
   cd "FraudShield 2.0"
   ```

2. **Start the Main Backend:**
   ```bash
   cd backend
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   pip install -r requirements.txt
   uvicorn main:app --reload
   ```

3. **Start the Currency Detection API:**
   ```bash
   cd backend/currency-detection
   python currency_api.py
   ```

4. **Start the Frontend:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

## 🔒 Privacy & Security by Design
* **Data Minimization:** No PII, OTPs, or bank details are collected by the reporting bots.
* **Session-Only Memory:** Chatbot conversations exist only for the duration of the session.
* **Auditable Intelligence:** Every node in the fraud graph carries a verifiable source tag and timestamp.
* **In-Memory Processing:** Currency images are never stored locally or remotely.
