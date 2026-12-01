from datetime import date, datetime, timezone

from flask import Blueprint, jsonify, request
from sqlalchemy import or_

from app.extensions import db
from app.models import (
    AlertLog,
    AttendanceRecord,
    ClassSession,
    Enrollment,
    FeePayment,
    Student,
    TuitionClass,
)
from app.services.alert_service import build_whatsapp_alert_link, send_absentee_email
from app.utils.auth import get_current_user, roles_required


attendance_bp = Blueprint("attendance", __name__)


@attendance_bp.get("/sessions")
@roles_required("admin", "teacher", "staff", "student")
def list_sessions():
    user = get_current_user()
    class_id = request.args.get("class_id", type=int)

    query = ClassSession.query
    if user.role == "student":
        if not user.student_profile:
            return jsonify({"sessions": []}), 200
        enrolled_ids = [
            e.class_id
            for e in Enrollment.query.filter_by(
                student_id=user.student_profile.id, is_active=True
            ).all()
        ]
        if not enrolled_ids:
            return jsonify({"sessions": []}), 200
        query = query.filter(ClassSession.class_id.in_(enrolled_ids))

    if class_id:
        query = query.filter_by(class_id=class_id)

    sessions = query.order_by(ClassSession.session_date.desc(), ClassSession.id.desc()).all()
    return jsonify({"sessions": [s.to_dict() for s in sessions]}), 200


@attendance_bp.post("/sessions")
@roles_required("admin", "teacher", "staff")
def create_or_get_session():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    class_id = data.get("class_id")
    session_date_str = (data.get("session_date") or date.today().isoformat()).strip()
    topic = (data.get("topic") or "").strip() or None

    if not class_id:
        return jsonify({"error": "class_id is required"}), 400
    cls = db.session.get(TuitionClass, class_id)
    if not cls:
        return jsonify({"error": "Class not found"}), 404

    try:
        parsed_date = date.fromisoformat(session_date_str)
    except ValueError:
        return jsonify({"error": "session_date must be YYYY-MM-DD"}), 400

    existing = ClassSession.query.filter_by(class_id=cls.id, session_date=parsed_date).first()
    if existing:
        if topic and not existing.topic:
            existing.topic = topic
            db.session.commit()
        return jsonify({"session": existing.to_dict(), "created": False}), 200

    session = ClassSession(
        class_id=cls.id,
        session_date=parsed_date,
        topic=topic,
        created_by=user.id,
    )
    db.session.add(session)
    db.session.commit()
    return jsonify({"session": session.to_dict(), "created": True}), 201


@attendance_bp.get("/sessions/<int:session_id>/attendance")
@roles_required("admin", "teacher", "staff")
def get_session_attendance(session_id: int):
    session = db.session.get(ClassSession, session_id)
    if not session:
        return jsonify({"error": "Session not found"}), 404

    billing_month = session.session_date.strftime("%Y-%m")
    enrollments = Enrollment.query.filter_by(class_id=session.class_id, is_active=True).all()
    records = AttendanceRecord.query.filter_by(session_id=session.id).all()
    record_by_student = {r.student_id: r for r in records}

    roster = []
    for enr in enrollments:
        s = enr.student
        rec = record_by_student.get(s.id)
        fee = FeePayment.query.filter_by(
            student_id=s.id, class_id=session.class_id, billing_month=billing_month
        ).first()
        roster.append(
            {
                "student_id": s.id,
                "student_code": s.student_code,
                "qr_token": s.qr_token,
                "full_name": s.user.full_name if s.user else None,
                "parent_phone": s.parent_phone,
                "record_id": rec.id if rec else None,
                "status": rec.status if rec else "unmarked",
                "method": rec.method if rec else None,
                "marked_at": rec.marked_at.isoformat() if rec and rec.marked_at else None,
                "fee_status": fee.status if fee else "unpaid",
            }
        )

    return jsonify(
        {
            "session": session.to_dict(),
            "billing_month": billing_month,
            "records": [r.to_dict() for r in records],
            "roster": roster,
        }
    ), 200


