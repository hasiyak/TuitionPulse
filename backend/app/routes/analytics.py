from datetime import date

from flask import Blueprint, jsonify, request
from sqlalchemy import func

from app.extensions import db
from app.models import AttendanceRecord, ClassSession, Enrollment, FeePayment, Student, TuitionClass
from app.utils.auth import roles_required
from app.utils.validators import is_valid_billing_month


analytics_bp = Blueprint("analytics", __name__, url_prefix="/analytics")


@analytics_bp.get("/overview")
@roles_required("admin", "teacher")
def overview():
    billing_month = (request.args.get("month") or date.today().strftime("%Y-%m")).strip()
    if not is_valid_billing_month(billing_month):
        return jsonify({"error": "month must be in YYYY-MM format"}), 400

    total_students = Student.query.count()
    active_classes = TuitionClass.query.filter_by(is_active=True).all()
    total_classes = len(active_classes)

    monthly_revenue = (
        db.session.query(func.coalesce(func.sum(FeePayment.amount_lkr), 0))
        .filter(FeePayment.billing_month == billing_month, FeePayment.status == "paid")
        .scalar()
    )
    unpaid_fees_count = FeePayment.query.filter_by(
        billing_month=billing_month, status="unpaid"
    ).count()

    all_sessions = ClassSession.query.order_by(
        ClassSession.session_date.desc(), ClassSession.id.desc()
    ).all()

    total_expected = 0
    total_present = 0
    for sess in all_sessions:
        enrolled_in_cls = Enrollment.query.filter_by(
            class_id=sess.class_id, is_active=True
        ).count()
        present_in_sess = AttendanceRecord.query.filter(
            AttendanceRecord.session_id == sess.id,
            AttendanceRecord.status.in_(("present", "late")),
        ).count()
        total_expected += enrolled_in_cls
        total_present += present_in_sess

    attendance_rate_percent = (
        round((total_present / total_expected) * 100, 1) if total_expected > 0 else 0.0
    )

    class_breakdown = []
    for cls in active_classes:
        enrolled_count = Enrollment.query.filter_by(class_id=cls.id, is_active=True).count()
        paid_count = FeePayment.query.filter_by(
            class_id=cls.id, billing_month=billing_month, status="paid"
        ).count()
        unpaid_count = FeePayment.query.filter_by(
            class_id=cls.id, billing_month=billing_month, status="unpaid"
        ).count()
        cls_revenue = (
            db.session.query(func.coalesce(func.sum(FeePayment.amount_lkr), 0))
            .filter(
                FeePayment.class_id == cls.id,
                FeePayment.billing_month == billing_month,
                FeePayment.status == "paid",
            )
            .scalar()
        )
        cls_sessions = [s for s in all_sessions if s.class_id == cls.id]
        cls_expected = enrolled_count * len(cls_sessions)
        cls_present = sum(
            AttendanceRecord.query.filter(
                AttendanceRecord.session_id == s.id,
                AttendanceRecord.status.in_(("present", "late")),
            ).count()
            for s in cls_sessions
        )
        cls_attendance_rate = (
            round((cls_present / cls_expected) * 100, 1) if cls_expected > 0 else 0.0
        )

        class_breakdown.append(
            {
                "class_id": cls.id,
                "title": cls.title,
                "subject": cls.subject,
                "grade_batch": cls.grade_batch,
                "monthly_fee_lkr": float(cls.monthly_fee_lkr),
                "enrolled_count": enrolled_count,
                "paid_count": paid_count,
                "unpaid_count": unpaid_count,
                "revenue_lkr": float(cls_revenue or 0),
                "attendance_rate_percent": cls_attendance_rate,
            }
        )

    return jsonify(
        {
            "billing_month": billing_month,
            "total_students": total_students,
            "total_classes": total_classes,
            "monthly_revenue_lkr": float(monthly_revenue or 0),
            "unpaid_fees_count": unpaid_fees_count,
            "attendance_rate_percent": attendance_rate_percent,
            "recent_sessions": [s.to_dict() for s in all_sessions[:6]],
            "class_breakdown": class_breakdown,
        }
    ), 200
