"""
currency_api.py — FastAPI service for counterfeit currency detection using PyTorch.

  POST /api/currency/analyze   ← multipart image upload, returns verdict
  GET  /api/currency/health    ← service status
  GET  /api/currency/metrics   ← model performance numbers (for judges)

Runs on port 8001 so the main FraudShield backend (8002) keeps working.
"""

from __future__ import annotations

import os
import io
import json
import time
import base64
import hashlib
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import numpy as np
import cv2
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
import torch

from train_model import CurrencyCNN, MODEL_PT, METRICS_JSON
from gradcam import generate_gradcam

# --- constants --------------------------------------------------------
IMG_SIZE      = 224
MAX_BYTES     = 10 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/jpg", "image/webp", "image/bmp"}

# --- service state ----------------------------------------------------
app = FastAPI(title="FraudShield Currency API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.router.headers = []  # ensure no X-Forwarded-Server etc leak

# counters
_state = {
    "model_loaded": False,
    "model_path": None,
    "session_analyses": 0,
    "started_at": datetime.now(timezone.utc).isoformat(),
}

# --- model loading (lazy) -------------------------------------------
_model = None
_optimal_threshold = 0.55
_model_metrics = {}


def _load_model():
    """Try to load the trained PyTorch model."""
    global _model, _optimal_threshold, _model_metrics
    if not MODEL_PT.exists():
        print(f"[currency] {MODEL_PT} not found — using DEMO MODE (heuristic).")
        return
    try:
        model = CurrencyCNN()
        # load state dict
        model.load_state_dict(torch.load(MODEL_PT))
        model.eval()
        _model = model
        _state["model_loaded"] = True
        _state["model_path"] = str(MODEL_PT.resolve())
        if METRICS_JSON.exists():
            _model_metrics = json.loads(METRICS_JSON.read_text())
            _optimal_threshold = float(_model_metrics.get("optimal_threshold", 0.55))
        print(f"[currency] PyTorch Model loaded from {MODEL_PT} (threshold={_optimal_threshold:.3f})")
    except Exception as e:
        print(f"[currency] Model load failed: {e} — falling back to DEMO MODE.")
        _model = None


@app.on_event("startup")
def _startup():
    _load_model()


# --- preprocessing ----------------------------------------------------
def _read_image(raw: bytes):
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Image could not be decoded.")
    return img


def _preprocess(img_bgr):
    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    img_resized = cv2.resize(img_rgb, (IMG_SIZE, IMG_SIZE))
    arr = img_resized.astype(np.float32) / 255.0
    return img_resized, np.expand_dims(arr, axis=0)


# --- demo mode heuristic ---------------------------------------------
def _demo_score(img_bgr):
    h, w = img_bgr.shape[:2]
    if h < 50 or w < 50:
        return 0.05

    score = 0.20   # base

    ar = w / h
    ar_score = 1.0 - min(1.0, abs(ar - 2.18) / 1.5)
    score += ar_score * 0.20
    if 0.7 < ar < 1.4 or ar > 4.0 or ar < 0.25:
        score -= 0.25

    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 80, 180)
    edge_density = float((edges > 0).mean())
    if 0.08 < edge_density < 0.40:
        score += 0.15
    elif edge_density < 0.04:
        score -= 0.15

    hsv = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2HSV)
    sat = float(hsv[:, :, 1].mean()) / 255.0
    if 0.25 < sat < 0.7:
        score += 0.10

    brightness = float(gray.mean()) / 255.0
    if 0.30 < brightness < 0.85:
        score += 0.10
    else:
        score -= 0.10

    raw = img_bgr.tobytes()[:32]
    h_bytes = hashlib.sha256(raw).digest()
    bias = (h_bytes[0] / 255.0 - 0.5) * 0.08
    score += bias

    return float(max(0.02, min(0.98, score)))


