import random
from faker import Faker

# Fixed seed for deterministic demo data
Faker.seed(42)
random.seed(42)
fake = Faker('en_IN')  # Indian context


def _layered_positions(ids, top, bottom, x_min, x_max, jitter=18):
    """
    Build deterministic, evenly spaced x/y coordinates for a list of node
    ids so the force-graph renders them in clean horizontal layers
    (devices on top, scammers below, victims, mules, kingpin at the bottom).
    """
    count = len(ids)
    if count == 1:
        xs = [(x_min + x_max) / 2]
    else:
        step = (x_max - x_min) / (count - 1)
        xs = [x_min + step * i for i in range(count)]
    return [
        {
            "id": node_id,
            "x": x + random.uniform(-jitter, jitter),
            "y": random.uniform(top, bottom),
        }
        for node_id, x in zip(ids, xs)
    ]


def generate_fraud_network():
    """
    Returns a synthetic fraud network dict with the shape:
        {"nodes": [...], "edges": [...]}

    Each node also carries a deterministic (x, y) so the React graph
    renders layered instead of force-collapsed.
    """
    nodes = []
    edges = []

    # X-extents of the canvas (the frontend reads these via fx/fy pinning).
    # Aspect ratio chosen to match the typical ~2.3:1 graph canvas so the
    # layered layout fills the whole viewport.
    X_MIN, X_MAX = -720, 720

    # --- GENERATE NODES ---
    # 1. Scammer Numbers (5)
    scammer_ids = []
    for i in range(5):
        node_id = f"scam_num_{i}"
        scammer_ids.append(node_id)
        nodes.append({
            "id": node_id,
            "label": f"+91 {random.randint(90000, 99999)} {random.randint(10000, 99999)}",
            "type": "scammer_number",
            "val": 1.4,
        })

    # 2. Victims (8)
    victim_ids = []
    victim_names = [
        ("Riya Sharma",    "Mumbai"),
        ("Amit Verma",     "Delhi"),
        ("Neha Gupta",     "Bangalore"),
        ("Pooja Singh",    "Pune"),
        ("Pooja Singh",    "Hyderabad"),
        ("Vikram Patel",   "Ahmedabad"),
        ("Sunita Devi",    "Kolkata"),
        ("Karan Mehta",    "Chennai"),
    ]
    for i in range(8):
        node_id = f"victim_{i}"
        victim_ids.append(node_id)
        name, city = victim_names[i]
        amount = random.randint(50000, 200000)
        nodes.append({
            "id": node_id,
            "label": f"{name}\n{city}",
            "name": name,
            "city": city,
            "type": "victim",
            "amount_lost": amount,
            "val": 1.0,
            "reports_filed": random.randint(1, 4),
            "first_seen": fake.date_between(start_date="-30d", end_date="today").isoformat(),
        })

    # 3. Mule Accounts (6)
    mule_ids = []
    for i in range(6):
        node_id = f"mule_{i}"
        mule_ids.append(node_id)
        acc_no = f"{random.randint(100000000000, 999999999999)}"
        nodes.append({
            "id": node_id,
            "label": f"Mule A/C\n{acc_no}",
            "type": "mule_account",
            "bank": fake.company(),
            "ifsc": f"{''.join(random.choices('SBINHDFCICICI', k=4))}0{random.randint(100000, 999999)}",
            "opened_on": fake.date_between(start_date="-180d", end_date="-30d").isoformat(),
            "val": 2.0,
        })

    # 4. Kingpin Account (1)
    kingpin_id = "kingpin_0"
    kingpin_acc = f"{random.randint(1000000000000, 9999999999999)}"
    nodes.append({
        "id": kingpin_id,
        "label": f"Kingpin A/C\n{kingpin_acc}",
        "type": "kingpin_account",
        "bank": "HDFC Bank · Andheri",
        "ifsc": "HDFC0001234",
        "opened_on": "2022-08-12",
        "val": 5.0,
    })

    # 5. Shared Devices (3–4)
    device_count = random.randint(3, 4)
    device_ids = []
    for i in range(device_count):
        node_id = f"device_{i}"
        device_ids.append(node_id)
        fp = fake.md5()[:10].lower()
        nodes.append({
            "id": node_id,
            "label": f"Device FP\n{fp}",
            "type": "device",
            "fingerprint": fp,
            "os": random.choice(["Android 13", "iOS 17", "Android 12"]),
            "val": 3.0,
        })

    # --- LAYERED POSITIONS (so the graph renders cleanly) ---
    layers = [
        ("device",          device_ids,  -240, -210, X_MIN + 110, X_MAX - 110, 10),
        ("scammer_number",  scammer_ids,  -90,  -60, X_MIN + 80,  X_MAX - 80,  14),
        ("victim",          victim_ids,    30,   70, X_MIN + 50,  X_MAX - 50,  18),
        ("mule_account",    mule_ids,     160,  200, X_MIN + 100, X_MAX - 100, 16),
        ("kingpin_account", [kingpin_id], 290,  310, 0, 0, 0),
    ]
    for kind, ids, top, bottom, x_min, x_max, jitter in layers:
        positions = _layered_positions(ids, top, bottom, x_min, x_max, jitter)
        lookup = {p["id"]: p for p in positions}
        for node in nodes:
            if node["id"] in lookup:
                node["x"] = lookup[node["id"]]["x"]
                node["y"] = lookup[node["id"]]["y"]

    # --- GENERATE EDGES ---
    # Scammer -> Victim (called)
    for vic in victim_ids:
        # Make sure each victim is called by 1–3 scammers for layered look
        picks = random.sample(scammer_ids, k=random.randint(1, 3))
        for scammer in picks:
            edges.append({
                "source": scammer,
                "target": vic,
                "relationship_type": "called",
                "calls": random.randint(1, 5),
                "duration_sec": random.randint(45, 480),
                "timestamp": fake.date_time_between(start_date="-7d", end_date="now").isoformat(),
            })

    # Victim -> Mule (transferred_to)
    for vic_node in [n for n in nodes if n["type"] == "victim"]:
        chosen_mules = random.sample(mule_ids, k=random.randint(1, 2))
        for mule in chosen_mules:
            amount = vic_node["amount_lost"] // len(chosen_mules)
            edges.append({
                "source": vic_node["id"],
                "target": mule,
                "relationship_type": "transferred_to",
                "amount": amount,
                "txn_id": f"UPI/{fake.uuid4()[:12].upper()}",
                "timestamp": fake.date_time_between(start_date="-3d", end_date="now").isoformat(),
            })

    # Mule -> Kingpin (forwarded_to)
    for mule in mule_ids:
        edges.append({
            "source": mule,
            "target": kingpin_id,
            "relationship_type": "forwarded_to",
            "amount": random.randint(50000, 200000),
            "txn_id": f"IMPS/{fake.uuid4()[:12].upper()}",
            "timestamp": fake.date_time_between(start_date="-2d", end_date="now").isoformat(),
        })

    # Device -> Scammer (same_device)
    for scammer in scammer_ids:
        device = random.choice(device_ids)
        edges.append({
            "source": device,
            "target": scammer,
            "relationship_type": "same_device",
            "first_seen": fake.date_between(start_date="-30d", end_date="-10d").isoformat(),
            "sessions": random.randint(3, 12),
        })

    return {"nodes": nodes, "edges": edges}


if __name__ == "__main__":
    data = generate_fraud_network()
    print(f"Generated {len(data['nodes'])} nodes and {len(data['edges'])} edges.")
