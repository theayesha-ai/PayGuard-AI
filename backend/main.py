from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from schemas.transaction import Transaction
from pathlib import Path
from datetime import datetime
import joblib
import pandas as pd
import uuid


app = FastAPI(
    title="PayGuard AI",
    description="AI-Powered Payment Risk & Fraud Detection Platform",
    version="1.1.0"
)


# ============================================================
# CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# LOAD ML MODEL
# ============================================================

BASE_DIR = Path(__file__).resolve().parents[1]

MODEL_PATH = BASE_DIR / "models" / "fraud_model.pkl"

model = joblib.load(MODEL_PATH)


# ============================================================
# ROOT
# ============================================================

@app.get("/")
def root():

    return {
        "message": "PayGuard AI API is running",
        "status": "healthy"
    }


# ============================================================
# HEALTH CHECK
# ============================================================

@app.get("/health")
def health_check():

    return {
        "status": "healthy",
        "service": "PayGuard AI"
    }


# ============================================================
# TRANSACTION ANALYSIS
# ============================================================

@app.post("/transactions")
def create_transaction(transaction: Transaction):

    # --------------------------------------------------------
    # Prepare transaction for ML model
    # --------------------------------------------------------

    transaction_data = pd.DataFrame([{

        "amount": transaction.amount,

        "payment_method": transaction.payment_method,

        "location": transaction.location,

        "transactions_last_10_min":
            transaction.transactions_last_10_min,

        "is_new_device":
            transaction.is_new_device,

        "is_international":
            transaction.is_international,

        "merchant_category":
            transaction.merchant_category

    }])


    # --------------------------------------------------------
    # ML PREDICTION
    # --------------------------------------------------------

    prediction = model.predict(transaction_data)[0]

    probability = model.predict_proba(
        transaction_data
    )[0][1]


    # --------------------------------------------------------
    # RISK SCORE
    # --------------------------------------------------------

    risk_score = round(
        float(probability) * 100,
        2
    )


    # --------------------------------------------------------
    # RISK LEVEL
    # --------------------------------------------------------

    if risk_score >= 70:

        risk_level = "HIGH"

    elif risk_score >= 40:

        risk_level = "MEDIUM"

    else:

        risk_level = "LOW"


    # --------------------------------------------------------
    # EXPLAINABLE AI
    # --------------------------------------------------------

    reasons = []


    if transaction.amount >= 50000:

        reasons.append(
            "Unusually high transaction amount"
        )


    if transaction.transactions_last_10_min >= 10:

        reasons.append(
            "Multiple transactions in a short period"
        )


    if transaction.is_new_device:

        reasons.append(
            "New device detected"
        )


    if transaction.is_international:

        reasons.append(
            "International transaction"
        )


    if not reasons:

        reasons.append(
            "No major risk indicators detected"
        )


    # ========================================================
    # PAYMENT DECISION ENGINE
    # ========================================================

    if risk_level == "HIGH":

        decision = "BLOCK"

        decision_reason = (
            "Transaction blocked because multiple "
            "high-risk indicators were detected."
        )

        recommended_action = (
            "Stop the transaction, contact your bank "
            "through its official channel, secure the "
            "account, and report suspected fraud if "
            "money was lost."
        )


    elif risk_level == "MEDIUM":

        decision = "REVIEW"

        decision_reason = (
            "Transaction requires additional verification "
            "before it should be approved."
        )

        recommended_action = (
            "Verify the transaction with the account holder "
            "and monitor for additional suspicious activity."
        )


    else:

        decision = "ALLOW"

        decision_reason = (
            "Transaction shows low overall risk based "
            "on the available transaction signals."
        )

        recommended_action = (
            "Transaction can proceed, while normal "
            "security monitoring continues."
        )


    # ========================================================
    # INCIDENT / CASE ID
    # ========================================================

    case_id = (
        "PG-"
        + datetime.now().strftime("%Y%m%d")
        + "-"
        + uuid.uuid4().hex[:6].upper()
    )


    # ========================================================
    # FRAUD REPORT
    # ========================================================

    fraud_report = f"""
PAYGUARD AI - SECURITY INCIDENT REPORT

Case ID: {case_id}

Transaction ID: {transaction.transaction_id}

User ID: {transaction.user_id}

Amount: {transaction.amount} {transaction.currency}

Payment Method: {transaction.payment_method}

Location: {transaction.location}

Risk Level: {risk_level}

Risk Score: {risk_score}/100

Fraud Probability: {round(float(probability) * 100, 2)}%

Security Decision: {decision}

Detected Indicators:
- {"".join(reasons)}

Recommended Action:
{recommended_action}

Generated By:
PayGuard AI
""".strip()


    # ========================================================
    # FINAL RESPONSE
    # ========================================================

    return {

        "message":
            "Transaction analyzed successfully",

        "transaction_id":
            transaction.transaction_id,

        "case_id":
            case_id,

        "risk_level":
            risk_level,

        "risk_score":
            risk_score,

        "fraud_probability":
            round(float(probability), 4),

        "fraud_prediction":
            int(prediction),

        "decision":
            decision,

        "decision_reason":
            decision_reason,

        "recommended_action":
            recommended_action,

        "reasons":
            reasons,

        "fraud_report":
            fraud_report

    }