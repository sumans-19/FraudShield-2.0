package com.fraudshield.ai.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

/**
 * FraudShield AI Theme
 * Dark-first cyber-security theme with Material 3 color schemes.
 */

private val DarkColorScheme = darkColorScheme(
    primary = ElectricBlue,
    onPrimary = TextOnAccent,
    primaryContainer = MidNavy,
    onPrimaryContainer = ElectricBlue,

    secondary = CyberCyan,
    onSecondary = TextOnAccent,
    secondaryContainer = NavyCard,
    onSecondaryContainer = CyberCyan,

    tertiary = NeonBlue,
    onTertiary = TextOnAccent,
    tertiaryContainer = NavyCard,
    onTertiaryContainer = NeonBlue,

    background = DeepNavy,
    onBackground = TextPrimary,

    surface = DarkNavy,
    onSurface = TextPrimary,
    surfaceVariant = NavySurface,
    onSurfaceVariant = TextSecondary,

    outline = BorderGlass,
    outlineVariant = DividerColor,

    error = RiskHigh,
    onError = TextPrimary,
    errorContainer = RiskHighBg,
    onErrorContainer = RiskHigh,

    inverseSurface = LightSurface,
    inverseOnSurface = LightTextPrimary,
    inversePrimary = NeonBlue,

    scrim = Scrim
)

private val LightColorScheme = lightColorScheme(
    primary = NeonBlue,
    onPrimary = LightSurface,
    primaryContainer = LightCyan,
    onPrimaryContainer = DeepNavy,

    secondary = CyberCyan,
    onSecondary = DeepNavy,
    secondaryContainer = LightCard,
    onSecondaryContainer = DeepNavy,

    tertiary = ElectricBlue,
    onTertiary = DeepNavy,

    background = LightBackground,
    onBackground = LightTextPrimary,

    surface = LightSurface,
    onSurface = LightTextPrimary,
    surfaceVariant = LightCard,
    onSurfaceVariant = LightTextSecondary,

    outline = TextMuted,
    error = RiskHigh,
    onError = LightSurface,
)

@Composable
fun FraudShieldTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme

    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val context = view.context
            if (context is Activity) {
                val window = context.window
                window.statusBarColor = DeepNavy.toArgb()
                window.navigationBarColor = DeepNavy.toArgb()
                WindowCompat.getInsetsController(window, view).apply {
                    isAppearanceLightStatusBars = !darkTheme
                    isAppearanceLightNavigationBars = !darkTheme
                }
            }
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = FraudShieldTypography,
        shapes = FraudShieldShapes,
        content = content
    )
}
