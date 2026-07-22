"""
FraudShield AI Backend — Fraud Network Proxy Route

POST /api/fraud-network/add-report
Forwards the mobile app's completed scam analysis to the FraudShield-2.0
backend so it gets added to the fraud network graph visualization.
"""

import logging
from typing import List

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["Fraud Network"])

FRAUD_NETWORK_TIMEOUT = 30.0  # seconds


class FraudNetworkReportRequest(BaseModel):
    """Payload from the mobile app containing the full scam analysis."""

    callerType: str = Field(..., description="Who the caller claimed to be")
    answers: List[str] = Field(default=[], description="User observations")
    notes: str = Field(default="", description="Free-text notes")
    risk: int = Field(..., ge=0, le=100)
    riskLevel: str = Field(..., description="LOW / MEDIUM / HIGH / CRITICAL")
    classification: str = Field(...)
    confidence: int = Field(..., ge=0, le=100)
    summary: str = Field(...)
    reasons: List[str] = Field(default=[])
    actions: List[str] = Field(default=[])


class FraudNetworkReportResponse(BaseModel):
    """Response returned to the mobile app."""

    ok: bool
    nodeId: str = ""
    edgesCreated: int = 0
    message: str = ""


@router.post(
    "/fraud-network/add-report",
    response_model=FraudNetworkReportResponse,
    summary="Add scam analysis to fraud network",
    description=(
        "Proxies the mobile app's completed scam analysis to the "
        "FraudShield-2.0 backend, which creates a new victim node "
        "in the fraud network graph."
    ),
)
async def add_to_fraud_network(
    request: FraudNetworkReportRequest,
) -> FraudNetworkReportResponse:
    """
    Proxy endpoint: converts camelCase mobile request to snake_case
    for the FraudShield-2.0 backend, forwards it, and returns the result.
    """
    # Convert from mobile (camelCase) to FraudShield-2.0 (snake_case)
    payload = {
        "caller_type": request.callerType,
        "answers": request.answers,
        "notes": request.notes,
        "risk": request.risk,
        "risk_level": request.riskLevel,
        "classification": request.classification,
        "confidence": request.confidence,
        "summary": request.summary,
        "reasons": request.reasons,
        "actions": request.actions,
    }

    target_url = f"{settings.FRAUD_NETWORK_API_URL}/api/fraud-network/add-report"
    logger.info(    
        "Forwarding fraud network report to %s (risk=%d, level=%s)",
        target_url,
        request.risk,
        request.riskLevel,
    )

    try:
        async with httpx.AsyncClient(timeout=FRAUD_NETWORK_TIMEOUT) as client:
            resp = await client.post(target_url, json=payload)

        if resp.status_code != 200:
            logger.error(
                "FraudShield-2.0 returned status %d: %s",
                resp.status_code,
                resp.text[:500],
            )
            raise HTTPException(
                status_code=502,
                detail=f"Fraud network service returned {resp.status_code}",
            )

        result = resp.json()
        return FraudNetworkReportResponse(
            ok=result.get("ok", False),
            nodeId=result.get("node_id", ""),
            edgesCreated=result.get("edges_created", 0),
            message=result.get("message", ""),
        )

    except httpx.ConnectError:
        logger.error("Cannot connect to FraudShield-2.0 at %s", target_url)
        raise HTTPException(
            status_code=503,
            detail="Fraud network service is not reachable. Is it running?",
        )
    except httpx.TimeoutException:
        logger.error("Timeout connecting to FraudShield-2.0")
        raise HTTPException(
            status_code=504,
            detail="Fraud network service timed out.",
        )
    except HTTPException:
        raise  # re-raise FastAPI exceptions as-is
    except Exception as exc:
        logger.error("Unexpected error proxying to fraud network: %s", exc)
        raise HTTPException(
            status_code=500,
            detail=f"Failed to forward report: {exc}",
        )
