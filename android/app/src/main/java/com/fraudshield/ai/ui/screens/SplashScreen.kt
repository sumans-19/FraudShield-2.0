package com.fraudshield.ai.ui.screens

import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.fraudshield.ai.permissions.PermissionManager
import com.fraudshield.ai.service.CallMonitorService
import com.fraudshield.ai.ui.theme.*
import kotlinx.coroutines.delay

/**
 * Splash screen with animated shield icon, app title, and tagline.
 * Checks permissions and navigates to the appropriate next screen.
 */
@Composable
fun SplashScreen(
    onNavigateToHome: () -> Unit,
    onNavigateToPermissions: () -> Unit
) {
    val context = LocalContext.current

    // Entry animation
    var startAnimation by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        startAnimation = true
        delay(2500) // Show splash for 2.5 seconds

        if (PermissionManager.hasAllPermissions(context)) {
            // Start monitoring immediately — don't wait for HomeScreen to compose
            CallMonitorService.start(context)
            onNavigateToHome()
        } else {
            onNavigateToPermissions()
        }
    }

    // Shield pulse animation
    val infiniteTransition = rememberInfiniteTransition(label = "splashPulse")
    val glowAlpha by infiniteTransition.animateFloat(
        initialValue = 0.2f,
        targetValue = 0.6f,
        animationSpec = infiniteRepeatable(
            animation = tween(1500, easing = EaseInOut),
            repeatMode = RepeatMode.Reverse
        ),
        label = "splashGlow"
    )
    val shieldScale by infiniteTransition.animateFloat(
        initialValue = 0.95f,
        targetValue = 1.05f,
        animationSpec = infiniteRepeatable(
            animation = tween(2000, easing = EaseInOut),
            repeatMode = RepeatMode.Reverse
        ),
        label = "shieldScale"
    )

    // Fade-in animation
    val fadeIn by animateFloatAsState(
        targetValue = if (startAnimation) 1f else 0f,
        animationSpec = tween(1000),
        label = "fadeIn"
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        DeepNavy,
                        DarkNavy,
                        MidNavy
                    )
                )
            ),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.padding(48.dp)
        ) {
            // Shield icon with glow
            Box(
                modifier = Modifier.size(140.dp),
                contentAlignment = Alignment.Center
            ) {
                // Outer glow rings
                Box(
                    modifier = Modifier
                        .size(140.dp)
                        .scale(shieldScale)
                        .clip(CircleShape)
                        .background(
                            Brush.radialGradient(
                                colors = listOf(
                                    ElectricBlue.copy(alpha = glowAlpha * 0.3f),
                                    CyberCyan.copy(alpha = glowAlpha * 0.15f),
                                    Color.Transparent
                                )
                            )
                        )
                )

                Box(
                    modifier = Modifier
                        .size(100.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.radialGradient(
                                colors = listOf(
                                    ElectricBlue.copy(alpha = glowAlpha * 0.5f),
                                    Color.Transparent
                                )
                            )
                        )
                )

                // Shield icon
                Icon(
                    imageVector = Icons.Filled.Shield,
                    contentDescription = "FraudShield",
                    tint = ElectricBlue,
                    modifier = Modifier
                        .size(64.dp)
                        .scale(shieldScale)
                )
            }

            Spacer(modifier = Modifier.height(32.dp))

            // App name
            Text(
                text = "FraudShield AI",
                style = MaterialTheme.typography.headlineLarge,
                color = TextPrimary.copy(alpha = fadeIn),
                fontWeight = FontWeight.Bold,
                textAlign = TextAlign.Center
            )

            Spacer(modifier = Modifier.height(12.dp))

            // Tagline
            Text(
                text = "Real-Time Digital Arrest\nScam Risk Assessment",
                style = MaterialTheme.typography.bodyLarge,
                color = TextSecondary.copy(alpha = fadeIn * 0.8f),
                textAlign = TextAlign.Center,
                fontWeight = FontWeight.Normal
            )

            Spacer(modifier = Modifier.height(48.dp))

            // Loading dots
            LoadingDots(alpha = fadeIn)
        }

        // Privacy badge at bottom
        Text(
            text = "🔒 Privacy-First • No Audio Access • No Recording",
            style = MaterialTheme.typography.labelSmall,
            color = TextMuted.copy(alpha = fadeIn * 0.6f),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 48.dp),
            textAlign = TextAlign.Center
        )
    }
}

@Composable
private fun LoadingDots(alpha: Float) {
    val infiniteTransition = rememberInfiniteTransition(label = "dots")

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        repeat(3) { index ->
            val dotAlpha by infiniteTransition.animateFloat(
                initialValue = 0.3f,
                targetValue = 1f,
                animationSpec = infiniteRepeatable(
                    animation = tween(600, delayMillis = index * 200),
                    repeatMode = RepeatMode.Reverse
                ),
                label = "dot$index"
            )

            Box(
                modifier = Modifier
                    .size(8.dp)
                    .clip(CircleShape)
                    .background(ElectricBlue.copy(alpha = dotAlpha * alpha))
            )
        }
    }
}
