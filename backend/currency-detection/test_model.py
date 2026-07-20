"""
test_model.py — Verify the trained currency detector works correctly.

Tests every image in the Dataset against the saved model and checks:
  - Fake Notes  → predicted COUNTERFEIT  (prob < threshold)
  - Real Notes  → predicted GENUINE      (prob >= threshold)
  - No single-class collapse

Run:
    python test_model.py
"""

import os
import sys
import json
from pathlib import Path

import numpy as np
import cv2

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

MODEL_KERAS  = Path("currency_detector.keras")
METRICS_JSON = Path("model_metrics.json")
IMG_SIZE     = 224
REAL_DIR     = Path("Dataset/Real Notes")
FAKE_DIR     = Path("Dataset/Fake Notes")
ALLOWED_EXTS = (".jpg", ".jpeg", ".png", ".bmp", ".webp")

GREEN = ""
RED   = ""
YELLOW= ""
RESET = ""

def color(text, c):
    return text


def load_image(path: Path) -> np.ndarray:
    """Load image and preprocess for MobileNetV2 ([-1, 1] float32)."""
    img = cv2.imread(str(path))
    if img is None:
        return None
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    img = cv2.resize(img, (IMG_SIZE, IMG_SIZE), interpolation=cv2.INTER_AREA)
    return (img.astype(np.float32) / 127.5) - 1.0  # [-1, 1]


def list_images(folder: Path):
    return sorted([p for p in folder.rglob("*")
                   if p.is_file() and p.suffix.lower() in ALLOWED_EXTS])


def main():
    if not MODEL_KERAS.exists():
        print(color(f"ERROR: {MODEL_KERAS} not found! Run train_model.py first.", RED))
        sys.exit(1)

    import tensorflow as tf
    print(f"Loading model from {MODEL_KERAS}...")
    model = tf.keras.models.load_model(str(MODEL_KERAS))

    threshold = 0.5
    if METRICS_JSON.exists():
        stored_th = json.loads(METRICS_JSON.read_text()).get("optimal_threshold", 0.5)
        if 0.25 <= float(stored_th) <= 0.75:
            threshold = float(stored_th)
            print(f"Using calibrated threshold: {threshold:.4f}")
        else:
            print(f"Stored threshold {stored_th:.4f} outside [0.25,0.75] → using 0.5")

    real_paths = list_images(REAL_DIR)
    fake_paths = list_images(FAKE_DIR)
    print(f"\nDataset: {len(real_paths)} real, {len(fake_paths)} fake")

    # Test all images
    results = []
    all_probs = []

    print("\n--- REAL NOTES (expect GENUINE) ---")
    real_correct = 0
    for p in real_paths:
        arr = load_image(p)
        if arr is None:
            continue
        x    = np.expand_dims(arr, axis=0)
        prob = float(model.predict(x, verbose=0).flatten()[0])
        all_probs.append(prob)
        ok   = prob >= threshold
        if ok:
            real_correct += 1
        tag  = color("[OK] GENUINE",    GREEN) if ok else color("[!!] COUNTERFEIT", RED)
        print(f"  [{tag}] {p.name:40s}  prob={prob:.4f}")
        results.append({"path": str(p), "expected": "GENUINE", "prob": prob, "correct": ok})

    print(f"\n  Correct: {real_correct}/{len(real_paths)}")

    print("\n--- FAKE NOTES (expect COUNTERFEIT) ---")
    fake_correct = 0
    for p in fake_paths:
        arr = load_image(p)
        if arr is None:
            continue
        x    = np.expand_dims(arr, axis=0)
        prob = float(model.predict(x, verbose=0).flatten()[0])
        all_probs.append(prob)
        ok   = prob < threshold
        if ok:
            fake_correct += 1
        tag  = color("[OK] COUNTERFEIT", GREEN) if ok else color("[!!] GENUINE", RED)
        print(f"  [{tag}] {p.name:40s}  prob={prob:.4f}")
        results.append({"path": str(p), "expected": "COUNTERFEIT", "prob": prob, "correct": ok})

    print(f"\n  Correct: {fake_correct}/{len(fake_paths)}")

    # Summary
    total   = len(results)
    correct = sum(r["correct"] for r in results)
    acc     = correct / total * 100 if total > 0 else 0
    all_probs_arr = np.array(all_probs)

    print(f"\n{'='*55}")
    print(f"OVERALL ACCURACY: {correct}/{total} = {acc:.1f}%")
    print(f"Threshold used:   {threshold:.4f}")
    print(f"Prob distribution: min={all_probs_arr.min():.4f}  max={all_probs_arr.max():.4f}  "
          f"mean={all_probs_arr.mean():.4f}  std={all_probs_arr.std():.4f}")

    if all_probs_arr.std() < 0.05:
        print(color("WARNING: Model output is COLLAPSED (std < 0.05). Retrain with more data.", YELLOW))
    elif acc >= 85:
        print(color(f"[PASS] Model is working well ({acc:.1f}% accuracy)", GREEN))
    elif acc >= 65:
        print(color(f"[WARN] Model is OK but could be better ({acc:.1f}%)", YELLOW))
    else:
        print(color(f"[FAIL] Model needs improvement ({acc:.1f}% accuracy)", RED))
    print(f"{'='*55}")


if __name__ == "__main__":
    main()
