import os
from dotenv import load_dotenv
from pydantic_settings import BaseSettings
from functools import lru_cache

load_dotenv()


class Settings(BaseSettings):
    # API Keys
    anthropic_api_key: str = os.getenv("ANTHROPIC_API_KEY", "")
    groq_api_key: str = os.getenv("GROQ_API_KEY", "")
    google_maps_api_key: str = os.getenv("GOOGLE_MAPS_API_KEY", "")

    # Firebase Configuration
    firebase_project_id: str = os.getenv("FIREBASE_PROJECT_ID", "")
    firebase_private_key: str = os.getenv("FIREBASE_PRIVATE_KEY", "").replace("\\n", "\n")
    firebase_client_email: str = os.getenv("FIREBASE_CLIENT_EMAIL", "")
    firebase_credentials_path: str = os.getenv("FIREBASE_CREDENTIALS_PATH", "")

    # Twilio Configuration (SMS / WhatsApp / Voice)
    twilio_account_sid: str = os.getenv("TWILIO_ACCOUNT_SID", "")
    twilio_auth_token: str = os.getenv("TWILIO_AUTH_TOKEN", "")
    twilio_phone_number: str = os.getenv("TWILIO_PHONE_NUMBER", "")          # e.g. +1XXXXXXXXXX
    twilio_whatsapp_number: str = os.getenv("TWILIO_WHATSAPP_NUMBER", "whatsapp:+14155238886")  # Twilio sandbox default

    # Email / SMTP Configuration
    smtp_host: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port: int = int(os.getenv("SMTP_PORT", "587"))
    smtp_user: str = os.getenv("SMTP_USER", "")          # sender Gmail / address
    smtp_password: str = os.getenv("SMTP_PASSWORD", "")  # App password (Gmail) or SMTP password
    smtp_from_name: str = os.getenv("SMTP_FROM_NAME", "TriPlanner Emergency Alert")

    # SendGrid (optional – used when SENDGRID_API_KEY is set; falls back to SMTP)
    sendgrid_api_key: str = os.getenv("SENDGRID_API_KEY", "")

    # Exchange Rate API (open.er-api.com – free tier, no key needed for basic use)
    exchange_rate_api_key: str = os.getenv("EXCHANGE_RATE_API_KEY", "")   # optional paid key
    exchange_rate_base_url: str = "https://open.er-api.com/v6/latest"

    # App Configuration
    app_name: str = "AI Travel Planner"
    debug: bool = os.getenv("DEBUG", "false").lower() == "true"
    frontend_url: str = os.getenv("FRONTEND_URL", "http://localhost:5173")

    # AI Model Configuration
    groq_model: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
    claude_model: str = "claude-sonnet-4-20250514"
    max_tokens: int = 8192

    # CORS Origins
    cors_origins: list = [
        "http://localhost:5173",
        "http://localhost:3000",
    ]

    class Config:
        env_file = ".env"


@lru_cache()
def get_settings() -> Settings:
    return Settings()
