import smtplib
from email.message import EmailMessage
from urllib.parse import quote

from flask import current_app

from app.utils.validators import normalize_sl_phone


def build_whatsapp_alert_link(parent_phone: str, message: str) -> str:
    clean_phone = normalize_sl_phone(parent_phone)
    encoded_text = quote(message)
    return f"https://wa.me/{clean_phone}?text={encoded_text}"


def send_absentee_email(recipient_email: str, subject: str, body: str) -> tuple[str, str]:
    smtp_host = current_app.config.get("SMTP_HOST", "").strip()
    if not smtp_host:
        return "mocked", "SMTP_HOST not configured; email delivery mocked in dev mode."

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = current_app.config.get("SMTP_FROM", "alerts@tuitionpulse.lk")
    msg["To"] = recipient_email
    msg.set_content(body)

    try:
        smtp_port = int(current_app.config.get("SMTP_PORT", 587))
        smtp_user = current_app.config.get("SMTP_USER", "")
        smtp_pass = current_app.config.get("SMTP_PASS", "")
        use_tls = bool(current_app.config.get("SMTP_USE_TLS", True))

        with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
            if use_tls:
                server.starttls()
            if smtp_user and smtp_pass:
                server.login(smtp_user, smtp_pass)
            server.send_message(msg)
        return "sent", f"Sent via SMTP ({smtp_host}:{smtp_port})"
    except Exception as exc:
        return "failed", f"SMTP error: {exc}"
