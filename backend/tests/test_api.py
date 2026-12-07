import io
import os
import sqlite3
import tempfile

import pytest

from app import create_app
from app.config import TestConfig
from app.extensions import db
from app.models import AlertLog, Student, TuitionClass
from app.seed import seed_database


@pytest.fixture()
def client():
    with tempfile.TemporaryDirectory() as tmp_uploads:
        class LocalTestConfig(TestConfig):
            UPLOAD_FOLDER = tmp_uploads
            CLASS_IMAGES_FOLDER = tmp_uploads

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

    # Student cannot access analytics or create classes
    assert client.get("/api/v1/analytics/overview", headers=_auth_headers(student_token)).status_code == 403
    assert client.post("/api/v1/classes", json={}, headers=_auth_headers(student_token)).status_code == 403

    # Unauthenticated access is blocked
    assert client.get("/api/v1/students").status_code == 401

    # Admin sees all 3 classes + revenue split
    admin_token = _login(client, "admin@tuitionpulse.lk")["access_token"]
    admin_resp = client.get("/api/v1/analytics/overview?month=2026-12", headers=_auth_headers(admin_token))
    assert admin_resp.status_code == 200
    admin_overview = admin_resp.get_json()
    assert admin_overview["total_students"] >= 7
    assert admin_overview["total_classes"] == 3
    assert admin_overview["monthly_revenue_lkr"] > 0
    assert admin_overview["total_collected_lkr"] == admin_overview["monthly_revenue_lkr"]
    assert admin_overview["institute_share_lkr"] > 0
    assert admin_overview["teacher_payouts_lkr"] > 0
    assert round(admin_overview["institute_share_lkr"] + admin_overview["teacher_payouts_lkr"], 2) == round(
        admin_overview["total_collected_lkr"], 2
    )
    assert len(admin_overview["class_breakdown"]) == 3
    for item in admin_overview["class_breakdown"]:
        assert "institute_commission_pct" in item
        assert "institute_share_lkr" in item
        assert "teacher_payout_lkr" in item

    # Teacher sees only their own 2 classes & own revenue
    teacher_token = _login(client, "teacher@tuitionpulse.lk")["access_token"]
    teacher_resp = client.get("/api/v1/analytics/overview?month=2026-12", headers=_auth_headers(teacher_token))
    assert teacher_resp.status_code == 200
    teacher_overview = teacher_resp.get_json()
    assert teacher_overview["total_classes"] == 2
    assert len(teacher_overview["class_breakdown"]) == 2
    assert teacher_overview["monthly_revenue_lkr"] < admin_overview["monthly_revenue_lkr"]

    # Teacher cannot register staff/teacher users via /auth/register
    reg_forbidden = client.post(
        "/api/v1/auth/register",
        headers=_auth_headers(teacher_token),
        json={"full_name": "Blocked", "email": "blocked@tuitionpulse.lk", "password": "Password123", "role": "staff"},
    )
    assert reg_forbidden.status_code == 403