@attendance_bp.post("/attendance/scan")
@roles_required("admin", "teacher", "staff")
def scan_attendance():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    session_id = data.get("session_id")
    token_or_code = (data.get("qr_token") or data.get("student_code") or "").strip()
    method = (data.get("method") or "qr").strip().lower()
    status = (data.get("status") or "present").strip().lower()

    if not session_id or not token_or_code:
        return jsonify({"error": "session_id and qr_token (or student_code) are required"}), 400
    if method not in ("qr", "manual"):
        return jsonify({"error": "method must be qr or manual"}), 400
    if status not in ("present", "late"):
        return jsonify({"error": "status must be present or late"}), 400

    session = db.session.get(ClassSession, session_id)
    if not session:
        return jsonify({"error": "Session not found"}), 404

    student = Student.query.filter(
        or_(Student.qr_token == token_or_code, Student.student_code == token_or_code)
    ).first()
    if not student:
        return jsonify({"error": "Student not found for provided QR token or code"}), 404

    enrollment = Enrollment.query.filter_by(
        student_id=student.id, class_id=session.class_id, is_active=True
    ).first()
    if not enrollment:
        return jsonify({"error": "Student is not enrolled in this class"}), 400

    existing_record = AttendanceRecord.query.filter_by(
        session_id=session.id, student_id=student.id
    ).first()
    if existing_record:
        record = existing_record
        already_marked = True
    else:
        record = AttendanceRecord(
            session_id=session.id,
            student_id=student.id,
            status=status,
            marked_by=user.id,
            method=method,
        )
        db.session.add(record)
        db.session.commit()
        already_marked = False

    billing_month = session.session_date.strftime("%Y-%m")
    fee = FeePayment.query.filter_by(
        student_id=student.id, class_id=session.class_id, billing_month=billing_month
    ).first()
    fee_status = fee.status if fee else "unpaid"
    fee_warning = fee_status != "paid"

    return jsonify(
        {
            "record": record.to_dict(),
            "student": student.to_dict(),
            "billing_month": billing_month,
            "fee_status": fee_status,
            "fee_warning": fee_warning,
            "already_marked": already_marked,
        }
    ), 200


@attendance_bp.delete("/attendance/<int:record_id>")
@roles_required("admin", "teacher", "staff")
def delete_attendance_record(record_id: int):
    user = get_current_user()
    record = db.session.get(AttendanceRecord, record_id)
    if not record:
        return jsonify({"error": "Attendance record not found"}), 404

    if user.role == "teacher":
        tuition_class = record.session.tuition_class if record.session else None
        if not tuition_class or tuition_class.teacher_id != user.id:
            return jsonify({"error": "Forbidden: you can only modify attendance for your own classes"}), 403

    session_id = record.session_id
    student_id = record.student_id
    db.session.delete(record)
    db.session.commit()

    return jsonify(
        {
            "deleted": True,
            "record_id": record_id,
            "session_id": session_id,
            "student_id": student_id,
        }
    ), 200


@attendance_bp.post("/sessions/<int:session_id>/absentee-alerts")
@roles_required("admin", "teacher", "staff")
def send_absentee_alerts(session_id: int):
    session = db.session.get(ClassSession, session_id)
    if not session:
        return jsonify({"error": "Session not found"}), 404

    enrollments = Enrollment.query.filter_by(class_id=session.class_id, is_active=True).all()
    present_student_ids = {
        r.student_id
        for r in AttendanceRecord.query.filter(
            AttendanceRecord.session_id == session.id,
            AttendanceRecord.status.in_(("present", "late")),
        ).all()
    }

    class_title = session.tuition_class.title if session.tuition_class else f"Class #{session.class_id}"
    session_date_str = session.session_date.isoformat()

    alerts_out = []
    for enr in enrollments:
        student = enr.student
        if student.id in present_student_ids:
            continue

        student_name = student.user.full_name if student.user else student.student_code
        message = (
            f"TuitionPulse Alert: Dear {student.parent_name}, your child {student_name} "
            f"({student.student_code}) was marked absent for {class_title} on {session_date_str}."
        )

        # 1. Email alert (SMTP or mocked)
        email_recipient = student.parent_email or (student.user.email if student.user else "N/A")
        email_status, email_detail = send_absentee_email(
            recipient_email=email_recipient,
            subject=f"TuitionPulse Absentee Alert - {student_name} ({session_date_str})",
            body=message,
        )
        db.session.add(
            AlertLog(
                session_id=session.id,
                student_id=student.id,
                channel="email",
                recipient=email_recipient,
                status=email_status,
                detail=email_detail,
            )
        )

        # 2. WhatsApp wa.me link
        wa_link = build_whatsapp_alert_link(student.parent_phone, message)
        db.session.add(
            AlertLog(
                session_id=session.id,
                student_id=student.id,
                channel="whatsapp_link",
                recipient=student.parent_phone,
                status="generated",
                detail=wa_link,
            )
        )

        alerts_out.append(
            {
                "student_id": student.id,
                "student_code": student.student_code,
                "student_name": student_name,
                "parent_name": student.parent_name,
                "parent_phone": student.parent_phone,
                "parent_email": student.parent_email,
                "email_status": email_status,
                "whatsapp_link": wa_link,
            }
        )

    session.alerts_sent_at = datetime.now(timezone.utc)
    db.session.commit()

    return jsonify(
        {
            "session_id": session.id,
            "absent_count": len(alerts_out),
            "alerts_sent_at": session.alerts_sent_at.isoformat(),
            "alerts": alerts_out,
        }
    ), 200
