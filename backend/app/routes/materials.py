import os
from uuid import uuid4

from flask import Blueprint, current_app, jsonify, request, send_from_directory
from werkzeug.utils import secure_filename

from app.extensions import db
from app.models import Enrollment, LearningMaterial, TuitionClass
from app.utils.auth import get_current_user, roles_required
from app.utils.validators import is_pdf_filename, is_valid_billing_month, is_valid_recording_url


materials_bp = Blueprint("materials", __name__, url_prefix="/materials")


@materials_bp.get("")
@roles_required("admin", "teacher", "staff", "student")
def list_materials():
    user = get_current_user()
    class_id = request.args.get("class_id", type=int)
    month = (request.args.get("month") or "").strip()

    if month and not is_valid_billing_month(month):
        return jsonify({"error": "month must be in YYYY-MM format"}), 400

    query = LearningMaterial.query
    if user.role == "student":
        if not user.student_profile:
            return jsonify({"materials": []}), 200
        enrolled_ids = [
            e.class_id
            for e in Enrollment.query.filter_by(
                student_id=user.student_profile.id, is_active=True
            ).all()
        ]
        if class_id and class_id not in enrolled_ids:
            return jsonify({"error": "Forbidden: not enrolled in this class"}), 403
        if not enrolled_ids:
            return jsonify({"materials": []}), 200
        query = query.filter(LearningMaterial.class_id.in_(enrolled_ids))
    elif user.role == "teacher":
        taught_ids = [c.id for c in TuitionClass.query.filter_by(teacher_id=user.id).all()]
        if class_id and class_id not in taught_ids:
            return jsonify({"error": "Forbidden: you do not teach this class"}), 403
        if not taught_ids:
            return jsonify({"materials": []}), 200
        query = query.filter(LearningMaterial.class_id.in_(taught_ids))

    if class_id:
        query = query.filter_by(class_id=class_id)
    if month:
        query = query.filter_by(month_label=month)

    materials = query.order_by(LearningMaterial.created_at.desc(), LearningMaterial.id.desc()).all()
    return jsonify({"materials": [m.to_dict() for m in materials]}), 200


@materials_bp.post("/tute")
@roles_required("teacher")
def upload_tute():
    user = get_current_user()
    class_id = request.form.get("class_id", type=int)
    month_label = (request.form.get("month_label") or "").strip()
    title = (request.form.get("title") or "").strip()
    uploaded_file = request.files.get("file")

    if not class_id or not month_label or not title or not uploaded_file:
        return jsonify({"error": "class_id, month_label, title, and PDF file are required"}), 400
    if not is_valid_billing_month(month_label):
        return jsonify({"error": "month_label must be in YYYY-MM format"}), 400

    cls = db.session.get(TuitionClass, class_id)
    if not cls:
        return jsonify({"error": "Class not found"}), 404
    if cls.teacher_id != user.id:
        return jsonify({"error": "Forbidden: only the assigned class teacher can upload tutes"}), 403

    original_name = uploaded_file.filename or ""
    if not is_pdf_filename(original_name):
        return jsonify({"error": "Only .pdf files are allowed"}), 400

    header = uploaded_file.stream.read(5)
    uploaded_file.stream.seek(0)
    if not header.startswith(b"%PDF-"):
        return jsonify({"error": "Uploaded file is not a valid PDF document"}), 400

    safe_name = secure_filename(original_name)
    if not safe_name or not safe_name.lower().endswith(".pdf"):
        safe_name = "tute.pdf"
    stored_filename = f"{uuid4().hex[:8]}_{safe_name}"

    upload_dir = os.path.abspath(current_app.config["UPLOAD_FOLDER"])
    os.makedirs(upload_dir, exist_ok=True)
    uploaded_file.save(os.path.join(upload_dir, stored_filename))

    material = LearningMaterial(
        class_id=cls.id,
        month_label=month_label,
        title=title,
        material_type="tute_pdf",
        file_path=stored_filename,
        uploaded_by=user.id,
    )
    db.session.add(material)
    db.session.commit()
    return jsonify({"material": material.to_dict()}), 201


@materials_bp.post("/recording")
@roles_required("teacher")
def add_recording():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    class_id = data.get("class_id")
    month_label = (data.get("month_label") or "").strip()
    title = (data.get("title") or "").strip()
    external_url = (data.get("external_url") or "").strip()

    if not class_id or not month_label or not title or not external_url:
        return jsonify({"error": "class_id, month_label, title, and external_url are required"}), 400
    if not is_valid_billing_month(month_label):
        return jsonify({"error": "month_label must be in YYYY-MM format"}), 400
    if not is_valid_recording_url(external_url):
        return jsonify({"error": "external_url must be a valid YouTube, Google Drive, or Vimeo URL"}), 400

    cls = db.session.get(TuitionClass, class_id)
    if not cls:
        return jsonify({"error": "Class not found"}), 404
    if cls.teacher_id != user.id:
        return jsonify({"error": "Forbidden: only the assigned class teacher can add recordings"}), 403

    material = LearningMaterial(
        class_id=cls.id,
        month_label=month_label,
        title=title,
        material_type="recording_link",
        external_url=external_url,
        uploaded_by=user.id,
    )
    db.session.add(material)
    db.session.commit()
    return jsonify({"material": material.to_dict()}), 201


@materials_bp.get("/<int:material_id>/download")
@roles_required("admin", "teacher", "staff", "student")
def download_material(material_id: int):
    user = get_current_user()
    material = db.session.get(LearningMaterial, material_id)
    if not material:
        return jsonify({"error": "Learning material not found"}), 404

    if user.role == "student":
        student = user.student_profile
        enrolled = (
            Enrollment.query.filter_by(
                student_id=student.id, class_id=material.class_id, is_active=True
            ).first()
            if student
            else None
        )
        if not enrolled:
            return jsonify({"error": "Forbidden: not enrolled in this class"}), 403

    if material.material_type != "tute_pdf" or not material.file_path:
        return jsonify({"error": "This material is not a downloadable PDF"}), 400

    upload_dir = os.path.abspath(current_app.config["UPLOAD_FOLDER"])
    safe_basename = os.path.basename(material.file_path)
    target_path = os.path.join(upload_dir, safe_basename)
    if not os.path.isfile(target_path):
        return jsonify({"error": "PDF file missing on server"}), 404

    return send_from_directory(upload_dir, safe_basename, as_attachment=True)