def test_admin_user_management_crud_and_deactivation(client):
    admin_token = _login(client, "admin@tuitionpulse.lk")["access_token"]
    teacher_token = _login(client, "teacher@tuitionpulse.lk")["access_token"]
    staff_token = _login(client, "staff@tuitionpulse.lk")["access_token"]

    # Non-admins cannot access /api/v1/users
    assert client.get("/api/v1/users", headers=_auth_headers(teacher_token)).status_code == 403
    assert client.get("/api/v1/users", headers=_auth_headers(staff_token)).status_code == 403

    # List teachers and staff
    list_resp = client.get("/api/v1/users", headers=_auth_headers(admin_token))
    assert list_resp.status_code == 200
    users = list_resp.get_json()["users"]
    assert any(u["role"] == "teacher" and u["classes_count"] >= 1 for u in users)
    assert all("password_hash" not in u for u in users)

    # Admin creates a new staff user
    create_resp = client.post(
        "/api/v1/users",
        headers=_auth_headers(admin_token),
        json={
            "full_name": "Kasun Fernando",
            "email": "kasun.staff@tuitionpulse.lk",
            "password": "Password@2026",
            "role": "staff",
            "phone": "94778889999",
        },
    )
    assert create_resp.status_code == 201, create_resp.get_json()
    created_user = create_resp.get_json()["user"]
    assert created_user["role"] == "staff"
    assert created_user["is_active"] is True

    # Admin edits and deactivates the created user
    patch_resp = client.patch(
        f"/api/v1/users/{created_user['id']}",
        headers=_auth_headers(admin_token),
        json={"full_name": "Kasun F.", "is_active": False},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.get_json()["user"]["is_active"] is False

    # Deactivated user cannot log in
    blocked_login = client.post(
        "/api/v1/auth/login",
        json={"email": "kasun.staff@tuitionpulse.lk", "password": "Password@2026"},
    )
    assert blocked_login.status_code == 403

    # Admin cannot deactivate self
    admin_me = client.get("/api/v1/auth/me", headers=_auth_headers(admin_token)).get_json()["user"]
    self_deactivate = client.patch(
        f"/api/v1/users/{admin_me['id']}",
        headers=_auth_headers(admin_token),
        json={"is_active": False},
    )
    assert self_deactivate.status_code == 400


def test_student_card_search_and_unenroll(client):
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
            "class_ids": [1, 2],
        },
    )
    assert create_resp.status_code == 201, create_resp.get_json()
    created = create_resp.get_json()["student"]
    assert created["student_code"].startswith("TP-2026-")
    assert created["qr_token"].startswith("TPQR-2026-")
    assert created["parent_phone"] == "94779998888"
    assert len(created["enrollments"]) == 2

    # Global search by parent_phone
    search_resp = client.get("/api/v1/students?search=94779998888", headers=_auth_headers(admin_token))
    assert search_resp.status_code == 200
    found = search_resp.get_json()["students"]
    assert len(found) == 1
    assert found[0]["id"] == created["id"]

    # Unenroll via DELETE and POST
    del_enr = client.delete(
        f"/api/v1/classes/1/enroll/{created['id']}",
        headers=_auth_headers(admin_token),
    )
    assert del_enr.status_code == 200
    assert del_enr.get_json()["unenrolled"] is True

    post_unenr = client.post(
        "/api/v1/classes/2/unenroll",
        headers=_auth_headers(admin_token),
        json={"student_id": created["id"]},
    )
    assert post_unenr.status_code == 200
    assert post_unenr.get_json()["unenrolled"] is True

    # Confirm enrollments are inactive
    stu_detail = client.get(f"/api/v1/students/{created['id']}", headers=_auth_headers(admin_token)).get_json()
    assert len(stu_detail["enrollments"]) == 0


def test_qr_scan_unpaid_warning_duplicate_and_undo(client):
    staff_token = _login(client, "staff@tuitionpulse.lk")["access_token"]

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
    record_id = body1["record"]["id"]

    # Roster includes record_id
    roster_resp = client.get(
        f"/api/v1/sessions/{physics_session_id}/attendance",
        headers=_auth_headers(staff_token),
    )
    assert roster_resp.status_code == 200
    s1_row = next(r for r in roster_resp.get_json()["roster"] if r["student_code"] == "TP-2026-0001")
    assert s1_row["record_id"] == record_id

    # Re-scan same student in same session -> already_marked=True
    scan_dup = client.post(
        "/api/v1/attendance/scan",
        headers=_auth_headers(staff_token),
        json={"session_id": physics_session_id, "qr_token": "TPQR-2026-0001"},
    )
    assert scan_dup.status_code == 200
    assert scan_dup.get_json()["already_marked"] is True

    # Undo/delete accidental attendance mark
    del_resp = client.delete(
        f"/api/v1/attendance/{record_id}",
        headers=_auth_headers(staff_token),
    )
    assert del_resp.status_code == 200
    assert del_resp.get_json()["deleted"] is True

    # Confirm student is back to unmarked
    roster_after = client.get(
        f"/api/v1/sessions/{physics_session_id}/attendance",
        headers=_auth_headers(staff_token),
    ).get_json()["roster"]
    s1_after = next(r for r in roster_after if r["student_code"] == "TP-2026-0001")
    assert s1_after["status"] == "unmarked"
    assert s1_after["record_id"] is None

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


def test_fee_marking_receipt_fields_and_student_isolation(client):
    staff_token = _login(client, "staff@tuitionpulse.lk")["access_token"]
    student_token = _login(client, "student1@tuitionpulse.lk")["access_token"]

    with client.application.app_context():
        student1 = Student.query.filter_by(student_code="TP-2026-0001").first()
        physics = TuitionClass.query.filter_by(subject="Physics").first()
        s1_id, p_id = student1.id, physics.id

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
    assert fee["marked_by_name"] == "Nimali Fernando"
    assert fee["class_subject"] == "Physics"

    stu_fees = client.get("/api/v1/fees", headers=_auth_headers(student_token))
    assert stu_fees.status_code == 200
    for row in stu_fees.get_json()["fees"]:
        assert row["student_id"] == s1_id


