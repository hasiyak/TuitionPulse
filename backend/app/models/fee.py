from datetime import datetime, timezone

from app.extensions import db


class FeePayment(db.Model):
    __tablename__ = "fee_payments"
    __table_args__ = (
        db.UniqueConstraint("student_id", "class_id", "billing_month", name="uq_fee_student_class_month"),
    )

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    class_id = db.Column(db.Integer, db.ForeignKey("classes.id"), nullable=False, index=True)
    billing_month = db.Column(db.String(7), nullable=False, index=True)  # YYYY-MM
    amount_lkr = db.Column(db.Numeric(10, 2), nullable=False)
    status = db.Column(db.String(20), nullable=False, default="unpaid", index=True)
    paid_at = db.Column(db.DateTime, nullable=True)
    marked_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    receipt_no = db.Column(db.String(50), unique=True, nullable=True)

    student = db.relationship("Student", back_populates="fee_payments")
    tuition_class = db.relationship("TuitionClass", back_populates="fee_payments")
    marker = db.relationship("User", foreign_keys=[marked_by])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "student_id": self.student_id,
            "student_code": self.student.student_code if self.student else None,
            "student_name": self.student.user.full_name if self.student and self.student.user else None,
            "class_id": self.class_id,
            "class_title": self.tuition_class.title if self.tuition_class else None,
            "class_subject": self.tuition_class.subject if self.tuition_class else None,
            "billing_month": self.billing_month,
            "amount_lkr": float(self.amount_lkr),
            "status": self.status,
            "paid_at": self.paid_at.isoformat() if self.paid_at else None,
            "marked_by": self.marked_by,
            "marked_by_name": self.marker.full_name if self.marker else None,
            "receipt_no": self.receipt_no,
        }
