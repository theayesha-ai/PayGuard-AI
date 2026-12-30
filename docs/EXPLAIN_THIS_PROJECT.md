# PayGuard AI — Project Walkthrough and Presentation Notes

## 30-second pitch
"PayGuard AI is a web dashboard that checks every online payment for fraud. A machine-learning model and a set of
readable rules each give an opinion, we combine them into a risk score from 0 to 100, and the system tells the user
**why** the payment looks safe or risky. Risky payments create alerts that the user can review."

## Demo script (3-4 minutes)
1. **Login** with `ayesha` / `PayGuard@123`.
2. **Dashboard:** point at the KPI cards, the chart (switch 7D → 30D), the risk donut and recent transactions.
   Click **Simulate a payment** a couple of times - numbers and alerts update live.
3. **Analyze Transaction:** click *Everyday UPI* → Analyze (safe). Then *Rapid-fire burst* → Analyze (BLOCK).
   Explain the gauge, the reasons list and the red/green "what moved the ML score" bars. Show the incident report.
4. **Fraud Alerts:** the new alert is there - mark it resolved.
5. **Risk Assessment:** drag the amount and "payments in 10 min" sliders; the score changes live (what-if).
6. **User Protection:** paste *"Your KYC expires today, click bit.ly/x and share OTP"* into the scam checker.
7. **Settings:** change the thresholds, review the appearance preference.

## The 5 ideas to remember
1. **Features** - amount, payment method, city, payments in last 10 min, new device, international, merchant category.
2. **Machine learning** - a Random Forest (many decision trees voting) trained in `ml/train_model.py`.
3. **Rules** - e.g. amount ≥ ₹50,000, ≥ 10 payments in 10 min, new device, international, 12 AM - 5 AM.
4. **Combining** - `final = 1 - (1 - ML) × (1 - 0.85 × rules)`: either can raise the alarm.
5. **Explainability** - we replace each feature with a safe value and see how much the score drops.

## File-by-file (where to look when asked)
| Question | File |
|---|---|
| "Where is the ML model trained?" | `ml/train_model.py` |
| "Where is the score calculated?" | `backend/risk_engine.py` → `analyze()` and `combine()` |
| "What are the API endpoints?" | `backend/main.py` |
| "How is data stored?" | `backend/database.py` (SQLite) |
| "How is login secured?" | `backend/auth.py` |
| "Where are the interface colours defined?" | the design tokens at the top of `frontend/css/style.css` (`:root` variables) |
| "How does the page switch?" | `frontend/js/app.js` (hash router) |
| "How are charts drawn?" | `frontend/js/charts.js` (pure SVG) |

## Likely questions and honest answers
- **How accurate is it?** The dashboard shows the model's test accuracy, but it is trained on *synthetic* data, so it proves
  the pipeline works, not real-world accuracy. Real deployment needs real, governed data.
- **Why both ML and rules?** Rules are explainable and catch known patterns; ML finds combinations. Together they are more
  trustworthy than either alone.
- **Can it really block a payment?** No. It is a recommendation engine prototype; blocking needs a bank / gateway integration.
- **Why SQLite?** Zero setup for a demo. The code is isolated in `database.py`, so moving to PostgreSQL is straightforward.
- **How do you prevent attacks?** Parameterised SQL, escaped HTML, hashed passwords, signed tokens, rate-limited login,
  validated inputs, CSV formula protection.
- **What would you improve?** Real data, retraining pipeline, user registration, PostgreSQL, gateway webhooks, monitoring.
