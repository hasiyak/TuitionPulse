import io
import os
import tempfile

import pytest

from app import create_app
from app.config import TestConfig
from app.extensions import db
from app.models import AlertLog, FeePayment, Student, TuitionClass
from app.seed import seed_database


@pytest.fixture()
def client():
    with tempfile.TemporaryDirectory() as tmp_uploads:
        class LocalTestConfig(TestConfig):
            UPLOAD_FOLDER = tmp_uploads

        app = create_app(LocalTestConfig)
        with app.app_context():
            seed_database()
            yield app.test_client()
            db.session.remove()
            db.drop_all()


def _login(client, email: str, password: str = "Pulse@2026") -> dict:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.get_json()
    return resp.get_json()


def _auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_health_and_cors(client):
    resp = client.get("/api/v1/health", headers={"Origin": "http://localhost:3000"})
    assert resp.status_code == 200
    assert resp.get_json() == {"status": "ok", "app": "TuitionPulse"}
    assert resp.headers.get("Access-Control-Allow-Origin") == "http://localhost:3000"


def test_auth_login_me_and_rbac(client):
    # Student login includes student sub-object
    student_login = _login(client, "student1@tuitionpulse.lk")
    assert student_login["user"]["role"] == "student"
    assert student_login["user"]["student"]["student_code"] == "TP-2026-0001"
    assert student_login["user"]["student"]["qr_token"] == "TPQR-2026-0001"

    student_token = student_login["access_token"]
    me_resp = client.get("/api/v1/auth/me", headers=_auth_headers(student_token))
    assert me_resp.status_code == 200
    assert me_resp.get_json()["user"]["email"] == "student1@tuitionpulse.lk"

    # Student cannot access admin/teacher analytics or create classes
    assert client.get("/api/v1/analytics/overview", headers=_auth_headers(student_token)).status_code == 403
    assert client.post("/api/v1/classes", json={}, headers=_auth_headers(student_token)).status_code == 403

    # Unauthenticated access is blocked
    assert client.get("/api/v1/students").status_code == 401

    # Teacher can access analytics and create student
    teacher_login = _login(client, "teacher@tuitionpulse.lk")
    teacher_token = teacher_login["access_token"]
    analytics_resp = client.get("/api/v1/analytics/overview?month=2026-12", headers=_auth_headers(teacher_token))
    assert analytics_resp.status_code == 200
    overview = analytics_resp.get_json()
    assert overview["total_students"] >= 7
    assert overview["total_classes"] == 3
    assert overview["monthly_revenue_lkr"] > 0
    assert overview["unpaid_fees_count"] > 0
    assert len(overview["class_breakdown"]) == 3


def test_student_card_and_create_student(client):
    student_token = _login(client, "student1@tuitionpulse.lk")["access_token"]
    card_resp = client.get("/api/v1/students/me/card", headers=_auth_headers(student_token))
    assert card_resp.status_code == 200
    card = card_resp.get_json()
    assert card["qr_token"] == "TPQR-2026-0001"
    assert len(card["enrollments"]) == 3
    assert len(card["fee_payments"]) >= 3

    # Admin creates a new student with auto-generated codes and enrollment
    admin_token = _login(client, "admin@tuitionpulse.lk")["access_token"]
    create_resp = client.post(
        "/api/v1/students",
        headers=_auth_headers(admin_token),
        json={
            "full_name": "Sachini Perera",
            "email": "sachini@tuitionpulse.lk",
            "school": "Sirimavo Bandaranaike Vidyalaya",
            "al_stream": "Physical Science",
            "batch_year": 2026,
            "parent_name": "Lalith Perera",
            "parent_phone": "0779998888",
            "parent_email": "lalith@example.lk",
            "class_ids": [1],
        },
    )
    assert create_resp.status_code == 201, create_resp.get_json()
    created = create_resp.get_json()["student"]
    assert created["student_code"].startswith("TP-2026-")
    assert created["qr_token"].startswith("TPQR-2026-")
    assert created["parent_phone"] == "94779998888"
    assert len(created["enrollments"]) == 1


def test_qr_scan_unpaid_warning_and_duplicate_scan(client):
    staff_token = _login(client, "staff@tuitionpulse.lk")["access_token"]

    # Create or get session for Physics (class 2) on 2026-12-01 (student1 is unpaid in Physics for 2026-12)
    with client.application.app_context():
        physics = TuitionClass.query.filter_by(subject="Physics").first()
        maths = TuitionClass.query.filter_by(subject="Combined Mathematics").first()
        physics_id = physics.id
        maths_id = maths.id

    sess_resp = client.post(
        "/api/v1/sessions",
        headers=_auth_headers(staff_token),
        json={"class_id": physics_id, "session_date": "2026-12-01", "topic": "Electromagnetism"},
    )
    assert sess_resp.status_code in (200, 201)
    physics_session_id = sess_resp.get_json()["session"]["id"]

    # Scan student1 (unpaid in Physics 2026-12)
    scan1 = client.post(
        "/api/v1/attendance/scan",
        headers=_auth_headers(staff_token),
        json={"session_id": physics_session_id, "qr_token": "TPQR-2026-0001"},
    )
    assert scan1.status_code == 200
    body1 = scan1.get_json()
    assert body1["record"]["status"] == "present"
    assert body1["fee_status"] == "unpaid"
    assert body1["fee_warning"] is True
    assert body1["already_marked"] is False

    # Re-scan same student in same session -> already_marked=True
    scan_dup = client.post(
        "/api/v1/attendance/scan",
        headers=_auth_headers(staff_token),
        json={"session_id": physics_session_id, "qr_token": "TPQR-2026-0001"},
    )
    assert scan_dup.status_code == 200
    assert scan_dup.get_json()["already_marked"] is True

    # Scan student1 in Combined Maths session on 2026-12-01 (paid in 2026-12)
    maths_sess = client.post(
        "/api/v1/sessions",
        headers=_auth_headers(staff_token),
        json={"class_id": maths_id, "session_date": "2026-12-01"},
    ).get_json()["session"]
    scan_paid = client.post(
        "/api/v1/attendance/scan",
        headers=_auth_headers(staff_token),
        json={"session_id": maths_sess["id"], "qr_token": "TPQR-2026-0001"},
    )
    assert scan_paid.status_code == 200
    assert scan_paid.get_json()["fee_status"] == "paid"
    assert scan_paid.get_json()["fee_warning"] is False


