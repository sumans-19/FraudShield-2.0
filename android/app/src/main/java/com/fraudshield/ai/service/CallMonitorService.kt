package com.fraudshield.ai.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.telephony.PhoneStateListener
import android.telephony.TelephonyCallback
import android.telephony.TelephonyManager
import android.util.Log
import android.view.Gravity
import android.view.KeyEvent
import android.view.WindowManager
import androidx.annotation.RequiresApi
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.ComposeView
import androidx.core.app.NotificationCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.lifecycle.setViewTreeViewModelStoreOwner
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import com.fraudshield.ai.MainActivity
import com.fraudshield.ai.data.QuestionRepository
import com.fraudshield.ai.models.AssessmentRequest
import com.fraudshield.ai.models.AssessmentResponse
import com.fraudshield.ai.models.Question
import com.fraudshield.ai.models.FraudNetworkStatus
import com.fraudshield.ai.models.FraudNetworkReportRequest
import com.fraudshield.ai.network.ApiRepository
import com.fraudshield.ai.permissions.PermissionManager
import com.fraudshield.ai.models.toQuestion
import com.fraudshield.ai.ui.components.OverlayContent
import com.fraudshield.ai.ui.components.OverlayDisplayState
import com.fraudshield.ai.ui.theme.FraudShieldTheme
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.launch
import javax.inject.Inject

/**
 * Unified background service that monitors phone call state and displays the floating overlay.
 *
 * Merging CallMonitorService and OverlayService into a single service avoids running two
 * foreground services simultaneously and bypasses Android 12+ background start restrictions.
 */
@AndroidEntryPoint
@Suppress("DEPRECATION") // PhoneStateListener is required for backward compatibility on API 29-30
class CallMonitorService : LifecycleService(), SavedStateRegistryOwner, ViewModelStoreOwner {

    companion object {
        private const val TAG = "CallMonitorService"
        private const val CHANNEL_ID = "fraudshield_monitor"
        private const val NOTIFICATION_ID = 2001

        const val ACTION_START_MONITORING = "com.fraudshield.ai.START_MONITORING"
        const val ACTION_STOP_MONITORING = "com.fraudshield.ai.STOP_MONITORING"

        fun start(context: Context) {
            if (!PermissionManager.hasPhoneStatePermission(context)) {
                Log.w(TAG, "Cannot start CallMonitorService: READ_PHONE_STATE not granted")
                return
            }
            val intent = Intent(context, CallMonitorService::class.java).apply {
                action = ACTION_START_MONITORING
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            } catch (e: Exception) {
                Log.e(TAG, "Failed to start CallMonitorService", e)
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, CallMonitorService::class.java).apply {
                action = ACTION_STOP_MONITORING
            }
            try {
                context.startService(intent)
            } catch (e: Exception) {
                Log.e(TAG, "Failed to stop CallMonitorService", e)
            }
        }
    }

    @Inject
    lateinit var questionRepository: QuestionRepository

    @Inject
    lateinit var apiRepository: ApiRepository

    private var telephonyManager: TelephonyManager? = null
    private var telephonyCallback: TelephonyCallback? = null      // API 31+
    private var phoneStateListener: PhoneStateListener? = null     // API 29-30
    private var isListening = false
    private var lastState = TelephonyManager.CALL_STATE_IDLE

    // Overlay Window Manager and View
    private var windowManager: WindowManager? = null
    private var composeView: ComposeView? = null
    private var isOverlayShowing = false
    private var layoutParams: WindowManager.LayoutParams? = null

    // Lifecycle delegates
    private val savedStateRegistryController = SavedStateRegistryController.create(this)
    override val savedStateRegistry get() = savedStateRegistryController.savedStateRegistry

    private val privateViewModelStore = ViewModelStore()
    override val viewModelStore: ViewModelStore get() = privateViewModelStore

    // Overlay UI State Machine
    private val overlayDisplayState = mutableStateOf(OverlayDisplayState.COLLAPSED)

