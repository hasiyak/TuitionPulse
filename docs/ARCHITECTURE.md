# TuitionPulse — Architecture, ERD & API Contract

## 1. System Architecture
- **Frontend (`/frontend`)**: React SPA scaffolded with Create React App and managed strictly with **Yarn** (no Vite/npm). Styled with Tailwind CSS, using `lucide-react` for UI icons, `qrcode.react` for student QR ID cards, and `html5-qrcode` for live webcam QR scanning.
- **Backend (`/backend`)**: Python Flask REST API (`/api/v1`) with SQLAlchemy ORM. Uses SQLite (`sqlite:///tuitionpulse.db`) for local development and `DATABASE_URL` env override so MySQL/PostgreSQL works in production without code changes.
- **Authentication & RBAC**: JWT Bearer tokens (`Flask-JWT-Extended`) with role claims (`admin`, `teacher`, `staff`, `student`) enforced via `@roles_required(...)` decorators. Passwords hashed with `werkzeug.security` (`pbkdf2:sha256` / `scrypt`).
- **LMS Storage & Alerts**:
  - PDF tutes stored in `backend/uploads/tutes/` with authenticated download endpoints.
  - Recording links stored as validated YouTube/Google Drive URLs.
  - Absentee alerts send SMTP email when `SMTP_HOST` is configured (falling back to mocked `alert_logs` entries in dev) and generate `https://wa.me/94...` parent WhatsApp alert links.

## 2. Database Schema (ERD)

```mermaid
erDiagram
    USERS ||--o| STUDENTS : "has profile (role=student)"
    USERS ||--o{ CLASSES : "teaches (teacher_id)"
    STUDENTS ||--o{ ENROLLMENTS : "enrolls in"
    CLASSES ||--o{ ENROLLMENTS : "has"
    CLASSES ||--o{ CLASS_SESSIONS : "runs"
    CLASS_SESSIONS ||--o{ ATTENDANCE_RECORDS : "tracks"
    STUDENTS ||--o{ ATTENDANCE_RECORDS : "attends"
    STUDENTS ||--o{ FEE_PAYMENTS : "pays"
    CLASSES ||--o{ FEE_PAYMENTS : "bills"
    CLASSES ||--o{ LEARNING_MATERIALS : "publishes"
    CLASS_SESSIONS ||--o{ ALERT_LOGS : "triggers"
    STUDENTS ||--o{ ALERT_LOGS : "notifies parent"

    USERS {
        int id PK
        string full_name
        string email UK
        string password_hash
        string role "admin|teacher|staff|student"
        string phone
        bool is_active
        datetime created_at
    }
    STUDENTS {
        int id PK
        int user_id FK,UK
        string student_code UK "TP-2026-0001"
        string qr_token UK
        string school
        string al_stream
        int batch_year
        string parent_name
        string parent_phone "947XXXXXXXX"
        string parent_email
    }
    CLASSES {
        int id PK
        string title
        string subject
        string grade_batch
        int teacher_id FK
        decimal monthly_fee_lkr
        string schedule_day
        string schedule_time
        string hall_name
        bool is_active
    }
    ENROLLMENTS {
        int id PK
        int student_id FK
        int class_id FK
        datetime enrolled_at
        bool is_active
    }
    CLASS_SESSIONS {
        int id PK
        int class_id FK
        date session_date
        string topic
        datetime alerts_sent_at
        int created_by FK
    }
    ATTENDANCE_RECORDS {
        int id PK
        int session_id FK
        int student_id FK
        string status "present|absent|late"
        datetime marked_at
        int marked_by FK
        string method "qr|manual"
    }
    FEE_PAYMENTS {
        int id PK
        int student_id FK
        int class_id FK
        string billing_month "YYYY-MM"
        decimal amount_lkr
        string status "paid|unpaid"
        datetime paid_at
        int marked_by FK
        string receipt_no UK
    }
    LEARNING_MATERIALS {
        int id PK
        int class_id FK
        string month_label "YYYY-MM"
        string title
        string material_type "tute_pdf|recording_link"
        string file_path
        string external_url
        int uploaded_by FK
        datetime created_at
    }
    ALERT_LOGS {
        int id PK
        int session_id FK
        int student_id FK
        string channel "email|whatsapp_link"
        string recipient
        string status "sent|mocked|generated|failed"
        text detail
        datetime created_at
    }
```

## 3. REST API Contract (`/api/v1`)
- **Health**: `GET /api/v1/health`
- **Auth**: `POST /api/v1/auth/login`, `POST /api/v1/auth/register` (admin/teacher), `GET /api/v1/auth/me`
- **Dashboard Analytics**: `GET /api/v1/analytics/overview` (Teacher/Admin)
- **Classes & Enrollments**:
  - `GET /api/v1/classes`, `POST /api/v1/classes`, `PATCH /api/v1/classes/<id>`
  - `POST /api/v1/classes/<id>/enroll`, `GET /api/v1/classes/<id>/students`
- **Students**:
  - `GET /api/v1/students`, `POST /api/v1/students`, `GET /api/v1/students/<id>`
  - `GET /api/v1/students/me/card` (Student QR ID, attendance, fees)
- **Attendance & QR Scanner**:
  - `POST /api/v1/sessions` (start/get session for class + date)
  - `GET /api/v1/sessions/<id>/attendance`
  - `POST /api/v1/attendance/scan` (body: `{ session_id, qr_token }` -> marks present + returns current-month fee payment status flag so UI highlights unpaid students)
- **Monthly Fees (LKR)**:
  - `GET /api/v1/fees?class_id=&month=YYYY-MM&status=`
  - `POST /api/v1/fees/mark` (Teacher/Admin/Staff: mark Paid/Unpaid, generates receipt number)
- **LMS (Tutes & Recordings)**:
  - `GET /api/v1/materials?class_id=&month=YYYY-MM`
  - `POST /api/v1/materials/tute` (multipart PDF upload, Teacher/Admin)
  - `POST /api/v1/materials/recording` (YouTube/Drive URL, Teacher/Admin)
  - `GET /api/v1/materials/<id>/download` (authenticated enrolled student or staff/teacher/admin)
- **Absentee Alerts**:
  - `POST /api/v1/sessions/<id>/absentee-alerts` (Teacher/Admin/Staff: detects enrolled students not marked present, sends/mocks SMTP email, generates `wa.me` links, stores `alert_logs`, returns summary + links)

## 4. Squad Ownership Matrix
- **Alex Vance (Tech Lead)**: Root repo, Git/GitHub, `docs/ARCHITECTURE.md`, coordination.
- **Devraj Patel (Backend)**: `backend/**` (`venv`, `requirements.txt`, Flask app, models, seed data, REST endpoints).
- **Maya Lin (Frontend)**: `frontend/**` (CRA with Yarn, Tailwind CSS, dashboards, QR scanner & QR ID card, LMS & fee UI).
- **Elena Rostova (QA/Security/DevOps)**: Backend pytest/integration verification, `yarn build`, security review, `.env.example`, full `README.md`, final Git push.
