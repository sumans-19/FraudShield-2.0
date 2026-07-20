"""
gradcam.py — Gradient-weighted Class Activation Mapping (v3 — Fixed)

Two modes:
  1. Real GradCAM (when trained Keras model is available)
  2. Edge-based fallback heatmap (when no model present)

Key fixes in v3:
  - Uses the inner MobileNetV2 submodel for GradCAM layer lookup to avoid
    Keras functional call errors
  - Properly un-scales [-1, 1] input back to [0, 255] for visual overlays
"""

from __future__ import annotations

import io
import base64
from pathlib import Path

import numpy as np
import cv2


def _unscale(img_norm: np.ndarray) -> np.ndarray:
    """Convert float32 [-1, 1] → uint8 [0, 255] for visualization."""
    return np.clip((img_norm + 1.0) * 127.5, 0, 255).astype(np.uint8)


def generate_gradcam(model, img_array, layer_name=None):
    """
    Standard GradCAM. Returns (heatmap_uint8, overlay_b64, bounding_box).

    img_array is a 1×224×224×3 numpy float32 array in [-1, 1].
    """
    try:
        import tensorflow as tf
    except ImportError:
        return _fallback_heatmap(img_array[0])

    # Find the MobileNetV2 submodel inside our model
    base_model = None
    for layer in model.layers:
        if hasattr(layer, 'layers') and len(getattr(layer, 'layers', [])) > 50:
            base_model = layer
            break

    if base_model is None:
        return _fallback_heatmap(img_array[0])

    # Find the last Conv2D inside the base model
    target_layer = None
    for layer in reversed(base_model.layers):
        if isinstance(layer, tf.keras.layers.Conv2D):
            target_layer = layer
            break

    if target_layer is None:
        return _fallback_heatmap(img_array[0])

    try:
        # Build grad-model using the base submodel's inputs/outputs
        grad_model = tf.keras.models.Model(
            inputs=base_model.inputs,
            outputs=[target_layer.output, base_model.output],
        )

        img_tensor = tf.cast(img_array, tf.float32)

        with tf.GradientTape() as tape:
            conv_out, base_out = grad_model(img_tensor, training=False)
            # Now pass base_out through the classification head
            # We need the full model output to get gradients
            tape.watch(conv_out)

        # Alternative: use the full model with GradientTape on input
        img_var = tf.Variable(img_tensor)
        with tf.GradientTape() as tape2:
            tape2.watch(img_var)
            preds = model(img_var, training=False)
            loss = preds[:, 0]

        # Get gradients w.r.t. the conv layer output via input gradients
        # Use a simpler approach: score-CAM style approximation
        # Build a model from model input → [target conv output, model output]
        grad_model2 = tf.keras.models.Model(
            inputs=model.inputs,
            outputs=[target_layer.output, model.output],
        )

        with tf.GradientTape() as tape3:
            conv_out2, preds2 = grad_model2(img_tensor, training=False)
            tape3.watch(conv_out2)
            loss2 = preds2[:, 0]

        grads = tape3.gradient(loss2, conv_out2)
        if grads is None:
            return _fallback_heatmap(img_array[0])

        pooled = tf.reduce_mean(grads, axis=(0, 1, 2)).numpy()
        conv_np = conv_out2.numpy()[0]

        heatmap = np.maximum(conv_np @ pooled, 0)
        if heatmap.max() < 1e-8:
            return _fallback_heatmap(img_array[0])
        heatmap /= heatmap.max()

        heatmap = cv2.resize(heatmap, (img_array.shape[2], img_array.shape[1]))
        heatmap = np.uint8(255 * heatmap)

        thresh = np.where(heatmap > int(0.55 * heatmap.max()), 255, 0).astype(np.uint8)
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        bbox = [0, 0, 0, 0]
        if contours:
            c = max(contours, key=cv2.contourArea)
            x, y, w, h = cv2.boundingRect(c)
            bbox = [int(x), int(y), int(x + w), int(y + h)]

        return heatmap, _overlay(img_array[0], heatmap), bbox

    except Exception as e:
        print(f"[gradcam] Real GradCAM failed: {e!r}")
        return _fallback_heatmap(img_array[0])


def _fallback_heatmap(img):
    """Edge-based synthetic heatmap when model GradCAM isn't available."""
    img_uint8 = _unscale(img)
    gray = cv2.cvtColor(img_uint8, cv2.COLOR_RGB2GRAY)
    gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    mag = np.sqrt(gx ** 2 + gy ** 2)
    heatmap = (mag / (mag.max() + 1e-8))
    heatmap = cv2.GaussianBlur(heatmap, (15, 15), 0)
    heatmap = np.uint8(255 * heatmap)

    thresh = np.where(heatmap > int(0.55 * heatmap.max()), 255, 0).astype(np.uint8)
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    bbox = [0, 0, 0, 0]
    if contours:
        c = max(contours, key=cv2.contourArea)
        x, y, w, h = cv2.boundingRect(c)
        bbox = [int(x), int(y), int(x + w), int(y + h)]

    return heatmap, _overlay(img, heatmap), bbox


def _overlay(img, heatmap):
    """Blend heatmap over original image and return base64-encoded PNG."""
    img8 = _unscale(img)
    heatmap_color = cv2.applyColorMap(heatmap, cv2.COLORMAP_JET)
    blended = cv2.addWeighted(img8, 0.6, heatmap_color, 0.4, 0)
    h, w = blended.shape[:2]
    cv2.rectangle(blended, (0, 0), (w - 1, h - 1), (255, 255, 255), 1)
    ok, buf = cv2.imencode(".png", blended)
    if not ok:
        return ""
    return base64.b64encode(buf.tobytes()).decode("ascii")


if __name__ == "__main__":
    sample = np.random.uniform(-1, 1, (1, 224, 224, 3)).astype(np.float32)
    hm, overlay_b64, bbox = _fallback_heatmap(sample[0])
    print(f"Heatmap shape: {hm.shape}, bbox: {bbox}, overlay b64 len: {len(overlay_b64)}")
