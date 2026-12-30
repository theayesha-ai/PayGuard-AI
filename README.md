# PayGuard AI

**Live demo:** https://payguard-ai-pd6c.onrender.com/ (free hosting, so the first load may take about a minute)

**A payment-risk monitoring and user-protection prototype.** PayGuard AI combines a machine-learning model with a transparent rule engine to estimate transaction risk, explain the signals behind a result, and help users review suspicious activity.

![PayGuard AI dashboard](docs/screenshots/01-dashboard.png)

> **Prototype and safety notice:** This application does not connect to a bank, UPI network, or payment gateway. It cannot block, freeze, reverse, or refund a real payment. The included model is trained on synthetic data; its evaluation metrics are not evidence of real-world fraud-detection performance. Do not enter real card numbers, CVVs, UPI PINs, passwords, or OTPs.

## Main capabilities

- **Hybrid transaction assessment:** combines a Random Forest probability with configurable, explainable risk rules.
- **Reason summaries:** presents readable risk indicators and feature-impact information.
- **Dashboard and analytics:** displays transaction trends, risk distribution, and recent activity.
- **Transaction analysis:** evaluates a sample transaction and creates a review record.
- **History and exports:** supports search, filters, pagination, detail views, and CSV export.
- **Risk simulator:** allows users to explore how transaction attributes affect a risk estimate.
- **Fraud alerts:** supports reviewing and updating alert status.
- **Protection Centre:** checks pasted message text for common scam patterns and provides safety guidance.
- **Bank Support Centre:** links users to selected official bank and public grievance channels.
- **Account access:** includes registration and password hashing for the prototype.
- **Local persistence:** stores application data in SQLite.

## Technology

| Layer | Technologies |
|---|---|
| Backend | Python, FastAPI, Pydantic |
| Data | SQLite, pandas, NumPy |
| Machine learning | scikit-learn, joblib, Random Forest |
| Frontend | HTML, CSS, JavaScript ES modules |
| Testing | pytest, HTTPX |

The interface uses a navy-blue and white visual theme. The frontend is served by FastAPI and does not require a separate JavaScript build process.

## Project layout

```text
PayGuard-AI-Upgrade/
├── backend/              # API routes, authentication, validation and data access
├── data/                 # Runtime SQLite database and local secret (not committed)
├── docs/                 # Architecture and project walkthrough
│   └── screenshots/      # Reference screenshots
├── frontend/             # Browser interface, styles and JavaScript modules
├── ml/                   # Synthetic-data generation and model training
├── models/               # Trained model and evaluation metadata
├── tests/                # API tests
├── requirements.txt      # Python dependencies
├── pytest.ini            # pytest configuration
└── README.md
```

## Requirements

- Python **3.10–3.12** (recommended for the pinned dependency ranges)
- Windows PowerShell, macOS Terminal, or Linux shell

## Run locally on Windows

Open this project folder in VS Code, then open **Terminal → New Terminal**. Run the following commands from the folder containing `requirements.txt`: 

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn backend.main:app --reload
```

If PowerShell blocks environment activation, run `Set-ExecutionPolicy -Scope Process Bypass` in that terminal, then activate the environment again.

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). The API documentation is available at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

### Demo account

The first-run demo account is configured by the application defaults. For a local demonstration, the current default is:

| Username | Password |
|---|---|
| `ayesha` | `PayGuard@123` |

Change demo credentials before sharing or deploying the application. Do not reuse this password for any personal account.

### macOS and Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn backend.main:app --reload
```

## Tests and model training

Run the automated API tests from the project root:

```bash
python -m pytest
```

To regenerate the synthetic training data and model:

```bash
python -m ml.train_model
```

Model metrics are recorded in `models/metrics.json`. Because the data is synthetic, these metrics describe performance against the generated dataset only.

## How the risk score works

The application combines the model probability and the rule score using:

```text
final = 1 - (1 - ML probability) × (1 - 0.85 × rule score / 100)
```

The resulting score is mapped to an ALLOW, REVIEW, or BLOCK recommendation using the configured thresholds. These are prototype recommendations; they are not connected to a payment processor and do not enforce payment decisions.

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/login` | Authenticate and obtain a token |
| `POST` | `/api/transactions/analyze` | Assess and save a transaction |
| `POST` | `/api/risk/simulate` | Assess a scenario without saving it |
| `GET` | `/api/transactions` | Search and list transaction records |
| `GET` | `/api/transactions/export.csv` | Export transaction history |
| `GET` | `/api/dashboard/summary` | Retrieve dashboard summary data |
| `GET` | `/api/insights` | Retrieve risk breakdowns |
| `GET`, `PATCH` | `/api/alerts` | View and update fraud alerts |
| `GET`, `PUT` | `/api/settings` | Read and update preferences |
| `POST` | `/api/protection/scan-message` | Check pasted text for scam indicators |
| `GET` | `/health` | Check service health |

## Configuration

The backend supports these optional environment variables:

| Variable | Purpose |
|---|---|
| `PAYGUARD_USER` | Initial demo username |
| `PAYGUARD_PASSWORD` | Initial demo password |
| `PAYGUARD_SECRET` | Token-signing secret |
| `PAYGUARD_DB` | SQLite database path |

If no token secret is supplied, the application creates a local secret file under `data/`. Keep the `data/` directory private.

## Known limitations

- The model is trained on synthetic data and requires representative, responsibly governed data before any real-world evaluation.
- Message scanning is a pattern-based aid, not a definitive determination that a message is fraudulent or safe.
- Sender IDs and phone numbers can be spoofed; the sender review cannot authenticate a sender.
- The Protection Centre is an in-app preference and guidance feature. It does not filter device SMS messages or change bank settings.
- Support links and contact details can change; verify them through the relevant official organisation.
- Production use would require security review, HTTPS, stronger deployment secrets, account recovery, monitoring, and a payment-provider integration.

## Further documentation

- [System architecture](docs/ARCHITECTURE.md)
- [Project walkthrough and presentation notes](docs/EXPLAIN_THIS_PROJECT.md)

## License

MIT. See [LICENSE](LICENSE).
