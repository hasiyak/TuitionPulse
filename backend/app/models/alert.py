from datetime import datetime, timezone

from app.extensions import db


class AlertLog(db.Model):
    __tablename__ = "alert_logs"

    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey("class_sessions.id"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id"), nullable=False, index=True)
    channel = db.Column(db.String(30), nullable=False)  # email | whatsapp_link
    recipient = db.Column(db.String(200), nullable=False)
    status = db.Column(db.String(20), nullable=False)  # sent | mocked | generated | failed
    detail = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))

    session = db.relationship("ClassSession", back_populates="alert_logs")
    student = db.relationship("Student", back_populates="alert_logs")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "session_id": self.session_id,
            "student_id": self.student_id,
            "student_code": self.student.student_code if self.student else None,
            "student_name": self.student.user.full_name if self.student and self.student.user else None,
            "channel": self.channel,
            "recipient": self.recipient,
            "status": self.status,
            "detail": self.detail,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
