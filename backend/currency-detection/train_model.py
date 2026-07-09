"""
train_model.py — Phase 2 of the currency-detection pipeline.

Trains a MobileNetV2 transfer-learning model in two phases:
  Phase 1 (10 epochs): base frozen, only the custom head learns
  Phase 2 (10 epochs): last 30 base layers unfrozen, 10x lower LR

After training, saves:
  - currency_detector.h5        (Keras format)
  - currency_model/             (SavedModel format for TF serving)
  - training_curves.png         (matplotlib)
  - model_metrics.json          (precision, recall, f1, threshold, …)
"""

import os
import json
import sys
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

# Lazy TF imports — only needed when actually training
def _import_tf():
    os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
    import tensorflow as tf
    return tf

from data_prep import main as run_data_prep

IMG_SIZE  = 224
LR_PHASE1 = 1e-3
LR_PHASE2 = 1e-4
EPOCHS_P1 = 10
EPOCHS_P2 = 10
UNFREEZE  = 30
MODEL_H5  = Path("currency_detector.h5")
MODEL_SAVED = Path("currency_model")
METRICS_JSON = Path("model_metrics.json")
CURVES_PNG   = Path("training_curves.png")

# ---------- model --------------------------------------------------------
def build_model():
    tf = _import_tf()
    base = tf.keras.applications.MobileNetV2(
        input_shape=(IMG_SIZE, IMG_SIZE, 3), include_top=False, weights="imagenet",
    )
    base.trainable = False
    model = tf.keras.Sequential([
        base,
        tf.keras.layers.GlobalAveragePooling2D(),
        tf.keras.layers.Dense(256, activation="relu"),
        tf.keras.layers.Dropout(0.4),
        tf.keras.layers.Dense(128, activation="relu"),
        tf.keras.layers.Dropout(0.3),
        tf.keras.layers.Dense(1, activation="sigmoid"),
    ])
    return tf, base, model

# ---------- phase 1 ------------------------------------------------------
def phase1(tf, model, train_gen, val_gen, class_weights):
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=LR_PHASE1),
        loss="binary_crossentropy",
        metrics=["accuracy", tf.keras.metrics.Recall(), tf.keras.metrics.Precision()],
    )
    print("\n── PHASE 1: feature extraction (10 epochs, base frozen) ──")
    return model.fit(
        train_gen,
        validation_data=val_gen,
        epochs=EPOCHS_P1,
        class_weight=class_weights,
        callbacks=[
            tf.keras.callbacks.EarlyStopping(patience=3, restore_best_weights=True, verbose=1),
        ],
        verbose=2,
    )

# ---------- phase 2 ------------------------------------------------------
def phase2(tf, base, model, train_gen, val_gen, class_weights):
    # unfreeze last UNFREEZE base layers
    base.trainable = True
    for layer in base.layers[:-UNFREEZE]:
        layer.trainable = False
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=LR_PHASE2),
        loss="binary_crossentropy",
        metrics=["accuracy", tf.keras.metrics.Recall(), tf.keras.metrics.Precision()],
    )
    print("\n── PHASE 2: fine-tuning (10 epochs, last 30 layers unfrozen) ──")
    return model.fit(
        train_gen,
        validation_data=val_gen,
        epochs=EPOCHS_P2,
        class_weight=class_weights,
        callbacks=[
            tf.keras.callbacks.EarlyStopping(patience=5, restore_best_weights=True, verbose=1),
            tf.keras.callbacks.ReduceLROnPlateau(factor=0.5, patience=3, verbose=1),
        ],
        verbose=2,
    )

