package com.fraudshield.ai.ui.components

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.fraudshield.ai.ui.theme.*

/**
 * Floating bubble composable shown as an overlay during phone calls.
 *
 * Collapsed state: Small circular shield icon with pulsing glow
 * Expanded state: Card showing "FraudShield AI" with "Assess Current Call" button
 *
 * Features:
 * - Draggable via touch gestures
 * - Tap to expand/collapse
 * - Smooth animations for all transitions
 * - Professional cyber-security appearance
 */
@Composable
fun FloatingBubbleContent(
    isExpanded: Boolean,
    onToggleExpand: () -> Unit,
    onAssessCall: () -> Unit,
    onDrag: (Float, Float) -> Unit
) {
    // Pulsing glow animation for collapsed state
    val infiniteTransition = rememberInfiniteTransition(label = "bubblePulse")
    val glowAlpha by infiniteTransition.animateFloat(
        initialValue = 0.3f,
        targetValue = 0.8f,
        animationSpec = infiniteRepeatable(
            animation = tween(1500, easing = EaseInOut),
            repeatMode = RepeatMode.Reverse
        ),
        label = "glowAlpha"
    )
    val glowScale by infiniteTransition.animateFloat(
        initialValue = 1f,
        targetValue = 1.15f,
        animationSpec = infiniteRepeatable(
            animation = tween(1500, easing = EaseInOut),
            repeatMode = RepeatMode.Reverse
        ),
        label = "glowScale"
    )

    Box(
        modifier = Modifier
            .pointerInput(Unit) {
                detectDragGestures { change, dragAmount ->
                    change.consume()
                    onDrag(dragAmount.x, dragAmount.y)
                }
            }
    ) {
        AnimatedContent(
            targetState = isExpanded,
            transitionSpec = {
                (scaleIn(initialScale = 0.8f) + fadeIn())
                    .togetherWith(scaleOut(targetScale = 0.8f) + fadeOut())
            },
            label = "bubbleTransition"
        ) { expanded ->
            if (expanded) {
                // ── Expanded Card ──────────────────────────────
                ExpandedBubbleCard(
                    onCollapse = onToggleExpand,
                    onAssessCall = onAssessCall
                )
            } else {
                // ── Collapsed Bubble ───────────────────────────
                CollapsedBubble(
                    glowAlpha = glowAlpha,
                    glowScale = glowScale,
                    onTap = onToggleExpand
                )
            }
        }
    }
}

@Composable
fun CollapsedBubble(
    glowAlpha: Float,
    glowScale: Float,
    onTap: () -> Unit
) {
    Box(
        modifier = Modifier
            .size(64.dp)
            .pointerInput(Unit) {
                detectTapGestures(onTap = { onTap() })
            },
        contentAlignment = Alignment.Center
    ) {
        // Outer glow ring
        Box(
            modifier = Modifier
                .size((56 * glowScale).dp)
                .clip(CircleShape)
                .background(
                    Brush.radialGradient(
                        colors = listOf(
                            ElectricBlue.copy(alpha = glowAlpha * 0.6f),
                            CyberCyan.copy(alpha = glowAlpha * 0.3f),
                            Color.Transparent
                        )
                    )
                )
        )

        // Main bubble
        Box(
            modifier = Modifier
                .size(52.dp)
                .shadow(8.dp, CircleShape)
                .clip(CircleShape)
                .background(
                    Brush.linearGradient(
                        colors = listOf(
                            MidNavy,
                            DarkNavy
                        )
                    )
                )
                .border(
                    width = 1.5.dp,
                    brush = Brush.linearGradient(
                        colors = listOf(
                            ElectricBlue.copy(alpha = 0.6f),
                            CyberCyan.copy(alpha = 0.4f)
                        )
                    ),
                    shape = CircleShape
                ),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Filled.Shield,
                contentDescription = "FraudShield",
                tint = ElectricBlue,
                modifier = Modifier.size(28.dp)
            )
        }
    }
}

@Composable
fun ExpandedBubbleCard(
    onCollapse: () -> Unit,
    onAssessCall: () -> Unit
) {
    Card(
        modifier = Modifier
            .width(220.dp)
            .shadow(16.dp, RoundedCornerShape(20.dp)),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(
            containerColor = DarkNavy
        )
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .border(
                    width = 1.dp,
                    brush = Brush.linearGradient(
                        colors = listOf(
                            ElectricBlue.copy(alpha = 0.4f),
                            CyberCyan.copy(alpha = 0.2f),
                            ElectricBlue.copy(alpha = 0.1f)
                        )
                    ),
                    shape = RoundedCornerShape(20.dp)
                )
                .padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Shield icon
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(ElectricBlue.copy(alpha = 0.15f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Filled.Security,
                    contentDescription = null,
                    tint = ElectricBlue,
                    modifier = Modifier.size(24.dp)
                )
            }

            Spacer(modifier = Modifier.height(8.dp))

            Text(
                text = "FraudShield AI",
                style = MaterialTheme.typography.titleSmall,
                color = TextPrimary,
                fontWeight = FontWeight.Bold
            )

            Spacer(modifier = Modifier.height(4.dp))

            Text(
                text = "Call in progress",
                style = MaterialTheme.typography.bodySmall,
                color = CyberCyan,
                fontSize = 11.sp
            )

            Spacer(modifier = Modifier.height(12.dp))

            // Assess button
            Button(
                onClick = onAssessCall,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(
                    containerColor = ElectricBlue,
                    contentColor = TextOnAccent
                ),
                shape = RoundedCornerShape(12.dp),
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp)
            ) {
                Text(
                    text = "Assess Current Call",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold
                )
            }

            Spacer(modifier = Modifier.height(8.dp))

            // Collapse button
            TextButton(
                onClick = onCollapse,
                contentPadding = PaddingValues(4.dp)
            ) {
                Text(
                    text = "Minimize",
                    style = MaterialTheme.typography.labelSmall,
                    color = TextMuted
                )
            }
        }
    }
}
