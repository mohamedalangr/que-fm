import hashlib
import logging
import random
import os
import smtplib

import httpx
import time
from email.message import EmailMessage
from typing import Any

from firebase_admin import db as firebase_db

from app.core.config import settings
from app.services.firebase_admin_app import get_firebase_admin_app

logger = logging.getLogger(__name__)

_LOCAL_OTPS: dict[str, dict[str, Any]] = {}
_LOCAL_RESET_OTPS: dict[str, dict[str, Any]] = {}
_LOCAL_VERIFIED_EMAILS: set[str] = set()
_OTP_TTL_SECONDS = 600  # 10 minutes


def _rtdb_ref(path: str):
    app = get_firebase_admin_app(feature_enabled=settings.FIREBASE_USER_STORE_ENABLED)
    return firebase_db.reference(path, app=app)


def _hash_code(user_id: str, code: str) -> str:
    return hashlib.sha256(f"{user_id}:{code}:{settings.SECRET_KEY}".encode("utf-8")).hexdigest()


def is_email_verified(user_id: str) -> bool:
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            return bool(_rtdb_ref(f"email_verified/{user_id}").get())
        except Exception:
            return False
    return user_id in _LOCAL_VERIFIED_EMAILS


def mark_email_verified(user_id: str) -> None:
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref(f"email_verified/{user_id}").set(True)
    else:
        _LOCAL_VERIFIED_EMAILS.add(user_id)


def send_email_otp(user_id: str, email: str, display_name: str) -> dict[str, Any]:
    code = f"{random.randint(100000, 999999)}"
    record = {
        "code_hash": _hash_code(user_id, code),
        "email": email.strip().lower(),
        "expires_at": time.time() + _OTP_TTL_SECONDS,
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref(f"email_otps/{user_id}").set(record)
    else:
        _LOCAL_OTPS[user_id] = record

    if not settings.SMTP_USER or not settings.SMTP_PASS:
        logger.warning("SMTP_USER/SMTP_PASS not configured; OTP generated for %s", email)
        return {
            "sent": False,
            "configured": False,
            "message": "Email service is not configured yet (set SMTP_USER & SMTP_PASS in Vercel).",
        }

    msg = EmailMessage()
    sender = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
    msg["Subject"] = f"Your Que.fm verification code: {code}"
    msg["From"] = f"Que.fm <{sender}>"
    msg["To"] = email
    msg.set_content(
        f"Hi {display_name},\n\n"
        f"Your 6-digit Que.fm email verification code is: {code}\n\n"
        f"This code expires in 10 minutes.\n\n"
        f"— Que.fm Team"
    )
    msg.add_alternative(
        f"""
        <div style="font-family:system-ui,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;">
          <h2 style="margin:0 0 8px;color:#14121F;">que<span style="color:#FF5A36;">.fm</span></h2>
          <p style="color:#475569;font-size:14px;">Hi <strong>{display_name}</strong>, use the code below to verify your email address:</p>
          <div style="margin:20px 0;padding:16px;background:#FFF8F3;border:1px solid #FED7AA;border-radius:12px;text-align:center;font-size:28px;font-weight:900;letter-spacing:6px;color:#FF5A36;">
            {code}
          </div>
          <p style="color:#94a3b8;font-size:12px;">This code expires in 10 minutes. If you didn't request this, you can safely ignore it.</p>
        </div>
        """,
        subtype="html",
    )

def _send_email_message(msg: EmailMessage) -> None:
    resend_key = os.getenv("RESEND_API_KEY", "").strip()
    if resend_key:
        from_addr = os.getenv("RESEND_FROM", "Que.fm <onboarding@resend.dev>").strip()
        html_part = msg.get_body(preferencelist=("html",))
        text_part = msg.get_body(preferencelist=("plain",))
        payload: dict[str, Any] = {
            "from": from_addr,
            "to": [msg["To"]],
            "subject": msg["Subject"],
        }
        if html_part:
            payload["html"] = html_part.get_content()
        if text_part:
            payload["text"] = text_part.get_content()
        res = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {resend_key}"},
            json=payload,
            timeout=15.0,
        )
        res.raise_for_status()
        return

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
        server.starttls()
        server.login(settings.SMTP_USER, settings.SMTP_PASS)
        server.send_message(msg)


    _send_email_message(msg)

    return {
        "sent": True,
        "configured": True,
        "message": f"Verification code sent to {email}!",
    }


def verify_email_otp(user_id: str, code: str) -> tuple[bool, str]:
    clean = code.strip()
    if len(clean) != 6 or not clean.isdigit():
        return False, "Please enter a valid 6-digit code."

    record = (
        _rtdb_ref(f"email_otps/{user_id}").get()
        if settings.FIREBASE_USER_STORE_ENABLED
        else _LOCAL_OTPS.get(user_id)
    )
    if not isinstance(record, dict):
        return False, "No active verification code found. Please request a new code."

    if time.time() > float(record.get("expires_at", 0)):
        return False, "This verification code has expired. Please request a new one."

    if record.get("code_hash") != _hash_code(user_id, clean):
        return False, "Incorrect verification code. Please try again."

    mark_email_verified(user_id)
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            _rtdb_ref(f"email_otps/{user_id}").delete()
        except Exception:
            pass
    else:
        _LOCAL_OTPS.pop(user_id, None)

    return True, "Email verified successfully!"


