from datetime import datetime, timezone

from app.extensions import db


class ClassSession(db.Model):
    __tablename__ = "class_sessions"
    __table_args__ = (
        db.UniqueConstraint("class_id", "session_date", name="uq_session_class_date"),
    )

    id = db.Column(db.Integer, primary_key=True)
    class_id = db.Column(db.Integer, db.ForeignKey("classes.id"), nullable=False, index=True)
    session_date = db.Column(db.Date, nullable=False, index=True)
    topic = db.Column(db.String(200), nullable=True)
    alerts_sent_at = db.Column(db.DateTime, nullable=True)
    created_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)

    tuition_class = db.relationship("TuitionClass", back_populates="sessions")
    creator = db.relationship("User", foreign_keys=[created_by])
    attendance_records = db.relationship(
        "AttendanceRecord", back_populates="session", cascade="all, delete-orphan"
    )
    alert_logs = db.relationship("AlertLog", back_populates="session", cascade="all, delete-orphan")

    def to_dict(self) -> dict:
        present_count = sum(1 for r in self.attendance_records if r.status in ("present", "late"))
        return {
            "id": self.id,
            "class_id": self.class_id,
            "class_title": self.tuition_class.title if self.tuition_class else None,
            "session_date": self.session_date.isoformat() if self.session_date else None,
            "topic": self.topic,
            "alerts_sent_at": self.alerts_sent_at.isoformat() if self.alerts_sent_at else None,
            "created_by": self.created_by,
            "present_count": present_count,
        }


class AttendanceRecord(db.Model):
    __tablename__ = "attendance_records"
    __table_args__ = (
        db.UniqueConstraint("session_id", "student_id", name="uq_attendance_session_student"),
    )

    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey("class_sessions.id"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    status = db.Column(db.String(20), nullable=False, default="present")
    marked_at = db.Column(db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))
    marked_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    method = db.Column(db.String(20), nullable=False, default="qr")

    session = db.relationship("ClassSession", back_populates="attendance_records")
    student = db.relationship("Student", back_populates="attendance_records")
    marker = db.relationship("User", foreign_keys=[marked_by])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "session_id": self.session_id,
            "student_id": self.student_id,
            "student_code": self.student.student_code if self.student else None,
            "student_name": self.student.user.full_name if self.student and self.student.user else None,
            "status": self.status,
            "marked_at": self.marked_at.isoformat() if self.marked_at else None,
            "marked_by": self.marked_by,
            "method": self.method,
        }
