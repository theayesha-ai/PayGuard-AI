import os
import joblib
import pandas as pd

from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.ensemble import RandomForestClassifier


# -----------------------------
# 1. Create demo training data
# -----------------------------

data = [
    # Normal transactions
    [100, "UPI", "Bengaluru", 1, False, False, "Shopping", 0],
    [500, "UPI", "Mysuru", 2, False, False, "Food", 0],
    [1200, "CARD", "Bengaluru", 1, False, False, "Shopping", 0],
    [800, "UPI", "Mysuru", 3, False, False, "Food", 0],
    [2500, "CARD", "Bengaluru", 2, False, False, "Travel", 0],
    [300, "UPI", "Bengaluru", 1, False, False, "Food", 0],

    # Suspicious / fraud-like transactions
    [95000, "UPI", "Bengaluru", 12, True, True, "Electronics", 1],
    [75000, "CARD", "Mumbai", 15, True, True, "Electronics", 1],
    [120000, "CARD", "Delhi", 20, True, True, "Jewelry", 1],
    [50000, "UPI", "Hyderabad", 10, True, False, "Electronics", 1],
    [85000, "CARD", "Bengaluru", 18, True, True, "Travel", 1],
    [60000, "UPI", "Mumbai", 14, True, True, "Shopping", 1],
]

columns = [
    "amount",
    "payment_method",
    "location",
    "transactions_last_10_min",
    "is_new_device",
    "is_international",
    "merchant_category",
    "is_fraud",
]

df = pd.DataFrame(data, columns=columns)


# -----------------------------
# 2. Separate features/target
# -----------------------------

X = df.drop("is_fraud", axis=1)
y = df["is_fraud"]


# -----------------------------
# 3. Preprocessing
# -----------------------------

categorical_features = [
    "payment_method",
    "location",
    "merchant_category",
]

numeric_features = [
    "amount",
    "transactions_last_10_min",
    "is_new_device",
    "is_international",
]

preprocessor = ColumnTransformer(
    transformers=[
        (
            "categorical",
            OneHotEncoder(handle_unknown="ignore"),
            categorical_features,
        ),
        (
            "numeric",
            "passthrough",
            numeric_features,
        ),
    ]
)


# -----------------------------
# 4. Random Forest model
# -----------------------------

model = RandomForestClassifier(
    n_estimators=100,
    random_state=42,
    class_weight="balanced",
)


# -----------------------------
# 5. Create ML pipeline
# -----------------------------

pipeline = Pipeline(
    steps=[
        ("preprocessor", preprocessor),
        ("model", model),
    ]
)


# -----------------------------
# 6. Train model
# -----------------------------

pipeline.fit(X, y)


# -----------------------------
# 7. Save trained model
# -----------------------------

os.makedirs("models", exist_ok=True)

model_path = "models/fraud_model.pkl"

joblib.dump(pipeline, model_path)

print("===================================")
print("PayGuard AI Model Training Complete")
print("===================================")
print(f"Model saved to: {model_path}")