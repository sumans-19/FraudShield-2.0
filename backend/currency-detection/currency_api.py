"""
currency_api.py — FastAPI service for counterfeit currency detection (v3 — Fixed)

  POST /api/currency/analyze   ← multipart image upload, returns verdict
  GET  /api/currency/health    ← service status
  GET  /api/currency/metrics   ← model performance numbers

Runs on port 8001.

Key fixes in v3:
  - Correct MobileNetV2 preprocessing: (pixel / 127.5) - 1.0  → [-1, 1]
  - GradCAM now uses model.inputs → [conv_out, model.output] approach that
    works reliably in Keras 3 without triggering Functional.call() errors
  - Visual overlay unscales [-1,1] back to [0,255] before blending
  - Threshold range guard: only uses stored threshold if in [0.25, 0.75]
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

import classical_verifier

# --- constants ---------------------------------------------------------------
BASE_DIR     = Path(__file__).parent
MODEL_KERAS  = BASE_DIR / "currency_detector.keras"
METRICS_JSON = BASE_DIR / "model_metrics.json"
IMG_SIZE     = 224
MAX_BYTES    = 10 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/jpg", "image/webp", "image/bmp"}

# --- app setup ---------------------------------------------------------------
app = FastAPI(title="FraudShield Currency API", version="3.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_state = {
    "model_loaded": False,
    "model_path": None,
    "session_analyses": 0,
    "started_at": datetime.now(timezone.utc).isoformat(),
}

_model             = None
_optimal_threshold = 0.5   # safe default; overridden by model_metrics.json
_model_metrics     = {}
_tf                = None   # cached tensorflow module


# --- model loading -----------------------------------------------------------
def _load_model():
    global _model, _optimal_threshold, _model_metrics, _tf
    if not MODEL_KERAS.exists():
        print(f"[currency] {MODEL_KERAS} not found — DEMO MODE (heuristic).")
        return
    try:
        os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
        import tensorflow as tf
        _tf = tf
        _model = tf.keras.models.load_model(str(MODEL_KERAS))
        _state["model_loaded"] = True
        _state["model_path"]   = str(MODEL_KERAS.resolve())

        if METRICS_JSON.exists():
            _model_metrics = json.loads(METRICS_JSON.read_text())
            stored_th = float(_model_metrics.get("optimal_threshold", 0.5))
            # Only use stored threshold if it falls in a sensible range
            if 0.25 <= stored_th <= 0.75:
                _optimal_threshold = stored_th
                print(f"[currency] Loaded threshold from metrics: {stored_th:.4f}")
            else:
                print(f"[currency] Stored threshold {stored_th:.4f} outside [0.25,0.75] — using 0.5")
                _optimal_threshold = 0.5

        print(f"[currency] Model loaded OK  (threshold={_optimal_threshold:.4f})")
    except Exception as e:
        print(f"[currency] Model load failed: {e} — falling back to DEMO MODE.")
        _model = None
        _state["model_loaded"] = False


@app.on_event("startup")
def _startup():
    _load_model()
    classical_verifier.preload_templates()


# --- image helpers -----------------------------------------------------------
def _read_image(raw: bytes) -> np.ndarray:
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Image could not be decoded.")
    return img   # BGR uint8


def _preprocess(img_bgr: np.ndarray):
    """Return (rgb_uint8_224, model_input_float32)."""
    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    img_224 = cv2.resize(img_rgb, (IMG_SIZE, IMG_SIZE), interpolation=cv2.INTER_AREA)
    # MobileNetV2 expects [-1, 1]
    x = (img_224.astype(np.float32) / 127.5) - 1.0
    return img_224, np.expand_dims(x, axis=0)


def _img_to_b64(img_uint8_rgb: np.ndarray) -> str:
    """Encode a uint8 RGB image as base64 PNG."""
    ok, buf = cv2.imencode(".png", cv2.cvtColor(img_uint8_rgb, cv2.COLOR_RGB2BGR))
    if not ok:
        return ""
    return base64.b64encode(buf.tobytes()).decode("ascii")


# --- GradCAM -----------------------------------------------------------------
def _run_gradcam(x: np.ndarray, img_224_rgb: np.ndarray):
    """
    Compute GradCAM heatmap and return (overlay_b64, bbox).

    x            : 1×224×224×3 float32 [-1, 1]  (model input)
    img_224_rgb  : 224×224×3 uint8 RGB           (original, for visual blending)
    """
    if _model is None or _tf is None:
        return _fallback_gradcam(img_224_rgb)

    tf = _tf
    try:
        # Find the last Conv layer inside the MobileNetV2 submodel
        base = None
        for layer in _model.layers:
            if hasattr(layer, "layers") and len(layer.layers) > 50:
                base = layer
                break

        target_layer = None
        if base is not None:
            for layer in reversed(base.layers):
                if isinstance(layer, tf.keras.layers.Conv2D):
                    target_layer = layer
                    break

        if target_layer is None:
            return _fallback_gradcam(img_224_rgb)

        # Build a model: model.input → [target_conv.output, model.output]
        grad_model = tf.keras.models.Model(
            inputs=_model.inputs,
            outputs=[target_layer.output, _model.output],
        )

        img_tensor = tf.cast(x, tf.float32)
        with tf.GradientTape() as tape:
            conv_out, preds = grad_model(img_tensor, training=False)
            tape.watch(conv_out)
            loss = preds[:, 0]

        grads = tape.gradient(loss, conv_out)
        if grads is None:
            return _fallback_gradcam(img_224_rgb)

        pooled  = tf.reduce_mean(grads, axis=(0, 1, 2)).numpy()
        conv_np = conv_out.numpy()[0]

        heatmap = np.maximum(conv_np @ pooled, 0)
        if heatmap.max() < 1e-8:
            return _fallback_gradcam(img_224_rgb)

        heatmap /= heatmap.max()
        heatmap   = cv2.resize(heatmap, (IMG_SIZE, IMG_SIZE))
        heatmap_u8 = np.uint8(255 * heatmap)

        # Bounding box of highest-activation region
        thresh = np.where(heatmap_u8 > int(0.55 * heatmap_u8.max()), 255, 0).astype(np.uint8)
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        bbox = [0, 0, 0, 0]
        if contours:
            cx, cy, cw, ch = cv2.boundingRect(max(contours, key=cv2.contourArea))
            bbox = [int(cx), int(cy), int(cx + cw), int(cy + ch)]

        overlay = _blend_heatmap(img_224_rgb, heatmap_u8)
        return overlay, bbox

    except Exception as e:
        print(f"[currency] GradCAM failed: {e!r}")
        return _fallback_gradcam(img_224_rgb)


def _fallback_gradcam(img_224_rgb: np.ndarray):
    """Edge-based synthetic heatmap (used in demo mode or on GradCAM failure)."""
    gray = cv2.cvtColor(img_224_rgb, cv2.COLOR_RGB2GRAY)
    gx   = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy   = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    mag  = np.sqrt(gx ** 2 + gy ** 2)
    hm   = mag / (mag.max() + 1e-8)
    hm   = cv2.GaussianBlur(hm, (15, 15), 0)
    hm_u8 = np.uint8(255 * hm)

    thresh = np.where(hm_u8 > int(0.55 * hm_u8.max()), 255, 0).astype(np.uint8)
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    bbox = [0, 0, 0, 0]
    if contours:
        cx, cy, cw, ch = cv2.boundingRect(max(contours, key=cv2.contourArea))
        bbox = [int(cx), int(cy), int(cx + cw), int(cy + ch)]

    overlay = _blend_heatmap(img_224_rgb, hm_u8)
    return overlay, bbox


def _blend_heatmap(img_rgb: np.ndarray, heatmap_u8: np.ndarray) -> str:
    """Blend heatmap over image and return base64-encoded PNG."""
    img_bgr     = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR)
    heat_color  = cv2.applyColorMap(heatmap_u8, cv2.COLORMAP_JET)
    blended     = cv2.addWeighted(img_bgr, 0.6, heat_color, 0.4, 0)
    h, w        = blended.shape[:2]
    cv2.rectangle(blended, (0, 0), (w - 1, h - 1), (255, 255, 255), 1)
    ok, buf = cv2.imencode(".png", blended)
    if not ok:
        return ""
    return base64.b64encode(buf.tobytes()).decode("ascii")


# --- demo heuristic (no model) -----------------------------------------------
def _demo_score(img_bgr: np.ndarray) -> float:
    h, w = img_bgr.shape[:2]
    if h < 50 or w < 50:
        return 0.05

    score = 0.20

    # Aspect ratio — real Indian notes ~2.18:1
    ar = w / h
    ar_score = 1.0 - min(1.0, abs(ar - 2.18) / 1.5)
    score += ar_score * 0.20
    if ar < 0.25 or ar > 4.0 or 0.7 < ar < 1.4:
        score -= 0.25

    # Edge density
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 80, 180)
    edge_density = float((edges > 0).mean())
    if 0.08 < edge_density < 0.40:
        score += 0.15
    elif edge_density < 0.04:
        score -= 0.15

    # Saturation
    hsv = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2HSV)
    sat = float(hsv[:, :, 1].mean()) / 255.0
    if 0.25 < sat < 0.7:
        score += 0.10

    # Brightness
    brightness = float(gray.mean()) / 255.0
    score += 0.10 if 0.30 < brightness < 0.85 else -0.10

    # Small deterministic jitter
    bias = (hashlib.sha256(img_bgr.tobytes()[:32]).digest()[0] / 255.0 - 0.5) * 0.08
    score += bias

    return float(max(0.02, min(0.98, score)))


# --- verdict logic -----------------------------------------------------------
def _verdict(prob: float, threshold: float):
    if prob >= threshold:
        return "GENUINE", "LOW", "Accept"
    if prob >= threshold * 0.60:
        return "SUSPICIOUS", "MEDIUM", "Flag for inspection"
    return "COUNTERFEIT", "HIGH", "Reject"


# --- main endpoint -----------------------------------------------------------
@app.post("/api/currency/analyze")
async def analyze(file: UploadFile = File(...)):
    t0 = time.time()

    # Validate
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400,
                            detail=f"Unsupported file type: {file.content_type}")
    raw = await file.read()
    if len(raw) > MAX_BYTES:
        raise HTTPException(status_code=400, detail="Image larger than 10 MB.")

    # Decode + preprocess
    img_bgr    = _read_image(raw)
    img_224    , x = _preprocess(img_bgr)   # img_224 is uint8 RGB 224×224

    # Inference
    if _model is not None:
        prob = float(_model.predict(x, verbose=0).flatten()[0])
        overlay_b64, bbox = _run_gradcam(x, img_224)
    else:
        prob = _demo_score(img_bgr)
        overlay_b64, bbox = _fallback_gradcam(img_224)

    # Captured note thumbnail (base64)
    captured_b64 = _img_to_b64(img_224)

    # Hybrid Verdict Logic
    # 1. Classical Verifier (Deep CV)
    cv_result = classical_verifier.verify_note(raw)
    
    # 2. CNN CNN
    cnn_verdict, risk, recommendation = _verdict(prob, _optimal_threshold)

    # 3. Combine
    final_verdict = cnn_verdict
    
    # If the CNN says it's real but the classical CV finds it structurally invalid (missing features)
    if final_verdict in ["GENUINE", "SUSPICIOUS"] and cv_result.get("is_structurally_valid") is False:
        final_verdict = "COUNTERFEIT"
        risk = "HIGH"
        recommendation = "Reject (Failed structural template verification)"

    # Print quality heuristic
    color_std     = float(img_bgr.std())
    print_quality = "high" if color_std > 50 else ("medium" if color_std > 25 else "low")

    elapsed = int((time.time() - t0) * 1000)
    _state["session_analyses"] += 1

    return {
        "verdict":             final_verdict,
        "confidence":          round(prob * 100, 1),
        "probability_genuine": round(prob, 4),
        "risk_level":          risk,
        "suspicious_regions":  [bbox] if any(bbox) else [],
        "gradcam_image":       overlay_b64,
        "captured_image":      captured_b64,
        "analysis_details": {
            "print_quality":  print_quality,
            "recommendation": recommendation,
            "classical_verification": cv_result
        },
        "processing_time_ms": elapsed,
        "analyzed_at":        datetime.now(timezone.utc).isoformat(),
        "model_version":      "3.0.0",
        "model_loaded":       _state["model_loaded"],
        "threshold_used":     _optimal_threshold,
        "disclaimer": (
            "This is a screening aid only. "
            "Suspected counterfeits should be verified by RBI-authorized methods."
        ),
    }


@app.get("/api/currency/health")
def health():
    return {
        "ok":               True,
        "model_loaded":     _state["model_loaded"],
        "model_path":       _state["model_path"],
        "session_analyses": _state["session_analyses"],
        "started_at":       _state["started_at"],
        "threshold":        _optimal_threshold,
        "version":          "3.0.0",
    }


@app.get("/api/currency/metrics")
def metrics():
    if not METRICS_JSON.exists():
        return {
            "ok": False,
            "message": "model_metrics.json not found — run python train_model.py first.",
        }
    return {"ok": True, "metrics": _model_metrics}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("currency_api:app", host="127.0.0.1", port=8001, reload=True)
