# Architecture

```
Browser (HTML/CSS/JS modules)
   │  fetch("/api/...")  + Bearer token
   ▼
FastAPI  (backend/main.py)
   ├── auth.py ........ login, token check
   ├── schemas.py ..... validates every request body
   ├── risk_engine.py . ML model + rule engine + explanation
   │        └── models/fraud_model.pkl  (scikit-learn pipeline)
   ├── scam_scanner.py  regex-based message checker
   └── database.py .... SQLite  (data/payguard.db)
```

## Request flow: "Analyze Transaction"

1. The form in `frontend/js/pages/analyze.js` sends JSON to `POST /api/transactions/analyze`.
2. `schemas.TransactionIn` validates it (amount > 0, valid IP, etc.).
3. `risk_engine.analyze()`:
   - asks the Random Forest for a fraud probability,
   - runs the rule engine (amount, velocity, new device, international, night time, user's average),
   - merges both into a score and picks ALLOW / REVIEW / BLOCK using the thresholds from Settings,
   - explains the ML part by swapping each feature for a "safe" value and measuring the probability drop.
4. `database.insert_transaction()` saves the row and creates an alert for REVIEW / BLOCK.
5. The JSON response is drawn by `result.js` (gauge, reasons, factor bars, report).

## Database tables

| Table | Holds |
|---|---|
| `users` | username, name, salted PBKDF2 hash |
| `transactions` | one row per analyzed payment, with score, decision, reasons, factors and report |
| `alerts` | one row per flagged payment, with status open / resolved / false_positive |
| `settings` | key-value thresholds and preferences |

## Design decisions

- **No build step / no CDN:** the frontend is plain ES modules served by FastAPI, so it runs offline and is easy to read.
- **Hybrid scoring:** rules are transparent and catch obvious cases; ML captures combinations. Showing both builds trust.
- **Model self-healing:** if the saved `.pkl` was made with another scikit-learn version, it is retrained automatically.
- **Security:** parameterised SQL everywhere, HTML escaping for all displayed data, CSV formula-injection protection,
  login throttling, CORS limited to localhost.
