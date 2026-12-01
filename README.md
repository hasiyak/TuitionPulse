# TuitionPulse

Smart Tuition Class Management, QR Attendance, LKR Monthly Fee Tracking & LMS SaaS platform tailored for Sri Lankan A/L tuition institutes.

---

## Architecture Overview

TuitionPulse is a decoupled full-stack web application:

- **Frontend (`/frontend`)**: React Single Page Application (SPA) scaffolded with Create React App (`react-scripts`) and managed strictly with **Yarn** (`yarn.cmd` on Windows PowerShell). Styled with Tailwind CSS with persisted Dark/Light mode, `lucide-react` icons, `qrcode.react` for student QR ID cards, `html5-qrcode` for live webcam QR scanning, and `axios` for JWT-authenticated API calls.
- **Backend (`/backend`)**: Python Flask REST API (`/api/v1`) powered by SQLAlchemy ORM, `Flask-JWT-Extended` for role-based access control (`admin`, `teacher`, `staff`, `student`), `Werkzeug` password hashing, and `Flask-CORS`.
- **Database**: Uses SQLite (`sqlite:///tuitionpulse.db`) out of the box for local development and switches cleanly to PostgreSQL or MySQL via `DATABASE_URL` with zero code changes.
- **LMS & Parent Alerts**:
  - PDF tute uploads stored safely under `backend/uploads/tutes/` (magic-byte `%PDF-` + `.pdf` extension + `secure_filename` validation) with JWT-gated enrollment checks on download.
  - Class recording links validated against YouTube, Google Drive, and Vimeo domains.
  - One-click absentee alerts dispatch SMTP email when `SMTP_HOST` is configured (or log `mocked` in dev) and generate `https://wa.me/947XXXXXXXX?text=...` WhatsApp links for parents.

For the full ERD and REST endpoint contract, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Core Features

| Area | Capabilities |
| :--- | :--- |
| **Role-Based Access (RBAC)** | Separate workspaces for **Teacher / Admin**, **Staff / Card Marker**, and **Student** backed by signed JWT tokens. |
| **QR Attendance Gate** | Live webcam QR scanning (`html5-qrcode`) plus handheld/manual `TPQR-...` or `TP-...` fallback, Web Audio API confirmation tones, and duplicate-scan protection. |
| **Unpaid LKR Fee Warning** | Scanning a student immediately checks the session's `YYYY-MM` fee record and raises a prominent unpaid fee warning with a one-click **Mark Fee Paid** action. |
| **Monthly LKR Fee Tracking** | Filterable Paid/Unpaid ledger by class and month (`YYYY-MM`), generating unique receipt numbers (`TP-RCP-YYYYMM-...`). |
| **One-Click Absentee Alerts** | Detects enrolled students not marked present/late for a session, sends/mocks parent email alerts, generates `wa.me` WhatsApp links, and records `alert_logs`. |
| **LMS Hub** | Upload PDF tutes and publish YouTube/Drive/Vimeo recording links organized by class and month; students only access classes they are enrolled in. |
| **Student Portal** | Personal digital QR ID card (`QRCodeCanvas` + PNG download), attendance history, monthly LKR fee status, and enrolled LMS downloads. |

---

## Local Setup Instructions

### Prerequisites

- **Python** 3.10+ (tested on Python 3.13)
- **Node.js** 18+ and **Yarn** (`yarn.cmd` on Windows PowerShell if script execution policy blocks `yarn.ps1`)

### 1. Backend Setup (`backend/`)

```powershell
cd backend
python -m venv venv

# Activate on Windows PowerShell:
.\venv\Scripts\Activate.ps1
# Or on macOS/Linux:
# source venv/bin/activate

pip install -r requirements.txt
copy .env.example .env   # Optional for local dev; defaults auto-seed SQLite
python run.py
```

The Flask API starts on `http://localhost:5000` (`GET /api/v1/health`) and automatically creates tables and seeds demo Sri Lankan A/L data when the database is empty (`AUTO_SEED=true`).

To run backend automated tests:

```powershell
cd backend
.\venv\Scripts\pytest.exe -v
```

### 2. Frontend Setup (`frontend/`)

> **Windows note:** PowerShell execution policy may block `yarn.ps1`. Use `yarn.cmd` instead.

```powershell
cd frontend
copy .env.example .env   # Optional; defaults to http://localhost:5000/api/v1
yarn.cmd install
yarn.cmd start
```

The React app runs on `http://localhost:3000`.

To run tests and create a production build:

```powershell
cd frontend
$env:CI = "true"
yarn.cmd test --watchAll=false
yarn.cmd build
```

---

## Demo Credentials

All seeded demo accounts use password **`Pulse@2026`** (quick-fill buttons are also available on the login screen):

| Role | Email | Password | Primary Workspace |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@tuitionpulse.lk` | `Pulse@2026` | Full Institute Analytics, Classes, Students, Fees, LMS |
| **Teacher** | `teacher@tuitionpulse.lk` | `Pulse@2026` | Analytics, QR Attendance, Classes, Students, Fees, LMS |
| **Staff / Card Marker** | `staff@tuitionpulse.lk` | `Pulse@2026` | Live QR Attendance Scanner, Absentee Alerts, Fee Marking |
| **Student (Demo 1)** | `student1@tuitionpulse.lk` | `Pulse@2026` | Digital QR Card (`TPQR-2026-0001`), Fees, LMS Tutes & Videos |

Seeded demo data includes **3 A/L classes** (`2026 A/L Combined Maths - Theory` LKR 3,500, `2026 A/L Physics - Revision` LKR 3,000, `2026 A/L Chemistry - Theory` LKR 3,500), **7 Sri Lankan A/L students** (`TP-2026-0001` through `TP-2026-0007`) with `947XXXXXXXX` parent WhatsApp contacts, both `paid` and `unpaid` `2026-12` fee records (so unpaid QR scan warnings work immediately), sample sessions, PDF tutes, and recording links.

---

## Switching to PostgreSQL or MySQL in Production

TuitionPulse reads `SQLALCHEMY_DATABASE_URI` from `DATABASE_URL` in `backend/.env`:

1. **Install the database driver** inside `backend/venv`:
   - **PostgreSQL**: `pip install psycopg2-binary`
   - **MySQL**: `pip install pymysql`
2. **Set `DATABASE_URL` in `backend/.env`**:
   ```env
   # PostgreSQL
   DATABASE_URL=postgresql+psycopg2://tuitionpulse:STRONG_PASSWORD@db-host:5432/tuitionpulse

   # MySQL
   DATABASE_URL=mysql+pymysql://tuitionpulse:STRONG_PASSWORD@db-host:3306/tuitionpulse
   ```
3. **Set strong production secrets & disable auto-seeding if starting clean**:
   ```env
   SECRET_KEY=<long-random-secret>
   JWT_SECRET_KEY=<long-random-jwt-secret>
   CORS_ORIGINS=https://your-tuitionpulse-domain.com
   AUTO_SEED=false
   ```
4. **Initialize tables** (and optionally seed):
   ```powershell
   flask --app run.py seed
   ```
   Serve the backend behind a production WSGI server (e.g., `gunicorn` on Linux or `waitress` on Windows) and serve `frontend/build/` via Nginx, Caddy, or a CDN.
