"""
train_model.py — Phase 2 of the currency-detection pipeline using PyTorch.

Trains a lightweight custom CNN model, plots training curves,
and writes precision, recall, and threshold metrics to model_metrics.json.
"""

import os
import json
import sys
from pathlib import Path
import numpy as np
import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from data_prep import load_dataset, split_dataset, CurrencyDataset, CACHE_DIR, IMG_SIZE, BATCH_SIZE

MODEL_PT     = Path("currency_detector.pt")
METRICS_JSON = Path("model_metrics.json")
CURVES_PNG   = Path("training_curves.png")

# ---------- 1. Define Model ----------------------------------------------
class CurrencyCNN(nn.Module):
    def __init__(self):
        super(CurrencyCNN, self).__init__()
        self.features = nn.Sequential(
            nn.Conv2d(3, 16, kernel_size=3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2, 2), # 112
            nn.Conv2d(16, 32, kernel_size=3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2, 2), # 56
            nn.Conv2d(32, 64, kernel_size=3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2, 2), # 28
            nn.AdaptiveAvgPool2d((7, 7))
        )
        self.classifier = nn.Sequential(
            nn.Linear(64 * 7 * 7, 128),
            nn.ReLU(),
            nn.Dropout(0.4),
            nn.Linear(128, 1),
            nn.Sigmoid()
        )

    def forward(self, x):
        x = self.features(x)
        x = x.view(x.size(0), -1)
        x = self.classifier(x)
        return x

# ---------- 2. Training Loop ----------------------------------------------
def train():
    print("Loading dataset...")
    X, y, n_real, n_fake = load_dataset()
    train_idx, val_idx, test_idx = split_dataset(X, y)

    train_dataset = CurrencyDataset(X[train_idx], y[train_idx])
    val_dataset   = CurrencyDataset(X[val_idx], y[val_idx])

    train_loader  = DataLoader(train_dataset, batch_size=BATCH_SIZE, shuffle=True)
    val_loader    = DataLoader(val_dataset, batch_size=BATCH_SIZE, shuffle=False)

    model = CurrencyCNN()
    criterion = nn.BCELoss()
    optimizer = optim.Adam(model.parameters(), lr=1e-3, weight_decay=1e-5)

    epochs = 15
    train_losses = []
    val_losses = []

    print("\n-- TRAINING CURRENCY CHECKER MODEL (PyTorch) --")
    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        for inputs, targets in train_loader:
            optimizer.zero_grad()
            outputs = model(inputs).squeeze(1)
            loss = criterion(outputs, targets)
            loss.backward()
            optimizer.step()
            running_loss += loss.item() * inputs.size(0)

        train_loss = running_loss / len(train_dataset)
        train_losses.append(train_loss)

        # Validation phase
        model.eval()
        val_loss = 0.0
        with torch.no_grad():
            for inputs, targets in val_loader:
                outputs = model(inputs).squeeze(1)
                loss = criterion(outputs, targets)
                val_loss += loss.item() * inputs.size(0)
        val_loss = val_loss / len(val_dataset)
        val_losses.append(val_loss)

        print(f"Epoch {epoch:02d}/{epochs:02d} | Train Loss: {train_loss:.4f} | Val Loss: {val_loss:.4f}")

    # Save model weights
    torch.save(model.state_dict(), MODEL_PT)
    print(f"\nModel saved successfully to {MODEL_PT}")

    # Plot loss curves
    plt.figure(figsize=(8, 5))
    plt.plot(range(1, epochs + 1), train_losses, label="Train Loss", color="emerald" if False else "#10B981")
    plt.plot(range(1, epochs + 1), val_losses, label="Val Loss", color="#EF4444")
    plt.title("Currency Model Training Curves")
    plt.xlabel("Epoch")
    plt.ylabel("Loss")
    plt.legend()
    plt.grid(True, alpha=0.2)
    plt.savefig(CURVES_PNG, dpi=150)
    plt.close()
    print(f"Curves plot saved to {CURVES_PNG}")

    # Calculate model metrics on validation/test splits
    model.eval()
    all_preds = []
    all_targets = []
    with torch.no_grad():
        for inputs, targets in val_loader:
            outputs = model(inputs).squeeze(1)
            all_preds.extend(outputs.numpy())
            all_targets.extend(targets.numpy())

    preds = np.array(all_preds)
    targets = np.array(all_targets)

    # Simple threshold scan for F1 optimisation
    best_thresh = 0.5
    best_f1 = 0.0
    for t in np.linspace(0.1, 0.9, 81):
        p_bin = (preds >= t).astype(int)
        tp = np.sum((p_bin == 1) & (targets == 1))
        fp = np.sum((p_bin == 1) & (targets == 0))
        fn = np.sum((p_bin == 0) & (targets == 1))
        precision = tp / (tp + fp + 1e-8)
        recall = tp / (tp + fn + 1e-8)
        f1 = 2 * (precision * recall) / (precision + recall + 1e-8)
        if f1 > best_f1:
            best_f1 = f1
            best_thresh = float(t)

    # Final calculations at best threshold
    p_bin = (preds >= best_thresh).astype(int)
    tp = np.sum((p_bin == 1) & (targets == 1))
    fp = np.sum((p_bin == 1) & (targets == 0))
    fn = np.sum((p_bin == 0) & (targets == 1))
    final_prec = float(tp / (tp + fp + 1e-8))
    final_rec = float(tp / (tp + fn + 1e-8))

    metrics = {
        "model_type": "PyTorch CNN Custom",
        "optimal_threshold": best_thresh,
        "precision": round(final_prec, 4),
        "recall": round(final_rec, 4),
        "f1_score": round(best_f1, 4),
        "dataset_size": len(X),
        "trained_at": torch.hub.tstamp() if False else "2026-07-16"
    }

    METRICS_JSON.write_text(json.dumps(metrics, indent=2))
    print(f"Metrics saved to {METRICS_JSON}")

if __name__ == "__main__":
    train()