def send_password_reset_otp(user_id: str, email: str, display_name: str) -> dict[str, Any]:
    code = f"{random.randint(100000, 999999)}"
    record = {
        "code_hash": _hash_code(user_id, code),
        "email": email.strip().lower(),
        "expires_at": time.time() + _OTP_TTL_SECONDS,
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref(f"password_reset_otps/{user_id}").set(record)
    else:
        _LOCAL_RESET_OTPS[user_id] = record

    if not settings.SMTP_USER or not settings.SMTP_PASS:
        logger.warning("SMTP_USER/SMTP_PASS not configured; reset OTP generated for %s", email)
        return {
            "sent": False,
            "configured": False,
            "message": "Email reset service is not configured yet. Please contact Admin Support on the home page.",
        }

    msg = EmailMessage()
    sender = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
    msg["Subject"] = f"Your Que.fm password reset code: {code}"
    msg["From"] = f"Que.fm <{sender}>"
    msg["To"] = email
    msg.set_content(
        f"Hi {display_name},\n\n"
        f"Your 6-digit Que.fm password reset code is: {code}\n\n"
        f"This code expires in 10 minutes.\n\n"
        f"— Que.fm Team"
    )
    msg.add_alternative(
        f"""
        <div style="font-family:system-ui,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;">
          <h2 style="margin:0 0 8px;color:#14121F;">que<span style="color:#FF5A36;">.fm</span></h2>
          <p style="color:#475569;font-size:14px;">Hi <strong>{display_name}</strong>, use the code below to reset your password:</p>
          <div style="margin:20px 0;padding:16px;background:#FFF8F3;border:1px solid #FED7AA;border-radius:12px;text-align:center;font-size:28px;font-weight:900;letter-spacing:6px;color:#FF5A36;">
            {code}
          </div>
          <p style="color:#94a3b8;font-size:12px;">This code expires in 10 minutes. If you didn't request a password reset, you can safely ignore it.</p>
        </div>
        """,
        subtype="html",
    )

def _send_email_message(msg: EmailMessage) -> None:
    resend_key = os.getenv("RESEND_API_KEY", "").strip()
    if resend_key:
        from_addr = os.getenv("RESEND_FROM", "Que.fm <onboarding@resend.dev>").strip()
        html_part = msg.get_body(preferencelist=("html",))
        text_part = msg.get_body(preferencelist=("plain",))
        payload: dict[str, Any] = {
            "from": from_addr,
            "to": [msg["To"]],
            "subject": msg["Subject"],
        }
        if html_part:
            payload["html"] = html_part.get_content()
        if text_part:
            payload["text"] = text_part.get_content()
        res = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {resend_key}"},
            json=payload,
            timeout=15.0,
        )
        res.raise_for_status()
        return

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
        server.starttls()
        server.login(settings.SMTP_USER, settings.SMTP_PASS)
        server.send_message(msg)


    _send_email_message(msg)

    return {
        "sent": True,
        "configured": True,
        "message": "A 6-digit reset code has been sent to your registered email.",
    }


def verify_password_reset_otp(user_id: str, code: str) -> tuple[bool, str]:
    clean = code.strip()
    if len(clean) != 6 or not clean.isdigit():
        return False, "Please enter a valid 6-digit code."

    record = (
        _rtdb_ref(f"password_reset_otps/{user_id}").get()
        if settings.FIREBASE_USER_STORE_ENABLED
        else _LOCAL_RESET_OTPS.get(user_id)
    )
    if not isinstance(record, dict):
        return False, "No active reset code found. Please request a new code."

    if time.time() > float(record.get("expires_at", 0)):
        return False, "This reset code has expired. Please request a new one."

    if record.get("code_hash") != _hash_code(user_id, clean):
        return False, "Incorrect reset code. Please try again."

    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            _rtdb_ref(f"password_reset_otps/{user_id}").delete()
        except Exception:
            pass
    else:
        _LOCAL_RESET_OTPS.pop(user_id, None)

    return True, "Code verified."


def send_support_reply_email(
    to_email: str,
    recipient_name: str,
    tracking_code: str,
    reply_text: str,
) -> bool:
    clean_email = (to_email or "").strip()
    if not clean_email or "@" not in clean_email:
        return False
    if not settings.SMTP_USER or not settings.SMTP_PASS:
        return False

    try:
        msg = EmailMessage()
        sender = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
        msg["Subject"] = f"Re: Your Que.fm Support Inquiry ({tracking_code})"
        msg["From"] = f"Que.fm Support <{sender}>"
        msg["To"] = clean_email
        msg.set_content(
            f"Hi {recipient_name or 'there'},\n\n"
            f"Our team replied to your Que.fm inquiry ({tracking_code}):\n\n"
            f"{reply_text.strip()}\n\n"
            f"— Que.fm Support"
        )
        msg.add_alternative(
            f"""
            <div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;">
              <h2 style="margin:0 0 8px;color:#14121F;">que<span style="color:#FF5A36;">.fm</span> <span style="font-size:13px;color:#64748b;font-weight:600;">Support</span></h2>
              <p style="color:#475569;font-size:14px;">Hi <strong>{recipient_name or 'there'}</strong>, we updated your inquiry <strong>{tracking_code}</strong>:</p>
              <div style="margin:16px 0;padding:16px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;color:#0F172A;font-size:14px;line-height:1.5;">
                {reply_text.strip()}
              </div>
              <p style="color:#94a3b8;font-size:12px;">You can also track your ticket anytime on the Que.fm home page using code <strong>{tracking_code}</strong>.</p>
            </div>
            """,
            subtype="html",
        )
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASS)
            server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("Failed to send support reply email to %s: %s", clean_email, exc)
        return False
