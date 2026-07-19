"""
geo_data_generator.py

Two layers of geographic fraud data for the National Crime Intelligence
Dashboard:

  * generate_city_fraud_data()    — synthetic per-city aggregate stats
  * generate_incident_points()    — individual incident markers scattered
                                    around each city center

The numbers are tuned for an Indian law-enforcement demo: metros are
noticeably hotter, and digital-arrest + investment scams dominate.
"""

from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone
from typing import List

from faker import Faker

Faker.seed(42)
random.seed(42)
fake = Faker("en_IN")

# Hardcoded coords — these are real city centers, used both for circle
# placement and for scattering incident points around them.
INDIAN_CITIES = [
    ("Mumbai",         19.0760, 72.8777),
    ("Delhi",          28.6139, 77.2090),
    ("Bengaluru",      12.9716, 77.5946),
    ("Hyderabad",      17.3850, 78.4867),
    ("Chennai",        13.0827, 80.2707),
    ("Kolkata",        22.5726, 88.3639),
    ("Pune",           18.5204, 73.8567),
    ("Ahmedabad",      23.0225, 72.5714),
    ("Jaipur",         26.9124, 75.7873),
    ("Lucknow",        26.8467, 80.9462),
    ("Surat",          21.1702, 72.8311),
    ("Kanpur",         26.4499, 80.3319),
    ("Nagpur",         21.1458, 79.0882),
    ("Indore",         22.7196, 75.8577),
    ("Bhopal",         23.2599, 77.4126),
    ("Patna",          25.5941, 85.1376),
    ("Vadodara",       22.3072, 73.1812),
    ("Coimbatore",     11.0168, 76.9558),
    ("Visakhapatnam",  17.6868, 83.2185),
    ("Kochi",           9.9312, 76.2673),
    ("Mysuru",         12.2958, 76.6394),
    ("Mysore",         12.2958, 76.6394),
    ("Mangaluru",      12.9141, 74.8560),
    ("Mangalore",      12.9141, 74.8560),
    ("Chandigarh",     30.7333, 76.7794),
    ("Noida",          28.5355, 77.3910),
    ("Gurugram",       28.4595, 77.0266),
    ("Gurgaon",        28.4595, 77.0266),
    ("Bhubaneswar",    20.2961, 85.8245),
    ("Guwahati",       26.1445, 91.7362),
    ("Ranchi",         23.3441, 85.3096),
    ("Thiruvananthapuram", 8.5241, 76.9366),
    ("Trivandrum",     8.5241, 76.9366),
    ("Vijayawada",     16.5062, 80.6480),
    ("Shimla",         31.1048, 77.1734),
    ("Dehradun",       30.3165, 78.0322),
    ("Varanasi",       25.3176, 82.9739),
    ("Agra",           27.1767, 78.0081),
]

METRO_MULTIPLIER = {"Mumbai", "Delhi", "Bengaluru"}


def _weighted_trend() -> str:
    """60% increasing, 25% stable, 15% decreasing."""
    r = random.random()
    if r < 0.60:
        return "increasing"
    if r < 0.85:
        return "stable"
    return "decreasing"


def _risk_level(complaints: int) -> str:
    if complaints > 1000:
        return "CRITICAL"
    if complaints > 500:
        return "HIGH"
    if complaints > 200:
        return "MEDIUM"
    return "LOW"


def _priority_score(c: dict) -> float:
    """Weighted score used to rank cities for dispatch."""
    return (c["total_complaints"] * 0.4) + (c["total_amount_lost_crore"] * 10 * 0.3) + (c["active_fraud_rings"] * 50 * 0.3)


def _dispatch_recommendation(c: dict) -> str:
    """Plain-text dispatch hint for the law-enforcement panel."""
    units = max(1, c["active_fraud_rings"] * 2)
    ring_phrase = (
        f"{c['active_fraud_rings']} active fraud ring{'s' if c['active_fraud_rings'] != 1 else ''}"
    )
    return (
        f"Deploy {units} additional cyber investigation unit{'s' if units != 1 else ''} — "
        f"{c['risk_level']} complaint volume with {ring_phrase} and "
        f"₹{c['total_amount_lost_crore']}Cr at risk in last 30 days."
    )


