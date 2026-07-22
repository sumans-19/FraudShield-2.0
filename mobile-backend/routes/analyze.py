"""
FraudShield AI Backend — Analyze Route

POST /api/analyze — Accepts user observations and returns AI risk assessment.
"""

import logging
from fastapi import APIRouter, HTTPException

from schemas.models import AnalyzeRequest, AnalyzeResponse, NextQuestionResponse
from services.ai_service import ai_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["Analysis"])


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
    summary="Analyze scam risk",
    description=(
        "Submit user observations about a suspicious phone call "
        "for AI-powered scam risk assessment."
    )
)
async def analyze_scam(request: AnalyzeRequest) -> AnalyzeResponse:
    """
    Analyze user observations for scam indicators.
    """
    # Validate input
    if not request.callerType:
        raise HTTPException(
            status_code=422,
            detail="callerType is required"
        )

    if not request.answers and not request.notes:
        raise HTTPException(
            status_code=422,
            detail="At least one observation (answers or notes) is required"
        )

    logger.info(
        "Received analysis request — caller_type=%s, answers=%d, has_notes=%s",
        request.callerType,
        len(request.answers),
        bool(request.notes)
    )

    try:
        result = await ai_service.analyze_scam(request)
        return result

    except Exception as e:
        logger.error("Analysis endpoint error: %s", str(e))
        raise HTTPException(
            status_code=500,
            detail="Failed to analyze the observations. Please try again."
        )


@router.post(
    "/next-question",
    response_model=NextQuestionResponse,
    summary="Get next dynamic question or assessment",
    description="Submit caller type and answers collected so far to dynamically generate the next question or final analysis."
)
async def get_next_question(request: AnalyzeRequest) -> NextQuestionResponse:
    """
    Endpoint for conversational dynamic questionnaire flow.
    Returns next question or final analysis.
    """
    if not request.callerType:
        raise HTTPException(
            status_code=422,
            detail="callerType is required"
        )

    try:
        result = await ai_service.get_next_question(request)
        return result
    except Exception as e:
        logger.error("Next question endpoint error: %s", str(e))
        raise HTTPException(
            status_code=500,
            detail="Failed to generate next question. Please try again."
        )

