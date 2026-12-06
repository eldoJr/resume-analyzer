"""Outgoing email. SMTP when configured, otherwise the message is written to the server log.

The log fallback exists so sign-up and password reset can be developed without a mail server.
Do not rely on it in production: it prints one-time links.
"""
from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage

from config import settings

log = logging.getLogger("resumeiq.mail")


def send(to: str, subject: str, body: str) -> None:
    if not settings.mail_enabled:
        log.warning("EMAIL NOT SENT (SMTP not configured). To: %s | %s\n%s", to, subject, body)
        return
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.mail_from, to, subject
    msg.set_content(body)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
            if settings.smtp_starttls:
                smtp.starttls()
            if settings.smtp_user:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg)
    except (smtplib.SMTPException, OSError) as exc:
        # Never raise into the request: the user sees the same response either way, and the log says why.
        log.error("email delivery failed: %s", type(exc).__name__)


def verification_email(name: str, link: str) -> tuple:
    return (
        "Confirm your email for ResumeIQ",
        f"Hi {name},\n\nConfirm your email address to save reports to your ResumeIQ account:\n\n{link}\n\n"
        f"The link works once and expires in {settings.verify_token_hours} hours. If you did not create an account, ignore this email.\n",
    )


def reset_email(name: str, link: str) -> tuple:
    return (
        "Reset your ResumeIQ password",
        f"Hi {name},\n\nUse this link to choose a new password:\n\n{link}\n\n"
        f"It works once and expires in {settings.reset_token_minutes} minutes. If you did not ask for this, ignore this email; "
        "your password has not changed.\n",
    )