def generate_city_fraud_data() -> List[dict]:
    """Returns 20 city-aggregate dicts with deterministic seed."""
    out: List[dict] = []
    for name, lat, lng in INDIAN_CITIES:
        base_lo, base_hi = 50, 2000
        if name in METRO_MULTIPLIER:
            complaints = random.randint(base_lo * 2, base_hi * 2)
        else:
            complaints = random.randint(base_lo, base_hi)

        amount_crore = round(random.uniform(0.5, max(0.6, complaints * 0.15)), 2)
        digital_arrest = random.randint(int(complaints * 0.10), int(complaints * 0.40))
        investment = random.randint(int(complaints * 0.20), int(complaints * 0.50))
        counterfeit = random.randint(int(complaints * 0.05), int(complaints * 0.15))
        rings = random.randint(1, max(1, complaints // 100) + 1)

        out.append({
            "city": name,
            "lat": lat,
            "lng": lng,
            "total_complaints": int(complaints),
            "total_amount_lost_crore": amount_crore,
            "total_amount_lost_inr": int(amount_crore * 1_00_00_000),
            "digital_arrest_cases": int(digital_arrest),
            "investment_scam_cases": int(investment),
            "counterfeit_currency_cases": int(counterfeit),
            "active_fraud_rings": int(rings),
            "risk_level": _risk_level(complaints),
            "month_trend": _weighted_trend(),
            "last_updated": datetime.now(timezone.utc).isoformat(),
        })

    # Add priority ranking (1 = top of the list)
    ranked = sorted(out, key=_priority_score, reverse=True)
    for rank, c in enumerate(ranked, start=1):
        c["priority_rank"] = rank
        c["priority_score"] = round(_priority_score(c), 2)
        c["dispatch_recommendation"] = _dispatch_recommendation(c)
    return ranked


def generate_incident_points(city_data: List[dict]) -> List[dict]:
    """Scatters individual incident points around each city center."""
    points: List[dict] = []
    incident_types = [
        "digital_arrest",
        "investment_scam",
        "impersonation_fraud",
        "counterfeit_currency",
        "phishing",
    ]
    now = datetime.now(timezone.utc)
    for city in city_data:
        # Roughly complaints/50 markers, capped at 30 to keep the map clean
        n = min(30, max(2, city["total_complaints"] // 50))
        for _ in range(n):
            # Random noise so the points scatter around the city center
            lat = city["lat"] + random.uniform(-0.15, 0.15)
            lng = city["lng"] + random.uniform(-0.15, 0.15)
            incident_type = random.choice(incident_types)
            severity = random.choices(
                ["HIGH", "MEDIUM", "LOW"], weights=[0.30, 0.50, 0.20]
            )[0]
            amount_lakh = round(random.uniform(1, 50), 2)
            reported_at = now - timedelta(minutes=random.randint(2, 60 * 24 * 7))
            status = random.choices(
                ["under_investigation", "resolved", "escalated"],
                weights=[0.60, 0.25, 0.15],
            )[0]
            points.append({
                "id": f"pt-{city['city'].lower()}-{len(points):04d}",
                "lat": lat,
                "lng": lng,
                "city": city["city"],
                "incident_type": incident_type,
                "severity": severity,
                "amount_lost_lakh": amount_lakh,
                "amount_lost_inr": int(amount_lakh * 1_00_000),
                "reported_at": reported_at.isoformat(),
                "status": status,
                "source": "synthetic",
            })
    return points


def city_stripped(c: dict) -> dict:
    """Return a small city summary used by the dispatch list."""
    return {
        "city": c["city"],
        "lat": c["lat"],
        "lng": c["lng"],
        "priority_rank": c["priority_rank"],
        "priority_score": c["priority_score"],
        "risk_level": c["risk_level"],
        "total_complaints": c["total_complaints"],
        "total_amount_lost_crore": c["total_amount_lost_crore"],
        "active_fraud_rings": c["active_fraud_rings"],
        "dispatch_recommendation": c["dispatch_recommendation"],
    }


if __name__ == "__main__":
    cities = generate_city_fraud_data()
    print("Cities:", len(cities))
    print("Top 3:")
    for c in cities[:3]:
        print(f"  #{c['priority_rank']} {c['city']:14s} score={c['priority_score']:7.2f}  "
              f"complaints={c['total_complaints']:5d}  amount=₹{c['total_amount_lost_crore']}Cr  "
              f"rings={c['active_fraud_rings']}  risk={c['risk_level']}")
    pts = generate_incident_points(cities)
    print("Incident points:", len(pts))
