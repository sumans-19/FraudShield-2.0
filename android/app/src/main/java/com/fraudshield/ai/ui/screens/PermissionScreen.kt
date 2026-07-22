package com.fraudshield.ai.ui.screens

import android.Manifest
import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import com.fraudshield.ai.permissions.PermissionManager
import com.fraudshield.ai.ui.theme.*

/**
 * Permission screen that guides the user through granting required permissions.
 * Each permission is displayed as an animated card with status indicators.
 */
@Composable
fun PermissionScreen(
    onAllPermissionsGranted: () -> Unit
) {
    val context = LocalContext.current

    // Permission states
    var overlayGranted by remember { mutableStateOf(PermissionManager.hasOverlayPermission(context)) }
    var phoneStateGranted by remember { mutableStateOf(PermissionManager.hasPhoneStatePermission(context)) }
    var notificationGranted by remember { mutableStateOf(PermissionManager.hasNotificationPermission(context)) }

    // Refresh permission states when returning from settings
    val overlayLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        overlayGranted = PermissionManager.hasOverlayPermission(context)
    }

    val runtimePermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        phoneStateGranted = permissions[Manifest.permission.READ_PHONE_STATE] ?: false
        notificationGranted = permissions[Manifest.permission.POST_NOTIFICATIONS] ?: notificationGranted
    }

    // Check if all permissions are granted
    LaunchedEffect(overlayGranted, phoneStateGranted, notificationGranted) {
        if (overlayGranted && phoneStateGranted && notificationGranted) {
            onAllPermissionsGranted()
        }
    }

    // Pulse animation for pending items
    val infiniteTransition = rememberInfiniteTransition(label = "pulse")
    val pulseAlpha by infiniteTransition.animateFloat(
        initialValue = 0.4f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(1000),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulseAlpha"
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(DeepNavy, DarkNavy)
                )
            )
            .padding(24.dp)
            .verticalScroll(rememberScrollState()),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(modifier = Modifier.height(48.dp))

        // Shield icon with glow
        Box(
            modifier = Modifier.size(80.dp),
            contentAlignment = Alignment.Center
        ) {
            // Glow circle
            Box(
                modifier = Modifier
                    .size(80.dp)
                    .clip(CircleShape)
                    .background(
                        Brush.radialGradient(
                            colors = listOf(
                                ElectricBlue.copy(alpha = 0.3f),
                                Color.Transparent
                            )
                        )
                    )
            )
            Icon(
                imageVector = Icons.Filled.Shield,
                contentDescription = "Shield",
                tint = ElectricBlue,
                modifier = Modifier.size(48.dp)
            )
        }

        Spacer(modifier = Modifier.height(24.dp))

        Text(
            text = "Setup Required",
            style = MaterialTheme.typography.headlineMedium,
            color = TextPrimary,
            fontWeight = FontWeight.Bold
        )

        Spacer(modifier = Modifier.height(8.dp))

        Text(
            text = "FraudShield AI needs a few permissions to protect you during suspicious calls.",
            style = MaterialTheme.typography.bodyLarge,
            color = TextSecondary,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(horizontal = 16.dp)
        )

        Spacer(modifier = Modifier.height(32.dp))

        // Permission Cards
        PermissionCard(
            icon = Icons.Filled.Layers,
            title = "Display Overlay",
            description = "Show the protective bubble during calls so you can quickly assess suspicious callers.",
            isGranted = overlayGranted,
            pulseAlpha = pulseAlpha,
            onGrant = {
                overlayLauncher.launch(PermissionManager.getOverlayPermissionIntent(context))
            }
        )

        Spacer(modifier = Modifier.height(16.dp))

        PermissionCard(
            icon = Icons.Filled.Phone,
            title = "Phone State",
            description = "Detect when calls start and end to automatically show or hide the overlay.",
            isGranted = phoneStateGranted,
            pulseAlpha = pulseAlpha,
            onGrant = {
                runtimePermissionLauncher.launch(
                    arrayOf(Manifest.permission.READ_PHONE_STATE)
                )
            }
        )

        Spacer(modifier = Modifier.height(16.dp))

        PermissionCard(
            icon = Icons.Filled.Notifications,
            title = "Notifications",
            description = "Show a subtle notification when the protection service is actively monitoring.",
            isGranted = notificationGranted,
            pulseAlpha = pulseAlpha,
            onGrant = {
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
                    runtimePermissionLauncher.launch(
                        arrayOf(Manifest.permission.POST_NOTIFICATIONS)
                    )
                }
            }
        )

        Spacer(modifier = Modifier.height(32.dp))

        // Privacy notice
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(
                containerColor = SurfaceGlass
            ),
            shape = RoundedCornerShape(12.dp)
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.Top
            ) {
                Icon(
                    imageVector = Icons.Outlined.Lock,
                    contentDescription = null,
                    tint = CyberCyan,
                    modifier = Modifier.size(20.dp)
                )
                Spacer(modifier = Modifier.width(12.dp))
                Text(
                    text = "FraudShield AI never records your calls, accesses audio, or shares personal data. " +
                            "All analysis is based solely on your voluntary observations.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary
                )
            }
        }

        Spacer(modifier = Modifier.height(24.dp))

        // Continue button (only enabled when all permissions are granted)
        val allGranted = overlayGranted && phoneStateGranted && notificationGranted
        Button(
            onClick = onAllPermissionsGranted,
            enabled = allGranted,
            modifier = Modifier
                .fillMaxWidth()
                .height(56.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = ElectricBlue,
                contentColor = TextOnAccent,
                disabledContainerColor = NavyCard,
                disabledContentColor = TextMuted
            ),
            shape = RoundedCornerShape(16.dp)
        ) {
            if (allGranted) {
                Icon(Icons.Filled.CheckCircle, contentDescription = null)
                Spacer(modifier = Modifier.width(8.dp))
            }
            Text(
                text = if (allGranted) "Continue" else "Grant All Permissions Above",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold
            )
        }

        Spacer(modifier = Modifier.height(32.dp))
    }
}