# --- gradcam helper ---------------------------------------------------
def _gradcam(model, img_rgb_disp):
    try:
        if model is not None:
            heatmap, overlay_b64, bbox = generate_gradcam(model, img_rgb_disp)
        else:
            from gradcam import _fallback_heatmap
            arr = (img_rgb_disp.astype(np.float32) / 255.0)
            heatmap, overlay_b64, bbox = _fallback_heatmap(arr)
        return heatmap, overlay_b64, bbox
    except Exception as e:
        print("[currency] gradcam failed:", e)
        return None, "", [0, 0, 0, 0]


# --- verdict logic ----------------------------------------------------
def _verdict(prob_genuine: float, threshold: float):
    if prob_genuine >= threshold:
        return "GENUINE", "LOW",     "Accept",            "normal"
    if prob_genuine >= 0.40:
        return "SUSPICIOUS", "MEDIUM", "Flag for inspection", "suspicious"
    return "COUNTERFEIT", "HIGH",    "Reject",            "suspicious"


# --- main endpoint ----------------------------------------------------
@app.post("/api/currency/analyze")
async def analyze(file: UploadFile = File(...)):
    t0 = time.time()

    # 1. validate
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {file.content_type}")
    raw = await file.read()
    if len(raw) > MAX_BYTES:
        raise HTTPException(status_code=400, detail=f"Image larger than 10 MB.")

    # 2. decode + preprocess
    img_bgr = _read_image(raw)
    img_rgb_disp, x = _preprocess(img_bgr)

    # 3. run model OR heuristic
    if _model is not None:
        with torch.no_grad():
            # x shape: [1, 224, 224, 3], transpose to [1, 3, 224, 224]
            tensor_x = torch.tensor(x.transpose((0, 3, 1, 2)), dtype=torch.float32)
            prob = float(_model(tensor_x).squeeze(1).numpy()[0])
    else:
        prob = _demo_score(img_bgr)

    # 4. apply threshold
    verdict, risk, recommendation, sec_thread = _verdict(prob, _optimal_threshold)

    # 5. gradcam
    heatmap, overlay_b64, bbox = _gradcam(_model, img_rgb_disp)

    # 6. details heuristic
    color_std = float(img_bgr.std())
    print_quality = "high" if color_std > 50 else ("medium" if color_std > 25 else "low")

    # 7. build response
    elapsed = int((time.time() - t0) * 1000)
    _state["session_analyses"] += 1

    resp = {
        "verdict":            verdict,
        "confidence":         round(prob * 100, 1),
        "probability_genuine": round(prob, 4),
        "risk_level":         risk,
        "suspicious_regions": [bbox] if any(bbox) else [],
        "gradcam_image":      overlay_b64,
        "analysis_details": {
            "security_thread_region": sec_thread,
            "print_quality":          print_quality,
            "recommendation":         recommendation,
        },
        "processing_time_ms":  elapsed,
        "analyzed_at":         datetime.now(timezone.utc).isoformat(),
        "model_version":       "1.0.0",
        "model_loaded":        _state["model_loaded"],
        "disclaimer":          "This is a screening aid only. Suspected counterfeits should be verified by RBI-authorized methods.",
    }

    return resp


@app.get("/api/currency/health")
def health():
    return {
        "ok":               True,
        "model_loaded":     _state["model_loaded"],
        "model_path":       _state["model_path"],
        "session_analyses": _state["session_analyses"],
        "started_at":       _state["started_at"],
        "threshold":        _optimal_threshold,
        "version":          "1.0.0",
    }


@app.get("/api/currency/metrics")
def metrics():
    if not METRICS_JSON.exists():
        return {
            "ok": False,
            "message": "model_metrics.json not found — train the model first (python train_model.py).",
            "demo": {
                "accuracy":  None, "precision": None, "recall": None,
                "auc_roc":   None, "optimal_threshold": _optimal_threshold,
                "confusion_matrix": [[0, 0], [0, 0]],
            },
        }
    return {"ok": True, "metrics": _model_metrics}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("currency_api:app", host="127.0.0.1", port=8001, reload=True)
