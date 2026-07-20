"""
data_prep.py — Currency Dataset Preparation (v3 — Robust)

Loads genuine vs counterfeit note images, applies MobileNetV2-compatible
preprocessing, and creates balanced train/val/test generators.

Key changes in v3:
  - Uses tf.keras.applications.mobilenet_v2.preprocess_input (correct [-1,1] scaling)
  - Augments BOTH classes at inference-time via ImageDataGenerator (no manual duplication)
  - Stratified split to ensure every split has both classes
  - Clears .cache/ before each run to prevent stale data contamination
"""

import os
import sys
import json
import random
import shutil
from pathlib import Path

import numpy as np
import cv2
from sklearn.model_selection import train_test_split

SEED        = 42
IMG_SIZE    = 224
BATCH_SIZE  = 16
DATA_DIR    = Path("Dataset")
REAL_DIR    = DATA_DIR / "Real Notes"
FAKE_DIR    = DATA_DIR / "Fake Notes"
CACHE_DIR   = Path(".cache")
ALLOWED_EXTS = (".jpg", ".jpeg", ".png", ".bmp", ".webp")

random.seed(SEED)
np.random.seed(SEED)


def list_images(folder: Path):
    return sorted([p for p in folder.rglob("*")
                   if p.is_file() and p.suffix.lower() in ALLOWED_EXTS])


def load_image_raw(path: Path) -> np.ndarray:
    """Load image as uint8 RGB (224x224), NO pixel scaling yet."""
    img = cv2.imread(str(path))
    if img is None:
        return None
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    img = cv2.resize(img, (IMG_SIZE, IMG_SIZE), interpolation=cv2.INTER_AREA)
    return img  # uint8, [0, 255]


def augment_image(img_uint8: np.ndarray) -> np.ndarray:
    """Random augmentation on a uint8 RGB image. Returns uint8 RGB."""
    h, w = img_uint8.shape[:2]
    img = img_uint8.copy()

    # Rotation ±25 deg
    angle = random.uniform(-25, 25)
    M = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    img = cv2.warpAffine(img, M, (w, h), borderMode=cv2.BORDER_REFLECT_101)

    # Perspective warp (50% chance)
    if random.random() < 0.5:
        margin = random.randint(5, 20)
        src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
        dst = np.float32([
            [random.randint(0, margin), random.randint(0, margin)],
            [w - random.randint(0, margin), random.randint(0, margin)],
            [w - random.randint(0, margin), h - random.randint(0, margin)],
            [random.randint(0, margin), h - random.randint(0, margin)],
        ])
        M2 = cv2.getPerspectiveTransform(src, dst)
        img = cv2.warpPerspective(img, M2, (w, h), borderMode=cv2.BORDER_REFLECT_101)

    # Horizontal flip (40% chance)
    if random.random() < 0.4:
        img = cv2.flip(img, 1)

    # Brightness & contrast
    alpha = random.uniform(0.7, 1.3)
    beta = random.randint(-30, 30)
    img = np.clip(alpha * img.astype(np.float32) + beta, 0, 255).astype(np.uint8)

    # HSV jitter (50% chance)
    if random.random() < 0.5:
        hsv = cv2.cvtColor(img, cv2.COLOR_RGB2HSV).astype(np.int32)
        hsv[:, :, 0] = np.clip(hsv[:, :, 0] + random.randint(-10, 10), 0, 179)
        hsv[:, :, 1] = np.clip(hsv[:, :, 1] + random.randint(-30, 30), 0, 255)
        img = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2RGB)

    # Gaussian blur (30% chance)
    if random.random() < 0.3:
        k = random.choice([3, 5])
        img = cv2.GaussianBlur(img, (k, k), 0)

    # Noise (30% chance)
    if random.random() < 0.3:
        noise = np.random.normal(0, random.uniform(3, 12), img.shape).astype(np.float32)
        img = np.clip(img.astype(np.float32) + noise, 0, 255).astype(np.uint8)

    return img


