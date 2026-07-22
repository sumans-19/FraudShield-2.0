package com.fraudshield.ai.models

import kotlinx.serialization.Serializable

/**
 * Data models for the dynamic questionnaire and risk assessment.
 */

// ── Questionnaire Models ─────────────────────────────────────

/**
 * Represents a single question in the dynamic assessment flow.
 * Questions can branch to different follow-ups based on answers.
 */
data class Question(
    val id: String,
    val text: String,
    val type: QuestionType,
    val options: List<String> = emptyList(),
    val isMultiSelect: Boolean = false,
    /** Maps an answer option to the ID of the next question. Null = end of branch. */
    val nextQuestionMap: Map<String, String>? = null,
    /** Default next question if no specific mapping exists. */
    val defaultNextQuestionId: String? = null,
    /** Hint text for text input fields. */
    val hint: String? = null
)

enum class QuestionType {
    SINGLE_SELECT,
    MULTI_SELECT,
    TEXT_INPUT
}

/**
 * Holds the user's collected answers during the questionnaire flow.
 */
data class QuestionnaireState(
    val currentQuestion: Question? = null,
    val callerType: String = "",
    val collectedAnswers: List<String> = emptyList(),
    val notes: String = "",
    val answeredQuestions: List<AnsweredQuestion> = emptyList(),
    val isSubmitting: Boolean = false,
    val result: AssessmentResponse? = null,
    val error: String? = null,
    val progress: Float = 0f,
    val fraudNetworkStatus: FraudNetworkStatus = FraudNetworkStatus.IDLE,
    val fraudNetworkError: String? = null
)

data class AnsweredQuestion(
    val questionId: String,
    val questionText: String,
    val answers: List<String>
)

// ── API Models ───────────────────────────────────────────────

/**
 * Request payload sent to the backend for scam analysis.
 */
@Serializable
data class AssessmentRequest(
    val callerType: String,
    val answers: List<String>,
    val notes: String
)

/**
 * Response from the backend containing risk assessment results.
 */
@Serializable
data class AssessmentResponse(
    val risk: Int = 0,
    val riskLevel: String = "",
    val classification: String = "",
    val confidence: Int = 0,
    val summary: String = "",
    val reasons: List<String> = emptyList(),
    val actions: List<String> = emptyList()
)

/**
 * Dynamically generated follow-up question model.
 */
@Serializable
data class DynamicQuestion(
    val id: String,
    val text: String,
    val type: String, // SINGLE_SELECT, MULTI_SELECT, TEXT_INPUT
    val options: List<String> = emptyList(),
    val hint: String? = null
)

/**
 * Converts this DynamicQuestion into the legacy Question model for UI rendering.
 */
fun DynamicQuestion.toQuestion(): Question {
    val qType = when (this.type) {
        "MULTI_SELECT" -> QuestionType.MULTI_SELECT
        "TEXT_INPUT" -> QuestionType.TEXT_INPUT
        else -> QuestionType.SINGLE_SELECT
    }
    return Question(
        id = this.id,
        text = this.text,
        type = qType,
        options = this.options,
        isMultiSelect = (this.type == "MULTI_SELECT"),
        hint = this.hint
    )
}

/**
 * Response deciding whether the questionnaire continues or completes.
 */
@Serializable
data class NextQuestionResponse(
    val isComplete: Boolean,
    val question: DynamicQuestion? = null,
    val result: AssessmentResponse? = null
)

// ── Fraud Network Integration Models ─────────────────────────

/**
 * Status of the "Add to Fraud Network" operation.
 */
enum class FraudNetworkStatus {
    IDLE,
    LOADING,
    SUCCESS,
    ERROR
}

/**
 * Request payload to add a completed scam analysis to the fraud network.
 * Combines the original assessment input with the AI analysis output.
 */
@Serializable
data class FraudNetworkReportRequest(
    val callerType: String,
    val answers: List<String>,
    val notes: String,
    val risk: Int,
    val riskLevel: String,
    val classification: String,
    val confidence: Int,
    val summary: String,
    val reasons: List<String>,
    val actions: List<String>
)

/**
 * Response from the fraud network API after adding a report.
 */
@Serializable
data class FraudNetworkReportResponse(
    val ok: Boolean = false,
    val nodeId: String = "",
    val edgesCreated: Int = 0,
    val message: String = ""
)
