package com.fraudshield.ai.network

import com.fraudshield.ai.models.AssessmentRequest
import com.fraudshield.ai.models.AssessmentResponse
import com.fraudshield.ai.models.FraudNetworkReportRequest
import com.fraudshield.ai.models.FraudNetworkReportResponse
import com.fraudshield.ai.models.NextQuestionResponse
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Repository that wraps the ApiService and provides
 * clean Result-based responses to the ViewModel layer.
 */
@Singleton
class ApiRepository @Inject constructor(
    private val apiService: ApiService
) {

    /**
     * Get the next dynamic follow-up question or final analysis.
     */
    suspend fun getNextQuestion(request: AssessmentRequest): Result<NextQuestionResponse> {
        return withContext(Dispatchers.IO) {
            try {
                val response = apiService.getNextQuestion(request)
                if (response.isSuccessful) {
                    val body = response.body()
                    if (body != null) {
                        Result.success(body)
                    } else {
                        Result.failure(Exception("Empty response from server"))
                    }
                } else {
                    val errorMsg = when (response.code()) {
                        422 -> "Unable to process the current questionnaire state."
                        429 -> "Rate limit reached. Please wait a moment."
                        500 -> "Server error while fetching next question."
                        else -> "Failed to get next question (Error ${response.code()})"
                    }
                    Result.failure(Exception(errorMsg))
                }
            } catch (e: java.net.UnknownHostException) {
                Result.failure(Exception("Unable to reach the server. Check your connection."))
            } catch (e: java.io.IOException) {
                Result.failure(Exception("Network error while communicating with backend."))
            } catch (e: Exception) {
                Result.failure(Exception("Unexpected error: ${e.localizedMessage}"))
            }
        }
    }

    /**
     * Submit scam assessment observations for AI analysis.
     * Returns a Result wrapping either the AssessmentResponse or an error.
     */
    suspend fun analyzeScam(request: AssessmentRequest): Result<AssessmentResponse> {
        return withContext(Dispatchers.IO) {
            try {
                val response = apiService.analyzeScam(request)

                if (response.isSuccessful) {
                    val body = response.body()
                    if (body != null) {
                        Result.success(body)
                    } else {
                        Result.failure(Exception("Empty response from server"))
                    }
                } else {
                    val errorMsg = when (response.code()) {
                        400 -> "Invalid assessment data. Please try again."
                        422 -> "Unable to process your observations. Please provide more details."
                        429 -> "Too many requests. Please wait a moment and try again."
                        500 -> "Server error. The AI service may be temporarily unavailable."
                        503 -> "Service unavailable. Please try again later."
                        else -> "Analysis failed (Error ${response.code()})"
                    }
                    Result.failure(Exception(errorMsg))
                }
            } catch (e: java.net.UnknownHostException) {
                Result.failure(Exception("Unable to reach the server. Check your internet connection."))
            } catch (e: java.net.SocketTimeoutException) {
                Result.failure(Exception("Request timed out. The analysis is taking longer than expected."))
            } catch (e: java.io.IOException) {
                Result.failure(Exception("Network error. Please check your connection and try again."))
            } catch (e: Exception) {
                Result.failure(Exception("An unexpected error occurred: ${e.localizedMessage}"))
            }
        }
    }

    /**
     * Add a completed scam analysis report to the fraud network graph.
     */
    suspend fun addToFraudNetwork(request: FraudNetworkReportRequest): Result<FraudNetworkReportResponse> {
        return withContext(Dispatchers.IO) {
            try {
                val response = apiService.addToFraudNetwork(request)

                if (response.isSuccessful) {
                    val body = response.body()
                    if (body != null) {
                        Result.success(body)
                    } else {
                        Result.failure(Exception("Empty response from fraud network service"))
                    }
                } else {
                    val errorMsg = when (response.code()) {
                        502 -> "Fraud network service returned an error."
                        503 -> "Fraud network service is not reachable."
                        504 -> "Fraud network service timed out."
                        else -> "Failed to add to fraud network (Error ${response.code()})"
                    }
                    Result.failure(Exception(errorMsg))
                }
            } catch (e: java.net.UnknownHostException) {
                Result.failure(Exception("Unable to reach the server. Check your connection."))
            } catch (e: java.net.SocketTimeoutException) {
                Result.failure(Exception("Request timed out while contacting fraud network."))
            } catch (e: java.io.IOException) {
                Result.failure(Exception("Network error while adding to fraud network."))
            } catch (e: Exception) {
                Result.failure(Exception("Unexpected error: ${e.localizedMessage}"))
            }
        }
    }

    /**
     * Check if the backend is reachable.
     */
    suspend fun isBackendAvailable(): Boolean {
        return withContext(Dispatchers.IO) {
            try {
                val response = apiService.healthCheck()
                response.isSuccessful
            } catch (e: Exception) {
                false
            }
        }
    }
}
