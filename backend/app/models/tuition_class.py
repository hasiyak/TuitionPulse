from datetime import datetime, timezone

from app.extensions import db


class TuitionClass(db.Model):
    __tablename__ = "classes"

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(160), nullable=False)
    subject = db.Column(db.String(80), nullable=False)
    grade_batch = db.Column(db.String(40), nullable=False)
    teacher_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    monthly_fee_lkr = db.Column(db.Numeric(10, 2), nullable=False)
    schedule_day = db.Column(db.String(30), nullable=False)
    schedule_time = db.Column(db.String(50), nullable=False)
    hall_name = db.Column(db.String(80), nullable=False)
    institute_commission_pct = db.Column(db.Numeric(5, 2), nullable=False, default=20.00)
    cover_image = db.Column(db.String(500), nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    teacher = db.relationship("User", back_populates="classes_taught")
    enrollments = db.relationship("Enrollment", back_populates="tuition_class", cascade="all, delete-orphan")
    sessions = db.relationship("ClassSession", back_populates="tuition_class", cascade="all, delete-orphan")
    fee_payments = db.relationship("FeePayment", back_populates="tuition_class", cascade="all, delete-orphan")
    learning_materials = db.relationship(
        "LearningMaterial", back_populates="tuition_class", cascade="all, delete-orphan"
    )

    def get_cover_image_url(self) -> str | None:
        if not self.cover_image:
            return None
        if self.cover_image.startswith(("http://", "https://")):
            return self.cover_image
        return f"/api/v1/classes/{self.id}/image?v={self.cover_image}"

    def to_dict(self) -> dict:
        active_enrollments = sum(1 for e in self.enrollments if e.is_active)
        return {
            "id": self.id,
            "title": self.title,
            "subject": self.subject,
            "grade_batch": self.grade_batch,
            "teacher_id": self.teacher_id,
            "teacher_name": self.teacher.full_name if self.teacher else None,
            "monthly_fee_lkr": float(self.monthly_fee_lkr),
            "schedule_day": self.schedule_day,
            "schedule_time": self.schedule_time,
            "hall_name": self.hall_name,
            "institute_commission_pct": float(
                self.institute_commission_pct if self.institute_commission_pct is not None else 20.0
            ),
            "cover_image": self.cover_image,
            "cover_image_url": self.get_cover_image_url(),
            "is_active": self.is_active,
            "enrolled_count": active_enrollments,
        }


class Enrollment(db.Model):
    __tablename__ = "enrollments"
    __table_args__ = (
        db.UniqueConstraint("student_id", "class_id", name="uq_enrollment_student_class"),
    )

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    class_id = db.Column(db.Integer, db.ForeignKey("classes.id"), nullable=False, index=True)
    enrolled_at = db.Column(db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    student = db.relationship("Student", back_populates="enrollments")
    tuition_class = db.relationship("TuitionClass", back_populates="enrollments")

    def to_dict(self) -> dict:
        cls = self.tuition_class
        return {
            "id": self.id,
            "student_id": self.student_id,
            "class_id": self.class_id,
            "class_title": cls.title if cls else None,
            "subject": cls.subject if cls else None,
            "grade_batch": cls.grade_batch if cls else None,
            "teacher_name": cls.teacher.full_name if cls and cls.teacher else None,
            "schedule_day": cls.schedule_day if cls else None,
            "schedule_time": cls.schedule_time if cls else None,
            "hall_name": cls.hall_name if cls else None,
            "is_class_active": cls.is_active if cls else False,
            "monthly_fee_lkr": float(cls.monthly_fee_lkr) if cls else None,
            "cover_image_url": cls.get_cover_image_url() if cls else None,
            "enrolled_at": self.enrolled_at.isoformat() if self.enrolled_at else None,
            "is_active": self.is_active,
        }
