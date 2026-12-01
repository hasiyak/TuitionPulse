from app.extensions import db
from app.models.alert import AlertLog
from app.models.attendance import AttendanceRecord, ClassSession
from app.models.fee import FeePayment
from app.models.material import LearningMaterial
from app.models.student import Student
from app.models.tuition_class import Enrollment, TuitionClass
from app.models.user import User

__all__ = [
    "db",
    "User",
    "Student",
    "TuitionClass",
    "Enrollment",
    "ClassSession",
    "AttendanceRecord",
    "FeePayment",
    "LearningMaterial",
    "AlertLog",
]
