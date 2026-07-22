"""
FraudShield AI Backend — Main Application

FastAPI server for real-time scam risk assessment.
Receives user observations and returns AI-powered analysis.
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from routes.analyze import router as analyze_router
from routes.fraud_network import router as fraud_network_router
from schemas.models import HealthResponse

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S"
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan — startup and shutdown events."""
    logger.info("🛡️  FraudShield AI Backend starting...")
    logger.info("   Model: %s", settings.GEMINI_MODEL)
    logger.info("   Debug: %s", settings.DEBUG)

    # Validate configuration on startup
    try:
        settings.validate()
        logger.info("   Gemini API key: configured ✓")
    except ValueError as e:
        logger.warning("   ⚠️  %s", str(e))
        logger.warning("   Fallback heuristic analysis will be used.")

    yield

    logger.info("🛡️  FraudShield AI Backend shutting down...")


# Create FastAPI application
app = FastAPI(
    title="FraudShield AI",
    description=(
        "Real-Time Digital Arrest Scam Risk Assessment API. "
        "Analyzes user observations about suspicious phone calls "
        "and returns AI-powered risk assessments."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

# CORS middleware — allow the Android app to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routes
app.include_router(analyze_router)
app.include_router(fraud_network_router)


@app.get(
    "/health",
    response_model=HealthResponse,
    tags=["System"],
    summary="Health check"
)
async def health_check() -> HealthResponse:
    """Check if the backend is running and responsive."""
    return HealthResponse()


@app.get("/", tags=["System"], summary="Root")
async def root():
    """Root endpoint — redirect to docs."""
    return {
        "service": "FraudShield AI Backend",
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/health"
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.DEBUG,
        log_level="info"
    )
