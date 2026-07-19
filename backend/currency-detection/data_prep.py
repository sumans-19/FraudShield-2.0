"""
data_prep.py — Phase 1 of the currency-detection pipeline using PyTorch.

Loads genuine vs counterfeit note images, normalises them, and
splits them into 70/15/15 train/val/test sets. Input size is 224x224 RGB.
"""

import os
import sys
import json
import random
from pathlib import Path
import numpy as np
from PIL import Image
import torch
from torch.utils.data import Dataset, DataLoader

# ---------- config ----------------------------------------------------------
SEED          = 42
IMG_SIZE      = 224
BATCH_SIZE    = 32
TRAIN_SPLIT   = 0.70
VAL_SPLIT     = 0.15
TEST_SPLIT    = 0.15
DATA_DIR      = Path("Dataset")
REAL_DIR      = DATA_DIR / "Real Notes"
FAKE_DIR      = DATA_DIR / "Fake Notes"
CACHE_DIR     = Path(".cache"); CACHE_DIR.mkdir(exist_ok=True)

random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)

ALLOWED_EXTS = (".jpg", ".jpeg", ".png", ".bmp", ".webp")

def list_images(folder: Path):
    return sorted([p for p in folder.rglob("*") if p.is_file() and p.suffix.lower() in ALLOWED_EXTS])

def load_image(path: Path):
    try:
        img = Image.open(path).convert('RGB').resize((IMG_SIZE, IMG_SIZE))
        arr = np.array(img, dtype=np.float32)
        return arr / 255.0  # normalise to [0, 1]
    except Exception as e:
        print(f"Error loading image {path}: {e}")
        return None

def load_dataset():
    if not REAL_DIR.exists() or not FAKE_DIR.exists():
        sys.exit(
            f"ERROR: dataset folders not found.\n"
            f"  expected: {REAL_DIR}  and  {FAKE_DIR}\n"
            f"  fix: download fake currency dataset and unzip into {DATA_DIR}/\n"
        )
    real = list_images(REAL_DIR)
    fake = list_images(FAKE_DIR)
    if not real or not fake:
        sys.exit(
            f"ERROR: empty dataset.\n"
            f"  {REAL_DIR} has {len(real)} images\n"
            f"  {FAKE_DIR} has {len(fake)} images\n"
        )
    
    X = []
    y = []
    for p in real:
        img = load_image(p)
        if img is not None:
            X.append(img); y.append(1.0)  # genuine = 1
    for p in fake:
        img = load_image(p)
        if img is not None:
            X.append(img); y.append(0.0)  # counterfeit = 0
            
    X = np.asarray(X, dtype=np.float32)
    y = np.asarray(y, dtype=np.float32)
    return X, y, len(real), len(fake)

class CurrencyDataset(Dataset):
    def __init__(self, X, y, transform=None):
        # Transpose X to PyTorch format: [B, C, H, W] from [B, H, W, C]
        self.X = torch.tensor(X.transpose((0, 3, 1, 2)), dtype=torch.float32)
        self.y = torch.tensor(y, dtype=torch.float32)
        self.transform = transform

    def __len__(self):
        return len(self.X)

    def __getitem__(self, idx):
        sample = self.X[idx]
        label = self.y[idx]
        if self.transform:
            sample = self.transform(sample)
        return sample, label

def split_dataset(X, y):
    idx = np.arange(len(X))
    np.random.shuffle(idx)
    n_train = int(len(X) * TRAIN_SPLIT)
    n_val   = int(len(X) * VAL_SPLIT)
    train_idx = idx[:n_train]
    val_idx   = idx[n_train:n_train + n_val]
    test_idx  = idx[n_train + n_val:]
    return train_idx, val_idx, test_idx

def main():
    print("Loading dataset...")
    X, y, n_real, n_fake = load_dataset()
    total = len(X)
    print(f"  total: {total}  (real={n_real}, fake={n_fake})")

    train_idx, val_idx, test_idx = split_dataset(X, y)
    print(f"  split: train={len(train_idx)}, val={len(val_idx)}, test={len(test_idx)}")

    # Save test sets for evaluation
    np.save(CACHE_DIR / "X_test.npy", X[test_idx])
    np.save(CACHE_DIR / "y_test.npy", y[test_idx])
    print(f"  saved {len(test_idx)} test samples to {CACHE_DIR}/")

    # Save summary
    summary = {
        "total": total, "real": n_real, "fake": n_fake,
        "train": len(train_idx), "val": len(val_idx), "test": len(test_idx)
    }
    (CACHE_DIR / "summary.json").write_text(json.dumps(summary, indent=2))
    print("DONE.")

if __name__ == "__main__":
    main()