def test_strict_lms_rbac_upload_validation_and_download(client):
    admin_token = _login(client, "admin@tuitionpulse.lk")["access_token"]
    teacher_token = _login(client, "teacher@tuitionpulse.lk")["access_token"]
    other_teacher_token = _login(client, "dilshan@tuitionpulse.lk")["access_token"]
    student_token = _login(client, "student1@tuitionpulse.lk")["access_token"]

    pdf_bytes = b"%PDF-1.4\n1 0 obj << >> endobj\n%%EOF\n"

    # Admin is blocked from creating LMS content (strict role separation)
    admin_tute = client.post(
        "/api/v1/materials/tute",
        headers=_auth_headers(admin_token),
        data={
            "class_id": "1",
            "month_label": "2026-12",
            "title": "Admin Blocked Tute",
            "file": (io.BytesIO(pdf_bytes), "blocked.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert admin_tute.status_code == 403

    admin_rec = client.post(
        "/api/v1/materials/recording",
        headers=_auth_headers(admin_token),
        json={
            "class_id": 1,
            "month_label": "2026-12",
            "title": "Admin Blocked Video",
            "external_url": "https://youtu.be/abc123xyz",
        },
    )
    assert admin_rec.status_code == 403

    # Another teacher cannot upload to class 1 (owned by teacher@tuitionpulse.lk)
    wrong_teacher_rec = client.post(
        "/api/v1/materials/recording",
        headers=_auth_headers(other_teacher_token),
        json={
            "class_id": 1,
            "month_label": "2026-12",
            "title": "Other Teacher Video",
            "external_url": "https://youtu.be/abc123xyz",
        },
    )
    assert wrong_teacher_rec.status_code == 403

    # Reject non-PDF upload for assigned teacher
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

    # Valid PDF upload by assigned teacher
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

    # Add recording link by assigned teacher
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

    # Student2 is NOT enrolled in Chemistry (class 3) -> cannot view Chemistry tutes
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


def test_sqlite_migration_adds_commission_column_safely():
    with tempfile.TemporaryDirectory() as tmp_dir:
        db_path = f"{tmp_dir}/legacy_tuitionpulse.db"
        conn = sqlite3.connect(db_path)
        conn.execute(
            """
            CREATE TABLE classes (
                id INTEGER PRIMARY KEY,
                title VARCHAR(160) NOT NULL,
                subject VARCHAR(80) NOT NULL,
                grade_batch VARCHAR(40) NOT NULL,
                teacher_id INTEGER NOT NULL,
                monthly_fee_lkr NUMERIC(10, 2) NOT NULL,
                schedule_day VARCHAR(30) NOT NULL,
                schedule_time VARCHAR(50) NOT NULL,
                hall_name VARCHAR(80) NOT NULL,
                is_active BOOLEAN NOT NULL DEFAULT 1
            )
            """
        )
        conn.execute(
            """
            INSERT INTO classes (id, title, subject, grade_batch, teacher_id, monthly_fee_lkr, schedule_day, schedule_time, hall_name, is_active)
            VALUES (1, 'Legacy Class', 'Physics', '2026 A/L', 1, 3000.00, 'Sunday', '08:00 AM', 'Hall A', 1)
            """
        )
        conn.commit()
        conn.close()

        class LegacyMigrationConfig(TestConfig):
            SQLALCHEMY_DATABASE_URI = f"sqlite:///{db_path}"
            UPLOAD_FOLDER = tmp_dir
            CLASS_IMAGES_FOLDER = tmp_dir
            AUTO_SEED = False

        app = create_app(LegacyMigrationConfig)
        with app.app_context():
            cls = db.session.get(TuitionClass, 1)
            assert cls is not None
            assert float(cls.institute_commission_pct) == 20.0
            assert cls.cover_image is None
            db.session.remove()
            db.engine.dispose()


def test_class_cover_image_upload_serve_url_and_delete(client):
    admin_token = _login(client, "admin@tuitionpulse.lk")["access_token"]
    owner_teacher_token = _login(client, "teacher@tuitionpulse.lk")["access_token"]
    other_teacher_token = _login(client, "dilshan@tuitionpulse.lk")["access_token"]
    student_token = _login(client, "student1@tuitionpulse.lk")["access_token"]

    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    jpeg_bytes = b"\xff\xd8\xff\xe0\x00\x10JFIF"

    # Reject invalid extension / non-image magic bytes
    bad_ext = client.post(
        "/api/v1/classes/1/image",
        headers=_auth_headers(owner_teacher_token),
        data={"file": (io.BytesIO(png_bytes), "cover.txt")},
        content_type="multipart/form-data",
    )
    assert bad_ext.status_code == 400

    bad_magic = client.post(
        "/api/v1/classes/1/image",
        headers=_auth_headers(owner_teacher_token),
        data={"file": (io.BytesIO(b"not-really-a-png"), "fake.png")},
        content_type="multipart/form-data",
    )
    assert bad_magic.status_code == 400

    # Other teacher cannot modify class 1 image or patch class 1
    assert (
        client.post(
            "/api/v1/classes/1/image",
            headers=_auth_headers(other_teacher_token),
            data={"file": (io.BytesIO(png_bytes), "cover.png")},
            content_type="multipart/form-data",
        ).status_code
        == 403
    )
    assert (
        client.patch(
            "/api/v1/classes/1",
            headers=_auth_headers(other_teacher_token),
            json={"cover_image": "https://example.com/bg.jpg"},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            "/api/v1/classes/1/image",
            headers=_auth_headers(other_teacher_token),
        ).status_code
        == 403
    )

    # Owning teacher uploads valid PNG cover image
    upload_png = client.post(
        "/api/v1/classes/1/image",
        headers=_auth_headers(owner_teacher_token),
        data={"file": (io.BytesIO(png_bytes), "maths-banner.png")},
        content_type="multipart/form-data",
    )
    assert upload_png.status_code == 200, upload_png.get_json()
    cls_data = upload_png.get_json()["class"]
    first_filename = cls_data["cover_image"]
    assert first_filename.endswith("_maths-banner.png")
    assert cls_data["cover_image_url"] == f"/api/v1/classes/1/image?v={first_filename}"

    # Unauthenticated GET serves the image directly
    with client.get("/api/v1/classes/1/image") as img_resp:
        assert img_resp.status_code == 200
        assert img_resp.data == png_bytes

    # Student card enrollment includes cover_image_url
    card = client.get("/api/v1/students/me/card", headers=_auth_headers(student_token)).get_json()
    class1_enr = next(e for e in card["enrollments"] if e["class_id"] == 1)
    assert class1_enr["cover_image_url"] == f"/api/v1/classes/1/image?v={first_filename}"

    # Admin replaces with JPEG and previous local file is removed
    upload_jpg = client.post(
        "/api/v1/classes/1/image",
        headers=_auth_headers(admin_token),
        data={"file": (io.BytesIO(jpeg_bytes), "maths-bg.jpg")},
        content_type="multipart/form-data",
    )
    assert upload_jpg.status_code == 200
    second_filename = upload_jpg.get_json()["class"]["cover_image"]
    assert second_filename != first_filename
    img_dir = client.application.config["CLASS_IMAGES_FOLDER"]
    assert not os.path.exists(os.path.join(img_dir, first_filename))
    assert os.path.exists(os.path.join(img_dir, second_filename))

    # Delete local cover image endpoint
    del_resp = client.delete("/api/v1/classes/1/image", headers=_auth_headers(owner_teacher_token))
    assert del_resp.status_code == 200
    assert del_resp.get_json()["class"]["cover_image"] is None
    assert del_resp.get_json()["class"]["cover_image_url"] is None
    assert not os.path.exists(os.path.join(img_dir, second_filename))
    assert client.get("/api/v1/classes/1/image").status_code == 404

    # PATCH with valid external URL, invalid URL rejection, and clearing
    bad_url = client.patch(
        "/api/v1/classes/1",
        headers=_auth_headers(admin_token),
        json={"cover_image": "ftp://invalid.example.com/img.png"},
    )
    assert bad_url.status_code == 400

    set_url = client.patch(
        "/api/v1/classes/1",
        headers=_auth_headers(admin_token),
        json={"cover_image": "https://images.example.com/maths.jpg"},
    )
    assert set_url.status_code == 200
    assert set_url.get_json()["class"]["cover_image_url"] == "https://images.example.com/maths.jpg"

    clear_url = client.patch(
        "/api/v1/classes/1",
        headers=_auth_headers(admin_token),
        json={"cover_image": ""},
    )
    assert clear_url.status_code == 200
    assert clear_url.get_json()["class"]["cover_image"] is None
    assert clear_url.get_json()["class"]["cover_image_url"] is None


def test_self_service_profile_password_and_student_class_list(client):
    # Teacher updates own profile; role escalation is ignored
    teacher_token = _login(client, "teacher@tuitionpulse.lk")["access_token"]
    teacher_patch = client.patch(
        "/api/v1/auth/me",
        headers=_auth_headers(teacher_token),
        json={
            "full_name": "Ruwan J.",
            "phone": "0771112222",
            "role": "admin",
            "is_active": False,
        },
    )
    assert teacher_patch.status_code == 200, teacher_patch.get_json()
    teacher_user = teacher_patch.get_json()["user"]
    assert teacher_user["full_name"] == "Ruwan J."
    assert teacher_user["phone"] == "94771112222"
    assert teacher_user["role"] == "teacher"
    assert teacher_user["is_active"] is True

    # Student updates profile & parent details; invalid parent_phone rejected; immutable codes ignored
    student_token = _login(client, "student1@tuitionpulse.lk")["access_token"]
    bad_phone = client.patch(
        "/api/v1/auth/me",
        headers=_auth_headers(student_token),
        json={"parent_phone": "12345"},
    )
    assert bad_phone.status_code == 400

    student_patch = client.patch(
        "/api/v1/auth/me",
        headers=_auth_headers(student_token),
        json={
            "full_name": "Kavindu S.",
            "school": "Royal College Colombo",
            "al_stream": "Physical Science",
            "batch_year": 2027,
            "parent_name": "Saman S.",
            "parent_phone": "0775554444",
            "parent_email": "saman.new@example.lk",
            "role": "admin",
            "student_code": "TP-HACK-9999",
            "qr_token": "TPQR-HACK-9999",
        },
    )
    assert student_patch.status_code == 200, student_patch.get_json()
    updated_stu = student_patch.get_json()["user"]
    assert updated_stu["full_name"] == "Kavindu S."
    assert updated_stu["role"] == "student"
    assert updated_stu["student"]["school"] == "Royal College Colombo"
    assert updated_stu["student"]["batch_year"] == 2027
    assert updated_stu["student"]["parent_phone"] == "94775554444"
    assert updated_stu["student"]["student_code"] == "TP-2026-0001"
    assert updated_stu["student"]["qr_token"] == "TPQR-2026-0001"

    # Password change validation and login with new password
    wrong_pw = client.post(
        "/api/v1/auth/change-password",
        headers=_auth_headers(student_token),
        json={"current_password": "WrongPassword", "new_password": "NewPulse@2026"},
    )
    assert wrong_pw.status_code == 400

    short_pw = client.post(
        "/api/v1/auth/change-password",
        headers=_auth_headers(student_token),
        json={"current_password": "Pulse@2026", "new_password": "123"},
    )
    assert short_pw.status_code == 400

    ok_pw = client.post(
        "/api/v1/auth/change-password",
        headers=_auth_headers(student_token),
        json={"current_password": "Pulse@2026", "new_password": "NewPulse@2026"},
    )
    assert ok_pw.status_code == 200
    relogin = _login(client, "student1@tuitionpulse.lk", password="NewPulse@2026")
    assert relogin["user"]["email"] == "student1@tuitionpulse.lk"

    # Rich Enrollment metadata in /students/me/card and /classes access for student
    card = client.get("/api/v1/students/me/card", headers=_auth_headers(student_token)).get_json()
    assert len(card["enrollments"]) == 3
    first_enr = card["enrollments"][0]
    for key in (
        "subject",
        "grade_batch",
        "teacher_name",
        "schedule_day",
        "schedule_time",
        "hall_name",
        "is_class_active",
        "cover_image_url",
    ):
        assert key in first_enr
    assert first_enr["teacher_name"] == "Ruwan J."
    assert first_enr["is_class_active"] is True

    browse_classes = client.get("/api/v1/classes", headers=_auth_headers(student_token))
    assert browse_classes.status_code == 200
    assert len(browse_classes.get_json()["classes"]) == 3
