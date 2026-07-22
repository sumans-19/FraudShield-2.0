package com.fraudshield.ai.network

import com.fraudshield.ai.models.AssessmentRequest
import com.fraudshield.ai.models.AssessmentResponse
import com.fraudshield.ai.models.FraudNetworkReportRequest
import com.fraudshield.ai.models.FraudNetworkReportResponse
import com.fraudshield.ai.models.NextQuestionResponse
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

/**
 * Retrofit API interface for the FraudShield AI backend.
 */
interface ApiService {

    /**
      * Get the next dynamic follow-up question or final analysis.
      */
    @POST("/api/next-question")
    suspend fun getNextQuestion(@Body request: AssessmentRequest): Response<NextQuestionResponse>

    /**
     * Submit observations for scam risk analysis.
     */
    @POST("/api/analyze")
    suspend fun analyzeScam(@Body request: AssessmentRequest): Response<AssessmentResponse>

    /**
     * Add a completed scam analysis to the fraud network graph.
     */
    @POST("/api/fraud-network/add-report")
    suspend fun addToFraudNetwork(@Body request: FraudNetworkReportRequest): Response<FraudNetworkReportResponse>

    /**
     * Health check endpoint.
     */
    @GET("/health")
    suspend fun healthCheck(): Response<Map<String, String>>
}
