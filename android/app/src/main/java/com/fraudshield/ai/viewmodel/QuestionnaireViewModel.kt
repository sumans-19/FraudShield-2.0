package com.fraudshield.ai.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.fraudshield.ai.data.QuestionRepository
import com.fraudshield.ai.models.*
import com.fraudshield.ai.network.ApiRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

/**
 * ViewModel for the dynamic questionnaire flow.
 *
 * Manages:
 * - Current question state and navigation
 * - Answer collection across all question branches
 * - API submission and result handling
 * - Progress tracking
 */
@HiltViewModel
class QuestionnaireViewModel @Inject constructor(
    private val questionRepository: QuestionRepository,
    private val apiRepository: ApiRepository
) : ViewModel() {

    private val _state = MutableStateFlow(QuestionnaireState())
    val state: StateFlow<QuestionnaireState> = _state.asStateFlow()

    // Temp storage for multi-select answers
    private val _selectedOptions = MutableStateFlow<Set<String>>(emptySet())
    val selectedOptions: StateFlow<Set<String>> = _selectedOptions.asStateFlow()

    init {
        startAssessment()
    }

    /**
     * Start or restart the assessment from the first question.
     */
    fun startAssessment() {
        val firstQuestion = questionRepository.getFirstQuestion()
        _state.value = QuestionnaireState(
            currentQuestion = firstQuestion,
            progress = 0f
        )
        _selectedOptions.value = emptySet()
    }

    /**
     * Toggle a multi-select option.
     */
    fun toggleOption(option: String) {
        _selectedOptions.update { current ->
            if (current.contains(option)) current - option else current + option
        }
    }

    /**
     * Submit the answer(s) for the current question and advance.
     */
    fun answerQuestion(answers: List<String>) {
        val current = _state.value.currentQuestion ?: return

        // Record the answer
        val answeredQuestion = AnsweredQuestion(
            questionId = current.id,
            questionText = current.text,
            answers = answers
        )

        val updatedAnswered = _state.value.answeredQuestions + answeredQuestion
        val updatedCollected = _state.value.collectedAnswers + answers

        // Determine caller type from root question
        val callerType = if (current.id == "root") {
            answers.firstOrNull() ?: _state.value.callerType
        } else {
            _state.value.callerType
        }

        // Show loading spinner while fetching next step
        _state.update {
            it.copy(
                isSubmitting = true,
                callerType = callerType,
                collectedAnswers = updatedCollected,
                answeredQuestions = updatedAnswered
            )
        }

        // Reset multi-select for next question
        _selectedOptions.value = emptySet()

        viewModelScope.launch {
            val request = AssessmentRequest(
                callerType = callerType,
                answers = updatedCollected,
                notes = _state.value.notes
            )

            val result = apiRepository.getNextQuestion(request)
            result.fold(
                onSuccess = { response ->
                    if (response.isComplete) {
                        _state.update {
                            it.copy(
                                isSubmitting = false,
                                currentQuestion = null,
                                result = response.result,
                                progress = 1f
                            )
                        }
                    } else {
                        val nextQ = response.question?.toQuestion()
                        _state.update {
                            it.copy(
                                isSubmitting = false,
                                currentQuestion = nextQ,
                                progress = questionRepository.calculateProgress(updatedAnswered.size)
                            )
                        }
                    }
                },
                onFailure = { throwable ->
                    // Network / API failed — fall back to legacy local static questionnaire offline
                    val nextQuestion = questionRepository.getNextQuestion(
                        currentQuestionId = current.id,
                        selectedAnswer = answers.firstOrNull() ?: ""
                    )
                    _state.update {
                        it.copy(
                            isSubmitting = false,
                            currentQuestion = nextQuestion,
                            progress = questionRepository.calculateProgress(updatedAnswered.size)
                        )
                    }
                }
            )
        }
    }

    /**
     * Set the notes field value.
     */
    fun updateNotes(notes: String) {
        _state.update { it.copy(notes = notes) }
    }

    /**
     * Submit the assessment to the backend for analysis.
     */
    fun submitAssessment() {
        val currentState = _state.value

        val request = AssessmentRequest(
            callerType = currentState.callerType,
            answers = currentState.collectedAnswers,
            notes = currentState.notes
        )

        _state.update { it.copy(isSubmitting = true, error = null) }

        viewModelScope.launch {
            try {
                val result = apiRepository.analyzeScam(request)
                result.fold(
                    onSuccess = { response ->
                        _state.update {
                            it.copy(
                                isSubmitting = false,
                                result = response
                            )
                        }
                    },
                    onFailure = { throwable ->
                        _state.update {
                            it.copy(
                                isSubmitting = false,
                                error = throwable.message ?: "Analysis failed. Please try again."
                            )
                        }
                    }
                )
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        isSubmitting = false,
                        error = e.message ?: "An unexpected error occurred."
                    )
                }
            }
        }
    }

    /**
     * Retry submission after an error.
     */
    fun retrySubmission() {
        _state.update { it.copy(error = null) }
        submitAssessment()
    }

    /**
     * Clear the error state.
     */
    fun clearError() {
        _state.update { it.copy(error = null) }
    }

    /**
     * Check if the questionnaire is complete (all questions answered).
     */
    fun isQuestionnaireComplete(): Boolean {
        return _state.value.currentQuestion == null
    }

    /**
     * Add the current analysis result to the FraudShield fraud network.
     * Builds a combined request from questionnaire state + analysis result.
     */
    fun addToFraudNetwork() {
        val currentState = _state.value
        val result = currentState.result ?: return

        // Prevent duplicate submissions
        if (currentState.fraudNetworkStatus == FraudNetworkStatus.LOADING ||
            currentState.fraudNetworkStatus == FraudNetworkStatus.SUCCESS
        ) return

        val request = FraudNetworkReportRequest(
            callerType = currentState.callerType,
            answers = currentState.collectedAnswers,
            notes = currentState.notes,
            risk = result.risk,
            riskLevel = result.riskLevel,
            classification = result.classification,
            confidence = result.confidence,
            summary = result.summary,
            reasons = result.reasons,
            actions = result.actions
        )

        _state.update {
            it.copy(
                fraudNetworkStatus = FraudNetworkStatus.LOADING,
                fraudNetworkError = null
            )
        }

        viewModelScope.launch {
            val apiResult = apiRepository.addToFraudNetwork(request)
            apiResult.fold(
                onSuccess = { response ->
                    _state.update {
                        it.copy(
                            fraudNetworkStatus = if (response.ok) {
                                FraudNetworkStatus.SUCCESS
                            } else {
                                FraudNetworkStatus.ERROR
                            },
                            fraudNetworkError = if (!response.ok) response.message else null
                        )
                    }
                },
                onFailure = { throwable ->
                    _state.update {
                        it.copy(
                            fraudNetworkStatus = FraudNetworkStatus.ERROR,
                            fraudNetworkError = throwable.message
                                ?: "Failed to add to fraud network."
                        )
                    }
                }
            )
        }
    }

    /**
     * Reset fraud network status to allow retrying.
     */
    fun retryAddToFraudNetwork() {
        _state.update {
            it.copy(
                fraudNetworkStatus = FraudNetworkStatus.IDLE,
                fraudNetworkError = null
            )
        }
        addToFraudNetwork()
    }
}
