from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, jwt_required

from app.extensions import db
from app.models import User
from app.utils.auth import get_current_user, roles_required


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
@roles_required("admin", "teacher")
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
