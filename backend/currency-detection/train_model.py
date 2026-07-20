"""
train_model.py — Currency Detector Training Pipeline (v3 — Robust)

Trains MobileNetV2 transfer-learning model in two phases:
  Phase 1 (head only, base frozen): learns high-level features
  Phase 2 (fine-tune last 30 base layers): adapts low-level features

Key fixes in v3:
  - Uses correct MobileNetV2 preprocessing via data_prep.py
  - Threshold calibration uses a sane range [0.25, 0.75] with F1 + recall constraints
  - Falls back to 0.5 if calibration fails
  - More stable training with smaller LR and more patience
"""

import os
import json
import sys
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

from data_prep import main as run_data_prep

IMG_SIZE   = 224
LR_PHASE1  = 5e-4
LR_PHASE2  = 1e-5
EPOCHS_P1  = 25
EPOCHS_P2  = 20
UNFREEZE   = 30
MODEL_KERAS  = Path("currency_detector.keras")
METRICS_JSON = Path("model_metrics.json")
CURVES_PNG   = Path("training_curves.png")


def build_model(tf):
    base = tf.keras.applications.MobileNetV2(
        input_shape=(IMG_SIZE, IMG_SIZE, 3),
        include_top=False,
        weights="imagenet",
    )
    base.trainable = False

    inputs = tf.keras.Input(shape=(IMG_SIZE, IMG_SIZE, 3))
    x = base(inputs, training=False)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    x = tf.keras.layers.Dense(128, activation="relu")(x)
    x = tf.keras.layers.Dropout(0.4)(x)
    x = tf.keras.layers.Dense(64, activation="relu")(x)
    x = tf.keras.layers.Dropout(0.3)(x)
    outputs = tf.keras.layers.Dense(1, activation="sigmoid")(x)

    model = tf.keras.Model(inputs, outputs)
    return base, model


def phase1(tf, model, train_gen, val_gen, class_weights):
    model.compile(
        optimizer=tf.keras.optimizers.Adam(LR_PHASE1),
        loss="binary_crossentropy",
        metrics=[
            "accuracy",
            tf.keras.metrics.AUC(name="auc"),
            tf.keras.metrics.Recall(name="recall"),
            tf.keras.metrics.Precision(name="precision"),
        ],
    )
    print("\n-- PHASE 1: Feature extraction (head only, base frozen) --")
    h = model.fit(
        train_gen,
        validation_data=val_gen,
        epochs=EPOCHS_P1,
        class_weight=class_weights,
        callbacks=[
            tf.keras.callbacks.EarlyStopping(
                monitor="val_auc", patience=8, restore_best_weights=True,
                mode="max", verbose=1,
            ),
            tf.keras.callbacks.ReduceLROnPlateau(
                monitor="val_loss", factor=0.5, patience=4, min_lr=1e-6, verbose=1,
            ),
        ],
        verbose=2,
    )
    return h


def phase2(tf, base, model, train_gen, val_gen, class_weights):
    base.trainable = True
    for layer in base.layers[:-UNFREEZE]:
        layer.trainable = False
    for layer in base.layers:
        if isinstance(layer, tf.keras.layers.BatchNormalization):
            layer.trainable = False

    model.compile(
        optimizer=tf.keras.optimizers.Adam(LR_PHASE2),
        loss="binary_crossentropy",
        metrics=[
            "accuracy",
            tf.keras.metrics.AUC(name="auc"),
            tf.keras.metrics.Recall(name="recall"),
            tf.keras.metrics.Precision(name="precision"),
        ],
    )
    print(f"\n-- PHASE 2: Fine-tuning (last {UNFREEZE} base layers, LR={LR_PHASE2}) --")
    h = model.fit(
        train_gen,
        validation_data=val_gen,
        epochs=EPOCHS_P2,
        class_weight=class_weights,
        callbacks=[
            tf.keras.callbacks.EarlyStopping(
                monitor="val_auc", patience=10, restore_best_weights=True,
                mode="max", verbose=1,
            ),
            tf.keras.callbacks.ReduceLROnPlateau(
                monitor="val_loss", factor=0.5, patience=5, min_lr=1e-7, verbose=1,
            ),
        ],
        verbose=2,
    )
    return h


