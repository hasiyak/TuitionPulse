import re
from urllib.parse import urlparse


MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
SL_PHONE_RE = re.compile(r"^947\d{8}$")


def is_valid_billing_month(value: str | None) -> bool:
    return bool(value and MONTH_RE.match(value.strip()))


def normalize_sl_phone(phone: str | None) -> str:
    if not phone:
        return ""
    digits = re.sub(r"\D", "", phone)
    if digits.startswith("0") and len(digits) == 10:
        digits = "94" + digits[1:]
    elif digits.startswith("7") and len(digits) == 9:
        digits = "94" + digits
    return digits


def is_valid_sl_whatsapp(phone: str | None) -> bool:
    normalized = normalize_sl_phone(phone)
    return bool(SL_PHONE_RE.match(normalized))


def is_valid_recording_url(url: str | None) -> bool:
    if not url:
        return False
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return False
    host = parsed.netloc.lower()
    allowed_hosts = (
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "youtu.be",
        "drive.google.com",
        "docs.google.com",
        "vimeo.com",
    )
    return any(host == allowed or host.endswith("." + allowed) for allowed in allowed_hosts)


def is_pdf_filename(filename: str | None) -> bool:
    return bool(filename and filename.lower().endswith(".pdf"))


ALLOWED_IMAGE_EXTENSIONS = (".png", ".jpg", ".jpeg", ".webp")


def is_valid_image_filename(filename: str | None) -> bool:
    return bool(filename and filename.lower().endswith(ALLOWED_IMAGE_EXTENSIONS))


def is_valid_image_magic(header: bytes) -> bool:
    if not header:
        return False
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return True
    if header.startswith(b"\xff\xd8\xff"):
        return True
    if len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return True
    return False


def is_valid_http_url(url: str | None) -> bool:
    if not url:
        return False
    parsed = urlparse(url.strip())
    return parsed.scheme in ("http", "https") and bool(parsed.netloc)
