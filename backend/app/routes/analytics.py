from datetime import date

from flask import Blueprint, jsonify, request
from sqlalchemy import func

from app.extensions import db
from app.models import AttendanceRecord, ClassSession, Enrollment, FeePayment, Student, TuitionClass
from app.utils.auth import get_current_user, roles_required
from app.utils.validators import is_valid_billing_month


analytics_bp = Blueprint("analytics", __name__, url_prefix="/analytics")


@analytics_bp.get("/overview")
@roles_required("admin", "teacher")
def overview():
    user = get_current_user()
    billing_month = (request.args.get("month") or date.today().strftime("%Y-%m")).strip()
    if not is_valid_billing_month(billing_month):
        return jsonify({"error": "month must be in YYYY-MM format"}), 400

    classes_query = TuitionClass.query.filter_by(is_active=True)
    if user.role == "teacher":
        classes_query = classes_query.filter_by(teacher_id=user.id)

    active_classes = classes_query.order_by(TuitionClass.id.asc()).all()
    total_classes = len(active_classes)
    class_ids = [c.id for c in active_classes]

    if user.role == "admin":
        total_students = Student.query.count()
    elif class_ids:
        total_students = (
            db.session.query(func.count(func.distinct(Enrollment.student_id)))
            .filter(Enrollment.class_id.in_(class_ids), Enrollment.is_active.is_(True))
            .scalar()
            or 0
        )
    else:
        total_students = 0

    if class_ids:
        monthly_revenue = (
            db.session.query(func.coalesce(func.sum(FeePayment.amount_lkr), 0))
            .filter(
                FeePayment.class_id.in_(class_ids),
                FeePayment.billing_month == billing_month,
                FeePayment.status == "paid",
            )
            .scalar()
        )
        unpaid_fees_count = FeePayment.query.filter(
            FeePayment.class_id.in_(class_ids),
            FeePayment.billing_month == billing_month,
            FeePayment.status == "unpaid",
        ).count()
        all_sessions = (
            ClassSession.query.filter(ClassSession.class_id.in_(class_ids))
            .order_by(ClassSession.session_date.desc(), ClassSession.id.desc())
            .all()
        )
    else:
        monthly_revenue = 0
        unpaid_fees_count = 0
        all_sessions = []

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

        rev = float(cls_revenue or 0)
        commission_pct = float(
            cls.institute_commission_pct if cls.institute_commission_pct is not None else 20.0
        )
        institute_share = round(rev * commission_pct / 100.0, 2)
        teacher_payout = round(rev - institute_share, 2)

        class_breakdown.append(
            {
                "class_id": cls.id,
                "title": cls.title,
                "subject": cls.subject,
                "grade_batch": cls.grade_batch,
                "teacher_id": cls.teacher_id,
                "teacher_name": cls.teacher.full_name if cls.teacher else None,
                "institute_commission_pct": commission_pct,
                "monthly_fee_lkr": float(cls.monthly_fee_lkr),
                "enrolled_count": enrolled_count,
                "paid_count": paid_count,
                "unpaid_count": unpaid_count,
                "revenue_lkr": rev,
                "institute_share_lkr": institute_share,
                "teacher_payout_lkr": teacher_payout,
                "attendance_rate_percent": cls_attendance_rate,
            }
        )

    total_collected = float(monthly_revenue or 0)
    institute_share_total = round(sum(c["institute_share_lkr"] for c in class_breakdown), 2)
    teacher_payouts_total = round(sum(c["teacher_payout_lkr"] for c in class_breakdown), 2)

    return jsonify(
        {
            "billing_month": billing_month,
            "total_students": total_students,
            "total_classes": total_classes,
            "monthly_revenue_lkr": total_collected,
            "total_collected_lkr": total_collected,
            "institute_share_lkr": institute_share_total,
            "teacher_payouts_lkr": teacher_payouts_total,
            "unpaid_fees_count": unpaid_fees_count,
            "attendance_rate_percent": attendance_rate_percent,
            "recent_sessions": [s.to_dict() for s in all_sessions[:6]],
            "class_breakdown": class_breakdown,
        }
    ), 200
