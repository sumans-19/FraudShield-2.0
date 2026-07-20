"""
classical_verifier.py - Classical CV-based Feature Verification

This module uses OpenCV (ORB feature matching, Homography) and SSIM to verify 
structural features of 500 and 2000 INR notes based on predefined templates.
"""

import cv2
import numpy as np
from skimage.metrics import structural_similarity as ssim
from pathlib import Path
import os
import glob

# Constants
DATASET_DIR = Path("Dataset/Real Notes")

# Feature search constraints (from the notebook)
# For 2000 Notes
F2000 = {
    "search_area": [
        [200, 270, 160, 330],
        [1050, 1500, 250, 400],
        [50, 400, 0, 100],
        [750, 1050, 0, 100],
        [850, 1050, 280, 380],
        [700, 820, 290, 370],
        [400, 650, 0, 100]
    ],
    "area_limits": [
        [10000, 14000],
        [9000, 15000],
        [17000, 21500],
        [19000, 28000],
        [17500, 23000],
        [6500, 9000],
        [10000, 16000]
    ],
    "thresholds": [0.45, 0.40, 0.45, 0.45, 0.50, 0.40, 0.50]
}

# For 500 Notes
F500 = {
    "search_area": [
        [200, 300, 200, 370],
        [1050, 1500, 300, 450],
        [100, 450, 20, 120],
        [690, 1050, 20, 120],
        [820, 1050, 350, 430],
        [700, 810, 330, 430],
        [400, 650, 0, 100]
    ],
    "area_limits": [
        [12000, 17000],
        [10000, 18000],
        [20000, 30000],
        [24000, 36000],
        [15000, 25000],
        [7000, 13000],
        [11000, 18000]
    ],
    "thresholds": [0.45, 0.40, 0.45, 0.45, 0.50, 0.40, 0.50]
}

# Global Template Cache
_TEMPLATES_CACHE = {"2000": {}, "500": {}}

def preload_templates():
    """Loads all feature templates into memory on startup for fast matching."""
    base_dir = Path(__file__).parent / "Dataset" / "Real Notes"
    for denom, dir_name in [("2000", "2000_Features Dataset"), ("500", "500_Features Dataset")]:
        base_path = base_dir / dir_name
        if not base_path.exists():
            continue
            
        for feature_idx in range(1, 8):
            feature_dir = base_path / str(feature_idx)
            if not feature_dir.exists():
                continue
                
            _TEMPLATES_CACHE[denom][feature_idx] = []
            for img_path in feature_dir.glob("*.jpg"):
                tpl = cv2.imread(str(img_path))
                if tpl is not None:
                    tpl_blur = cv2.GaussianBlur(tpl, (5, 5), 0)
                    tpl_gray = cv2.cvtColor(tpl_blur, cv2.COLOR_BGR2GRAY)
                    _TEMPLATES_CACHE[denom][feature_idx].append((tpl_blur, tpl_gray))
    print("Pre-loaded classical verifier templates.")


def _compute_orb(template_gray, query_img):
    orb = cv2.ORB_create(nfeatures=700, scaleFactor=1.2, nlevels=8, edgeThreshold=15)
    kpts1, descs1 = orb.detectAndCompute(template_gray, None)
    kpts2, descs2 = orb.detectAndCompute(query_img, None)
    
    if descs1 is None or descs2 is None:
        return None, None
        
    bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    matches = bf.match(descs1, descs2)
    dmatches = sorted(matches, key=lambda x: x.distance)
    
    if len(dmatches) < 4:
        return None, None
        
    src_pts = np.float32([kpts1[m.queryIdx].pt for m in dmatches]).reshape(-1, 1, 2)
    dst_pts = np.float32([kpts2[m.trainIdx].pt for m in dmatches]).reshape(-1, 1, 2)
    
    M, mask = cv2.findHomography(src_pts, dst_pts, cv2.RANSAC, 5.0)
    
    if M is not None:
        h, w = template_gray.shape[:2]
        pts = np.float32([[0, 0], [0, h-1], [w-1, h-1], [w-1, 0]]).reshape(-1, 1, 2)
        dst = cv2.perspectiveTransform(pts, M)
        return dst, dst_pts
    return None, None

