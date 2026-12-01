from flask import Blueprint, jsonify, request
from sqlalchemy import or_

from app.extensions import db
from app.models import AttendanceRecord, Enrollment, FeePayment, Student, TuitionClass, User
from app.utils.auth import get_current_user, roles_required
from app.utils.validators import is_valid_sl_whatsapp, normalize_sl_phone


students_bp = Blueprint("students", __name__, url_prefix="/students")


def _generate_unique_codes(batch_year: int) -> tuple[str, str]:
    seq = Student.query.count() + 1
    while True:
        code = f"TP-{batch_year}-{seq:04d}"
        token = f"TPQR-{batch_year}-{seq:04d}"
        exists = Student.query.filter(
            or_(Student.student_code == code, Student.qr_token == token)
        ).first()
        if not exists:
            return code, token
        seq += 1


@students_bp.get("")
@roles_required("admin", "teacher", "staff")
def list_students():
    search = (request.args.get("search") or "").strip().lower()
    class_id = request.args.get("class_id", type=int)

    query = Student.query.join(User, Student.user_id == User.id)
    if class_id:
        query = query.join(Enrollment, Enrollment.student_id == Student.id).filter(
            Enrollment.class_id == class_id, Enrollment.is_active.is_(True)
        )
    if search:
        like_pattern = f"%{search}%"
        query = query.filter(
            or_(
                User.full_name.ilike(like_pattern),
                User.email.ilike(like_pattern),
                Student.student_code.ilike(like_pattern),
                Student.school.ilike(like_pattern),
                Student.parent_phone.ilike(like_pattern),
                Student.parent_name.ilike(like_pattern),
            )
        )

    students = query.order_by(Student.id.asc()).all()
    out = []
    for s in students:
        item = s.to_dict()
        item["enrollments"] = [e.to_dict() for e in s.enrollments if e.is_active]
        out.append(item)
    return jsonify({"students": out}), 200


@students_bp.post("")
@roles_required("admin", "teacher")
def create_student():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or "Pulse@2026"
    phone = normalize_sl_phone(data.get("phone")) or None
    school = (data.get("school") or "").strip() or None
    al_stream = (data.get("al_stream") or "Physical Science").strip()
    batch_year = int(data.get("batch_year") or 2026)
    parent_name = (data.get("parent_name") or "").strip()
    parent_phone_raw = data.get("parent_phone") or ""
    parent_phone = normalize_sl_phone(parent_phone_raw)
    parent_email = (data.get("parent_email") or "").strip().lower() or None
    class_ids = data.get("class_ids") or []

    if not full_name or not email or not parent_name or not parent_phone:
        return jsonify({"error": "full_name, email, parent_name, and parent_phone are required"}), 400
    if not is_valid_sl_whatsapp(parent_phone):
        return jsonify({"error": "parent_phone must be a valid Sri Lankan mobile number (947XXXXXXXX)"}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "A user with this email already exists"}), 409

    classes_to_enroll = []
    for cid in class_ids:
        cls = db.session.get(TuitionClass, cid)
        if not cls:
            return jsonify({"error": f"Class {cid} not found"}), 404
        classes_to_enroll.append(cls)

    student_code, qr_token = _generate_unique_codes(batch_year)

    user = User(full_name=full_name, email=email, role="student", phone=phone)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    student = Student(
        user_id=user.id,
        student_code=student_code,
        qr_token=qr_token,
        school=school,
        al_stream=al_stream,
        batch_year=batch_year,
        parent_name=parent_name,
        parent_phone=parent_phone,
        parent_email=parent_email,
    )
    db.session.add(student)
    db.session.flush()

    enrollments = []
    for cls in classes_to_enroll:
        enr = Enrollment(student_id=student.id, class_id=cls.id, is_active=True)
        db.session.add(enr)
        enrollments.append(enr)

    db.session.commit()
    student_dict = student.to_dict()
    student_dict["enrollments"] = [e.to_dict() for e in enrollments]
    return jsonify({"student": student_dict, "enrollments": [e.to_dict() for e in enrollments]}), 201


@students_bp.get("/me/card")
@roles_required("student")
def my_student_card():
    user = get_current_user()
    student = user.student_profile if user else None
    if not student:
        return jsonify({"error": "Student profile not found"}), 404

    enrollments = [e.to_dict() for e in student.enrollments if e.is_active]
    attendance_history = (
        AttendanceRecord.query.filter_by(student_id=student.id)
        .order_by(AttendanceRecord.marked_at.desc())
        .all()
    )
    fee_payments = (
        FeePayment.query.filter_by(student_id=student.id)
        .order_by(FeePayment.billing_month.desc(), FeePayment.id.desc())
        .all()
    )

    attendance_out = []
    for rec in attendance_history:
        item = rec.to_dict()
        if rec.session:
            item["session_date"] = rec.session.session_date.isoformat()
            item["class_id"] = rec.session.class_id
            item["class_title"] = (
                rec.session.tuition_class.title if rec.session.tuition_class else None
            )
            item["topic"] = rec.session.topic
        attendance_out.append(item)

    return jsonify(
        {
            "student": student.to_dict(),
            "qr_token": student.qr_token,
            "enrollments": enrollments,
            "attendance_history": attendance_out,
            "fee_payments": [f.to_dict() for f in fee_payments],
        }
    ), 200


@students_bp.get("/<int:student_id>")
@roles_required("admin", "teacher", "staff", "student")
def get_student(student_id: int):
    user = get_current_user()
    student = db.session.get(Student, student_id)
    if not student:
        return jsonify({"error": "Student not found"}), 404
    if user.role == "student" and (not user.student_profile or user.student_profile.id != student.id):
        return jsonify({"error": "Forbidden: insufficient permissions"}), 403

    enrollments = [e.to_dict() for e in student.enrollments if e.is_active]
    attendance_history = (
        AttendanceRecord.query.filter_by(student_id=student.id)
        .order_by(AttendanceRecord.marked_at.desc())
        .all()
    )
    fee_payments = (
        FeePayment.query.filter_by(student_id=student.id)
        .order_by(FeePayment.billing_month.desc(), FeePayment.id.desc())
        .all()
    )
    return jsonify(
        {
            "student": student.to_dict(),
            "enrollments": enrollments,
            "attendance_history": [r.to_dict() for r in attendance_history],
            "fee_payments": [f.to_dict() for f in fee_payments],
        }
    ), 200
