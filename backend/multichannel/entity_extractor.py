"""
entity_extractor.py

Helper functions to extract structured entities (phone numbers, amounts,
UPI IDs, bank accounts, and impersonated agencies) from conversation transcripts.
"""

import re
from typing import List, Dict, Any, Set

# Regex patterns
PHONE_PATTERN = re.compile(r"\b(?:\+?91[\s-]?)?[6-9]\d{9}\b")
UPI_PATTERN = re.compile(r"\b[a-zA-Z0-9.\-_]+@[a-zA-Z0-9.\-_]+\b")
BANK_ACC_PATTERN = re.compile(r"\b\d{9,18}\b")

# Keywords that suggest a nearby number is a bank account number
BANK_CONTEXT_KEYWORDS = {"account", "a/c", "acc", "bank", "no", "number", "transfer", "deposit"}

AGENCY_PATTERNS = {
    "CBI": r"\bCBI\b|central bureau of investigation",
    "Enforcement Directorate (ED)": r"\bED\b|enforcement directorate",
    "NIA": r"\bNIA\b|national investigation agency",
    "Customs": r"customs\s+offic|customs\s+department",
    "RBI": r"\bRBI\b|reserve bank of india",
    "Cyber Cell": r"cyber\s*cell|cyber\s*police|cyber\s*crime",
    "Police / Narcotics": r"police|narcotics|drug\s+trafficking|crime\s+branch"
}

def extract_phone_numbers(text: str) -> List[str]:
    """Extract Indian phone numbers from text and clean them to standard format."""
    matches = PHONE_PATTERN.findall(text)
    cleaned = []
    for num in matches:
        # Strip spaces and dashes
        num_clean = re.sub(r"[\s-]", "", num)
        # Normalize to include +91 prefix
        if len(num_clean) == 10:
            num_clean = "+91" + num_clean
        elif num_clean.startswith("0") and len(num_clean) == 11:
            num_clean = "+91" + num_clean[1:]
        elif num_clean.startswith("91") and len(num_clean) == 12:
            num_clean = "+" + num_clean
        elif not num_clean.startswith("+"):
            num_clean = "+" + num_clean
        cleaned.append(num_clean)
    return list(dict.fromkeys(cleaned))  # deduplicate

def extract_amounts(text: str) -> List[float]:
    """
    Extract Rupee amounts mentioned in the text.
    Handles formats like Rs. 50,000, 2 Lakh, 1.5 crore, ₹500.
    Returns amounts converted to absolute INR value (float).
    """
    amounts = []
    
    # 1. Search for lakh/crore patterns
    # e.g., "Rs 4 lakh", "5.5 Lakhs", "2 crore"
    lakh_crore_pat = r"(\d[\d,.]*)\s*(lakh|lac|crore|cr)s?\b"
    for m in re.finditer(lakh_crore_pat, text, re.IGNORECASE):
        try:
            num = float(m.group(1).replace(",", ""))
            unit = m.group(2).lower()
            if unit in ("crore", "cr"):
                val = num * 10000000.0  # Crore
            else:
                val = num * 100000.0     # Lakh
            amounts.append(val)
        except ValueError:
            pass
            
    # 2. Search for direct rupee representations (e.g. Rs 50,000, ₹1,500, INR 20000)
    # Exclude matches already grabbed by lakh/crore by verifying they don't precede a unit
    rupee_pat = r"(?:rs\.?|inr|₹)\s*(\d[\d,.]*)"
    for m in re.finditer(rupee_pat, text, re.IGNORECASE):
        # Check context following the match to ensure it isn't lakh/crore
        match_end = m.end()
        post_text = text[match_end:match_end+15].lower().strip()
        if any(u in post_text for u in ("lakh", "lac", "crore", "cr")):
            continue
        try:
            val_str = m.group(1).replace(",", "")
            # If string ends with a dot followed by no numbers or if we have float issues:
            if val_str.endswith("."):
                val_str = val_str[:-1]
            amounts.append(float(val_str))
        except ValueError:
            pass
            
    return list(dict.fromkeys(amounts))  # deduplicate

def extract_upi_ids(text: str) -> List[str]:
    """Extract UPI IDs (VPA) from text."""
    matches = UPI_PATTERN.findall(text)
    return list(dict.fromkeys(matches))

def extract_bank_accounts(text: str) -> List[str]:
    """
    Extract bank account numbers. Check window context of matching digits
    to reduce false positives.
    """
    accounts = []
    for m in re.finditer(BANK_ACC_PATTERN, text):
        num = m.group(0)
        # Check surrounding text for bank indicators
        start = max(0, m.start() - 25)
        end = min(len(text), m.end() + 25)
        context = text[start:end].lower()
        
        # If any of the bank keywords are in the context, high confidence
        if any(kw in context for kw in BANK_CONTEXT_KEYWORDS):
            accounts.append(num)
    return list(dict.fromkeys(accounts))

def extract_impersonated_agencies(text: str) -> List[str]:
    """Identify which national agencies the caller is claiming to represent."""
    agencies = []
    for name, pattern in AGENCY_PATTERNS.items():
        if re.search(pattern, text, re.IGNORECASE):
            agencies.append(name)
    return agencies

def extract_all_entities(text: str) -> Dict[str, Any]:
    """Run all extractors and return a unified dict of results."""
    return {
        "scammer_numbers": extract_phone_numbers(text),
        "amounts": extract_amounts(text),
        "upi_ids": extract_upi_ids(text),
        "bank_accounts": extract_bank_accounts(text),
        "impersonated_agencies": extract_impersonated_agencies(text)
    }
