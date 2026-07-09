# 💵 Counterfeit Currency Detection — Feature 3

This microservice classifies a photographed Indian currency note as **GENUINE** /
**SUSPICIOUS** / **COUNTERFEIT** and produces a GradCAM heatmap showing
*where* the model looked. It runs on port `8001` alongside the main
FraudShield backend (port `8000`).

It works in **two modes**:

| Mode | Trigger | What it returns |
|---|---|---|
| **Real** (after training) | `currency_detector.h5` exists | Trained MobileNetV2 prediction + real GradCAM on the last conv layer |
| **Demo** (before training) | `currency_detector.h5` missing | Deterministic heuristic (hash + edge density + colour variance) + synthetic edge-based heatmap — **full UI works end-to-end** for the hackathon stage |

---

## 🚀 Quick start (5 minutes — demo mode)

```bash
cd "C:\Users\SUMAN. S\Desktop\FraudShield 2.0\backend\currency-detection"
python -m pip install fastapi uvicorn[standard] python-multipart opencv-python pillow numpy
uvicorn currency_api:app --host 127.0.0.1 --port 8001
```

Test:
```bash
curl http://127.0.0.1:8001/api/currency/health
# → {"ok": true, "model_loaded": false, "session_analyses": 0, ...}

curl -X POST http://127.0.0.1:8001/api/currency/analyze -F "file=@path/to/note.jpg" | python -m json.tool
# → returns a full verdict + base64 gradcam_image
```

---

## 🎓 Full training (15–40 min on CPU, 5–10 min on GPU)

### 1. Install everything
```bash
python -m pip install -r requirements.txt
```

### 2. Get the dataset
Download the **primary** dataset from Kaggle:
- https://www.kaggle.com/datasets/sreeharisureshkaggle/fake-currency-detection-dataset

Or download both for more data:
```bash
pip install kaggle                                  # CLI
# put kaggle.json in ~/.kaggle/ and chmod 600
kaggle datasets download -d sreeharisureshkaggle/fake-currency-detection-dataset
unzip fake-currency-detection-dataset.zip -d data/
kaggle datasets download -d preetrank/indian-currency-real-vs-fake-notes-dataset
unzip indian-currency-real-vs-fake-notes-dataset.zip -d data/extra/
```

The folder should look like:
```
data/
├── real/   ← genuine note images
└── fake/   ← counterfeit note images
```

### 3. Prep data
```bash
python data_prep.py
# prints: "total: X  (real=R, fake=F)  split: train=N, val=N, test=N"
```

### 4. Train
```bash
python train_model.py
# Phase 1 (10 epochs) — feature extraction
# Phase 2 (10 epochs) — fine-tuning
# At end: prints accuracy / precision / recall / F1 / AUC
```

You'll get:
- `currency_detector.h5` — Keras model
- `currency_model/` — SavedModel (TF Serving compatible)
- `training_curves.png` — accuracy / loss / recall plots
- `model_metrics.json` — the numbers for judges

### 5. Restart the API
Stop the running uvicorn and start it again — it will auto-load the model:
```bash
uvicorn currency_api:app --host 127.0.0.1 --port 8001
# "[currency] Model loaded from currency_detector.h5 (threshold=0.XXX)"
```

---

## 🧩 How the main backend proxies to this service

The main FraudShield backend (port 8000) doesn't host the model. It
**proxies** the upload to `localhost:8001` so the frontend can keep
using a single base URL (`localhost:8000`). See `currency_proxy.py`
in the main backend, or look at `main.py` for the route registration.

---

## 📡 API

### `POST /api/currency/analyze`
multipart upload, returns:
```json
{
  "verdict": "GENUINE" | "SUSPICIOUS" | "COUNTERFEIT",
  "confidence": 87.3,
  "probability_genuine": 0.873,
  "risk_level": "LOW" | "MEDIUM" | "HIGH",
  "suspicious_regions": [[x1, y1, x2, y2]],
  "gradcam_image": "<base64 PNG>",
  "analysis_details": {
    "security_thread_region": "normal | suspicious | not_detected",
    "print_quality": "high | medium | low",
    "recommendation": "Accept | Flag for inspection | Reject"
  },
  "processing_time_ms": 145,
  "analyzed_at": "2026-...",
  "model_version": "1.0.0",
  "disclaimer": "..."
}
```

### `GET /api/currency/health`
Service status + model state + session analysis count.

### `GET /api/currency/metrics`
Returns `model_metrics.json` (precision / recall / F1 / threshold). The
judges love this endpoint — it shows your model performance in one call.

---

## 🔐 Privacy

Uploaded images are processed in memory and never written to disk.
The API response carries an `X-Privacy-Policy: Images are not stored`
header (set by the proxy in the main backend).

---

## 🧠 What each file does

| File | What |
|---|---|
| `data_prep.py` | Loads images, normalises 0..1, augments (rotation/zoom/brightness, **no flip**), splits 70/15/15, applies class-weight if imbalanced |
| `train_model.py` | MobileNetV2 transfer learning in 2 phases, plot curves, calibrate threshold for **recall ≥ 0.90 + precision ≥ 0.75** |
| `gradcam.py` | Standard GradCAM (when model is loaded) + a synthetic edge-based heatmap fallback (when not) |
| `currency_api.py` | FastAPI: load model on startup, `/analyze` for inference, `/health` & `/metrics` for observability |
| `requirements.txt` | Pinned dependencies |
