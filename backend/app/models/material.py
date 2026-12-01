from datetime import datetime, timezone

from app.extensions import db


class LearningMaterial(db.Model):
    __tablename__ = "learning_materials"

    id = db.Column(db.Integer, primary_key=True)
    class_id = db.Column(db.Integer, db.ForeignKey("classes.id"), nullable=False, index=True)
    month_label = db.Column(db.String(7), nullable=False, index=True)  # YYYY-MM
    title = db.Column(db.String(180), nullable=False)
    material_type = db.Column(db.String(30), nullable=False)  # tute_pdf | recording_link
    file_path = db.Column(db.String(255), nullable=True)
    external_url = db.Column(db.String(500), nullable=True)
    uploaded_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))

    tuition_class = db.relationship("TuitionClass", back_populates="learning_materials")
    uploader = db.relationship("User", foreign_keys=[uploaded_by])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "class_id": self.class_id,
            "class_title": self.tuition_class.title if self.tuition_class else None,
            "month_label": self.month_label,
            "title": self.title,
            "material_type": self.material_type,
            "file_path": self.file_path,
            "external_url": self.external_url,
            "uploaded_by": self.uploaded_by,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
