"""
data_prep.py — Phase 1 of the currency-detection pipeline.

Loads genuine vs counterfeit note images, normalises + augments them, and
splits them into 70/15/15 train/val/test sets. The MobileNetV2 input
expectation is 224×224 RGB, normalised to [0, 1].

Run:
    python data_prep.py
"""

import os
import sys
import json
import random
from pathlib import Path

import numpy as np
from sklearn.utils.class_weight import compute_class_weight
from tensorflow.keras.preprocessing.image import ImageDataGenerator, load_img, img_to_array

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

random.seed(SEED); np.random.seed(SEED)

ALLOWED_EXTS = (".jpg", ".jpeg", ".png", ".bmp", ".webp")

def list_images(folder: Path):
    # Recursively collect all images from folder and ALL subfolders
    return sorted([p for p in folder.rglob("*") if p.is_file() and p.suffix.lower() in ALLOWED_EXTS])

# ---------- 1. Load + label + preprocess ----------------------------------
def load_image(path: Path):
    img = load_img(path, target_size=(IMG_SIZE, IMG_SIZE))
    arr = img_to_array(img)  # floats, 0..255
    if arr.ndim == 2:
        arr = np.stack([arr] * 3, axis=-1)            # grayscale → RGB
    if arr.shape[-1] == 4:
        arr = arr[..., :3]                            # RGBA → RGB
    return arr / 255.0                                # normalise to [0, 1]

def load_dataset():
    if not REAL_DIR.exists() or not FAKE_DIR.exists():
        sys.exit(
            f"ERROR: dataset folders not found.\n"
            f"  expected: {REAL_DIR}  and  {FAKE_DIR}\n"
            f"  fix: download from "
            f"https://www.kaggle.com/datasets/sreeharisureshkaggle/fake-currency-detection-dataset\n"
            f"       and unzip into {DATA_DIR}/ so you have:\n"
            f"         {REAL_DIR}/<real images>.jpg\n"
            f"         {FAKE_DIR}/<fake images>.jpg\n"
        )
    real = list_images(REAL_DIR)
    fake = list_images(FAKE_DIR)
    if not real or not fake:
        sys.exit(
            f"ERROR: empty dataset.\n"
            f"  {REAL_DIR} has {len(real)} images\n"
            f"  {FAKE_DIR} has {len(fake)} images\n"
            f"  Need at least 1 image in each folder to continue."
        )
    X = []
    y = []
    for p in real:
        X.append(load_image(p)); y.append(1)            # genuine = 1
    for p in fake:
        X.append(load_image(p)); y.append(0)            # counterfeit = 0
    X = np.asarray(X, dtype=np.float32)
    y = np.asarray(y, dtype=np.float32)
    return X, y, len(real), len(fake)

# ---------- 2. Split -------------------------------------------------------
def split_dataset(X, y):
    idx = np.arange(len(X)); np.random.shuffle(idx)
    n_train = int(len(X) * TRAIN_SPLIT)
    n_val   = int(len(X) * VAL_SPLIT)
    train_idx = idx[:n_train]
    val_idx   = idx[n_train:n_train + n_val]
    test_idx  = idx[n_train + n_val:]
    return train_idx, val_idx, test_idx

# ---------- 3. Augmentation -----------------------------------------------
def make_generators(X, y, train_idx, val_idx, test_idx):
    train_datagen = ImageDataGenerator(
        rotation_range=25,        # stronger augmentation for small dataset
        width_shift_range=0.15,
        height_shift_range=0.15,
        zoom_range=0.2,
        horizontal_flip=False,    # IMPORTANT: notes have a fixed direction
        brightness_range=[0.7, 1.3],
        shear_range=0.1,
        fill_mode='nearest',
    )
    val_datagen = ImageDataGenerator()  # no augmentation for validation

    def flow(idxs, gen, shuffle):
        return gen.flow(X[idxs], y[idxs], batch_size=BATCH_SIZE, shuffle=shuffle)

    return (flow(train_idx, train_datagen, shuffle=True),
            flow(val_idx,   val_datagen,   shuffle=False),
            flow(test_idx,  val_datagen,   shuffle=False))

# ---------- 4. Class weights ----------------------------------------------
def compute_weights(y):
    classes = np.unique(y)
    w = compute_class_weight('balanced', classes=classes, y=y.astype(int))
    return {int(c): float(w[i]) for i, c in enumerate(classes)}

# ---------- 5. Main -------------------------------------------------------
def main():
    print("Loading dataset…")
    X, y, n_real, n_fake = load_dataset()
    total = len(X)
    print(f"  total: {total}  (real={n_real}, fake={n_fake})")

    # class balance check
    if abs(n_real - n_fake) / max(n_real, n_fake) > 0.20:
        print(f"  [!] class imbalance > 20% -- applying class weights")
    else:
        print(f"  [OK] class balance looks OK")

    train_idx, val_idx, test_idx = split_dataset(X, y)
    print(f"  split: train={len(train_idx)}, val={len(val_idx)}, test={len(test_idx)}")

    train_gen, val_gen, test_gen = make_generators(X, y, train_idx, val_idx, test_idx)
    class_weights = compute_weights(y[train_idx])
    print(f"  class weights: {class_weights}")

    # persist test arrays for later evaluation
    np.save(CACHE_DIR / "X_test.npy",  X[test_idx])
    np.save(CACHE_DIR / "y_test.npy",  y[test_idx])
    print(f"  saved {len(test_idx)} test samples to {CACHE_DIR}/")

    summary = {
        "total": total, "real": n_real, "fake": n_fake,
        "train": len(train_idx), "val": len(val_idx), "test": len(test_idx),
        "class_weights": class_weights,
    }
    (CACHE_DIR / "summary.json").write_text(json.dumps(summary, indent=2))
    print("DONE.")
    return train_gen, val_gen, test_gen, class_weights

if __name__ == "__main__":
    main()