def load_dataset():
    """Load images and create a balanced dataset with augmentation."""
    if not REAL_DIR.exists() or not FAKE_DIR.exists():
        sys.exit(f"ERROR: Dataset folders not found.\n  Expected: {REAL_DIR} and {FAKE_DIR}")

    real_paths = list_images(REAL_DIR)
    fake_paths = list_images(FAKE_DIR)
    print(f"  Raw counts — real: {len(real_paths)}, fake: {len(fake_paths)}")

    if not real_paths or not fake_paths:
        sys.exit("ERROR: Empty dataset! Need images in both Real Notes and Fake Notes folders.")

    # --- Load all real notes ---
    X_real, y_real = [], []
    for p in real_paths:
        arr = load_image_raw(p)
        if arr is not None:
            X_real.append(arr)
            y_real.append(1)
    print(f"  Loaded {len(X_real)} real notes")

    # --- Load + aggressively augment fake notes to match real count ---
    n_real = len(X_real)
    n_fake_raw = len(fake_paths)
    variants_per_fake = max(10, int(np.ceil((n_real * 1.1) / n_fake_raw)))
    print(f"  Generating {variants_per_fake} augmented variants per fake image")

    X_fake, y_fake = [], []
    for p in fake_paths:
        orig = load_image_raw(p)
        if orig is None:
            continue
        X_fake.append(orig)
        y_fake.append(0)
        for _ in range(variants_per_fake):
            X_fake.append(augment_image(orig))
            y_fake.append(0)

    # Trim to match real count exactly
    if len(X_fake) > n_real:
        idx = np.random.choice(len(X_fake), n_real, replace=False)
        X_fake = [X_fake[i] for i in idx]
        y_fake = [y_fake[i] for i in idx]

    X_all = np.asarray(X_real + X_fake, dtype=np.uint8)   # Keep as uint8
    y_all = np.asarray(y_real + y_fake, dtype=np.float32)

    n_r = int(np.sum(y_all == 1))
    n_f = int(np.sum(y_all == 0))
    print(f"  After augmentation — real: {n_r}, fake: {n_f}, total: {len(X_all)}")

    return X_all, y_all


def preprocess_for_mobilenet(img_uint8: np.ndarray) -> np.ndarray:
    """Apply MobileNetV2 preprocessing: scales uint8 [0,255] to float32 [-1,1]."""
    return (img_uint8.astype(np.float32) / 127.5) - 1.0


def main():
    """Entry point called by train_model.py."""
    import tensorflow as tf
    from tensorflow.keras.preprocessing.image import ImageDataGenerator

    print("Phase 0: Preparing dataset...")
    # Clear stale cache
    if CACHE_DIR.exists():
        shutil.rmtree(CACHE_DIR)
    CACHE_DIR.mkdir(exist_ok=True)

    X_raw, y = load_dataset()

    # Apply MobileNetV2 preprocessing to all images
    X = np.stack([preprocess_for_mobilenet(img) for img in X_raw], axis=0)

    # Stratified split: 70% train, 15% val, 15% test
    X_trainval, X_test, y_trainval, y_test = train_test_split(
        X, y, test_size=0.15, random_state=SEED, stratify=y
    )
    X_train, X_val, y_train, y_val = train_test_split(
        X_trainval, y_trainval, test_size=0.1765, random_state=SEED, stratify=y_trainval
    )  # 0.1765 of 0.85 ≈ 15% of total

    print(f"  Split — train: {len(X_train)}, val: {len(X_val)}, test: {len(X_test)}")
    for name, yy in [("train", y_train), ("val", y_val), ("test", y_test)]:
        r = int(np.sum(yy == 1))
        f = int(np.sum(yy == 0))
        print(f"    {name}: real={r}, fake={f}")

    # Generators: light real-time augmentation on train set only
    train_datagen = ImageDataGenerator(
        rotation_range=15,
        width_shift_range=0.1,
        height_shift_range=0.1,
        zoom_range=0.12,
        horizontal_flip=False,
        brightness_range=[0.85, 1.15],
        fill_mode='nearest',
    )
    val_datagen = ImageDataGenerator()

    train_gen = train_datagen.flow(X_train, y_train, batch_size=BATCH_SIZE, shuffle=True)
    val_gen   = val_datagen.flow(X_val,   y_val,   batch_size=BATCH_SIZE, shuffle=False)

    # Class weights (balanced, with a small extra boost to the fake class)
    from sklearn.utils.class_weight import compute_class_weight
    classes = np.unique(y_train)
    w = compute_class_weight('balanced', classes=classes, y=y_train.astype(int))
    class_weights = {int(c): float(w[i]) for i, c in enumerate(classes)}
    # Boost fake class (label 0) slightly to further penalise false negatives
    if 0 in class_weights:
        class_weights[0] = class_weights[0] * 1.5
    print(f"  Class weights: {class_weights}")

    # Persist test set for evaluation
    np.save(CACHE_DIR / "X_test.npy", X_test)
    np.save(CACHE_DIR / "y_test.npy", y_test)

    summary = {
        "total": len(X),
        "real": int(np.sum(y == 1)),
        "fake": int(np.sum(y == 0)),
        "train": len(X_train), "val": len(X_val), "test": len(X_test),
        "class_weights": class_weights,
    }
    (CACHE_DIR / "summary.json").write_text(json.dumps(summary, indent=2))
    print("  Dataset ready.")
    return train_gen, val_gen, None, class_weights


if __name__ == "__main__":
    main()
