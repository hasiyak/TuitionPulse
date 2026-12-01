import os

from dotenv import load_dotenv
from flask import Flask, jsonify

from app.config import Config
from app.extensions import cors, db, jwt
from app.routes import register_blueprints
from app.seed import seed_database


def create_app(config_class=Config) -> Flask:
    load_dotenv()

    app = Flask(__name__)
    app.config.from_object(config_class)

    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

    db.init_app(app)
    jwt.init_app(app)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        expose_headers=["Content-Disposition"],
        supports_credentials=True,
    )

    register_blueprints(app)

    @jwt.unauthorized_loader
    def _missing_token(reason):
        return jsonify({"error": f"Authorization required: {reason}"}), 401

    @jwt.invalid_token_loader
    def _invalid_token(reason):
        return jsonify({"error": f"Invalid token: {reason}"}), 401

    @jwt.expired_token_loader
    def _expired_token(jwt_header, jwt_payload):
        return jsonify({"error": "Token has expired"}), 401

    @app.cli.command("seed")
    def seed_command():
        db.create_all()
        if seed_database():
            print("TuitionPulse database seeded successfully.")
        else:
            print("Database already contains users; skipping seed.")

    with app.app_context():
        db.create_all()
        if app.config.get("AUTO_SEED", True):
            seed_database()

    return app
