"""SQLite storage (a single file: data/payguard.db). No server needed."""
import json
import os
import random
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path

from . import auth, risk_engine

DB_PATH = Path(os.environ.get("PAYGUARD_DB", auth.DATA_DIR / "payguard.db"))

DEFAULT_SETTINGS = {"review_threshold": 40, "block_threshold": 70, "alert_on_review": True}

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY, full_name TEXT, role TEXT, salt TEXT, password_hash TEXT);
CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY, case_id TEXT, user_id TEXT, merchant TEXT, merchant_category TEXT,
  amount REAL, currency TEXT, payment_method TEXT, location TEXT, device_id TEXT, ip_address TEXT,
  velocity INTEGER, is_new_device INTEGER, is_international INTEGER,
  risk_score REAL, ml_probability REAL, rule_score INTEGER, risk_level TEXT, decision TEXT,
  reasons TEXT, factors TEXT, report TEXT, created_at TEXT);
CREATE INDEX IF NOT EXISTS idx_tx_created ON transactions(created_at);
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, transaction_id TEXT, severity TEXT, title TEXT,
  status TEXT DEFAULT 'open', created_at TEXT, resolved_at TEXT);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
"""

MERCHANTS = [  # (name, category, typical amount range)
    ("Amazon", "Shopping", (300, 6000)), ("Flipkart", "Shopping", (250, 5000)), ("Myntra", "Shopping", (400, 4000)),
    ("Swiggy", "Food", (120, 900)), ("Zomato", "Food", (150, 1100)), ("IRCTC", "Travel", (400, 4500)),
    ("MakeMyTrip", "Travel", (2000, 18000)), ("BESCOM", "Bills", (500, 3500)), ("Airtel", "Bills", (199, 1500)),
    ("Netflix", "Entertainment", (149, 649)), ("Croma", "Electronics", (3000, 45000)), ("Tanishq", "Jewelry", (8000, 90000)),
]


@contextmanager
def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with connect() as db:
        db.executescript(SCHEMA)
        if not db.execute("SELECT 1 FROM users").fetchone():
            user = os.environ.get("PAYGUARD_USER", "ayesha")
            pwd = os.environ.get("PAYGUARD_PASSWORD", "PayGuard@123")
            salt, h = auth.hash_password(pwd)
            db.execute("INSERT INTO users VALUES (?,?,?,?,?)", (user, "Bi Bi Ayesha", "User", salt, h))
        if not db.execute("SELECT 1 FROM transactions").fetchone():
            _seed(db)


# ---------- settings ----------
def get_settings(db) -> dict:
    s = dict(DEFAULT_SETTINGS)
    for row in db.execute("SELECT key, value FROM settings"):
        s[row["key"]] = json.loads(row["value"])
    return s


def save_settings(db, s: dict) -> None:
    for k, v in s.items():
        db.execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                   (k, json.dumps(v)))


# ---------- transactions ----------
def user_average(db, user_id: str):
    row = db.execute("SELECT AVG(amount) a, COUNT(*) n FROM transactions WHERE user_id=?", (user_id,)).fetchone()
    return row["a"] if row["n"] >= 5 else None


def row_to_dict(row, full: bool = True) -> dict:
    d = dict(row)
    d["reasons"] = json.loads(d["reasons"] or "[]")
    d["factors"] = json.loads(d["factors"] or "[]")
    d["is_new_device"] = bool(d["is_new_device"])
    d["is_international"] = bool(d["is_international"])
    if not full:
        d.pop("report", None)
    return d


def insert_transaction(db, tx: dict, result: dict, settings: dict) -> dict:
    case_id = "PG-" + datetime.now().strftime("%Y%m%d") + "-" + uuid.uuid4().hex[:6].upper()
    report = risk_engine.build_report(case_id, tx, result)
    db.execute(
        "INSERT INTO transactions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (tx["transaction_id"], case_id, tx["user_id"], tx["merchant"], tx["merchant_category"], tx["amount"], tx["currency"],
         tx["payment_method"], tx["location"], tx["device_id"], tx["ip_address"], tx["transactions_last_10_min"],
         int(tx["is_new_device"]), int(tx["is_international"]), result["risk_score"], result["ml_probability"],
         result["rule_score"], result["risk_level"], result["decision"], json.dumps(result["reasons"]),
         json.dumps(result["factors"]), report, tx["created_at"]))
    alert_id = None
    if result["decision"] == "BLOCK" or (result["decision"] == "REVIEW" and settings.get("alert_on_review", True)):
        sev = "HIGH" if result["decision"] == "BLOCK" else "MEDIUM"
        verb = "Blocked" if result["decision"] == "BLOCK" else "Review needed:"
        title = f"{verb} ₹{tx['amount']:,.0f} {tx['payment_method']} payment to {tx['merchant']}"
        cur = db.execute("INSERT INTO alerts(transaction_id,severity,title,status,created_at) VALUES (?,?,?,?,?)",
                         (tx["transaction_id"], sev, title, "open", tx["created_at"]))
        alert_id = cur.lastrowid
    return {"case_id": case_id, "report": report, "alert_id": alert_id}


# ---------- demo data ----------
def _seed(db, n: int = 650) -> None:
    """Fill the DB with realistic demo history (last 365 days, denser recently)."""
    rng = random.Random(7)
    settings = dict(DEFAULT_SETTINGS)
    now = datetime.now()
    rows, feats = [], []
    for _ in range(n):
        days_ago = min(364.0, rng.expovariate(1 / 80))
        ts = now - timedelta(days=days_ago, hours=rng.random() * 8)
        if days_ago < 0.4:
            ts = now - timedelta(hours=rng.random() * 9)  # make sure "today" has data
        name, cat, (lo, hi) = rng.choice(MERCHANTS)
        suspicious = rng.random() < 0.06
        amount = round(rng.uniform(lo, hi), 0)
        f = {"amount": amount, "payment_method": rng.choices(["UPI", "CARD", "NETBANKING", "WALLET"], [55, 28, 11, 6])[0],
             "location": rng.choices(["Bengaluru", "Mysuru", "Mumbai", "Delhi", "Hyderabad", "Chennai"], [50, 12, 10, 10, 9, 9])[0],
             "transactions_last_10_min": rng.choice([1, 1, 1, 2, 2, 3]), "is_new_device": rng.random() < 0.04,
             "is_international": rng.random() < 0.02, "merchant_category": cat}
        if suspicious:
            f.update(amount=round(rng.uniform(25000, 130000), 0), transactions_last_10_min=rng.choice([4, 8, 11, 14, 18]),
                     is_new_device=rng.random() < 0.8, is_international=rng.random() < 0.5)
            if rng.random() < 0.5:
                f["merchant_category"] = rng.choice(["Electronics", "Jewelry", "Crypto"])
            name = rng.choice([name, "UPI Transfer", "Unknown merchant"])
        rows.append((name, ts.replace(microsecond=0)))
        feats.append(f)
    probs = risk_engine.ml_probabilities(feats)
    rows_sorted = sorted(zip(rows, feats, probs), key=lambda x: x[0][1])
    for (name, ts), f, p in rows_sorted:
        rule, reasons = risk_engine.rule_signals(f, None, ts.hour)
        score = risk_engine.combine(p, rule)
        cls = risk_engine.classify(score, settings["review_threshold"], settings["block_threshold"])
        result = {"risk_score": score, "ml_probability": round(p, 4), "rule_score": rule, "reasons": reasons or ["No major risk indicators detected"],
                  "factors": risk_engine.explain(f, p) if cls["decision"] != "ALLOW" else [], **cls}
        tx = {"transaction_id": "TXN-" + uuid.uuid4().hex[:10].upper(), "user_id": "USR-1001", "merchant": name,
              "merchant_category": f["merchant_category"], "amount": f["amount"], "currency": "INR",
              "payment_method": f["payment_method"], "location": f["location"], "device_id": "DEV-DEMO", "ip_address": "",
              "transactions_last_10_min": f["transactions_last_10_min"], "is_new_device": f["is_new_device"],
              "is_international": f["is_international"], "created_at": ts.isoformat(timespec="seconds")}
        info = insert_transaction(db, tx, result, settings)
        if info["alert_id"] and ts < now - timedelta(days=2) and rng.random() < 0.8:  # most old alerts already handled
            db.execute("UPDATE alerts SET status=?, resolved_at=? WHERE id=?",
                       (rng.choice(["resolved", "resolved", "false_positive"]), ts.isoformat(timespec="seconds"), info["alert_id"]))
