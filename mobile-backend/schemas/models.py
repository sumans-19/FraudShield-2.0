"""
FraudShield AI Backend — Pydantic Schemas

Request and response models for the scam analysis API.
"""

from pydantic import BaseModel, Field, field_validator


class AnalyzeRequest(BaseModel):
    """Request payload for scam risk analysis."""

    callerType: str = Field(
        ...,
        description="Who the caller claims to be (e.g., Police, Bank, Courier)",
        examples=["Police"]
    )
    answers: list[str] = Field(
        ...,
        description="List of user observations about the call",
        examples=[["Digital Arrest", "Money", "Aadhaar"]]
    )
    notes: str = Field(
        default="",
        description="Additional free-text notes about the call",
        examples=["Caller threatened arrest if I don't transfer money"]
    )


class AnalyzeResponse(BaseModel):
    """Structured risk assessment response from AI analysis."""

    risk: int = Field(
        ...,
        ge=0, le=100,
        description="Risk score as a percentage (0-100)"
    )
    riskLevel: str = Field(
        ...,
        description="Risk level label: LOW, MEDIUM, HIGH, or CRITICAL"
    )
    classification: str = Field(
        ...,
        description="Scam classification/type (e.g., Digital Arrest Scam)"
    )
    confidence: int = Field(
        ...,
        ge=0, le=100,
        description="AI confidence in the assessment (0-100)"
    )
    summary: str = Field(
        ...,
        description="Brief human-readable summary of the assessment"
    )
    reasons: list[str] = Field(
        ...,
        description="List of specific risk indicators identified"
    )
    actions: list[str] = Field(
        ...,
        description="List of recommended actions for the user"
    )

    @field_validator("risk", "confidence", mode="before")
    @classmethod
    def normalise_to_percentage(cls, v: object) -> int:
        """
        LLMs inconsistently return scores as either:
          - A probability in [0, 1]  e.g. 0.95  → convert to 95
          - A percentage float       e.g. 95.7   → round to 96
          - An integer percentage    e.g. 95     → pass through

        Any value that cannot be coerced raises a ValueError so Pydantic
        still surfaces a clear error for truly malformed responses.
        """
        try:
            num = float(v)
        except (TypeError, ValueError):
            raise ValueError(f"Expected a numeric score, got {v!r}")

        # Probability scale [0.0, 1.0] — but exclude exact 1.0/0.0 ambiguity:
        # treat as probability only when strictly between 0 and 1 (exclusive of 1.0
        # when it could also mean "1 out of 100").  Scores like 0.95 are
        # unambiguously probabilities; scores like 1.0 are treated as 1%.
        if 0.0 <= num <= 1.0:
            return round(num * 100)

        # Already on 0-100 scale (possibly with decimal noise)
        return round(num)


class HealthResponse(BaseModel):
    """Health check response."""

    status: str = "ok"
    service: str = "FraudShield AI Backend"
    version: str = "1.0.0"


class DynamicQuestion(BaseModel):
    """A dynamically generated follow-up question."""

    id: str = Field(..., description="Unique identifier for this question step")
    text: str = Field(..., description="The question text to display to the user")
    type: str = Field("SINGLE_SELECT", description="Type of question (SINGLE_SELECT, MULTI_SELECT, TEXT_INPUT)")
    options: list[str] = Field(default=[], description="Available multiple choice answers")
    hint: str | None = Field(default=None, description="Placeholder or hint text for text input")


class NextQuestionResponse(BaseModel):
    """Response payload deciding the next step in the questionnaire."""

    isComplete: bool = Field(..., description="Whether a final scam assessment is ready")
    question: DynamicQuestion | None = Field(default=None, description="Next dynamic question, if not complete")
    result: AnalyzeResponse | None = Field(default=None, description="Final scam analysis result, if complete")

