"""
PayGuard AI - the risk engine.

Two independent "opinions" are combined into one score:
  1. ML model     : RandomForest probability that the transaction is fraud.
  2. Rule engine  : transparent, human-readable red flags (amount, velocity, device, ...).

Combined with a "noisy-OR":   final = 1 - (1 - ml) * (1 - 0.85 * rules)
so either opinion alone can raise the alarm, and both together push the score higher.

Explainability: for every input feature we swap it with a "safe" value and see how much the
ML probability drops. That drop is the feature's contribution (a simple what-if attribution).
"""
import json
import logging
from datetime import datetime
from typing import Optional

import joblib
import pandas as pd

from ml.train_model import FEATURES, MODEL_PATH, METRICS_PATH, train

log = logging.getLogger("payguard.engine")

LABELS = {
    "amount": "Transaction amount",
    "payment_method": "Payment method",
    "location": "Location",
    "transactions_last_10_min": "Payments in last 10 min",
    "is_new_device": "New device",
    "is_international": "International payment",
    "merchant_category": "Merchant category",
}
SAFE_BASELINE = {
    "amount": 500.0, "payment_method": "UPI", "location": "Bengaluru",
    "transactions_last_10_min": 1, "is_new_device": False, "is_international": False,
    "merchant_category": "Food",
}
HIGH_RISK_CATEGORIES = {"Jewelry", "Electronics", "Crypto"}

_model = None


def get_model():
    """Load the saved model. If the file is missing/incompatible (different scikit-learn version), retrain."""
    global _model
    if _model is None:
        try:
            _model = joblib.load(MODEL_PATH)
            _model.predict_proba(_frame([SAFE_BASELINE]))  # smoke test
        except Exception as exc:  # noqa: BLE001
            log.warning("Could not load saved model (%s). Retraining a fresh one...", exc)
            _model = train(save=True)
    return _model


def model_metrics() -> dict:
    try:
        return json.loads(METRICS_PATH.read_text())
    except Exception:  # noqa: BLE001
        return {}


def _frame(rows: list[dict]) -> pd.DataFrame:
    df = pd.DataFrame(rows)[FEATURES].copy()
    df["is_new_device"] = df["is_new_device"].astype(bool)
    df["is_international"] = df["is_international"].astype(bool)
    return df


def ml_probabilities(rows: list[dict]) -> list[float]:
    """Batch prediction (fast - used for seeding demo data)."""
    return [float(p) for p in get_model().predict_proba(_frame(rows))[:, 1]]


def rule_signals(f: dict, user_avg: Optional[float], hour: int) -> tuple[int, list[str]]:
    score, reasons = 0, []
    amt = f["amount"]
    if amt >= 100_000:
        score += 35; reasons.append("Very high transaction amount (₹1,00,000 or more)")
    elif amt >= 50_000:
        score += 25; reasons.append("Unusually high transaction amount")
    elif amt >= 20_000:
        score += 10; reasons.append("Above-normal transaction amount")
    if user_avg and amt >= 5_000 and amt > 5 * user_avg:
        score += 15; reasons.append(f"Amount is {amt / user_avg:.0f}x this user's average")
    if f["transactions_last_10_min"] >= 10:
        score += 20; reasons.append("Many transactions in a very short period")
    elif f["transactions_last_10_min"] >= 5:
        score += 8; reasons.append("Rapid repeat transactions")
    if f["is_new_device"]:
        score += 15; reasons.append("Payment from a new device")
    if f["is_international"]:
        score += 15; reasons.append("International transaction")
    if 0 <= hour < 5:
        score += 10; reasons.append("Unusual hour (midnight to 5 AM)")
    if f["merchant_category"] in HIGH_RISK_CATEGORIES and amt >= 30_000:
        score += 10; reasons.append(f"High-value purchase in a high-risk category ({f['merchant_category']})")
    return min(score, 100), reasons


