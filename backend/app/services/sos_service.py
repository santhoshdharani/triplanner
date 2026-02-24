"""
SOS Service - Emergency Alert System
Sends real emergency alerts via:
  - SMS       (Twilio)
  - WhatsApp  (Twilio WhatsApp API)
  - Voice Call (Twilio Programmable Voice)
  - Email     (SMTP / SendGrid fallback)

All contact details are fetched from the user's Firebase profile (guardian info
stored during onboarding) – no hardcoded / hallucinated data.
"""

from __future__ import annotations

import smtplib
import asyncio
import logging
from datetime import datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Dict, Any, List, Optional

from app.config import get_settings

settings = get_settings()
logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────

def _twilio_client():
    """Lazily create a Twilio REST client only when credentials are present."""
    sid = settings.twilio_account_sid
    token = settings.twilio_auth_token
    if not sid or not token:
        raise RuntimeError(
            "Twilio credentials missing – set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN"
        )
    try:
        from twilio.rest import Client  # type: ignore
        return Client(sid, token)
    except ImportError as exc:
        raise RuntimeError("twilio package not installed – run: pip install twilio") from exc


def _format_location(location: Optional[Dict[str, Any]]) -> str:
    """Return a human-readable location string."""
    if not location:
        return "Location not available"
    lat = location.get("lat") or location.get("latitude")
    lng = location.get("lng") or location.get("longitude")
    address = location.get("address", "")
    if lat and lng:
        maps_link = f"https://www.google.com/maps?q={lat},{lng}"
        if address:
            return f"{address}\nMap: {maps_link}"
        return f"Lat: {lat}, Lng: {lng}\nMap: {maps_link}"
    if address:
        return address
    return "Location not available"


def _build_sos_message(
    user_name: str,
    location: Optional[Dict[str, Any]],
    message: str,
    timestamp: str,
) -> str:
    loc_text = _format_location(location)
    return (
        f"🚨 EMERGENCY SOS – {user_name}\n\n"
        f"Message: {message or 'User triggered emergency SOS'}\n\n"
        f"📍 Location:\n{loc_text}\n\n"
        f"🕐 Time: {timestamp}\n\n"
        f"Please respond immediately or contact local emergency services."
    )


def _build_html_email(
    user_name: str,
    location: Optional[Dict[str, Any]],
    message: str,
    timestamp: str,
    user_details: Optional[Dict[str, Any]] = None,
) -> str:
    loc_text = _format_location(location)
    lat = (location or {}).get("lat") or (location or {}).get("latitude")
    lng = (location or {}).get("lng") or (location or {}).get("longitude")
    map_embed = (
        f'<a href="https://www.google.com/maps?q={lat},{lng}" '
        f'style="color:#e53e3e;">Open in Google Maps</a>'
        if lat and lng else "Location not available"
    )

    blood_group = (user_details or {}).get("bloodGroup", "")
    medical = (user_details or {}).get("medicalConditions", "")
    phone = (user_details or {}).get("phone", "")

    medical_section = ""
    if blood_group or medical:
        medical_section = f"""
        <tr>
          <td style="padding:12px 20px;background:#fff5f5;border-top:1px solid #fed7d7;">
            <strong>🏥 Medical Info</strong><br/>
            {f'Blood Group: <strong>{blood_group}</strong><br/>' if blood_group else ''}
            {f'Conditions/Allergies: {medical}' if medical else ''}
          </td>
        </tr>"""

    return f"""
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;font-family:Arial,sans-serif;background:#f7fafc;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:30px auto;">
    <!-- Header -->
    <tr>
      <td style="background:#e53e3e;padding:24px 20px;border-radius:8px 8px 0 0;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:24px;">🚨 EMERGENCY SOS ALERT</h1>
        <p style="color:#feb2b2;margin:6px 0 0;font-size:14px;">TriPlanner Emergency System</p>
      </td>
    </tr>
    <!-- User Info -->
    <tr>
      <td style="padding:20px;background:#ffffff;">
        <h2 style="color:#c53030;margin:0 0 12px;">{user_name} needs help!</h2>
        <p style="margin:0;color:#4a5568;font-size:15px;">
          <strong>Message:</strong> {message or 'User triggered emergency SOS'}
        </p>
        {f'<p style="margin:8px 0 0;color:#4a5568;"><strong>Phone:</strong> {phone}</p>' if phone else ''}
      </td>
    </tr>
    <!-- Location -->
    <tr>
      <td style="padding:12px 20px;background:#fff5f5;border-top:1px solid #fed7d7;">
        <strong>📍 Last Known Location</strong><br/>
        <pre style="font-family:monospace;font-size:13px;margin:6px 0;color:#2d3748;">{loc_text}</pre>
        {map_embed}
      </td>
    </tr>
    {medical_section}
    <!-- Timestamp -->
    <tr>
      <td style="padding:12px 20px;background:#ffffff;border-top:1px solid #e2e8f0;">
        <strong>🕐 Alert Time:</strong> {timestamp}
      </td>
    </tr>
    <!-- CTA -->
    <tr>
      <td style="padding:16px 20px;background:#fff5f5;border-top:1px solid #fed7d7;text-align:center;border-radius:0 0 8px 8px;">
        <p style="color:#742a2a;font-weight:bold;margin:0;">
          Please respond immediately or contact local emergency services (Police / Ambulance).
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
"""


