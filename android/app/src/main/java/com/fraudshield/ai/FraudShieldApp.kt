package com.fraudshield.ai

import android.app.Application
import dagger.hilt.android.HiltAndroidApp

/**
 * FraudShield AI Application class.
 * Annotated with @HiltAndroidApp to trigger Hilt's code generation
 * and serve as the application-level dependency container.
 */
@HiltAndroidApp
class FraudShieldApp : Application() {

    override fun onCreate() {
        super.onCreate()
        // Application-level initialization can go here
        // No audio recording or call interception is ever initialized
    }
}
