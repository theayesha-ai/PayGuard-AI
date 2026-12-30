"""
PayGuard AI - FastAPI application.

Run from the project root:
    uvicorn backend.main:app --reload
Then open http://127.0.0.1:8000  (the API also serves the frontend).
"""
import csv
import io
import time
from collections import defaultdict
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import auth, database as dbm, risk_engine, scam_scanner
from .schemas import AlertStatusIn, LoginIn, RegisterIn, MessageScanIn, SettingsIn, TransactionIn

FRONTEND_DIR = Path(__file__).resolve().parents[1] / "frontend"
_failed_logins: dict[str, list[float]] = defaultdict(list)


@asynccontextmanager
async def lifespan(_: FastAPI):
    dbm.init_db()
    risk_engine.get_model()  # load (or retrain) once at start-up
    yield


app = FastAPI(title="PayGuard AI", description="AI-powered payment risk & fraud detection", version="2.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["http://127.0.0.1:8000", "http://localhost:8000"],
                   allow_methods=["*"], allow_headers=["*"])


# ------------------------------------------------------------------ health + auth
@app.get("/health")
def health():
    return {"status": "healthy", "service": "PayGuard AI", "version": app.version}


@app.post("/api/auth/login")
def login(body: LoginIn, request: Request):
    ip = request.client.host if request.client else "?"
    recent = [t for t in _failed_logins[ip] if t > time.time() - 60]
    _failed_logins[ip] = recent
    if len(recent) >= 5:
        raise HTTPException(429, "Too many failed attempts. Wait a minute and try again.")
    with dbm.connect() as db:
        row = db.execute("SELECT * FROM users WHERE username=?", (body.username.strip().lower(),)).fetchone()
    if not row or not auth.verify_password(body.password, row["salt"], row["password_hash"]):
        _failed_logins[ip].append(time.time())
        raise HTTPException(401, "Incorrect username or password.")
    return {"token": auth.make_token(row["username"]), "user": {"username": row["username"], "full_name": row["full_name"], "role": row["role"]}}


@app.post("/api/auth/register")
def register(body: RegisterIn):
    username = body.username.strip().lower()
    full_name = body.full_name.strip()
    if not full_name:
        raise HTTPException(422, "Please enter your full name.")
    salt, password_hash = auth.hash_password(body.password)
    with dbm.connect() as db:
        if db.execute("SELECT 1 FROM users WHERE username=?", (username,)).fetchone():
            raise HTTPException(409, "That username is already taken. Please choose another.")
        db.execute("INSERT INTO users(username,full_name,role,salt,password_hash) VALUES(?,?,?,?,?)",
                   (username, full_name, "User", salt, password_hash))
    return {"message": "Account created successfully. You can now sign in."}


@app.get("/api/auth/me")
def me(user: str = Depends(auth.current_user)):
    with dbm.connect() as db:
        row = db.execute("SELECT username, full_name, role FROM users WHERE username=?", (user,)).fetchone()
    if not row:
        raise HTTPException(401, "Unknown user")
    return dict(row)


# ------------------------------------------------------------------ analyze
def _features(tx: TransactionIn) -> dict:
    return {"amount": tx.amount, "payment_method": tx.payment_method, "location": tx.location,
            "transactions_last_10_min": tx.transactions_last_10_min, "is_new_device": tx.is_new_device,
            "is_international": tx.is_international, "merchant_category": tx.merchant_category}


@app.post("/api/transactions/analyze")
def analyze_transaction(body: TransactionIn, _: str = Depends(auth.current_user)):
    """Score a transaction, SAVE it, and raise an alert if needed."""
    body = body.with_id()
    now = datetime.now().replace(microsecond=0).isoformat()
    with dbm.connect() as db:
        if db.execute("SELECT 1 FROM transactions WHERE id=?", (body.transaction_id,)).fetchone():
            raise HTTPException(409, "This transaction ID was already analyzed. Use a new ID.")
        settings = dbm.get_settings(db)
        result = risk_engine.analyze(_features(body), dbm.user_average(db, body.user_id), settings, body.timestamp or now)
        tx = body.model_dump(); tx["created_at"] = body.timestamp or now
        info = dbm.insert_transaction(db, tx, result, settings)
    return {"message": "Transaction analyzed successfully", "transaction_id": body.transaction_id, "case_id": info["case_id"],
            "fraud_probability": result["ml_probability"], "fraud_report": info["report"], "alert_created": info["alert_id"] is not None, **result}


@app.post("/api/risk/simulate")
def simulate(body: TransactionIn, _: str = Depends(auth.current_user)):
    """What-if scoring. Nothing is saved."""
    with dbm.connect() as db:
        settings = dbm.get_settings(db)
        avg = dbm.user_average(db, body.user_id)
    r = risk_engine.analyze(_features(body), avg, settings, body.timestamp)
    return {k: r[k] for k in ("risk_score", "ml_probability", "rule_score", "risk_level", "decision", "reasons", "factors")}


