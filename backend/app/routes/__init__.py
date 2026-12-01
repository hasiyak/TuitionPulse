from app.routes.analytics import analytics_bp
from app.routes.attendance import attendance_bp
from app.routes.auth import auth_bp
from app.routes.classes import classes_bp
from app.routes.fees import fees_bp
from app.routes.health import health_bp
from app.routes.materials import materials_bp
from app.routes.students import students_bp
from app.routes.users import users_bp


def register_blueprints(app):
    prefix = "/api/v1"
    for bp in (
        health_bp,
        auth_bp,
        analytics_bp,
        classes_bp,
        students_bp,
        attendance_bp,
        fees_bp,
        materials_bp,
        users_bp,
    ):
        app.register_blueprint(bp, url_prefix=f"{prefix}{bp.url_prefix or ''}")
