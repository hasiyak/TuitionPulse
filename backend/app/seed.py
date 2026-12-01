import os
from datetime import date, datetime, timezone

from flask import current_app

from app.extensions import db
from app.models import (
    AlertLog,
    AttendanceRecord,
    ClassSession,
    Enrollment,
    FeePayment,
    LearningMaterial,
    Student,
    TuitionClass,
    User,
)


def _ensure_sample_pdf(upload_dir: str, filename: str, title: str) -> str:
    os.makedirs(upload_dir, exist_ok=True)
    full_path = os.path.join(upload_dir, filename)
    if not os.path.exists(full_path):
        # Valid minimal PDF 1.4 document with readable title text
        safe_title = title.replace("(", "").replace(")", "")
        stream_content = f"BT /F1 16 Tf 50 740 Td (TuitionPulse - {safe_title}) Tj ET"
        pdf_bytes = (
            "%PDF-1.4\n"
            "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
            "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
            "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            "/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n"
            f"4 0 obj << /Length {len(stream_content)} >> stream\n{stream_content}\nendstream endobj\n"
            "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n"
            "xref\n0 6\n0000000000 65535 f \n"
            "0000000009 00000 n \n"
            "0000000058 00000 n \n"
            "0000000115 00000 n \n"
            "0000000241 00000 n \n"
            "0000000360 00000 n \n"
            "trailer << /Size 6 /Root 1 0 R >>\nstartxref\n430\n%%EOF\n"
        ).encode("utf-8")
        with open(full_path, "wb") as f:
            f.write(pdf_bytes)
    return filename


