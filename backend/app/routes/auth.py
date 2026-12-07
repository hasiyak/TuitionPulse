from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, jwt_required

from app.extensions import db
from app.models import User
from app.utils.auth import get_current_user, roles_required
from app.utils.validators import is_valid_sl_whatsapp, normalize_sl_phone


auth_bp = Blueprint("auth", __name__, url_prefix="/auth")

ALLOWED_ROLES = {"admin", "teacher", "staff", "student"}


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email or password"}), 401
    if not user.is_active:
        return jsonify({"error": "Account is deactivated"}), 403

    token = create_access_token(
        identity=str(user.id),
        additional_claims={"role": user.role, "email": user.email},
    )
    return jsonify(
        {
            "access_token": token,
            "user": user.to_dict(include_student=True),
        }
    ), 200


@auth_bp.post("/register")
@roles_required("admin")
def register():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role = (data.get("role") or "staff").strip().lower()
    phone = (data.get("phone") or "").strip() or None

    if not full_name or not email or not password:
        return jsonify({"error": "full_name, email, and password are required"}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400
    if role not in ALLOWED_ROLES:
        return jsonify({"error": f"Role must be one of {sorted(ALLOWED_ROLES)}"}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "A user with this email already exists"}), 409

    user = User(full_name=full_name, email=email, role=role, phone=phone)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    return jsonify({"user": user.to_dict(include_student=True)}), 201


@auth_bp.get("/me")
@jwt_required()
def me():
    user = get_current_user()
    if not user or not user.is_active:
        return jsonify({"error": "User not found or inactive"}), 401
    return jsonify({"user": user.to_dict(include_student=True)}), 200


@auth_bp.patch("/me")
@jwt_required()
def update_me():
    user = get_current_user()
    if not user or not user.is_active:
        return jsonify({"error": "User not found or inactive"}), 401

    data = request.get_json(silent=True) or {}

    if "full_name" in data:
        full_name = (str(data["full_name"]).strip() if data["full_name"] is not None else "")
        if not full_name:
            return jsonify({"error": "full_name cannot be empty"}), 400
        user.full_name = full_name

    if "phone" in data:
        raw_phone = (str(data["phone"]).strip() if data["phone"] is not None else "")
        if not raw_phone:
            user.phone = None
        elif is_valid_sl_whatsapp(raw_phone):
            user.phone = normalize_sl_phone(raw_phone)
        else:
            user.phone = raw_phone

    if user.role == "student" and user.student_profile:
        student = user.student_profile
        if "school" in data:
            student.school = (str(data["school"]).strip() if data["school"] is not None else "") or None
        if "al_stream" in data:
            student.al_stream = (
                str(data["al_stream"]).strip() if data["al_stream"] is not None else ""
            ) or None
        if "batch_year" in data and data["batch_year"] is not None:
            try:
                batch_year = int(data["batch_year"])
                if batch_year < 1900 or batch_year > 2100:
                    raise ValueError()
                student.batch_year = batch_year
            except (TypeError, ValueError):
                return jsonify({"error": "batch_year must be a valid integer year"}), 400
        if "parent_name" in data:
            parent_name = (str(data["parent_name"]).strip() if data["parent_name"] is not None else "")
            if not parent_name:
                return jsonify({"error": "parent_name cannot be empty"}), 400
            student.parent_name = parent_name
        if "parent_phone" in data:
            normalized_parent = normalize_sl_phone(
                str(data["parent_phone"]) if data["parent_phone"] is not None else ""
            )
            if not is_valid_sl_whatsapp(normalized_parent):
                return jsonify(
                    {"error": "parent_phone must be a valid Sri Lankan mobile number (947XXXXXXXX)"}
                ), 400
            student.parent_phone = normalized_parent
        if "parent_email" in data:
            student.parent_email = (
                str(data["parent_email"]).strip().lower() if data["parent_email"] is not None else ""
            ) or None

    db.session.commit()
    return jsonify({"user": user.to_dict(include_student=True)}), 200


@auth_bp.post("/change-password")
@jwt_required()
def change_password():
    user = get_current_user()
    if not user or not user.is_active:
        return jsonify({"error": "User not found or inactive"}), 401

    data = request.get_json(silent=True) or {}
    current_password = data.get("current_password") or ""
    new_password = data.get("new_password") or ""

    if not current_password or not user.check_password(current_password):
        return jsonify({"error": "Current password is incorrect"}), 400
    if len(new_password) < 6:
        return jsonify({"error": "New password must be at least 6 characters"}), 400

    user.set_password(new_password)
    db.session.commit()
    return jsonify({"message": "Password updated successfully"}), 200