def explain(f: dict, p_actual: float) -> list[dict]:
    variants, names = [], []
    for name in FEATURES:
        if f[name] != SAFE_BASELINE[name]:
            v = dict(f); v[name] = SAFE_BASELINE[name]
            variants.append(v); names.append(name)
    if not variants:
        return []
    probs = get_model().predict_proba(_frame(variants))[:, 1]
    out = []
    for name, p in zip(names, probs):
        impact = round((p_actual - float(p)) * 100, 1)
        if abs(impact) >= 1.5:  # hide tiny / noisy effects
            out.append({"feature": name, "label": LABELS[name], "value": str(f[name]), "impact": impact})
    return sorted(out, key=lambda d: abs(d["impact"]), reverse=True)[:6]


def combine(ml_p: float, rule_score: int) -> float:
    return round(100 * (1 - (1 - ml_p) * (1 - 0.85 * rule_score / 100)), 2)


def classify(score: float, review_t: int, block_t: int) -> dict:
    if score >= block_t:
        return {
            "risk_level": "HIGH", "decision": "BLOCK",
            "decision_reason": "Multiple high-risk indicators were detected, so this payment should be stopped.",
            "recommended_action": "Stop the payment, contact your bank through its official app or number, secure the account, "
                                  "and report to 1930 / cybercrime.gov.in if money was lost.",
        }
    if score >= review_t:
        return {
            "risk_level": "MEDIUM", "decision": "REVIEW",
            "decision_reason": "Some risk indicators were found. Extra verification is needed before approving.",
            "recommended_action": "Confirm the payment with the account holder (call or in-app check) and monitor the account for more activity.",
        }
    return {
        "risk_level": "LOW", "decision": "ALLOW",
        "decision_reason": "The transaction shows low overall risk based on the available signals.",
        "recommended_action": "Payment can proceed. Normal security monitoring continues.",
    }


def hour_of(ts: Optional[str]) -> int:
    try:
        return datetime.fromisoformat(ts).hour if ts else datetime.now().hour
    except ValueError:
        return datetime.now().hour


def analyze(f: dict, user_avg: Optional[float], settings: dict, ts: Optional[str] = None, with_explain: bool = True) -> dict:
    """f must contain the 7 model FEATURES. Returns everything the API/UI needs."""
    ml_p = ml_probabilities([f])[0]
    rule_score, reasons = rule_signals(f, user_avg, hour_of(ts))
    score = combine(ml_p, rule_score)
    result = {
        "risk_score": score,
        "ml_probability": round(ml_p, 4),
        "rule_score": rule_score,
        "fraud_prediction": int(score >= settings["block_threshold"]),
        "reasons": reasons or ["No major risk indicators detected"],
        "factors": explain(f, ml_p) if with_explain else [],
    }
    result.update(classify(score, settings["review_threshold"], settings["block_threshold"]))
    return result


def build_report(case_id: str, tx: dict, r: dict) -> str:
    bullets = "\n".join(f"  - {x}" for x in r["reasons"])
    return (
        "PAYGUARD AI - SECURITY INCIDENT REPORT\n"
        "======================================\n"
        f"Case ID          : {case_id}\n"
        f"Transaction ID   : {tx['transaction_id']}\n"
        f"User ID          : {tx['user_id']}\n"
        f"Merchant         : {tx['merchant']} ({tx['merchant_category']})\n"
        f"Amount           : {tx['amount']:,.2f} {tx['currency']}\n"
        f"Payment method   : {tx['payment_method']}\n"
        f"Location         : {tx['location']}\n"
        f"Time             : {tx['created_at']}\n\n"
        f"Risk level       : {r['risk_level']}\n"
        f"Risk score       : {r['risk_score']}/100\n"
        f"  ML probability : {r['ml_probability'] * 100:.1f}%\n"
        f"  Rule score     : {r['rule_score']}/100\n"
        f"Decision         : {r['decision']}\n\n"
        f"Detected indicators:\n{bullets}\n\n"
        f"Recommended action:\n  {r['recommended_action']}\n\n"
        "Note: this is a model-driven recommendation from a prototype. It cannot block or reverse a real payment.\n"
    )