def seed_database() -> bool:
    """Populate demo Sri Lankan A/L data if the database is empty. Returns True if seeded."""
    if User.query.first() is not None:
        return False

    now = datetime.now(timezone.utc)
    today = date(2026, 12, 1)
    prev_sat = date(2026, 11, 28)
    prev_sun = date(2026, 11, 29)
    current_month = "2026-12"
    prev_month = "2026-11"

    # 1. Core staff/admin/teacher users
    admin = User(
        full_name="Kamal Perera",
        email="admin@tuitionpulse.lk",
        role="admin",
        phone="94771000001",
    )
    admin.set_password("Pulse@2026")

    teacher_maths = User(
        full_name="Ruwan Jayawardena",
        email="teacher@tuitionpulse.lk",
        role="teacher",
        phone="94771000002",
    )
    teacher_maths.set_password("Pulse@2026")

    teacher_science = User(
        full_name="Dilshan Wickramasinghe",
        email="dilshan@tuitionpulse.lk",
        role="teacher",
        phone="94771000003",
    )
    teacher_science.set_password("Pulse@2026")

    staff = User(
        full_name="Nimali Fernando",
        email="staff@tuitionpulse.lk",
        role="staff",
        phone="94771000004",
    )
    staff.set_password("Pulse@2026")

    db.session.add_all([admin, teacher_maths, teacher_science, staff])
    db.session.flush()

    # 2. Classes
    cls_maths = TuitionClass(
        title="2026 A/L Combined Maths - Theory",
        subject="Combined Mathematics",
        grade_batch="2026 A/L",
        teacher_id=teacher_maths.id,
        monthly_fee_lkr=3500.00,
        schedule_day="Saturday",
        schedule_time="08:00 AM - 11:00 AM",
        hall_name="Hall A - Sasip Colombo",
    )
    cls_physics = TuitionClass(
        title="2026 A/L Physics - Revision",
        subject="Physics",
        grade_batch="2026 A/L",
        teacher_id=teacher_science.id,
        monthly_fee_lkr=3000.00,
        schedule_day="Sunday",
        schedule_time="08:30 AM - 11:30 AM",
        hall_name="Hall B - Rotary Nugegoda",
    )
    cls_chem = TuitionClass(
        title="2026 A/L Chemistry - Theory",
        subject="Chemistry",
        grade_batch="2026 A/L",
        teacher_id=teacher_maths.id,
        monthly_fee_lkr=3500.00,
        schedule_day="Tuesday",
        schedule_time="03:30 PM - 06:30 PM",
        hall_name="Hall C - Sakya Nugegoda",
    )
    db.session.add_all([cls_maths, cls_physics, cls_chem])
    db.session.flush()

    # 3. Demo Sri Lankan A/L Students (7 total)
    student_specs = [
        {
            "full_name": "Kavindu Silva",
            "email": "student1@tuitionpulse.lk",
            "phone": "94771234561",
            "student_code": "TP-2026-0001",
            "qr_token": "TPQR-2026-0001",
            "school": "Royal College, Colombo 07",
            "al_stream": "Physical Science",
            "parent_name": "Saman Silva",
            "parent_phone": "94771234567",
            "parent_email": "saman.silva@example.lk",
            "classes": [cls_maths, cls_physics, cls_chem],
            "paid_dec": [cls_maths.id],  # Unpaid in Physics & Chemistry for QR warning test
        },
        {
            "full_name": "nethmi Senanayake".title(),
            "email": "student2@tuitionpulse.lk",
            "phone": "94772345672",
            "student_code": "TP-2026-0002",
            "qr_token": "TPQR-2026-0002",
            "school": "Visakha Vidyalaya, Colombo 05",
            "al_stream": "Physical Science",
            "parent_name": "Anoma Senanayake",
            "parent_phone": "94772345678",
            "parent_email": "anoma.s@example.lk",
            "classes": [cls_maths, cls_physics],
            "paid_dec": [cls_maths.id, cls_physics.id],
        },
        {
            "full_name": "Tharindu Bandara",
            "email": "student3@tuitionpulse.lk",
            "phone": "94713456783",
            "student_code": "TP-2026-0003",
            "qr_token": "TPQR-2026-0003",
            "school": "Ananda College, Colombo 10",
            "al_stream": "Physical Science",
            "parent_name": "Ranjith Bandara",
            "parent_phone": "94713456789",
            "parent_email": "ranjith.b@example.lk",
            "classes": [cls_maths, cls_chem],
            "paid_dec": [cls_chem.id],  # Unpaid in Maths
        },
        {
            "full_name": "Dinithi Rajapaksha",
            "email": "student4@tuitionpulse.lk",
            "phone": "94764567894",
            "student_code": "TP-2026-0004",
            "qr_token": "TPQR-2026-0004",
            "school": "Musaeus College, Colombo 07",
            "al_stream": "Biological Science",
            "parent_name": "Chaminda Rajapaksha",
            "parent_phone": "94764567890",
            "parent_email": "chaminda.r@example.lk",
            "classes": [cls_physics, cls_chem],
            "paid_dec": [cls_physics.id, cls_chem.id],
        },
        {
            "full_name": "Pasindu Gunasekara",
            "email": "student5@tuitionpulse.lk",
            "phone": "94775678905",
            "student_code": "TP-2026-0005",
            "qr_token": "TPQR-2026-0005",
            "school": "Nalanda College, Colombo 10",
            "al_stream": "Physical Science",
            "parent_name": "Priyantha Gunasekara",
            "parent_phone": "94775678901",
            "parent_email": "priyantha.g@example.lk",
            "classes": [cls_maths, cls_physics, cls_chem],
            "paid_dec": [cls_maths.id, cls_physics.id],  # Unpaid in Chemistry
        },
        {
            "full_name": "Hiruni Wijesinghe",
            "email": "student6@tuitionpulse.lk",
            "phone": "94716789016",
            "student_code": "TP-2026-0006",
            "qr_token": "TPQR-2026-0006",
            "school": "Devi Balika Vidyalaya, Colombo 08",
            "al_stream": "Physical Science",
            "parent_name": "Malini Wijesinghe",
            "parent_phone": "94716789012",
            "parent_email": "malini.w@example.lk",
            "classes": [cls_maths, cls_chem],
            "paid_dec": [],  # Unpaid in both
        },
        {
            "full_name": "Isuru Abeysekara",
            "email": "student7@tuitionpulse.lk",
            "phone": "94777890127",
            "student_code": "TP-2026-0007",
            "qr_token": "TPQR-2026-0007",
            "school": "D. S. Senanayake College, Colombo 07",
            "al_stream": "Physical Science",
            "parent_name": "Nihal Abeysekara",
            "parent_phone": "94777890123",
            "parent_email": "nihal.a@example.lk",
            "classes": [cls_physics, cls_chem],
            "paid_dec": [cls_physics.id],
        },
    ]

    students = []
    receipt_seq = 1
    for spec in student_specs:
        u = User(
            full_name=spec["full_name"],
            email=spec["email"],
            role="student",
            phone=spec["phone"],
        )
        u.set_password("Pulse@2026")
        db.session.add(u)
        db.session.flush()

        s = Student(
            user_id=u.id,
            student_code=spec["student_code"],
            qr_token=spec["qr_token"],
            school=spec["school"],
            al_stream=spec["al_stream"],
            batch_year=2026,
            parent_name=spec["parent_name"],
            parent_phone=spec["parent_phone"],
            parent_email=spec["parent_email"],
        )
        db.session.add(s)
        db.session.flush()
        students.append(s)

        for cls in spec["classes"]:
            db.session.add(Enrollment(student_id=s.id, class_id=cls.id, is_active=True))

            # Previous month paid record
            db.session.add(
                FeePayment(
                    student_id=s.id,
                    class_id=cls.id,
                    billing_month=prev_month,
                    amount_lkr=cls.monthly_fee_lkr,
                    status="paid",
                    paid_at=now,
                    marked_by=staff.id,
                    receipt_no=f"TP-RCP-202611-{receipt_seq:04d}",
                )
            )
            receipt_seq += 1

            # Current month (2026-12) paid or unpaid
            is_paid_dec = cls.id in spec["paid_dec"]
            db.session.add(
                FeePayment(
                    student_id=s.id,
                    class_id=cls.id,
                    billing_month=current_month,
                    amount_lkr=cls.monthly_fee_lkr,
                    status="paid" if is_paid_dec else "unpaid",
                    paid_at=now if is_paid_dec else None,
                    marked_by=staff.id if is_paid_dec else None,
                    receipt_no=f"TP-RCP-202612-{receipt_seq:04d}" if is_paid_dec else None,
                )
            )
            receipt_seq += 1

    # 4. Class Sessions (including today 2026-12-01)
    sess_maths_prev = ClassSession(
        class_id=cls_maths.id,
        session_date=prev_sat,
        topic="Differential Equations & Integration Techniques",
        created_by=teacher_maths.id,
    )
    sess_physics_prev = ClassSession(
        class_id=cls_physics.id,
        session_date=prev_sun,
        topic="Rotational Mechanics Past Paper Discussion",
        created_by=teacher_science.id,
    )
    sess_chem_today = ClassSession(
        class_id=cls_chem.id,
        session_date=today,
        topic="Chemical Equilibrium & Kp/Kc Calculations",
        created_by=teacher_maths.id,
    )
    sess_maths_today = ClassSession(
        class_id=cls_maths.id,
        session_date=today,
        topic="Complex Numbers & Argand Diagrams",
        created_by=teacher_maths.id,
    )
    db.session.add_all([sess_maths_prev, sess_physics_prev, sess_chem_today, sess_maths_today])
    db.session.flush()

    # 5. Sample Attendance Records
    # Previous Combined Maths session: students 1,2,3,5 present; student 6 absent
    for idx in [0, 1, 2, 4]:
        db.session.add(
            AttendanceRecord(
                session_id=sess_maths_prev.id,
                student_id=students[idx].id,
                status="present",
                marked_by=staff.id,
                method="qr",
            )
        )
    # Previous Physics session: students 1,2,4,5 present; student 7 absent
    for idx in [0, 1, 3, 4]:
        db.session.add(
            AttendanceRecord(
                session_id=sess_physics_prev.id,
                student_id=students[idx].id,
                status="present",
                marked_by=staff.id,
                method="qr",
            )
        )
    # Today's Chemistry session: students 3 and 4 marked present; student1 left unmarked so live QR scan works!
    for idx in [2, 3]:
        db.session.add(
            AttendanceRecord(
                session_id=sess_chem_today.id,
                student_id=students[idx].id,
                status="present",
                marked_by=staff.id,
                method="qr",
            )
        )

    # 6. Learning Materials (PDF Tutes + Recording Links)
    upload_dir = current_app.config["UPLOAD_FOLDER"]
    tute_maths = _ensure_sample_pdf(
        upload_dir,
        "2026-12-combined-maths-complex-numbers.pdf",
        "2026 A/L Combined Maths - Complex Numbers Tute 01",
    )
    tute_chem = _ensure_sample_pdf(
        upload_dir,
        "2026-12-chemistry-equilibrium-tute.pdf",
        "2026 A/L Chemistry - Chemical Equilibrium Tute 01",
    )

    materials = [
        LearningMaterial(
            class_id=cls_maths.id,
            month_label=current_month,
            title="Complex Numbers & Argand Diagrams - Tute 01 (PDF)",
            material_type="tute_pdf",
            file_path=tute_maths,
            uploaded_by=teacher_maths.id,
        ),
        LearningMaterial(
            class_id=cls_maths.id,
            month_label=current_month,
            title="Combined Maths - Differential Equations Full Recording",
            material_type="recording_link",
            external_url="https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            uploaded_by=teacher_maths.id,
        ),
        LearningMaterial(
            class_id=cls_physics.id,
            month_label=current_month,
            title="Physics Revision - Rotational Mechanics Seminar Video",
            material_type="recording_link",
            external_url="https://drive.google.com/file/d/1TuitionPulsePhysicsDemo/view",
            uploaded_by=teacher_science.id,
        ),
        LearningMaterial(
            class_id=cls_chem.id,
            month_label=current_month,
            title="Chemical Equilibrium Past Paper Pack - Tute 01 (PDF)",
            material_type="tute_pdf",
            file_path=tute_chem,
            uploaded_by=teacher_maths.id,
        ),
    ]
    db.session.add_all(materials)

    # 7. Sample Alert Log on previous Maths session for student 6
    db.session.add(
        AlertLog(
            session_id=sess_maths_prev.id,
            student_id=students[5].id,
            channel="whatsapp_link",
            recipient=students[5].parent_phone,
            status="generated",
            detail="https://wa.me/94716789012?text=TuitionPulse%20Absentee%20Alert",
        )
    )

    db.session.commit()
    return True
