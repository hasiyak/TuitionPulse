from app.extensions import db


class Student(db.Model):
    __tablename__ = "students"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True, nullable=False)
    student_code = db.Column(db.String(32), unique=True, nullable=False, index=True)
    qr_token = db.Column(db.String(64), unique=True, nullable=False, index=True)
    school = db.Column(db.String(150), nullable=True)
    al_stream = db.Column(db.String(80), nullable=True)
    batch_year = db.Column(db.Integer, nullable=False, default=2026)
    parent_name = db.Column(db.String(120), nullable=False)
    parent_phone = db.Column(db.String(20), nullable=False)
    parent_email = db.Column(db.String(150), nullable=True)

    user = db.relationship("User", back_populates="student_profile")
    enrollments = db.relationship("Enrollment", back_populates="student", cascade="all, delete-orphan")
    attendance_records = db.relationship(
        "AttendanceRecord", back_populates="student", cascade="all, delete-orphan"
    )
    fee_payments = db.relationship("FeePayment", back_populates="student", cascade="all, delete-orphan")
    alert_logs = db.relationship("AlertLog", back_populates="student", cascade="all, delete-orphan")

    def to_dict(self, include_user: bool = True) -> dict:
        data = {
            "id": self.id,
            "user_id": self.user_id,
            "student_code": self.student_code,
            "qr_token": self.qr_token,
            "school": self.school,
            "al_stream": self.al_stream,
            "batch_year": self.batch_year,
            "parent_name": self.parent_name,
            "parent_phone": self.parent_phone,
            "parent_email": self.parent_email,
        }
        if include_user and self.user:
            data["full_name"] = self.user.full_name
            data["email"] = self.user.email
            data["phone"] = self.user.phone
            data["is_active"] = self.user.is_active
        return data
