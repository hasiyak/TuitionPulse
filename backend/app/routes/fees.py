from datetime import datetime, timezone
from uuid import uuid4

from flask import Blueprint, jsonify, request

from app.extensions import db
from app.models import FeePayment, Student, TuitionClass
from app.utils.auth import get_current_user, roles_required
from app.utils.validators import is_valid_billing_month


fees_bp = Blueprint("fees", __name__, url_prefix="/fees")


@fees_bp.get("")
@roles_required("admin", "teacher", "staff", "student")
def list_fees():
    user = get_current_user()
    class_id = request.args.get("class_id", type=int)
    month = (request.args.get("month") or "").strip()
    status = (request.args.get("status") or "").strip().lower()
    student_id = request.args.get("student_id", type=int)

    if month and not is_valid_billing_month(month):
        return jsonify({"error": "month must be in YYYY-MM format"}), 400
    if status and status not in ("paid", "unpaid"):
        return jsonify({"error": "status must be paid or unpaid"}), 400

    query = FeePayment.query
    if user.role == "student":
        if not user.student_profile:
            return jsonify({"fees": []}), 200
        query = query.filter_by(student_id=user.student_profile.id)
    elif student_id:
        query = query.filter_by(student_id=student_id)

    if class_id:
        query = query.filter_by(class_id=class_id)
    if month:
        query = query.filter_by(billing_month=month)
    if status:
        query = query.filter_by(status=status)

    fees = query.order_by(FeePayment.billing_month.desc(), FeePayment.id.asc()).all()
    return jsonify({"fees": [f.to_dict() for f in fees]}), 200


@fees_bp.post("/mark")
@roles_required("admin", "teacher", "staff")
def mark_fee():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    student_id = data.get("student_id")
    class_id = data.get("class_id")
    billing_month = (data.get("billing_month") or "").strip()
    status = (data.get("status") or "").strip().lower()

    if not student_id or not class_id or not billing_month or status not in ("paid", "unpaid"):
        return jsonify(
            {"error": "student_id, class_id, billing_month (YYYY-MM), and status (paid|unpaid) are required"}
        ), 400
    if not is_valid_billing_month(billing_month):
        return jsonify({"error": "billing_month must be in YYYY-MM format"}), 400

    student = db.session.get(Student, student_id)
    if not student:
        return jsonify({"error": "Student not found"}), 404
    cls = db.session.get(TuitionClass, class_id)
    if not cls:
        return jsonify({"error": "Class not found"}), 404

    amount_lkr = data.get("amount_lkr", float(cls.monthly_fee_lkr))
    try:
        amount_val = float(amount_lkr)
        if amount_val < 0:
            raise ValueError()
    except (TypeError, ValueError):
        return jsonify({"error": "amount_lkr must be a non-negative number"}), 400

    fee = FeePayment.query.filter_by(
        student_id=student.id, class_id=cls.id, billing_month=billing_month
    ).first()
    if not fee:
        fee = FeePayment(
            student_id=student.id,
            class_id=cls.id,
            billing_month=billing_month,
            amount_lkr=amount_val,
        )
        db.session.add(fee)
    else:
        fee.amount_lkr = amount_val

    fee.status = status
    fee.marked_by = user.id
    if status == "paid":
        fee.paid_at = datetime.now(timezone.utc)
        if not fee.receipt_no:
            compact_month = billing_month.replace("-", "")
            fee.receipt_no = f"TP-RCP-{compact_month}-{uuid4().hex[:6].upper()}"
    else:
        fee.paid_at = None
        fee.receipt_no = None

    db.session.commit()
    return jsonify({"fee": fee.to_dict()}), 200
