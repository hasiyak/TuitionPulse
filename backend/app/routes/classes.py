import os
from datetime import date
from uuid import uuid4

from flask import Blueprint, current_app, jsonify, request, send_from_directory
from flask_jwt_extended import jwt_required
from werkzeug.utils import secure_filename

from app.extensions import db
from app.models import Enrollment, FeePayment, Student, TuitionClass, User
from app.utils.auth import get_current_user, roles_required
from app.utils.validators import (
    is_valid_http_url,
    is_valid_image_filename,
    is_valid_image_magic,
)


classes_bp = Blueprint("classes", __name__, url_prefix="/classes")


def _remove_local_cover_image(cover_image: str | None) -> None:
    if not cover_image or cover_image.startswith(("http://", "https://")):
        return
    img_dir = os.path.abspath(current_app.config["CLASS_IMAGES_FOLDER"])
    target = os.path.join(img_dir, os.path.basename(cover_image))
    if os.path.isfile(target):
        try:
            os.remove(target)
        except OSError:
            pass


def _authorize_class_edit(cls: TuitionClass, user: User):
    if user.role == "teacher" and cls.teacher_id != user.id:
        return jsonify({"error": "Forbidden: you can only modify your own classes"}), 403
    return None


def _parse_cover_image(raw_val) -> tuple[str | None, str | None]:
    if raw_val is None:
        return None, None
    val = str(raw_val).strip()
    if not val:
        return None, None
    if not is_valid_http_url(val):
        return None, "cover_image must be a valid http or https URL"
    return val, None


def _parse_commission_pct(raw_val, default: float = 20.0) -> tuple[float | None, str | None]:
    if raw_val is None or raw_val == "":
        return default, None
    try:
        pct = float(raw_val)
    except (TypeError, ValueError):
        return None, "institute_commission_pct must be a number between 0 and 100"
    if pct < 0 or pct > 100:
        return None, "institute_commission_pct must be between 0 and 100"
    return round(pct, 2), None


def _unenroll_student(class_id: int, student_id: int):
    cls = db.session.get(TuitionClass, class_id)
    if not cls:
        return jsonify({"error": "Class not found"}), 404

    enrollment = Enrollment.query.filter_by(
        student_id=student_id, class_id=cls.id, is_active=True
    ).first()
    if not enrollment:
        return jsonify({"error": "Active enrollment not found"}), 404

    enrollment.is_active = False
    db.session.commit()
    return jsonify(
        {
            "unenrolled": True,
            "class_id": cls.id,
            "student_id": student_id,
        }
    ), 200


@classes_bp.get("")
@jwt_required()
def list_classes():
    user = get_current_user()
    if not user or not user.is_active:
        return jsonify({"error": "Authentication required"}), 401

    include_inactive = request.args.get("include_inactive", "false").lower() == "true"
    mine_only = request.args.get("mine", "false").lower() == "true"

    query = TuitionClass.query
    if not include_inactive:
        query = query.filter_by(is_active=True)
    if user.role == "teacher" and mine_only:
        query = query.filter_by(teacher_id=user.id)

    classes = query.order_by(TuitionClass.id.asc()).all()
    return jsonify({"classes": [c.to_dict() for c in classes]}), 200


@classes_bp.post("")
@roles_required("admin", "teacher")
def create_class():
    user = get_current_user()
    data = request.get_json(silent=True) or {}

    title = (data.get("title") or "").strip()
    subject = (data.get("subject") or "").strip()
    grade_batch = (data.get("grade_batch") or "2026 A/L").strip()
    monthly_fee_lkr = data.get("monthly_fee_lkr")
    schedule_day = (data.get("schedule_day") or "").strip()
    schedule_time = (data.get("schedule_time") or "").strip()
    hall_name = (data.get("hall_name") or "").strip()
    teacher_id = data.get("teacher_id") or user.id

    if not all([title, subject, grade_batch, schedule_day, schedule_time, hall_name]) or monthly_fee_lkr is None:
        return jsonify({"error": "Missing required class fields"}), 400

    try:
        fee_val = float(monthly_fee_lkr)
        if fee_val < 0:
            raise ValueError()
    except (TypeError, ValueError):
        return jsonify({"error": "monthly_fee_lkr must be a non-negative number"}), 400

    commission_pct, pct_error = _parse_commission_pct(data.get("institute_commission_pct"), default=20.0)
    if pct_error:
        return jsonify({"error": pct_error}), 400

    teacher = db.session.get(User, teacher_id)
    if not teacher or not teacher.is_active or teacher.role not in ("teacher", "admin"):
        return jsonify({"error": "Invalid or inactive teacher_id"}), 400

    cover_image, cover_error = _parse_cover_image(data.get("cover_image"))
    if cover_error:
        return jsonify({"error": cover_error}), 400

    cls = TuitionClass(
        title=title,
        subject=subject,
        grade_batch=grade_batch,
        teacher_id=teacher.id,
        monthly_fee_lkr=fee_val,
        schedule_day=schedule_day,
        schedule_time=schedule_time,
        hall_name=hall_name,
        institute_commission_pct=commission_pct,
        cover_image=cover_image,
        is_active=bool(data.get("is_active", True)),
    )
    db.session.add(cls)
    db.session.commit()
    return jsonify({"class": cls.to_dict()}), 201