# ------------------------------------------------------------------ history
def _filters(q, risk, decision):
    where, args = [], []
    if q:
        where.append("(merchant LIKE ? OR id LIKE ? OR case_id LIKE ? OR location LIKE ? OR payment_method LIKE ? OR user_id LIKE ?)")
        args += [f"%{q}%"] * 6
    if risk:
        where.append("risk_level=?"); args.append(risk.upper())
    if decision:
        where.append("decision=?"); args.append(decision.upper())
    return (" WHERE " + " AND ".join(where)) if where else "", args


@app.get("/api/transactions")
def list_transactions(q: str = "", risk: str = "", decision: str = "", page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
                      _: str = Depends(auth.current_user)):
    w, args = _filters(q, risk, decision)
    with dbm.connect() as db:
        total = db.execute(f"SELECT COUNT(*) c FROM transactions{w}", args).fetchone()["c"]
        rows = db.execute(f"SELECT * FROM transactions{w} ORDER BY created_at DESC LIMIT ? OFFSET ?", args + [page_size, (page - 1) * page_size]).fetchall()
    return {"total": total, "page": page, "page_size": page_size, "items": [dbm.row_to_dict(r, full=False) for r in rows]}


@app.get("/api/transactions/export.csv")
def export_csv(q: str = "", risk: str = "", decision: str = "", _: str = Depends(auth.current_user)):
    w, args = _filters(q, risk, decision)
    with dbm.connect() as db:
        rows = db.execute(f"SELECT created_at,id,case_id,user_id,merchant,merchant_category,amount,currency,payment_method,location,"
                          f"velocity,is_new_device,is_international,risk_score,risk_level,decision FROM transactions{w} ORDER BY created_at DESC", args).fetchall()
    buf = io.StringIO(); writer = csv.writer(buf)
    if rows:
        writer.writerow(rows[0].keys())
        for r in rows:
            writer.writerow([("'" + str(v)) if isinstance(v, str) and v[:1] in "=+-@" else v for v in tuple(r)])  # CSV-injection safe
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=payguard_transactions.csv"})