    // Questionnaire states inside overlay
    private val currentQuestion = mutableStateOf<Question?>(null)
    private val callerType = mutableStateOf("")
    private val collectedAnswers = mutableListOf<String>()
    private val notes = mutableStateOf("")
    private val answeredCount = mutableStateOf(0)
    private val isSubmitting = mutableStateOf(false)
    private val assessmentResult = mutableStateOf<AssessmentResponse?>(null)
    private val assessmentError = mutableStateOf<String?>(null)
    private val fraudNetworkStatus = mutableStateOf(FraudNetworkStatus.IDLE)
    private val fraudNetworkError = mutableStateOf<String?>(null)

    // Temp storage for multi-select answers in overlay
    private val selectedOptions = mutableStateListOf<String>()

    // Coordinates for dragging
    private var lastX = 0
    private var lastY = 300

    // ── Lifecycle ────────────────────────────────────────────────────────────

    override fun onCreate() {
        super.onCreate()
        savedStateRegistryController.performAttach()
        savedStateRegistryController.performRestore(null)
        createNotificationChannel()
        telephonyManager = getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)

        when (intent?.action) {
            ACTION_STOP_MONITORING -> {
                dismissBubble()
                stopListening()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            else -> {
                startForeground(NOTIFICATION_ID, createNotification())
                startListening()
            }
        }

        return START_STICKY
    }

    override fun onBind(intent: Intent): IBinder? {
        super.onBind(intent)
        return null
    }

    override fun onDestroy() {
        dismissBubble()
        stopListening()
        privateViewModelStore.clear()
        super.onDestroy()
    }

    // ── Telephony Listener ───────────────────────────────────────────────────