@classes_bp.patch("/<int:class_id>")
@roles_required("admin", "teacher")
def update_class(class_id: int):
    user = get_current_user()
    cls = db.session.get(TuitionClass, class_id)
    if not cls:
        return jsonify({"error": "Class not found"}), 404

    auth_err = _authorize_class_edit(cls, user)
    if auth_err:
        return auth_err

    data = request.get_json(silent=True) or {}
    for field in ("title", "subject", "grade_batch", "schedule_day", "schedule_time", "hall_name"):
        if field in data and data[field] is not None:
            setattr(cls, field, str(data[field]).strip())

    if "monthly_fee_lkr" in data and data["monthly_fee_lkr"] is not None:
        try:
            fee_val = float(data["monthly_fee_lkr"])
            if fee_val < 0:
                raise ValueError()
            cls.monthly_fee_lkr = fee_val
        except (TypeError, ValueError):
            return jsonify({"error": "monthly_fee_lkr must be a non-negative number"}), 400

    if "institute_commission_pct" in data and data["institute_commission_pct"] is not None:
        commission_pct, pct_error = _parse_commission_pct(data["institute_commission_pct"])
        if pct_error:
            return jsonify({"error": pct_error}), 400
        cls.institute_commission_pct = commission_pct

    if "teacher_id" in data and data["teacher_id"] is not None:
        teacher = db.session.get(User, data["teacher_id"])
        if not teacher or not teacher.is_active or teacher.role not in ("teacher", "admin"):
            return jsonify({"error": "Invalid or inactive teacher_id"}), 400
        cls.teacher_id = teacher.id

    if "cover_image" in data:
        cover_image, cover_error = _parse_cover_image(data.get("cover_image"))
        if cover_error:
            return jsonify({"error": cover_error}), 400
        if cls.cover_image and cls.cover_image != cover_image:
            _remove_local_cover_image(cls.cover_image)
        cls.cover_image = cover_image

    if "is_active" in data:
        cls.is_active = bool(data["is_active"])

    db.session.commit()
    return jsonify({"class": cls.to_dict()}), 200


@classes_bp.post("/<int:class_id>/image")
@roles_required("admin", "teacher")
def upload_class_image(class_id: int):
    user = get_current_user()
    cls = db.session.get(TuitionClass, class_id)
    if not cls:
        return jsonify({"error": "Class not found"}), 404

    auth_err = _authorize_class_edit(cls, user)
    if auth_err:
        return auth_err

    uploaded_file = request.files.get("file")
    if not uploaded_file or not uploaded_file.filename:
        return jsonify({"error": "Image file is required"}), 400

    original_name = uploaded_file.filename
    if not is_valid_image_filename(original_name):
        return jsonify({"error": "Only .png, .jpg, .jpeg, or .webp images are allowed"}), 400

    header = uploaded_file.stream.read(16)
    uploaded_file.stream.seek(0)
    if not is_valid_image_magic(header):
        return jsonify({"error": "Uploaded file is not a valid PNG, JPEG, or WebP image"}), 400

    safe_name = secure_filename(original_name)
    if not safe_name or not is_valid_image_filename(safe_name):
        ext = os.path.splitext(original_name)[1].lower() or ".png"
        safe_name = f"cover{ext}"
    stored_filename = f"{uuid4().hex[:8]}_{safe_name}"

    img_dir = os.path.abspath(current_app.config["CLASS_IMAGES_FOLDER"])
    os.makedirs(img_dir, exist_ok=True)
    uploaded_file.save(os.path.join(img_dir, stored_filename))

    _remove_local_cover_image(cls.cover_image)
    cls.cover_image = stored_filename
    db.session.commit()
    return jsonify({"class": cls.to_dict()}), 200


