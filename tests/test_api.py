import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["PAYGUARD_DB"] = os.path.join(_tmp, "test.db")
os.environ["PAYGUARD_DATA"] = _tmp

import pytest
from fastapi.testclient import TestClient
from backend.main import app

NORMAL = dict(amount=499, payment_method="UPI", location="Bengaluru", merchant="Swiggy", merchant_category="Food",
              transactions_last_10_min=1, is_new_device=False, is_international=False)
FRAUD = dict(amount=95000, payment_method="UPI", location="Mumbai", merchant="Unknown", merchant_category="Electronics",
             transactions_last_10_min=14, is_new_device=True, is_international=True)


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        token = c.post("/api/auth/login", json={"username": "ayesha", "password": "PayGuard@123"}).json()["token"]
        c.headers["Authorization"] = f"Bearer {token}"
        yield c


def test_health_public():
    with TestClient(app) as c:
        assert c.get("/health").json()["status"] == "healthy"


def test_auth_required():
    with TestClient(app) as c:
        assert c.get("/api/transactions").status_code == 401
        assert c.post("/api/auth/login", json={"username": "ayesha", "password": "wrong"}).status_code == 401


def test_normal_is_allowed(client):
    r = client.post("/api/transactions/analyze", json=NORMAL).json()
    assert r["decision"] == "ALLOW" and r["risk_score"] < 40


def test_fraud_is_blocked_and_alerts(client):
    r = client.post("/api/transactions/analyze", json=FRAUD).json()
    assert r["decision"] == "BLOCK" and r["alert_created"] and r["factors"]
    assert "Unusually high" in r["fraud_report"] or "high" in r["fraud_report"].lower()
    assert client.get("/api/alerts?status=open").json()["open_count"] >= 1


def test_validation(client):
    assert client.post("/api/transactions/analyze", json={**NORMAL, "amount": -5}).status_code == 422
    assert client.post("/api/transactions/analyze", json={**NORMAL, "ip_address": "not-an-ip"}).status_code == 422


def test_duplicate_id(client):
    body = {**NORMAL, "transaction_id": "TXN-DUP"}
    assert client.post("/api/transactions/analyze", json=body).status_code == 200
    assert client.post("/api/transactions/analyze", json=body).status_code == 409


def test_dashboard_all_ranges(client):
    for rng in ("7d", "30d", "90d", "1y"):
        d = client.get(f"/api/dashboard/summary?range={rng}").json()
        assert len(d["labels"]) == len(d["series"]["total"])
        assert d["kpis"]["total"]["value"] == sum(d["series"]["total"])
    assert client.get("/api/dashboard/summary?range=bad").status_code == 400


def test_history_filter_and_csv(client):
    d = client.get("/api/transactions?risk=high&page_size=5").json()
    assert all(i["risk_level"] == "HIGH" for i in d["items"])
    assert client.get("/api/transactions/export.csv").text.startswith("created_at")


def test_simulate_does_not_save(client):
    before = client.get("/api/transactions").json()["total"]
    client.post("/api/risk/simulate", json=FRAUD)
    assert client.get("/api/transactions").json()["total"] == before


def test_scam_scanner(client):
    r = client.post("/api/protection/scan-message", json={"text": "Dear user your KYC expires today. Click bit.ly/x and share OTP immediately"}).json()
    assert r["verdict"] == "LIKELY SCAM"


def test_settings_validation(client):
    assert client.put("/api/settings", json={"review_threshold": 80, "block_threshold": 60, "alert_on_review": True}).status_code == 422
    assert client.put("/api/settings", json={"review_threshold": 40, "block_threshold": 70, "alert_on_review": True}).status_code == 200


def test_insights(client):
    d = client.get("/api/insights").json()
    assert len(d["by_hour"]) == 24 and d["by_category"]


def test_registration_creates_account_and_rejects_duplicate():
    with TestClient(app) as c:
        payload = {"username": "newmember", "full_name": "New Member", "password": "SecurePass123"}
        created = c.post("/api/auth/register", json=payload)
        assert created.status_code == 200
        signed_in = c.post("/api/auth/login", json={"username": "newmember", "password": "SecurePass123"})
        assert signed_in.status_code == 200
        assert signed_in.json()["user"]["full_name"] == "New Member"
        assert c.post("/api/auth/register", json=payload).status_code == 409