    private fun startListening() {
        if (isListening) return

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                registerTelephonyCallback()
            } else {
                registerPhoneStateListener()
            }
            isListening = true
            Log.i(TAG, "Call monitoring started (API ${Build.VERSION.SDK_INT})")
        } catch (e: SecurityException) {
            Log.e(TAG, "SecurityException — READ_PHONE_STATE not granted?", e)
            stopSelf()
        } catch (e: Exception) {
            Log.e(TAG, "Failed to register telephony listener", e)
        }
    }

    private fun stopListening() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                telephonyCallback?.let { telephonyManager?.unregisterTelephonyCallback(it) }
                telephonyCallback = null
            } else {
                phoneStateListener?.let {
                    telephonyManager?.listen(it, PhoneStateListener.LISTEN_NONE)
                }
                phoneStateListener = null
            }
            isListening = false
            Log.i(TAG, "Call monitoring stopped")
        } catch (e: Exception) {
            Log.e(TAG, "Error unregistering telephony listener", e)
        }
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private fun registerTelephonyCallback() {
        val callback = object : TelephonyCallback(), TelephonyCallback.CallStateListener {
            override fun onCallStateChanged(state: Int) {
                handleCallStateChanged(state)
            }
        }
        telephonyCallback = callback
        telephonyManager?.registerTelephonyCallback(mainExecutor, callback)
    }

    private fun registerPhoneStateListener() {
        val listener = object : PhoneStateListener() {
            @Deprecated("Deprecated in Java")
            override fun onCallStateChanged(state: Int, phoneNumber: String?) {
                handleCallStateChanged(state)
            }
        }
        phoneStateListener = listener
        telephonyManager?.listen(listener, PhoneStateListener.LISTEN_CALL_STATE)
    }

    // ── Call State Machine ────────────────────────────────────────────────────

    private fun handleCallStateChanged(state: Int) {
        if (state == lastState) return
        Log.d(TAG, "Call state changed: ${stateName(lastState)} → ${stateName(state)}")

        when (state) {
            TelephonyManager.CALL_STATE_RINGING -> {
                Log.i(TAG, "Incoming call detected — showing overlay bubble")
                showBubble()
            }

            TelephonyManager.CALL_STATE_OFFHOOK -> {
                if (lastState == TelephonyManager.CALL_STATE_IDLE) {
                    Log.i(TAG, "Outgoing call detected — showing overlay bubble")
                    showBubble()
                }
            }

            TelephonyManager.CALL_STATE_IDLE -> {
                Log.i(TAG, "Call ended — dismissing overlay bubble")
                dismissBubble()
            }
        }

        lastState = state
    }

    // ── Floating Overlay Management ──────────────────────────────────────────

    private fun showBubble() {
        if (isOverlayShowing) return
        if (!Settings.canDrawOverlays(this)) {
            Log.w(TAG, "Overlay permission not granted")
            return
        }

        try {
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
            ).apply {
                gravity = Gravity.TOP or Gravity.START
                x = lastX
                y = lastY
            }
            layoutParams = params

            overlayDisplayState.value = OverlayDisplayState.COLLAPSED

            composeView = ComposeView(this).apply {
                setViewTreeLifecycleOwner(this@CallMonitorService)
                setViewTreeSavedStateRegistryOwner(this@CallMonitorService)
                setViewTreeViewModelStoreOwner(this@CallMonitorService)

                // Back key interceptor
                isFocusableInTouchMode = false // Disabled initially for collapsed state
                setOnKeyListener { _, keyCode, event ->
                    if (keyCode == KeyEvent.KEYCODE_BACK && event.action == KeyEvent.ACTION_UP) {
                        if (overlayDisplayState.value == OverlayDisplayState.QUESTIONNAIRE ||
                            overlayDisplayState.value == OverlayDisplayState.RESULTS
                        ) {
                            overlayDisplayState.value = OverlayDisplayState.COLLAPSED
                            updateOverlayWindowLayout(OverlayDisplayState.COLLAPSED)
                            true
                        } else {
                            false
                        }
                    } else {
                        false
                    }
                }

                setContent {
                    FraudShieldTheme(darkTheme = true) {
                        OverlayContent(
                            state = overlayDisplayState.value,
                            currentQuestion = currentQuestion.value,
                            selectedOptions = selectedOptions,
                            notes = notes.value,
                            onNotesChange = { notes.value = it },
                            isSubmitting = isSubmitting.value,
                            result = assessmentResult.value,
                            error = assessmentError.value,
                            fraudNetworkStatus = fraudNetworkStatus.value,
                            fraudNetworkError = fraudNetworkError.value,
                            onAddToFraudNetwork = { addToFraudNetwork() },
                            onRetryAddToFraudNetwork = { retryAddToFraudNetwork() },
                            onToggleExpand = {
                                if (overlayDisplayState.value == OverlayDisplayState.COLLAPSED) {
                                    overlayDisplayState.value = OverlayDisplayState.EXPANDED
                                    updateOverlayWindowLayout(OverlayDisplayState.EXPANDED)
                                } else {
                                    overlayDisplayState.value = OverlayDisplayState.COLLAPSED
                                    updateOverlayWindowLayout(OverlayDisplayState.COLLAPSED)
                                }
                            },
                            onAssessCall = {
                                startOverlayAssessment()
                            },
                            onAnswerQuestion = { answers ->
                                answerQuestion(answers)
                            },
                            onToggleOption = { option ->
                                if (selectedOptions.contains(option)) {
                                    selectedOptions.remove(option)
                                } else {
                                    selectedOptions.add(option)
                                }
                            },
                            onSubmitNotes = {
                                answerQuestion(listOf(notes.value))
                            },
                            onSkipNotes = {
                                answerQuestion(emptyList())
                            },
                            onRetry = {
                                submitOverlayAssessment()
                            },
                            onClose = {
                                overlayDisplayState.value = OverlayDisplayState.COLLAPSED
                                updateOverlayWindowLayout(OverlayDisplayState.COLLAPSED)
                            },
                            onDrag = { deltaX, deltaY ->
                                params.x += deltaX.toInt()
                                params.y += deltaY.toInt()
                                lastX = params.x
                                lastY = params.y
                                try {
                                    windowManager?.updateViewLayout(this, params)
                                } catch (e: Exception) {
                                    Log.e(TAG, "Failed to update bubble position", e)
                                }
                            },
                            onResize = { deltaWidth, deltaHeight ->
                                val density = resources.displayMetrics.density
                                val currentWidth = params.width
                                val currentHeight = params.height
                                val minW = (260 * density).toInt()
                                val maxW = (450 * density).toInt()
                                val minH = (320 * density).toInt()
                                val maxH = (700 * density).toInt()

                                params.width = (currentWidth + deltaWidth).toInt().coerceIn(minW, maxW)
                                params.height = (currentHeight + deltaHeight).toInt().coerceIn(minH, maxH)
                                try {
                                    windowManager?.updateViewLayout(this, params)
                                } catch (e: Exception) {
                                    Log.e(TAG, "Failed to resize overlay window", e)
                                }
                            },
                            onHangUp = { endCall() },
                            showAnalyzeNowButton = answeredCount.value >= 3,
                            onStopAndAnalyze = { submitOverlayAssessment() }
                        )
                    }
                }
            }

            windowManager?.addView(composeView, params)
            isOverlayShowing = true
            Log.d(TAG, "Floating bubble shown")

        } catch (e: Exception) {
            Log.e(TAG, "Failed to show floating bubble", e)
        }
    }

    private fun startOverlayAssessment() {
        currentQuestion.value = questionRepository.getFirstQuestion()
        callerType.value = ""
        collectedAnswers.clear()
        notes.value = ""
        answeredCount.value = 0
        isSubmitting.value = false
        assessmentResult.value = null
        assessmentError.value = null
        selectedOptions.clear()
        fraudNetworkStatus.value = FraudNetworkStatus.IDLE
        fraudNetworkError.value = null

        overlayDisplayState.value = OverlayDisplayState.QUESTIONNAIRE
        updateOverlayWindowLayout(OverlayDisplayState.QUESTIONNAIRE)
    }

    private fun answerQuestion(answers: List<String>) {
        val current = currentQuestion.value ?: return

        answeredCount.value += 1
        collectedAnswers.addAll(answers)

        if (current.id == "root") {
            callerType.value = answers.firstOrNull() ?: ""
        }

        isSubmitting.value = true
        assessmentError.value = null
        selectedOptions.clear()

        lifecycleScope.launch {
            val request = AssessmentRequest(
                callerType = callerType.value,
                answers = collectedAnswers.toList(),
                notes = notes.value
            )

            val result = apiRepository.getNextQuestion(request)
            result.fold(
                onSuccess = { response ->
                    isSubmitting.value = false
                    if (response.isComplete) {
                        currentQuestion.value = null
                        assessmentResult.value = response.result
                        overlayDisplayState.value = OverlayDisplayState.RESULTS
                        updateOverlayWindowLayout(OverlayDisplayState.RESULTS)
                    } else {
                        currentQuestion.value = response.question?.toQuestion()
                    }
                },
                onFailure = { throwable ->
                    // Fallback to static offline local question tree
                    val nextQuestion = questionRepository.getNextQuestion(
                        currentQuestionId = current.id,
                        selectedAnswer = answers.firstOrNull() ?: ""
                    )
                    isSubmitting.value = false
                    currentQuestion.value = nextQuestion

                    if (nextQuestion == null) {
                        submitOverlayAssessment()
                    }
                }
            )
        }
    }

    private fun submitOverlayAssessment() {
        val request = AssessmentRequest(
            callerType = callerType.value,
            answers = collectedAnswers.toList(),
            notes = notes.value
        )

        isSubmitting.value = true
        assessmentError.value = null
        overlayDisplayState.value = OverlayDisplayState.RESULTS
        updateOverlayWindowLayout(OverlayDisplayState.RESULTS)

        lifecycleScope.launch {
            try {
                val result = apiRepository.analyzeScam(request)
                result.fold(
                    onSuccess = { response ->
                        isSubmitting.value = false
                        assessmentResult.value = response
                    },
                    onFailure = { throwable ->
                        isSubmitting.value = false
                        assessmentError.value = throwable.message ?: "Analysis failed. Please try again."
                    }
                )
            } catch (e: Exception) {
                isSubmitting.value = false
                assessmentError.value = e.message ?: "An unexpected error occurred."
            }
        }
    }

    private fun addToFraudNetwork() {
        val result = assessmentResult.value ?: return

        // Prevent duplicate submissions
        if (fraudNetworkStatus.value == FraudNetworkStatus.LOADING ||
            fraudNetworkStatus.value == FraudNetworkStatus.SUCCESS
        ) return

        val request = FraudNetworkReportRequest(
            callerType = callerType.value,
            answers = collectedAnswers.toList(),
            notes = notes.value,
            risk = result.risk,
            riskLevel = result.riskLevel,
            classification = result.classification,
            confidence = result.confidence,
            summary = result.summary,
            reasons = result.reasons,
            actions = result.actions
        )

        fraudNetworkStatus.value = FraudNetworkStatus.LOADING
        fraudNetworkError.value = null

        lifecycleScope.launch {
            val apiResult = apiRepository.addToFraudNetwork(request)
            apiResult.fold(
                onSuccess = { response ->
                    if (response.ok) {
                        fraudNetworkStatus.value = FraudNetworkStatus.SUCCESS
                    } else {
                        fraudNetworkStatus.value = FraudNetworkStatus.ERROR
                        fraudNetworkError.value = response.message
                    }
                },
                onFailure = { throwable ->
                    fraudNetworkStatus.value = FraudNetworkStatus.ERROR
                    fraudNetworkError.value = throwable.message ?: "Failed to add to fraud network."
                }
            )
        }
    }

    private fun retryAddToFraudNetwork() {
        fraudNetworkStatus.value = FraudNetworkStatus.IDLE
        fraudNetworkError.value = null
        addToFraudNetwork()
    }


    private fun updateOverlayWindowLayout(state: OverlayDisplayState) {
        val params = layoutParams ?: return
        val density = resources.displayMetrics.density
        var shouldRequestFocus = false

        when (state) {
            OverlayDisplayState.COLLAPSED -> {
                params.width = WindowManager.LayoutParams.WRAP_CONTENT
                params.height = WindowManager.LayoutParams.WRAP_CONTENT
                params.gravity = Gravity.TOP or Gravity.START
                params.x = lastX
                params.y = lastY
                params.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                composeView?.isFocusableInTouchMode = false
            }
            OverlayDisplayState.EXPANDED -> {
                params.width = WindowManager.LayoutParams.WRAP_CONTENT
                params.height = WindowManager.LayoutParams.WRAP_CONTENT
                params.gravity = Gravity.TOP or Gravity.START
                params.x = lastX
                params.y = lastY
                params.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                composeView?.isFocusableInTouchMode = false
            }
            OverlayDisplayState.QUESTIONNAIRE -> {
                params.width = (340 * density).toInt()
                params.height = (540 * density).toInt()
                params.gravity = Gravity.CENTER
                params.x = 0
                params.y = 0

                val currentQ = currentQuestion.value
                val needsFocus = currentQ?.type == com.fraudshield.ai.models.QuestionType.TEXT_INPUT
                if (needsFocus) {
                    params.flags = WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                    composeView?.isFocusableInTouchMode = true
                    shouldRequestFocus = true
                } else {
                    params.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                    composeView?.isFocusableInTouchMode = false
                }
            }
            OverlayDisplayState.RESULTS -> {
                params.width = (340 * density).toInt()
                params.height = (540 * density).toInt()
                params.gravity = Gravity.CENTER
                params.x = 0
                params.y = 0
                params.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                composeView?.isFocusableInTouchMode = false
            }
        }

        try {
            windowManager?.updateViewLayout(composeView, params)
            if (shouldRequestFocus) {
                composeView?.requestFocus()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to update view layout for state $state", e)
        }
    }

    private fun endCall() {
        try {
            val telecomManager = getSystemService(Context.TELECOM_SERVICE) as android.telecom.TelecomManager
            if (checkSelfPermission(android.Manifest.permission.ANSWER_PHONE_CALLS) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                telecomManager.endCall()
                Log.i(TAG, "Call ended programmatically via TelecomManager")
                dismissBubble()
            } else {
                Log.w(TAG, "Missing ANSWER_PHONE_CALLS permission to end call")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error ending call", e)
        }
    }

    private fun dismissBubble() {
        if (!isOverlayShowing) return
        try {
            composeView?.let { view ->
                windowManager?.removeView(view)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to remove bubble view", e)
        }
        composeView = null
        isOverlayShowing = false
        Log.d(TAG, "Floating bubble dismissed")
    }

    // ── Foreground Notification ──────────────────────────────────────────────

    private fun createNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            "FraudShield Active Protection",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Notification shown when FraudShield is actively monitoring calls"
            setShowBadge(false)
        }
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(channel)
    }

    private fun createNotification(): Notification {
        val pendingIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("FraudShield Active")
            .setContentText("Monitoring incoming calls. Tap bubble to assess.")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build()
    }

    private fun stateName(state: Int): String = when (state) {
        TelephonyManager.CALL_STATE_IDLE -> "IDLE"
        TelephonyManager.CALL_STATE_RINGING -> "RINGING"
        TelephonyManager.CALL_STATE_OFFHOOK -> "OFFHOOK"
        else -> "UNKNOWN($state)"
    }
}
