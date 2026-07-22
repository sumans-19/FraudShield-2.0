"""
FraudShield AI Backend — Configuration

Loads environment variables for API keys and server settings.
"""

import os
from dotenv import load_dotenv

# Load .env file if it exists
load_dotenv()


class Settings:
    """Application configuration loaded from environment variables."""

    # Groq API Configuration
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

    # Gemini API Configuration
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite")

    # Server Configuration
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))
    DEBUG: bool = os.getenv("DEBUG", "true").lower() == "true"

    # CORS
    ALLOWED_ORIGINS: list[str] = os.getenv(
        "ALLOWED_ORIGINS", "*"
    ).split(",")

    # FraudShield-2.0 Fraud Network API (for "Add to Fraud Network" proxy)
    FRAUD_NETWORK_API_URL: str = os.getenv("FRAUD_NETWORK_API_URL", "http://127.0.0.1:8050")

    def validate(self) -> None:
        """Validate that required configuration is present."""
        if not self.GROQ_API_KEY and not self.GEMINI_API_KEY:
            raise ValueError(
                "Neither GROQ_API_KEY nor GEMINI_API_KEY is set. "
                "At least one LLM provider must be configured via environment variable or .env file."
            )


settings = Settings()
