"""
FraudShield AI Backend — AI Service

Handles communication with the Groq and Gemini APIs for scam analysis.
Uses structured output to ensure consistent JSON responses, with cascading fallbacks.
"""

import logging
import asyncio
import time
from google import genai
from google.genai import types
from groq import Groq
from pydantic import ValidationError

from config import settings
from schemas.models import AnalyzeRequest, AnalyzeResponse, NextQuestionResponse, DynamicQuestion
from prompts.system_prompt import (
    SYSTEM_PROMPT,
    DYNAMIC_QUESTION_PROMPT,
    build_analysis_prompt,
    build_question_generation_prompt,
)

logger = logging.getLogger(__name__)


class AIService:
    """
    Service for AI-powered scam analysis.
    Uses Groq as the primary LLM, Gemini as secondary, and falls back to heuristics.
    """

    def __init__(self):
        """Initialize the client placeholders."""
        self._gemini_client = None
        self._groq_client = None

    @property
    def gemini_client(self) -> genai.Client:
        """Lazy initialization of the Gemini client."""
        if self._gemini_client is None:
            settings.validate()
            self._gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)
        return self._gemini_client

    @property
    def groq_client(self) -> Groq:
        """Lazy initialization of the Groq client."""
        if self._groq_client is None:
            settings.validate()
            self._groq_client = Groq(api_key=settings.GROQ_API_KEY)
        return self._groq_client

    async def analyze_scam(self, request: AnalyzeRequest) -> AnalyzeResponse:
        """
        Analyze user observations for scam indicators.
        
        Cascading execution flow:
        1. Groq (Primary LLM)
        2. Gemini (Secondary LLM)
        3. Rule-based heuristic classifier (offline fallback)
        """
        # Build the analysis prompt from user observations
        user_prompt = build_analysis_prompt(
            caller_type=request.callerType,
            answers=request.answers,
            notes=request.notes
        )

        logger.info(
            "Analyzing scam report — caller_type=%s, num_observations=%d",
            request.callerType,
            len(request.answers)
        )

        # ── 1. PRIMARY LLM: Groq ──────────────────────────────────────────────
        if settings.GROQ_API_KEY:
            try:
                logger.info("Using Groq (Primary LLM: %s) for analysis", settings.GROQ_MODEL)
                
                # Execute blocking Groq HTTP request inside thread pool
                response = await asyncio.to_thread(
                    self.groq_client.chat.completions.create,
                    model=settings.GROQ_MODEL,
                    messages=[
                        {"role": "system", "content": SYSTEM_PROMPT},
                        {"role": "user", "content": user_prompt}
                    ],
                    response_format={"type": "json_object"},
                    temperature=0.3,
                    max_tokens=1024
                )

                content = response.choices[0].message.content
                if not content:
                    raise ValueError("Groq returned an empty response")

                result = AnalyzeResponse.model_validate_json(content)
                logger.info(
                    "Analysis complete via Groq — risk=%d, level=%s, classification=%s",
                    result.risk,
                    result.riskLevel,
                    result.classification
                )
                return result

            except ValidationError as e:
                logger.warning(
                    "Groq response failed schema validation: %s. Raw content logged at DEBUG.",
                    str(e)
                )
                logger.debug("Groq raw content: %s", locals().get("content", "<not captured>"))
            except Exception as e:
                logger.warning("Groq analysis failed: %s. Cascading to Gemini...", str(e))

        # ── 2. SECONDARY LLM: Gemini ──────────────────────────────────────────
        if settings.GEMINI_API_KEY:
            _gemini_last_error: Exception | None = None
            _max_retries = 3

            for attempt in range(_max_retries):
                try:
                    logger.info(
                        "Using Gemini (Secondary LLM: %s) for analysis%s",
                        settings.GEMINI_MODEL,
                        f" (retry {attempt}/{_max_retries - 1})" if attempt > 0 else ""
                    )

                    # Execute blocking Gemini SDK request inside thread pool
                    response = await asyncio.to_thread(
                        self.gemini_client.models.generate_content,
                        model=settings.GEMINI_MODEL,
                        contents=user_prompt,
                        config=types.GenerateContentConfig(
                            system_instruction=SYSTEM_PROMPT,
                            response_mime_type="application/json",
                            response_schema=AnalyzeResponse,
                            temperature=0.3,
                            max_output_tokens=1024,
                        )
                    )

                    if response.text is None:
                        raise ValueError("Gemini returned an empty response")

                    result = AnalyzeResponse.model_validate_json(response.text)
                    logger.info(
                        "Analysis complete via Gemini — risk=%d, level=%s, classification=%s",
                        result.risk,
                        result.riskLevel,
                        result.classification
                    )
                    return result

                except Exception as e:
                    _gemini_last_error = e
                    error_str = str(e)

                    # Retry on 429 rate-limit with exponential backoff
                    if "429" in error_str or "RESOURCE_EXHAUSTED" in error_str:
                        if attempt < _max_retries - 1:
                            wait_secs = 2 ** (attempt + 1)  # 2s, 4s, 8s
                            logger.warning(
                                "Gemini rate-limited (429). Waiting %ds before retry %d/%d...",
                                wait_secs, attempt + 1, _max_retries - 1
                            )
                            await asyncio.sleep(wait_secs)
                            continue

                    # Non-retryable error — break immediately
                    break

            logger.error(
                "Gemini analysis failed after %d attempt(s): %s. Cascading to local heuristics...",
                attempt + 1, str(_gemini_last_error)
            )

        # ── 3. OFFLINE FALLBACK: Local Heuristics ─────────────────────────────
        logger.info("Running local fallback heuristic classification")
        return self._get_fallback_response(request)

    @staticmethod
    def _get_fallback_response(request: AnalyzeRequest) -> AnalyzeResponse:
        """
        Generate a cautious fallback response when AI service is unavailable.
        Errs on the side of warning the user.
        """
        # Simple heuristic scoring based on observations
        high_risk_keywords = {
            "Digital Arrest", "Arrest Warrant", "Money Transfer",
            "OTP", "Aadhaar", "PAN", "Screen Sharing",
            "Threatened Arrest", "Threatened Legal Action",
            "Demanded Immediate Payment", "Install an App",
            "Not to Disconnect", "Not to Tell Family",
            "Money Laundering", "FIR", "Video Verification"
        }

        high_risk_callers = {"Police", "CBI", "Cyber Crime", "Court / Legal"}

        risk_count = sum(1 for a in request.answers if a in high_risk_keywords)
        is_high_risk_caller = request.callerType in high_risk_callers

        risk = min(100, 20 + (risk_count * 10) + (30 if is_high_risk_caller else 0))
        risk_level = "LOW" if risk < 26 else "MEDIUM" if risk < 51 else "HIGH" if risk < 76 else "CRITICAL"

        return AnalyzeResponse(
            risk=risk,
            riskLevel=risk_level,
            classification="Potential Phone Scam" if risk < 60 else "Suspected Digital Arrest Scam",
            confidence=60,
            summary=(
                "AI analysis is temporarily unavailable. "
                "Based on the indicators you reported, exercise extreme caution."
            ),
            reasons=[
                f"Caller claims to be {request.callerType}",
                f"{risk_count} high-risk indicators detected in your observations",
                "Automated fallback assessment — please verify with authorities"
            ],
            actions=[
                "Do not transfer any money.",
                "Do not share OTP, PIN, or bank details.",
                "Disconnect the call.",
                "Call the Cyber Crime Helpline: 1930",
                "Report at cybercrime.gov.in"
            ]
        )

    async def get_next_question(self, request: AnalyzeRequest) -> NextQuestionResponse:
        """
        Dynamically decide whether to continue the scam assessment questionnaire
        or return the final scam risk analysis result.
        
        Cascading execution flow:
        1. Limit to 10 questions max, then auto-complete.
        2. Groq (Primary LLM)
        3. Gemini (Secondary LLM)
        4. Static heuristic question trees (offline fallback)
        """
        if len(request.answers) >= 10:
            logger.info("Reached maximum of 10 questions. Generating final analysis immediately.")
            final_result = await self.analyze_scam(request)
            return NextQuestionResponse(
                isComplete=True,
                question=None,
                result=final_result
            )

        user_prompt = build_question_generation_prompt(
            caller_type=request.callerType,
            answers=request.answers,
            notes=request.notes
        )

        logger.info(
            "Generating next question/result — caller_type=%s, num_observations=%d",
            request.callerType,
            len(request.answers)
        )

        # ── 1. PRIMARY LLM: Groq ──────────────────────────────────────────────
        if settings.GROQ_API_KEY:
            try:
                logger.info("Using Groq (Primary LLM: %s) for dynamic question generation", settings.GROQ_MODEL)
                
                response = await asyncio.to_thread(
                    self.groq_client.chat.completions.create,
                    model=settings.GROQ_MODEL,
                    messages=[
                        {"role": "system", "content": DYNAMIC_QUESTION_PROMPT},
                        {"role": "user", "content": user_prompt}
                    ],
                    response_format={"type": "json_object"},
                    temperature=0.4,
                    max_tokens=1024
                )

                content = response.choices[0].message.content
                if not content:
                    raise ValueError("Groq returned empty response for dynamic question")

                result = NextQuestionResponse.model_validate_json(content)
                logger.info("Dynamic question query succeeded via Groq (isComplete=%s)", result.isComplete)
                return result

            except ValidationError as e:
                logger.warning("Groq question response failed schema validation: %s", str(e))
                logger.debug("Groq raw content: %s", locals().get("content", "<not captured>"))
            except Exception as e:
                logger.warning("Groq dynamic question failed: %s. Cascading to Gemini...", str(e))

        # ── 2. SECONDARY LLM: Gemini ──────────────────────────────────────────
        if settings.GEMINI_API_KEY:
            _gemini_last_error: Exception | None = None
            _max_retries = 3

            for attempt in range(_max_retries):
                try:
                    logger.info("Using Gemini (Secondary LLM: %s) for dynamic question generation", settings.GEMINI_MODEL)
                    
                    response = await asyncio.to_thread(
                        self.gemini_client.models.generate_content,
                        model=settings.GEMINI_MODEL,
                        contents=user_prompt,
                        config=types.GenerateContentConfig(
                            system_instruction=DYNAMIC_QUESTION_PROMPT,
                            response_mime_type="application/json",
                            response_schema=NextQuestionResponse,
                            temperature=0.4,
                            max_output_tokens=1024,
                        )
                    )

                    if response.text is None:
                        raise ValueError("Gemini returned empty response for dynamic question")

                    result = NextQuestionResponse.model_validate_json(response.text)
                    logger.info("Dynamic question query succeeded via Gemini (isComplete=%s)", result.isComplete)
                    return result

                except Exception as e:
                    _gemini_last_error = e
                    error_str = str(e)
                    if "429" in error_str or "RESOURCE_EXHAUSTED" in error_str:
                        if attempt < _max_retries - 1:
                            wait_secs = 2 ** (attempt + 1)
                            logger.warning("Gemini rate-limited during dynamic question. Waiting %ds...", wait_secs)
                            await asyncio.sleep(wait_secs)
                            continue
                    break

            logger.error("Gemini dynamic question failed: %s. Cascading to offline fallback...", str(_gemini_last_error))

        # ── 3. OFFLINE FALLBACK: Static Heuristic Questions ───────────────────
        logger.info("Running offline fallback heuristic dynamic question")
        return self._get_fallback_next_question(request)

    def _get_fallback_next_question(self, request: AnalyzeRequest) -> NextQuestionResponse:
        """Heuristically decide on the next question or final result offline."""
        num_answers = len(request.answers)
        
        # If we have 4 or more answers, we should complete and show the analysis
        if num_answers >= 4:
            return NextQuestionResponse(
                isComplete=True,
                question=None,
                result=self._get_fallback_response(request)
            )

        fallback_questions = [
            DynamicQuestion(
                id=f"fb_{num_answers}",
                text="Did the caller claim that your Aadhaar, identity, or phone number was used in money laundering or illegal activities?",
                type="SINGLE_SELECT",
                options=["Yes, they claimed this", "No, they did not", "I am not sure"],
                hint=None
            ),
            DynamicQuestion(
                id=f"fb_{num_answers}",
                text="Has the caller threatened you with immediate arrest, legal action, or ordered you to stay on a video call for verification?",
                type="SINGLE_SELECT",
                options=["Yes, they threatened/demanded this", "No, they did not", "I am not sure"],
                hint=None
            ),
            DynamicQuestion(
                id=f"fb_{num_answers}",
                text="Did they demand that you transfer funds, share bank account details, or provide an OTP?",
                type="SINGLE_SELECT",
                options=["Yes, they demanded this", "No, they did not", "I am not sure"],
                hint=None
            ),
            DynamicQuestion(
                id=f"fb_{num_answers}",
                text="Have they instructed you not to disconnect the call, not to speak to anyone, or to keep this call completely confidential?",
                type="SINGLE_SELECT",
                options=["Yes, they instructed this", "No", "Other"],
                hint=None
            )
        ]

        return NextQuestionResponse(
            isComplete=False,
            question=fallback_questions[num_answers],
            result=None
        )



# Singleton instance
ai_service = AIService()
