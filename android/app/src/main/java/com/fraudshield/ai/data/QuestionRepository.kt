package com.fraudshield.ai.data

import com.fraudshield.ai.models.Question
import com.fraudshield.ai.models.QuestionType
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Repository that builds and manages the dynamic question tree.
 *
 * The questionnaire is organized as a tree:
 * 1. Root: "Who is the caller claiming to be?" (single select)
 * 2. Branch: Context-specific follow-up based on caller type
 * 3. Common: "Did they..." (multi-select threat indicators)
 * 4. Final: Free-text notes
 */
@Singleton
class QuestionRepository @Inject constructor() {

    private val questionsMap: Map<String, Question> by lazy { buildQuestionTree() }

    /**
     * Get the first question to start the assessment.
     */
    fun getFirstQuestion(): Question = questionsMap["root"]!!

    /**
     * Resolve the next question based on the current question and selected answer.
     */
    fun getNextQuestion(currentQuestionId: String, selectedAnswer: String): Question? {
        val current = questionsMap[currentQuestionId] ?: return null

        // Check specific answer mapping first
        val nextId = current.nextQuestionMap?.get(selectedAnswer)
            ?: current.defaultNextQuestionId

        return nextId?.let { questionsMap[it] }
    }

    /**
     * Get a question by its ID.
     */
    fun getQuestionById(id: String): Question? = questionsMap[id]

    /**
     * Calculate progress as a rough percentage based on question depth.
     */
    fun calculateProgress(answeredCount: Int): Float {
        // Typical flow is 3-4 questions deep
        return (answeredCount.toFloat() / 4f).coerceIn(0f, 1f)
    }

    // ── Question Tree Builder ────────────────────────────────────

    private fun buildQuestionTree(): Map<String, Question> {
        val questions = mutableMapOf<String, Question>()

        // ── Q1: Root — Caller Identity ───────────────────────
        questions["root"] = Question(
            id = "root",
            text = "Who is the caller claiming to be?",
            type = QuestionType.SINGLE_SELECT,
            options = listOf(
                "Police",
                "CBI",
                "Cyber Crime",
                "RBI",
                "Bank",
                "Courier / Delivery",
                "Telecom Provider",
                "Income Tax",
                "Court / Legal",
                "Unknown / Other"
            ),
            nextQuestionMap = mapOf(
                "Police" to "police_follow",
                "CBI" to "police_follow",
                "Cyber Crime" to "police_follow",
                "RBI" to "bank_follow",
                "Bank" to "bank_follow",
                "Courier / Delivery" to "courier_follow",
                "Telecom Provider" to "common_threats",
                "Income Tax" to "tax_follow",
                "Court / Legal" to "police_follow",
                "Unknown / Other" to "common_threats"
            )
        )

        // ── Q2a: Police / CBI / Cyber Crime / Court Branch ──
        questions["police_follow"] = Question(
            id = "police_follow",
            text = "What did they specifically mention?",
            type = QuestionType.MULTI_SELECT,
            isMultiSelect = true,
            options = listOf(
                "Digital Arrest",
                "FIR filed against you",
                "Cyber Crime complaint",
                "Money Laundering",
                "Video Verification / Video Call",
                "Arrest Warrant",
                "Case Number / File Number",
                "Aadhaar linked to crime",
                "Transfer to senior officer",
                "None of these"
            ),
            defaultNextQuestionId = "common_threats"
        )

        // ── Q2b: Bank / RBI Branch ──────────────────────────
        questions["bank_follow"] = Question(
            id = "bank_follow",
            text = "What did they ask about or mention?",
            type = QuestionType.MULTI_SELECT,
            isMultiSelect = true,
            options = listOf(
                "OTP / Verification Code",
                "PIN / Password",
                "Debit Card Number",
                "Credit Card Number",
                "UPI ID / UPI PIN",
                "KYC Update Required",
                "Account will be frozen",
                "Suspicious transaction detected",
                "Refund processing",
                "None of these"
            ),
            defaultNextQuestionId = "common_threats"
        )

        // ── Q2c: Courier / Delivery Branch ──────────────────
        questions["courier_follow"] = Question(
            id = "courier_follow",
            text = "What did they claim about the parcel?",
            type = QuestionType.MULTI_SELECT,
            isMultiSelect = true,
            options = listOf(
                "Illegal items in parcel",
                "Package seized by customs",
                "Drugs / contraband found",
                "International shipment flagged",
                "Parcel sent in your name",
                "Fine / penalty required",
                "Police case filed",
                "None of these"
            ),
            defaultNextQuestionId = "common_threats"
        )

        // ── Q2d: Income Tax Branch ──────────────────────────
        questions["tax_follow"] = Question(
            id = "tax_follow",
            text = "What did they mention?",
            type = QuestionType.MULTI_SELECT,
            isMultiSelect = true,
            options = listOf(
                "Tax evasion notice",
                "Penalty / fine to pay immediately",
                "PAN card misused",
                "Aadhaar linked to tax fraud",
                "Refund pending — share bank details",
                "None of these"
            ),
            defaultNextQuestionId = "common_threats"
        )

        // ── Q3: Common Threat Indicators ────────────────────
        questions["common_threats"] = Question(
            id = "common_threats",
            text = "Did they do any of the following?",
            type = QuestionType.MULTI_SELECT,
            isMultiSelect = true,
            options = listOf(
                "Asked for Money Transfer",
                "Asked for OTP",
                "Asked for Aadhaar Number",
                "Asked for PAN Number",
                "Asked to Install an App",
                "Asked for Screen Sharing",
                "Threatened Arrest",
                "Threatened Legal Action",
                "Demanded Immediate Payment",
                "Asked You Not to Disconnect",
                "Asked You Not to Tell Family",
                "Used Pressure / Fear Tactics",
                "Created Extreme Urgency",
                "Claimed to be on a Recorded Line"
            ),
            defaultNextQuestionId = "notes"
        )

        // ── Q4: Free-text Notes ─────────────────────────────
        questions["notes"] = Question(
            id = "notes",
            text = "Any additional details about the call?",
            type = QuestionType.TEXT_INPUT,
            hint = "e.g., \"They said my Aadhaar is linked with money laundering and I must transfer ₹50,000 immediately.\""
        )

        return questions
    }
}
