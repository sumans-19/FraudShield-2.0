package com.fraudshield.ai.ui.components

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.fraudshield.ai.ui.theme.*

/**
 * Animated circular risk meter gauge.
 *
 * Displays a risk percentage (0-100) as an animated arc
 * with color coding: green (low) → amber (medium) → red (high).
 */
@Composable
fun RiskMeter(
    riskScore: Int,
    riskLevel: String,
    classification: String,
    modifier: Modifier = Modifier,
    size: Dp = 200.dp,
    strokeWidth: Dp = 14.dp
) {
    // Animate the risk score arc
    val animatedProgress by animateFloatAsState(
        targetValue = riskScore / 100f,
        animationSpec = tween(
            durationMillis = 1500,
            easing = FastOutSlowInEasing
        ),
        label = "riskArc"
    )

    // Determine color based on risk score
    val riskColor = when {
        riskScore <= 40 -> RiskLow
        riskScore <= 70 -> RiskMedium
        else -> RiskHigh
    }

    val riskGradient = when {
        riskScore <= 40 -> listOf(RiskLow, CyberCyan)
        riskScore <= 70 -> listOf(RiskMedium, Color(0xFFFF6D00))
        else -> listOf(RiskHigh, RiskCritical)
    }

    // Pulsing glow for high risk
    val infiniteTransition = rememberInfiniteTransition(label = "riskPulse")
    val glowAlpha by infiniteTransition.animateFloat(
        initialValue = if (riskScore > 70) 0.2f else 0.1f,
        targetValue = if (riskScore > 70) 0.5f else 0.15f,
        animationSpec = infiniteRepeatable(
            animation = tween(1200, easing = EaseInOut),
            repeatMode = RepeatMode.Reverse
        ),
        label = "glowAlpha"
    )

    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier.size(size),
            contentAlignment = Alignment.Center
        ) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val canvasSize = this.size
                val strokePx = strokeWidth.toPx()
                val arcSize = Size(
                    canvasSize.width - strokePx,
                    canvasSize.height - strokePx
                )
                val topLeft = Offset(strokePx / 2, strokePx / 2)

                // Background track
                drawArc(
                    color = NavyCard,
                    startAngle = 135f,
                    sweepAngle = 270f,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = strokePx, cap = StrokeCap.Round)
                )

                // Glow layer
                drawArc(
                    brush = Brush.sweepGradient(
                        colors = riskGradient.map { it.copy(alpha = glowAlpha) } + Color.Transparent
                    ),
                    startAngle = 135f,
                    sweepAngle = 270f * animatedProgress,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = strokePx + 8.dp.toPx(), cap = StrokeCap.Round)
                )

                // Main progress arc
                drawArc(
                    brush = Brush.sweepGradient(
                        colors = riskGradient + riskGradient.first()
                    ),
                    startAngle = 135f,
                    sweepAngle = 270f * animatedProgress,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = strokePx, cap = StrokeCap.Round)
                )
            }

            // Center content
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                // Animated score number
                val animatedScore by animateIntAsState(
                    targetValue = riskScore,
                    animationSpec = tween(1500, easing = FastOutSlowInEasing),
                    label = "scoreNumber"
                )

                Text(
                    text = "${animatedScore}%",
                    style = MaterialTheme.typography.displayMedium,
                    color = riskColor,
                    fontWeight = FontWeight.Bold
                )

                Text(
                    text = riskLevel,
                    style = MaterialTheme.typography.titleSmall,
                    color = riskColor,
                    fontWeight = FontWeight.Bold
                )
            }
        }

        Spacer(modifier = Modifier.height(8.dp))

        // Classification label
        Text(
            text = classification,
            style = MaterialTheme.typography.titleMedium,
            color = TextPrimary,
            fontWeight = FontWeight.SemiBold
        )
    }
}
