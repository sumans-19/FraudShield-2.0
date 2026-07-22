package com.fraudshield.ai.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.fraudshield.ai.models.AssessmentResponse
import com.fraudshield.ai.models.FraudNetworkStatus
import com.fraudshield.ai.ui.components.AccentGlassCard
import com.fraudshield.ai.ui.components.GlassCard
import com.fraudshield.ai.ui.components.RiskMeter
import com.fraudshield.ai.ui.theme.*
import com.fraudshield.ai.viewmodel.QuestionnaireViewModel

/**
 * Result screen displaying the risk assessment with:
 * - Large animated risk meter gauge
 * - Scam classification and confidence
 * - Explainable reasoning
 * - Recommended actions
 * - Emergency action buttons
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ResultScreen(
    onNavigateBack: () -> Unit,
    viewModel: QuestionnaireViewModel = hiltViewModel()
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val result = state.result

    if (result == null) {
        // Fallback — shouldn't normally happen
        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.Center
        ) {
            Text("No results available", color = TextMuted)
        }
        return
    }

    val context = LocalContext.current

    // Entry animation
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { visible = true }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(DeepNavy, DarkNavy)
                )
            )
    ) {
        // Top bar
        TopAppBar(
            title = {
                Text(
                    "Risk Assessment",
                    style = MaterialTheme.typography.titleMedium,
                    color = TextPrimary
                )
            },
            navigationIcon = {
                IconButton(onClick = onNavigateBack) {
                    Icon(
                        Icons.AutoMirrored.Filled.ArrowBack,
                        contentDescription = "Back",
                        tint = TextPrimary
                    )
                }
            },
            colors = TopAppBarDefaults.topAppBarColors(
                containerColor = Color.Transparent
            )
        )

        AnimatedVisibility(
            visible = visible,
            enter = fadeIn(tween(600)) + slideInVertically(
                initialOffsetY = { it / 4 },
                animationSpec = tween(600)
            )
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Spacer(modifier = Modifier.height(8.dp))

                // Risk Meter
                RiskMeter(
                    riskScore = result.risk,
                    riskLevel = result.riskLevel.uppercase(),
                    classification = result.classification
                )

                Spacer(modifier = Modifier.height(20.dp))

                // Confidence bar
                ConfidenceIndicator(confidence = result.confidence)

                Spacer(modifier = Modifier.height(20.dp))

                // Summary card
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.Top) {
                        Icon(
                            imageVector = Icons.Outlined.Info,
                            contentDescription = null,
                            tint = ElectricBlue,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(modifier = Modifier.width(12.dp))
                        Column {
                            Text(
                                text = "Summary",
                                style = MaterialTheme.typography.titleSmall,
                                color = ElectricBlue,
                                fontWeight = FontWeight.SemiBold
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = result.summary,
                                style = MaterialTheme.typography.bodyMedium,
                                color = TextSecondary
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Reasons section
                if (result.reasons.isNotEmpty()) {
                    val riskColor = when {
                        result.risk <= 40 -> RiskLow
                        result.risk <= 70 -> RiskMedium
                        else -> RiskHigh
                    }

                    AccentGlassCard(
                        modifier = Modifier.fillMaxWidth(),
                        accentColor = riskColor
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Filled.Warning,
                                contentDescription = null,
                                tint = riskColor,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Risk Indicators",
                                style = MaterialTheme.typography.titleSmall,
                                color = riskColor,
                                fontWeight = FontWeight.SemiBold
                            )
                        }

                        Spacer(modifier = Modifier.height(12.dp))

                        result.reasons.forEachIndexed { index, reason ->
                            Row(
                                modifier = Modifier.padding(vertical = 4.dp),
                                verticalAlignment = Alignment.Top
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(22.dp)
                                        .clip(CircleShape)
                                        .background(riskColor.copy(alpha = 0.15f)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = "${index + 1}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = riskColor,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                                Spacer(modifier = Modifier.width(10.dp))
                                Text(
                                    text = reason,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = TextPrimary
                                )
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Actions section
                if (result.actions.isNotEmpty()) {
                    AccentGlassCard(
                        modifier = Modifier.fillMaxWidth(),
                        accentColor = CyberCyan
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Filled.CheckCircle,
                                contentDescription = null,
                                tint = CyberCyan,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Recommended Actions",
                                style = MaterialTheme.typography.titleSmall,
                                color = CyberCyan,
                                fontWeight = FontWeight.SemiBold
                            )
                        }

                        Spacer(modifier = Modifier.height(12.dp))

                        result.actions.forEach { action ->
                            Row(
                                modifier = Modifier.padding(vertical = 4.dp),
                                verticalAlignment = Alignment.Top
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.ChevronRight,
                                    contentDescription = null,
                                    tint = CyberCyan,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = action,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = TextPrimary
                                )
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(24.dp))

                // Emergency action buttons
                Text(
                    text = "Quick Actions",
                    style = MaterialTheme.typography.titleSmall,
                    color = TextSecondary,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 12.dp)
                )

                // Row 1: Disconnect + Call 1930
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    EmergencyButton(
                        icon = Icons.Filled.CallEnd,
                        label = "Disconnect",
                        color = RiskHigh,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            // Guide user to disconnect — direct hang-up requires more permissions
                        }
                    )
                    EmergencyButton(
                        icon = Icons.Filled.Phone,
                        label = "Call 1930",
                        color = ElectricBlue,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            val dialIntent = Intent(Intent.ACTION_DIAL).apply {
                                data = Uri.parse("tel:1930")
                            }
                            context.startActivity(dialIntent)
                        }
                    )
                }

                Spacer(modifier = Modifier.height(12.dp))

                // Row 2: Notify Family + Share
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    EmergencyButton(
                        icon = Icons.Filled.People,
                        label = "Notify Family",
                        color = CyberCyan,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            val shareText = buildShareText(result)
                            val smsIntent = Intent(Intent.ACTION_VIEW).apply {
                                data = Uri.parse("sms:")
                                putExtra("sms_body", shareText)
                            }
                            context.startActivity(smsIntent)
                        }
                    )
                    EmergencyButton(
                        icon = Icons.Filled.Share,
                        label = "Share",
                        color = SoftBlue,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            val shareText = buildShareText(result)
                            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_TEXT, shareText)
                                putExtra(Intent.EXTRA_SUBJECT, "FraudShield AI - Scam Alert")
                            }
                            context.startActivity(Intent.createChooser(shareIntent, "Share via"))
                        }
                    )
                }

                Spacer(modifier = Modifier.height(12.dp))

                // Row 3: Add to Fraud Network (full width)
                val fraudNetworkStatus = state.fraudNetworkStatus
                val fraudNetworkError = state.fraudNetworkError

                when (fraudNetworkStatus) {
                    FraudNetworkStatus.SUCCESS -> {
                        Button(
                            onClick = { },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(52.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = RiskLow.copy(alpha = 0.15f),
                                contentColor = RiskLow
                            ),
                            shape = RoundedCornerShape(14.dp),
                            enabled = false
                        ) {
                            Icon(
                                Icons.Filled.CheckCircle,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Added to Fraud Network ✓",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                    FraudNetworkStatus.LOADING -> {
                        Button(
                            onClick = { },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(52.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = NeonBlue.copy(alpha = 0.15f),
                                contentColor = NeonBlue
                            ),
                            shape = RoundedCornerShape(14.dp),
                            enabled = false
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                color = NeonBlue,
                                strokeWidth = 2.dp
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Adding to Fraud Network…",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                    FraudNetworkStatus.ERROR -> {
                        Column(modifier = Modifier.fillMaxWidth()) {
                            Button(
                                onClick = { viewModel.retryAddToFraudNetwork() },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(52.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = RiskHigh.copy(alpha = 0.15f),
                                    contentColor = RiskHigh
                                ),
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Icon(
                                    Icons.Filled.Refresh,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = "Retry — Add to Fraud Network",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                            if (fraudNetworkError != null) {
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = fraudNetworkError,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = RiskHigh.copy(alpha = 0.8f),
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }
                    FraudNetworkStatus.IDLE -> {
                        Button(
                            onClick = { viewModel.addToFraudNetwork() },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(52.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = NeonBlue.copy(alpha = 0.15f),
                                contentColor = NeonBlue
                            ),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Icon(
                                Icons.Outlined.Shield,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Add to Fraud Network",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(32.dp))
            }
        }
    }
}

@Composable
private fun ConfidenceIndicator(confidence: Int) {
    GlassCard(
        modifier = Modifier.fillMaxWidth(),
        cornerRadius = 16.dp
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "AI Confidence",
                style = MaterialTheme.typography.titleSmall,
                color = TextSecondary
            )
            Text(
                text = "${confidence}%",
                style = MaterialTheme.typography.titleMedium,
                color = ElectricBlue,
                fontWeight = FontWeight.Bold
            )
        }

        Spacer(modifier = Modifier.height(8.dp))

        LinearProgressIndicator(
            progress = { confidence / 100f },
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(RoundedCornerShape(3.dp)),
            color = ElectricBlue,
            trackColor = NavyCard,
        )
    }
}

@Composable
private fun EmergencyButton(
    icon: ImageVector,
    label: String,
    color: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Button(
        onClick = onClick,
        modifier = modifier.height(52.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = color.copy(alpha = 0.15f),
            contentColor = color
        ),
        shape = RoundedCornerShape(14.dp),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
    ) {
        Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold
        )
    }
}

private fun buildShareText(result: AssessmentResponse): String {
    return buildString {
        appendLine("⚠️ FraudShield AI Alert")
        appendLine("Risk Score: ${result.risk}% (${result.riskLevel})")
        appendLine("Classification: ${result.classification}")
        appendLine()
        appendLine("Summary: ${result.summary}")
        appendLine()
        appendLine("Recommended Actions:")
        result.actions.forEach { appendLine("• $it") }
        appendLine()
        appendLine("— Assessed by FraudShield AI")
    }
}
