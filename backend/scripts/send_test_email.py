"""Sends one test email with the SMTP settings from backend/.env and says whether it worked.

Usage (from backend/, with the virtualenv active):
    python scripts/send_test_email.py you@example.com

Prints the server's error message on failure. The password is never printed.
"""
from __future__ import annotations

import smtplib
import sys
from email.message import EmailMessage
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config import settings  # noqa: E402


def main() -> int:
    if len(sys.argv) != 2 or "@" not in sys.argv[1]:
        print("Usage: python scripts/send_test_email.py you@example.com")
        return 2
    if not settings.mail_enabled:
        print("SMTP_HOST is not set in .env, so emails are only printed to the server log. Add the SMTP settings first.")
        return 1
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.mail_from, sys.argv[1], "ResumeIQ test email"
    msg.set_content("If you can read this, ResumeIQ can send email.")
    print(f"Sending via {settings.smtp_host}:{settings.smtp_port} as {settings.mail_from} ...")
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as smtp:
            if settings.smtp_starttls:
                smtp.starttls()
            if settings.smtp_user:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg)
    except smtplib.SMTPAuthenticationError as exc:
        print(f"Sign-in was rejected ({exc.smtp_code}). Check SMTP_USER and SMTP_PASSWORD (the Resend API key).")
        return 1
    except (smtplib.SMTPException, OSError) as exc:
        print(f"Failed: {type(exc).__name__}: {exc}")
        return 1
    print("Sent. Check the inbox (and spam) of", sys.argv[1])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