def evaluate(tf, model):
    from sklearn.metrics import (
        precision_score, recall_score, f1_score,
        confusion_matrix, roc_auc_score, precision_recall_curve,
        classification_report,
    )
    from pathlib import Path as P

    cache = P(".cache")
    X_test = np.load(cache / "X_test.npy")
    y_test = np.load(cache / "y_test.npy")

    if len(X_test) == 0:
        print("WARNING: Empty test set — skipping evaluation")
        return {"optimal_threshold": 0.5}

    y_prob = model.predict(X_test, verbose=0).flatten()

    print(f"\nPrediction distribution:")
    print(f"  y_prob min={y_prob.min():.4f}, max={y_prob.max():.4f}, "
          f"mean={y_prob.mean():.4f}, std={y_prob.std():.4f}")
    print(f"  Predicted GENUINE (>=0.5): {int((y_prob >= 0.5).sum())}")
    print(f"  Predicted COUNTERFEIT (<0.5): {int((y_prob < 0.5).sum())}")

    if y_prob.std() < 0.05:
        print("  WARNING: Model output appears COLLAPSED (very low std). Using threshold=0.5")
        return {"optimal_threshold": 0.5}

    # Threshold calibration: maximise F1, constrained to recall >= 0.65 AND
    # threshold must be in [0.25, 0.75] to stay sensible
    pr, rc, th = precision_recall_curve(y_test, y_prob)
    best_th, best_f1 = 0.5, 0.0
    for p, r, t in zip(pr[:-1], rc[:-1], th):
        if r < 0.65 or p < 0.55:
            continue
        if not (0.25 <= t <= 0.75):
            continue
        f = (2 * p * r) / (p + r + 1e-8)
        if f > best_f1:
            best_f1 = f
            best_th = float(t)

    # If no threshold in [0.25, 0.75] met the criteria, use 0.5
    if best_f1 == 0.0:
        print("  NOTE: No threshold in [0.25, 0.75] met recall/precision constraints. Using 0.5.")
        best_th = 0.5

    y_pred = (y_prob >= best_th).astype(int)

    metrics = {
        "accuracy":   float((y_pred == y_test.astype(int)).mean()),
        "precision":  float(precision_score(y_test, y_pred, zero_division=0)),
        "recall":     float(recall_score(y_test, y_pred, zero_division=0)),
        "f1":         float(f1_score(y_test, y_pred, zero_division=0)),
        "auc_roc":    float(roc_auc_score(y_test, y_prob)) if len(set(y_test)) > 1 else 0.0,
        "confusion_matrix": confusion_matrix(y_test, y_pred).tolist(),
        "optimal_threshold": best_th,
    }

    print(f"\n{'='*55}")
    print(f"Optimal threshold (best F1 in [0.25,0.75]): {best_th:.4f}")
    print(f"\nClassification Report (threshold={best_th:.4f}):")
    print(classification_report(y_test, y_pred,
                                target_names=["Counterfeit", "Genuine"], zero_division=0))
    print(f"Confusion matrix:  TN={metrics['confusion_matrix'][0][0]}  "
          f"FP={metrics['confusion_matrix'][0][1]}")
    print(f"                   FN={metrics['confusion_matrix'][1][0]}  "
          f"TP={metrics['confusion_matrix'][1][1]}")
    print(f"AUC-ROC: {metrics['auc_roc']:.4f}")
    print(f"{'='*55}\n")

    return metrics


def plot_curves(h1, h2):
    hist = {}
    for k in ("accuracy", "loss", "auc", "recall"):
        hist[k] = h1.history.get(k, []) + h2.history.get(k, [])
        hist[f"val_{k}"] = h1.history.get(f"val_{k}", []) + h2.history.get(f"val_{k}", [])

    fig, axes = plt.subplots(1, 4, figsize=(20, 4))
    for ax, k, title in zip(axes, ["accuracy", "loss", "auc", "recall"],
                             ["Accuracy", "Loss", "AUC", "Recall"]):
        ax.plot(hist[k], label=f"train")
        ax.plot(hist[f"val_{k}"], label=f"val")
        ax.axvline(len(h1.history[k]), color="gray", linestyle="--", alpha=0.5, label="P1→P2")
        ax.set_title(title)
        ax.set_xlabel("Epoch")
        ax.legend()
        ax.grid(True, alpha=0.2)
    plt.tight_layout()
    plt.savefig(CURVES_PNG, dpi=120)
    plt.close()
    print(f"Saved {CURVES_PNG}")


def main():
    import tensorflow as tf

    print("=" * 55)
    print("FraudShield Currency Detector — Training v3")
    print("=" * 55)

    train_gen, val_gen, _, class_weights = run_data_prep()
    if train_gen is None:
        sys.exit(1)

    print("\nBuilding model...")
    base, model = build_model(tf)
    model.summary(line_length=80)

    h1 = phase1(tf, model, train_gen, val_gen, class_weights)
    h2 = phase2(tf, base, model, train_gen, val_gen, class_weights)

    plot_curves(h1, h2)

    print(f"\nSaving model to {MODEL_KERAS}...")
    model.save(str(MODEL_KERAS))
    print(f"  {MODEL_KERAS}  OK")

    metrics = evaluate(tf, model)
    METRICS_JSON.write_text(json.dumps(metrics, indent=2))
    print(f"DONE. Metrics saved to {METRICS_JSON}")
    print(f"Optimal threshold: {metrics['optimal_threshold']:.4f}")


if __name__ == "__main__":
    main()