# ─────────────────────────────────────────────────────────────
# Channel Senders
# ─────────────────────────────────────────────────────────────

class SOSService:
    """Dispatches emergency alerts across SMS, WhatsApp, Voice and Email."""

    # ── SMS ──────────────────────────────────────────────────
    def send_sms(
        self,
        to_phone: str,
        body: str,
    ) -> Dict[str, Any]:
        """Send a plain SMS via Twilio."""
        client = _twilio_client()
        from_number = settings.twilio_phone_number
        if not from_number:
            raise RuntimeError("TWILIO_PHONE_NUMBER not configured")

        # Normalise number (must start with +)
        if not to_phone.startswith("+"):
            to_phone = "+" + to_phone.lstrip("0")

        msg = client.messages.create(
            body=body,
            from_=from_number,
            to=to_phone,
        )
        return {"sid": msg.sid, "status": msg.status, "to": to_phone, "channel": "sms"}

    # ── WhatsApp ─────────────────────────────────────────────
    def send_whatsapp(
        self,
        to_phone: str,
        body: str,
    ) -> Dict[str, Any]:
        """Send a WhatsApp message via Twilio WhatsApp API."""
        client = _twilio_client()
        whatsapp_from = settings.twilio_whatsapp_number  # e.g. "whatsapp:+14155238886"

        if not to_phone.startswith("+"):
            to_phone = "+" + to_phone.lstrip("0")

        wa_to = f"whatsapp:{to_phone}"

        msg = client.messages.create(
            body=body,
            from_=whatsapp_from,
            to=wa_to,
        )
        return {"sid": msg.sid, "status": msg.status, "to": to_phone, "channel": "whatsapp"}

    # ── Voice Call ────────────────────────────────────────────
    def make_call(
        self,
        to_phone: str,
        user_name: str,
    ) -> Dict[str, Any]:
        """
        Initiate an automated voice call via Twilio that speaks
        an emergency message when answered.
        """
        client = _twilio_client()
        from_number = settings.twilio_phone_number
        if not from_number:
            raise RuntimeError("TWILIO_PHONE_NUMBER not configured")

        if not to_phone.startswith("+"):
            to_phone = "+" + to_phone.lstrip("0")

        # TwiML spoken when the call is answered
        twiml = (
            f"<Response>"
            f"<Say voice='alice' language='en-US'>"
            f"This is an emergency alert from TriPlanner. "
            f"{user_name} has triggered an SOS and may need immediate assistance. "
            f"Please check your messages for the traveler's location and contact them "
            f"or local emergency services right away. "
            f"This message will repeat once. "
            f"</Say>"
            f"<Pause length='1'/>"
            f"<Say voice='alice' language='en-US'>"
            f"Again, {user_name} has triggered a TriPlanner emergency SOS. "
            f"Please respond immediately."
            f"</Say>"
            f"</Response>"
        )

        call = client.calls.create(
            twiml=twiml,
            from_=from_number,
            to=to_phone,
        )
        return {"sid": call.sid, "status": call.status, "to": to_phone, "channel": "call"}

    # ── Email (SMTP / SendGrid) ───────────────────────────────
    def send_email(
        self,
        to_email: str,
        subject: str,
        html_body: str,
        plain_body: str,
    ) -> Dict[str, Any]:
        """
        Send an email alert.
        Tries SendGrid first (if API key is configured), then falls back to SMTP.
        """
        if settings.sendgrid_api_key:
            return self._send_via_sendgrid(to_email, subject, html_body, plain_body)
        return self._send_via_smtp(to_email, subject, html_body, plain_body)

    def _send_via_sendgrid(
        self,
        to_email: str,
        subject: str,
        html_body: str,
        plain_body: str,
    ) -> Dict[str, Any]:
        try:
            from sendgrid import SendGridAPIClient  # type: ignore
            from sendgrid.helpers.mail import Mail, Content  # type: ignore

            sg = SendGridAPIClient(settings.sendgrid_api_key)
            mail = Mail(
                from_email=(settings.smtp_user, settings.smtp_from_name),
                to_emails=to_email,
                subject=subject,
            )
            mail.add_content(Content("text/plain", plain_body))
            mail.add_content(Content("text/html", html_body))

            resp = sg.send(mail)
            return {
                "channel": "email",
                "provider": "sendgrid",
                "to": to_email,
                "status_code": resp.status_code,
                "status": "sent" if resp.status_code in (200, 202) else "failed",
            }
        except Exception as exc:
            logger.warning(f"SendGrid failed, falling back to SMTP: {exc}")
            return self._send_via_smtp(to_email, subject, html_body, plain_body)

    def _send_via_smtp(
        self,
        to_email: str,
        subject: str,
        html_body: str,
        plain_body: str,
    ) -> Dict[str, Any]:
        smtp_user = settings.smtp_user
        smtp_pass = settings.smtp_password
        if not smtp_user or not smtp_pass:
            raise RuntimeError("SMTP credentials (SMTP_USER / SMTP_PASSWORD) not configured")

        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{settings.smtp_from_name} <{smtp_user}>"
        msg["To"] = to_email

        msg.attach(MIMEText(plain_body, "plain", "utf-8"))
        msg.attach(MIMEText(html_body, "html", "utf-8"))

        with smtplib.SMTP(settings.smtp_host, settings.smtp_port) as server:
            server.ehlo()
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_user, to_email, msg.as_string())

        return {"channel": "email", "provider": "smtp", "to": to_email, "status": "sent"}

    # ─────────────────────────────────────────────────────────
    # Master dispatcher
    # ─────────────────────────────────────────────────────────

    async def dispatch_sos(
        self,
        user_name: str,
        location: Optional[Dict[str, Any]],
        message: str,
        contacts: List[Dict[str, Any]],   # list of guardian/emergency contacts
        user_details: Optional[Dict[str, Any]] = None,
        channels: Optional[List[str]] = None,  # ["sms","whatsapp","email","call"]
    ) -> Dict[str, Any]:
        """
        Dispatch SOS alerts to all provided emergency contacts across
        all enabled channels concurrently.

        contacts format:
          [
            {
              "name": "Jane Doe",
              "phone": "+1234567890",
              "email": "jane@example.com",
              "relation": "parent",
            },
            ...
          ]
        """
        if channels is None:
            channels = ["sms", "whatsapp", "email"]

        timestamp = datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")
        plain_msg = _build_sos_message(user_name, location, message, timestamp)
        html_msg = _build_html_email(user_name, location, message, timestamp, user_details)
        subject = f"🚨 EMERGENCY: {user_name} needs help – TriPlanner SOS"

        results: List[Dict[str, Any]] = []
        errors: List[Dict[str, Any]] = []

        def _run(fn, *args):
            """Run a synchronous Twilio/SMTP call in a thread pool."""
            loop = asyncio.get_event_loop()
            return loop.run_in_executor(None, fn, *args)

        tasks = []

        for contact in contacts:
            phone = (contact.get("phone") or "").strip()
            email = (contact.get("email") or "").strip()
            contact_name = contact.get("name", "Guardian")

            if "sms" in channels and phone:
                tasks.append(("sms", contact_name, _run(self.send_sms, phone, plain_msg)))

            if "whatsapp" in channels and phone:
                tasks.append(("whatsapp", contact_name, _run(self.send_whatsapp, phone, plain_msg)))

            if "call" in channels and phone:
                tasks.append(("call", contact_name, _run(self.make_call, phone, user_name)))

            if "email" in channels and email:
                tasks.append(("email", contact_name, _run(self.send_email, email, subject, html_msg, plain_msg)))

        for channel, contact_name, coro in tasks:
            try:
                result = await coro
                result["contact"] = contact_name
                results.append(result)
                logger.info(f"SOS {channel} sent to {contact_name}")
            except Exception as exc:
                err = {"channel": channel, "contact": contact_name, "error": str(exc)}
                errors.append(err)
                logger.error(f"SOS {channel} failed for {contact_name}: {exc}")

        overall_status = (
            "sent"
            if results
            else "failed"
            if errors
            else "no_contacts"
        )

        return {
            "status": overall_status,
            "timestamp": timestamp,
            "user": user_name,
            "channels_attempted": channels,
            "contacts_notified": len({r["contact"] for r in results}),
            "successful_alerts": results,
            "failed_alerts": errors,
            "nearby_emergency_services": _nearby_emergency_services(location),
        }


def _nearby_emergency_services(location: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Return static emergency service links. In production you would
    call a real emergency-services API here.
    """
    lat = (location or {}).get("lat") or (location or {}).get("latitude")
    lng = (location or {}).get("lng") or (location or {}).get("longitude")

    services = [
        {"name": "International Emergency", "number": "112", "note": "Works in most countries"},
        {"name": "US Emergency", "number": "911"},
        {"name": "UK Emergency", "number": "999"},
    ]

    if lat and lng:
        services.append({
            "name": "Nearest Help (Google Maps)",
            "url": f"https://www.google.com/maps/search/hospital+OR+police/@{lat},{lng},14z",
        })

    return services


# ─────────────────────────────────────────────────────────────
# Singleton
# ─────────────────────────────────────────────────────────────

_sos_service: Optional[SOSService] = None


def get_sos_service() -> SOSService:
    global _sos_service
    if _sos_service is None:
        _sos_service = SOSService()
    return _sos_service