@Composable
private fun PermissionCard(
    icon: ImageVector,
    title: String,
    description: String,
    isGranted: Boolean,
    pulseAlpha: Float,
    onGrant: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .then(
                if (!isGranted) {
                    Modifier.border(
                        width = 1.dp,
                        color = ElectricBlue.copy(alpha = pulseAlpha * 0.5f),
                        shape = RoundedCornerShape(16.dp)
                    )
                } else {
                    Modifier.border(
                        width = 1.dp,
                        color = StatusActive.copy(alpha = 0.3f),
                        shape = RoundedCornerShape(16.dp)
                    )
                }
            ),
        colors = CardDefaults.cardColors(
            containerColor = if (isGranted) {
                RiskLowBg.copy(alpha = 0.5f)
            } else {
                NavyCard
            }
        ),
        shape = RoundedCornerShape(16.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Icon container
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(
                        if (isGranted) StatusActive.copy(alpha = 0.15f)
                        else ElectricBlue.copy(alpha = 0.15f)
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = if (isGranted) Icons.Filled.Check else icon,
                    contentDescription = null,
                    tint = if (isGranted) StatusActive else ElectricBlue,
                    modifier = Modifier.size(24.dp)
                )
            }

            Spacer(modifier = Modifier.width(16.dp))

            // Text content
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    color = TextPrimary,
                    fontWeight = FontWeight.SemiBold
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = description,
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary
                )
            }

            // Grant button or checkmark
            if (!isGranted) {
                Spacer(modifier = Modifier.width(8.dp))
                FilledTonalButton(
                    onClick = onGrant,
                    colors = ButtonDefaults.filledTonalButtonColors(
                        containerColor = ElectricBlue.copy(alpha = 0.2f),
                        contentColor = ElectricBlue
                    ),
                    shape = RoundedCornerShape(12.dp),
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)
                ) {
                    Text("Grant", style = MaterialTheme.typography.labelMedium)
                }
            }
        }
    }
}