@classes_bp.delete("/<int:class_id>/image")
@roles_required("admin", "teacher")
def delete_class_image(class_id: int):
    user = get_current_user()
    cls = db.session.get(TuitionClass, class_id)
    if not cls:
        return jsonify({"error": "Class not found"}), 404

    auth_err = _authorize_class_edit(cls, user)
    if auth_err:
        return auth_err

    _remove_local_cover_image(cls.cover_image)
    cls.cover_image = None
    db.session.commit()
    return jsonify({"class": cls.to_dict()}), 200


@classes_bp.get("/<int:class_id>/image")
def get_class_image(class_id: int):
    cls = db.session.get(TuitionClass, class_id)
    if not cls or not cls.cover_image or cls.cover_image.startswith(("http://", "https://")):
        return jsonify({"error": "Class cover image not found"}), 404

    img_dir = os.path.abspath(current_app.config["CLASS_IMAGES_FOLDER"])
    safe_basename = os.path.basename(cls.cover_image)
    target_path = os.path.join(img_dir, safe_basename)
    if not os.path.isfile(target_path):
        return jsonify({"error": "Class cover image file missing"}), 404

    return send_from_directory(img_dir, safe_basename)


@classes_bp.get("/<int:class_id>/students")
@roles_required("admin", "teacher", "staff")
def class_students(class_id: int):
    cls = db.session.get(TuitionClass, class_id)
    if not cls:
        return jsonify({"error": "Class not found"}), 404

    billing_month = (request.args.get("month") or date.today().strftime("%Y-%m")).strip()
    enrollments = (
        Enrollment.query.filter_by(class_id=cls.id, is_active=True)
        .order_by(Enrollment.id.asc())
        .all()
    )

    students_out = []
    for enr in enrollments:
        student_data = enr.student.to_dict()
        fee = FeePayment.query.filter_by(
            student_id=enr.student_id, class_id=cls.id, billing_month=billing_month
        ).first()
        student_data["enrollment_id"] = enr.id
        student_data["enrolled_at"] = enr.enrolled_at.isoformat() if enr.enrolled_at else None
        student_data["current_month_fee_status"] = fee.status if fee else "unpaid"
        students_out.append(student_data)

    return jsonify({"class": cls.to_dict(), "students": students_out}), 200


@classes_bp.post("/<int:class_id>/enroll")
@roles_required("admin", "teacher", "staff")
def enroll_student(class_id: int):
    cls = db.session.get(TuitionClass, class_id)
    if not cls:
        return jsonify({"error": "Class not found"}), 404

    data = request.get_json(silent=True) or {}
    student_ids = []
    if data.get("student_id") is not None:
        student_ids.append(data["student_id"])
    if isinstance(data.get("student_ids"), list):
        student_ids.extend(data["student_ids"])

    if not student_ids:
        return jsonify({"error": "student_id or student_ids is required"}), 400

    enrollments_out = []
    for sid in student_ids:
        student = db.session.get(Student, sid)
        if not student:
            return jsonify({"error": f"Student {sid} not found"}), 404

        existing = Enrollment.query.filter_by(student_id=student.id, class_id=cls.id).first()
        if existing:
            existing.is_active = True
            enrollments_out.append(existing)
        else:
            enr = Enrollment(student_id=student.id, class_id=cls.id, is_active=True)
            db.session.add(enr)
            db.session.flush()
            enrollments_out.append(enr)

    db.session.commit()
    return jsonify(
        {
            "enrollment": enrollments_out[0].to_dict(),
            "enrollments": [e.to_dict() for e in enrollments_out],
        }
    ), 201


@classes_bp.delete("/<int:class_id>/enroll/<int:student_id>")
@roles_required("admin", "teacher", "staff")
def delete_enrollment(class_id: int, student_id: int):
    return _unenroll_student(class_id, student_id)


@classes_bp.post("/<int:class_id>/unenroll")
@roles_required("admin", "teacher", "staff")
def unenroll_student(class_id: int):
    data = request.get_json(silent=True) or {}
    student_id = data.get("student_id")
    if not student_id:
        return jsonify({"error": "student_id is required"}), 400
    try:
        student_id_int = int(student_id)
    except (TypeError, ValueError):
        return jsonify({"error": "student_id must be an integer"}), 400
    return _unenroll_student(class_id, student_id_int)
