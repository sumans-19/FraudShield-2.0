package com.fraudshield.ai.navigation

import androidx.compose.animation.*
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.fraudshield.ai.ui.screens.*
import com.fraudshield.ai.viewmodel.QuestionnaireViewModel

/**
 * Navigation graph for FraudShield AI.
 *
 * Routes:
 * - splash → Animated splash screen
 * - permissions → Permission setup screen
 * - home → Main dashboard
 * - questionnaire → Dynamic scam assessment questionnaire
 * - result → Risk assessment results
 */
object Routes {
    const val SPLASH = "splash"
    const val PERMISSIONS = "permissions"
    const val HOME = "home"
    const val QUESTIONNAIRE = "questionnaire"
    const val RESULT = "result"
}

@Composable
fun FraudShieldNavGraph() {
    val navController = rememberNavController()

    NavHost(
        navController = navController,
        startDestination = Routes.SPLASH,
        enterTransition = {
            slideInHorizontally(
                initialOffsetX = { it },
                animationSpec = tween(400)
            ) + fadeIn(tween(400))
        },
        exitTransition = {
            slideOutHorizontally(
                targetOffsetX = { -it / 3 },
                animationSpec = tween(400)
            ) + fadeOut(tween(200))
        },
        popEnterTransition = {
            slideInHorizontally(
                initialOffsetX = { -it / 3 },
                animationSpec = tween(400)
            ) + fadeIn(tween(400))
        },
        popExitTransition = {
            slideOutHorizontally(
                targetOffsetX = { it },
                animationSpec = tween(400)
            ) + fadeOut(tween(200))
        }
    ) {
        composable(Routes.SPLASH) {
            SplashScreen(
                onNavigateToHome = {
                    navController.navigate(Routes.HOME) {
                        popUpTo(Routes.SPLASH) { inclusive = true }
                    }
                },
                onNavigateToPermissions = {
                    navController.navigate(Routes.PERMISSIONS) {
                        popUpTo(Routes.SPLASH) { inclusive = true }
                    }
                }
            )
        }

        composable(Routes.PERMISSIONS) {
            PermissionScreen(
                onAllPermissionsGranted = {
                    navController.navigate(Routes.HOME) {
                        popUpTo(Routes.PERMISSIONS) { inclusive = true }
                    }
                }
            )
        }

        composable(Routes.HOME) {
            HomeScreen(
                onStartAssessment = {
                    navController.navigate(Routes.QUESTIONNAIRE)
                }
            )
        }

        composable(Routes.QUESTIONNAIRE) { backStackEntry ->
            // Scope the ViewModel to this back stack entry so ResultScreen
            // can retrieve the same instance and read state.result.
            val questionnaireViewModel: QuestionnaireViewModel = hiltViewModel(backStackEntry)
            QuestionnaireScreen(
                onNavigateToResult = {
                    navController.navigate(Routes.RESULT) {
                        // Don't pop questionnaire — ResultScreen needs its ViewModel
                    }
                },
                viewModel = questionnaireViewModel
            )
        }

        composable(Routes.RESULT) {
            // Retrieve the questionnaire back-stack entry so we can get the
            // same scoped ViewModel instance that holds state.result.
            val questionnaireEntry = remember(it) {
                navController.getBackStackEntry(Routes.QUESTIONNAIRE)
            }
            val questionnaireViewModel: QuestionnaireViewModel = hiltViewModel(questionnaireEntry)
            ResultScreen(
                onNavigateBack = {
                    navController.navigate(Routes.HOME) {
                        popUpTo(Routes.HOME) { inclusive = true }
                    }
                },
                viewModel = questionnaireViewModel
            )
        }
    }
}