def test_fee_marking_and_student_fee_isolation(client):
    staff_token = _login(client, "staff@tuitionpulse.lk")["access_token"]
    student_token = _login(client, "student1@tuitionpulse.lk")["access_token"]

    with client.application.app_context():
        student1 = Student.query.filter_by(student_code="TP-2026-0001").first()
        physics = TuitionClass.query.filter_by(subject="Physics").first()
        s1_id, p_id = student1.id, physics.id

    # Mark student1 Physics fee for 2026-12 as paid
    mark_resp = client.post(
        "/api/v1/fees/mark",
        headers=_auth_headers(staff_token),
        json={
            "student_id": s1_id,
            "class_id": p_id,
            "billing_month": "2026-12",
            "status": "paid",
        },
    )
    assert mark_resp.status_code == 200
    fee = mark_resp.get_json()["fee"]
    assert fee["status"] == "paid"
    assert fee["receipt_no"].startswith("TP-RCP-202612-")

    # Student sees only own fee records
    stu_fees = client.get("/api/v1/fees", headers=_auth_headers(student_token))
    assert stu_fees.status_code == 200
    for row in stu_fees.get_json()["fees"]:
        assert row["student_id"] == s1_id


def test_lms_materials_upload_validation_and_download(client):
    teacher_token = _login(client, "teacher@tuitionpulse.lk")["access_token"]
    student_token = _login(client, "student1@tuitionpulse.lk")["access_token"]

    # Reject non-PDF upload
    bad_upload = client.post(
        "/api/v1/materials/tute",
        headers=_auth_headers(teacher_token),
        data={
            "class_id": "1",
            "month_label": "2026-12",
            "title": "Fake Tute",
            "file": (io.BytesIO(b"not a pdf"), "evil.txt"),
        },
        content_type="multipart/form-data",
    )
    assert bad_upload.status_code == 400

    # Valid PDF upload
    pdf_bytes = b"%PDF-1.4\n1 0 obj << >> endobj\n%%EOF\n"
    good_upload = client.post(
        "/api/v1/materials/tute",
        headers=_auth_headers(teacher_token),
        data={
            "class_id": "1",
            "month_label": "2026-12",
            "title": "Vectors Tute 02",
            "file": (io.BytesIO(pdf_bytes), "vectors_tute_02.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert good_upload.status_code == 201
    mat_id = good_upload.get_json()["material"]["id"]

    # Add recording link
    rec_resp = client.post(
        "/api/v1/materials/recording",
        headers=_auth_headers(teacher_token),
        json={
            "class_id": 1,
            "month_label": "2026-12",
            "title": "Vectors Lecture Video",
            "external_url": "https://youtu.be/abc123xyz",
        },
    )
    assert rec_resp.status_code == 201

    # Enrolled student can download PDF
    dl_resp = client.get(f"/api/v1/materials/{mat_id}/download", headers=_auth_headers(student_token))
    assert dl_resp.status_code == 200
    assert dl_resp.data.startswith(b"%PDF-1.4")

    # Student2 is NOT enrolled in Chemistry (class 3) -> cannot download Chemistry tute
    student2_token = _login(client, "student2@tuitionpulse.lk")["access_token"]
    chem_mats = client.get("/api/v1/materials?class_id=3", headers=_auth_headers(student2_token))
    assert chem_mats.status_code == 403


def test_absentee_alerts(client):
    staff_token = _login(client, "staff@tuitionpulse.lk")["access_token"]

    with client.application.app_context():
        chem = TuitionClass.query.filter_by(subject="Chemistry").first()
        chem_id = chem.id

    sess_resp = client.post(
        "/api/v1/sessions",
        headers=_auth_headers(staff_token),
        json={"class_id": chem_id, "session_date": "2026-12-01"},
    )
    chem_session_id = sess_resp.get_json()["session"]["id"]

    alerts_resp = client.post(
        f"/api/v1/sessions/{chem_session_id}/absentee-alerts",
        headers=_auth_headers(staff_token),
    )
    assert alerts_resp.status_code == 200
    data = alerts_resp.get_json()
    assert data["session_id"] == chem_session_id
    assert data["absent_count"] >= 1
    assert len(data["alerts"]) == data["absent_count"]
    for alert in data["alerts"]:
        assert alert["whatsapp_link"].startswith("https://wa.me/947")
        assert alert["email_status"] == "mocked"

    with client.application.app_context():
        logs = AlertLog.query.filter_by(session_id=chem_session_id).all()
        assert len(logs) == data["absent_count"] * 2