@app.get("/api/transactions/{tx_id}")
def get_transaction(tx_id: str, _: str = Depends(auth.current_user)):
    with dbm.connect() as db:
        row = db.execute("SELECT * FROM transactions WHERE id=?", (tx_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Transaction not found")
    return dbm.row_to_dict(row)


# ------------------------------------------------------------------ dashboard
RANGES = {"7d": (7, 1), "30d": (30, 1), "90d": (13, 7), "1y": (12, 30)}  # (buckets, days per bucket)


def _change(cur: float, prev: float):
    return None if prev < 5 else round((cur - prev) / prev * 100, 1)  # too little history = no % shown


@app.get("/api/dashboard/summary")
def dashboard_summary(range_: str = Query("7d", alias="range"), _: str = Depends(auth.current_user)):
    if range_ not in RANGES:
        raise HTTPException(400, "range must be 7d, 30d, 90d or 1y")
    n, size = RANGES[range_]
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    start = today + timedelta(days=1) - timedelta(days=n * size)
    prev_start = start - timedelta(days=n * size)
    with dbm.connect() as db:
        rows = db.execute("SELECT created_at, decision, risk_level, risk_score FROM transactions WHERE created_at>=? ORDER BY created_at",
                          (prev_start.isoformat(),)).fetchall()
        recent = [dbm.row_to_dict(r, full=False) for r in db.execute("SELECT * FROM transactions ORDER BY created_at DESC LIMIT 5")]
        open_alerts = db.execute("SELECT COUNT(*) c FROM alerts WHERE status='open'").fetchone()["c"]
    series = {"total": [0] * n, "blocked": [0] * n, "suspicious": [0] * n}
    cur = {"total": 0, "blocked": 0, "suspicious": 0, "risk_sum": 0.0, "low": 0, "medium": 0, "high": 0}
    prev = {"total": 0, "blocked": 0, "suspicious": 0, "risk_sum": 0.0}
    for r in rows:
        ts = datetime.fromisoformat(r["created_at"])
        bucket = target = None
        if ts >= start:
            bucket, target = min((ts - start).days // size, n - 1), cur
        else:
            target = prev
        target["total"] += 1; target["risk_sum"] += r["risk_score"]
        target["blocked"] += r["decision"] == "BLOCK"; target["suspicious"] += r["decision"] == "REVIEW"
        if target is cur:
            cur[r["risk_level"].lower()] += 1
            series["total"][bucket] += 1; series["blocked"][bucket] += r["decision"] == "BLOCK"; series["suspicious"][bucket] += r["decision"] == "REVIEW"
    labels = []
    for i in range(n):
        d = start + timedelta(days=i * size)
        labels.append(d.strftime("%a") if range_ == "7d" else d.strftime("%d %b") if range_ in ("30d", "90d") else d.strftime("%b"))
    total = cur["total"] or 1
    avg_cur, avg_prev = cur["risk_sum"] / total, (prev["risk_sum"] / prev["total"]) if prev["total"] else 0
    metrics = risk_engine.model_metrics()
    return {
        "range": range_, "labels": labels, "series": series,
        "kpis": {
            "total": {"value": cur["total"], "change": _change(cur["total"], prev["total"])},
            "blocked": {"value": cur["blocked"], "change": _change(cur["blocked"], prev["blocked"])},
            "suspicious": {"value": cur["suspicious"], "change": _change(cur["suspicious"], prev["suspicious"])},
            "avg_risk": {"value": round(avg_cur, 1), "change": _change(avg_cur, avg_prev) if prev["total"] >= 5 else None},
        },
        "distribution": {k: {"count": cur[k], "pct": round(cur[k] / total * 100, 1)} for k in ("low", "medium", "high")},
        "recent": recent, "open_alerts": open_alerts,
        "model": {"accuracy": metrics.get("accuracy"), "roc_auc": metrics.get("roc_auc"), "dataset": metrics.get("dataset", "unknown")},
    }


@app.get("/api/insights")
def insights(_: str = Depends(auth.current_user)):
    def group(db, col):
        return [dict(r) for r in db.execute(
            f"SELECT {col} name, COUNT(*) count, ROUND(AVG(risk_score),1) avg_risk, SUM(decision!='ALLOW') flagged "
            f"FROM transactions GROUP BY {col} ORDER BY avg_risk DESC")]
    with dbm.connect() as db:
        by_hour = [0.0] * 24; cnt = [0] * 24
        for r in db.execute("SELECT created_at, risk_score FROM transactions"):
            h = datetime.fromisoformat(r["created_at"]).hour
            by_hour[h] += r["risk_score"]; cnt[h] += 1
        return {"by_category": group(db, "merchant_category"), "by_method": group(db, "payment_method"), "by_location": group(db, "location"),
                "by_hour": [round(s / c, 1) if c else 0 for s, c in zip(by_hour, cnt)], "hour_counts": cnt}


# ------------------------------------------------------------------ alerts
@app.get("/api/alerts")
def list_alerts(status: str = "", _: str = Depends(auth.current_user)):
    sql = ("SELECT a.*, t.merchant, t.amount, t.payment_method, t.risk_score, t.reasons FROM alerts a "
           "JOIN transactions t ON t.id=a.transaction_id")
    args = []
    if status:
        sql += " WHERE a.status=?"; args.append(status)
    sql += " ORDER BY (a.status='open') DESC, a.created_at DESC LIMIT 100"
    import json
    with dbm.connect() as db:
        rows = [dict(r) for r in db.execute(sql, args)]
        open_count = db.execute("SELECT COUNT(*) c FROM alerts WHERE status='open'").fetchone()["c"]
    for r in rows:
        r["reasons"] = json.loads(r["reasons"] or "[]")
    return {"open_count": open_count, "items": rows}


@app.patch("/api/alerts/{alert_id}")
def update_alert(alert_id: int, body: AlertStatusIn, _: str = Depends(auth.current_user)):
    with dbm.connect() as db:
        cur = db.execute("UPDATE alerts SET status=?, resolved_at=? WHERE id=?",
                         (body.status, None if body.status == "open" else datetime.now().replace(microsecond=0).isoformat(), alert_id))
        if not cur.rowcount:
            raise HTTPException(404, "Alert not found")
    return {"ok": True}


# ------------------------------------------------------------------ settings + protection
@app.get("/api/settings")
def read_settings(_: str = Depends(auth.current_user)):
    with dbm.connect() as db:
        return dbm.get_settings(db)


@app.put("/api/settings")
def write_settings(body: SettingsIn, _: str = Depends(auth.current_user)):
    if body.review_threshold >= body.block_threshold:
        raise HTTPException(422, "Review threshold must be lower than the block threshold.")
    with dbm.connect() as db:
        dbm.save_settings(db, body.model_dump())
        return dbm.get_settings(db)


@app.post("/api/protection/scan-message")
def scan_message(body: MessageScanIn, _: str = Depends(auth.current_user)):
    return scam_scanner.scan(body.text)


# ------------------------------------------------------------------ frontend (must be LAST)
@app.get("/", include_in_schema=False)
def index():
    return FileResponse(FRONTEND_DIR / "index.html")


app.mount("/", StaticFiles(directory=FRONTEND_DIR), name="frontend")
