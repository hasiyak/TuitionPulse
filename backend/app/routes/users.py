from flask import Blueprint, jsonify, request

from app.extensions import db
from app.models import TuitionClass, User
from app.utils.auth import get_current_user, roles_required


users_bp = Blueprint("users", __name__, url_prefix="/users")

MANAGEABLE_ROLES = {"teacher", "staff"}
FILTERABLE_ROLES = {"admin", "teacher", "staff", "student"}


def _serialize_managed_user(user: User) -> dict:
    data = user.to_dict(include_student=False)
    data["classes_count"] = (
        TuitionClass.query.filter_by(teacher_id=user.id).count()
        if user.role in ("teacher", "admin")
        else 0
    )
    return data


@users_bp.get("")
@roles_required("admin")
def list_users():
    role_filter = (request.args.get("role") or "").strip().lower()
    if role_filter:
        if role_filter not in FILTERABLE_ROLES:
            return jsonify({"error": f"Invalid role filter: {role_filter}"}), 400
        query = User.query.filter_by(role=role_filter)
    else:
        query = User.query.filter(User.role.in_(tuple(MANAGEABLE_ROLES)))

    users = query.order_by(User.id.asc()).all()
    return jsonify({"users": [_serialize_managed_user(u) for u in users]}), 200


@users_bp.post("")
@roles_required("admin")
def create_user():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role = (data.get("role") or "").strip().lower()
    phone = (data.get("phone") or "").strip() or None
    is_active = bool(data.get("is_active", True))

    if not full_name or not email or not password or not role:
        return jsonify({"error": "full_name, email, password, and role are required"}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400
    if role not in MANAGEABLE_ROLES:
        return jsonify({"error": "role must be 'teacher' or 'staff'"}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "A user with this email already exists"}), 409

    user = User(
        full_name=full_name,
        email=email,
        role=role,
        phone=phone,
        is_active=is_active,
    )
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    return jsonify({"user": _serialize_managed_user(user)}), 201


@users_bp.patch("/<int:user_id>")
@roles_required("admin")
def update_user(user_id: int):
    current_user = get_current_user()
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json(silent=True) or {}

    if "is_active" in data and not bool(data["is_active"]) and user.id == current_user.id:
        return jsonify({"error": "Cannot deactivate your own admin account"}), 400

    if "full_name" in data and data["full_name"] is not None:
        full_name = str(data["full_name"]).strip()
        if not full_name:
            return jsonify({"error": "full_name cannot be empty"}), 400
        user.full_name = full_name

    if "email" in data and data["email"] is not None:
        new_email = str(data["email"]).strip().lower()
        if not new_email:
            return jsonify({"error": "email cannot be empty"}), 400
        existing = User.query.filter_by(email=new_email).first()
        if existing and existing.id != user.id:
            return jsonify({"error": "A user with this email already exists"}), 409
        user.email = new_email

    if "phone" in data:
        user.phone = (str(data["phone"]).strip() if data["phone"] is not None else "") or None

    if "role" in data and data["role"] is not None:
        new_role = str(data["role"]).strip().lower()
        if new_role not in MANAGEABLE_ROLES:
            return jsonify({"error": "role must be 'teacher' or 'staff'"}), 400
        user.role = new_role

    if "is_active" in data:
        user.is_active = bool(data["is_active"])

    if "password" in data and data["password"] is not None:
        new_password = str(data["password"])
        if new_password != "":
            if len(new_password) < 6:
                return jsonify({"error": "Password must be at least 6 characters"}), 400
            user.set_password(new_password)

    db.session.commit()
    return jsonify({"user": _serialize_managed_user(user)}), 200