def _calculate_ssim(template_img, query_img):
    min_w = min(template_img.shape[1], query_img.shape[1])
    min_h = min(template_img.shape[0], query_img.shape[0])
    if min_w == 0 or min_h == 0:
        return 0.0
        
    img1 = cv2.resize(template_img, (min_w, min_h))
    img2 = cv2.resize(query_img, (min_w, min_h))
    
    img1 = cv2.cvtColor(img1, cv2.COLOR_BGR2GRAY)
    img2 = cv2.cvtColor(img2, cv2.COLOR_BGR2GRAY)
    
    score, _ = ssim(img1, img2, full=True)
    return score

def verify_note(image_path_or_bytes):
    """
    Verifies a note using ORB feature matching and SSIM.
    Auto-detects denomination (500 or 2000) by picking the best match.
    Returns: dict with structural breakdown and boolean status.
    """
    if isinstance(image_path_or_bytes, str):
        test_img = cv2.imread(image_path_or_bytes)
    else:
        np_arr = np.frombuffer(image_path_or_bytes, np.uint8)
        test_img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)

    if test_img is None:
        return {"status": "Error", "message": "Could not read image"}

    # Resize exactly as notebook expects
    test_img = cv2.resize(test_img, (1165, 455))
    blur_test_img = cv2.GaussianBlur(test_img, (5, 5), 0)
    gray_test_img = cv2.cvtColor(blur_test_img, cv2.COLOR_BGR2GRAY)
    
    best_result = None
    best_success_count = -1

    for denomination, features_config in [("2000", F2000), ("500", F500)]:
        cache = _TEMPLATES_CACHE.get(denomination, {})
        if not cache:
            continue

        feature_results = []
        successful_features = 0
        total_tested = 7

        for feature_idx in range(1, 8):
            templates = cache.get(feature_idx, [])
            if not templates:
                feature_results.append({"feature": feature_idx, "status": "No Templates", "ssim": 0})
                continue

            search_area = features_config["search_area"][feature_idx - 1]
            min_area, max_area = features_config["area_limits"][feature_idx - 1]
            min_allowed_ssim = features_config["thresholds"][feature_idx - 1]
            
            test_img_mask = gray_test_img.copy()
            test_img_mask[:, :search_area[0]] = 0
            test_img_mask[:, search_area[1]:] = 0
            test_img_mask[:search_area[2], :] = 0
            test_img_mask[search_area[3]:, :] = 0
            
            max_score = -1.0
            
            for tpl_blur, tpl_gray in templates:
                dst, dst_pts = _compute_orb(tpl_gray, test_img_mask)
                if dst is None:
                    continue
                    
                x, y, w, h = cv2.boundingRect(dst)
                feature_area = w * h
                
                if feature_area < min_area or feature_area > max_area:
                    x, y, w, h = cv2.boundingRect(dst_pts)
                    feature_area = w * h
                    if feature_area < min_area or feature_area > max_area:
                        continue
                
                # Bound crop
                y = max(0, y)
                x = max(0, x)
                crop_img = blur_test_img[y:y+h, x:x+w]
                if crop_img.shape[0] == 0 or crop_img.shape[1] == 0:
                    continue
                    
                score = _calculate_ssim(tpl_blur, crop_img)
                if score > max_score:
                    max_score = score
                    
            if max_score >= min_allowed_ssim:
                successful_features += 1
                feature_results.append({"feature": feature_idx, "status": "Passed", "ssim": round(max_score, 4)})
            else:
                feature_results.append({"feature": feature_idx, "status": "Failed", "ssim": round(max_score, 4) if max_score > 0 else 0})

        result = {
            "denomination": denomination,
            "verified_features": successful_features,
            "total_features": total_tested,
            "is_structurally_valid": successful_features >= 4,
            "details": feature_results
        }

        if successful_features > best_success_count:
            best_success_count = successful_features
            best_result = result

    if best_result is None:
        return {"status": "Error", "message": "No templates available for any denomination"}

    return best_result
