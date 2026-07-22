package com.fraudshield.ai

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.fraudshield.ai.navigation.FraudShieldNavGraph
import com.fraudshield.ai.ui.theme.FraudShieldTheme
import dagger.hilt.android.AndroidEntryPoint

/**
 * Main entry-point Activity for FraudShield AI.
 * Hosts the Compose navigation graph and applies the app theme.
 */
@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        // Install the Android 12+ splash screen API
        installSplashScreen()
        super.onCreate(savedInstanceState)

        enableEdgeToEdge()

        setContent {
            FraudShieldTheme {
                Surface(
                    modifier = Modifier.fillMaxSize()
                ) {
                    FraudShieldNavGraph()
                }
            }
        }
    }
}