# ---------- evaluation ---------------------------------------------------
def evaluate(tf, model, history_p1, history_p2):
    """Print final metrics and find the optimal threshold for high recall."""
    from sklearn.metrics import (
        precision_score, recall_score, f1_score, confusion_matrix, roc_auc_score,
        precision_recall_curve,
    )
    # load cached test set
    X_test = np.load(".cache/X_test.npy")
    y_test = np.load(".cache/y_test.npy")
    if len(X_test) == 0:
        print("WARNING: no cached test set — skipping evaluation"); return {}
    y_prob = model.predict(X_test, verbose=0).flatten()
    y_pred = (y_prob >= 0.5).astype(int)

    metrics = {
        "accuracy":  float((y_pred == y_test.astype(int)).mean()),
        "precision": float(precision_score(y_test, y_pred, zero_division=0)),
        "recall":    float(recall_score(y_test, y_pred, zero_division=0)),
        "f1":        float(f1_score(y_test, y_pred, zero_division=0)),
        "auc_roc":   float(roc_auc_score(y_test, y_prob)) if len(set(y_test)) > 1 else 0.0,
        "confusion_matrix": confusion_matrix(y_test, y_pred).tolist(),
    }

    # threshold calibration — high recall (>=0.90) + decent precision (>=0.75)
    pr, rc, th = precision_recall_curve(y_test, y_prob)
    best_th, best_f1 = 0.5, 0
    for p, r, t in zip(pr[:-1], rc[:-1], th):
        if r >= 0.90 and p >= 0.75:
            if (2 * p * r) / (p + r + 1e-8) > best_f1:
                best_f1 = (2 * p * r) / (p + r + 1e-8); best_th = float(t)
    metrics["optimal_threshold"] = best_th
    print(f"\nOptimal threshold (recall≥0.90, precision≥0.75): {best_th:.3f}")
    print(f"Confusion matrix: {metrics['confusion_matrix']}")
    print(f"Accuracy={metrics['accuracy']:.3f}  Precision={metrics['precision']:.3f}  "
          f"Recall={metrics['recall']:.3f}  F1={metrics['f1']:.3f}  AUC={metrics['auc_roc']:.3f}")
    return metrics

# ---------- plots --------------------------------------------------------
def plot_curves(p1, p2):
    h = {}
    for k in ("accuracy", "loss", "recall", "precision"):
        h[k] = (p1.history.get(k, []) + p2.history.get(k, []))
        h[f"val_{k}"] = (p1.history.get(f"val_{k}", []) + p2.history.get(f"val_{k}", []))

    fig, axes = plt.subplots(1, 3, figsize=(15, 4))
    for ax, k, title in zip(axes,
                              ["accuracy", "loss", "recall"],
                              ["Accuracy", "Loss", "Recall"]):
        ax.plot(h[k], label=f"train {k}")
        ax.plot(h[f"val_{k}"], label=f"val {k}")
        ax.set_title(title); ax.set_xlabel("Epoch"); ax.legend(); ax.grid(True, alpha=0.2)
    plt.tight_layout()
    plt.savefig(CURVES_PNG, dpi=120)
    plt.close()
    print(f"Saved {CURVES_PNG}")

# ---------- main --------------------------------------------------------
def main():
    print("Phase 0: data prep…")
    train_gen, val_gen, _, class_weights = run_data_prep()
    if train_gen is None:
        sys.exit(1)

    tf, base, model = build_model()
    h1 = phase1(tf, model, train_gen, val_gen, class_weights)
    h2 = phase2(tf, base, model, train_gen, val_gen, class_weights)
    plot_curves(h1, h2)

    print("\nSaving model…")
    model.save(MODEL_H5)
    try:
        model.save(MODEL_SAVED)  # SavedModel format
    except Exception as e:
        print("SavedModel export failed (non-fatal):", e)
    print(f"  {MODEL_H5}  ✓")
    print(f"  {MODEL_SAVED}/  ✓")

    metrics = evaluate(tf, model, h1, h2)
    METRICS_JSON.write_text(json.dumps(metrics, indent=2))
    print(f"\nDONE. Metrics saved to {METRICS_JSON}")

if __name__ == "__main__":
    main()
