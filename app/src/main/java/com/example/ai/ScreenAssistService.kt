package com.example.ai

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.text.Editable
import android.text.TextUtils
import android.text.TextWatcher
import android.util.DisplayMetrics
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.example.MainActivity
import com.example.R
import com.example.data.cloud.AiAccessReason
import com.example.data.cloud.AiModelChoice
import com.example.data.cloud.CloudSyncRepository
import com.example.data.cloud.evaluateAiAccess
import com.example.data.cloud.loadSelectedAiModel
import com.example.data.cloud.saveSelectedAiModel
import com.example.ui.theme.AppThemeConfig
import com.example.ui.theme.AppThemeStore
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Foreground MediaProjection service delivering a Gemini Live / Circle-to-Search floating
 * assistant over any app: freehand Circle-to-Search region selection, all-question-type solving,
 * instant Stop Solving, no auto-scan, and clean plain-text copying.
 */
class ScreenAssistService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mainHandler = Handler(Looper.getMainLooper())
    private lateinit var studyAssistant: GeminiStudyAssistant
    private lateinit var cloudSyncRepository: CloudSyncRepository
    private lateinit var windowManager: WindowManager

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var activeAnalyzeJob: Job? = null

    private var screenWidthPx = 1080
    private var screenHeightPx = 2340
    private var screenDensityDpi = 320
    private var captureWidth = 720
    private var captureHeight = 1560

    // Normalized [0..1] crop region & staged snapshot from Circle-to-Search (null = full screen)
    private var activeCropRegion: RectF? = null
    private var stagedCroppedBitmap: Bitmap? = null
    private var hasPendingCircledArea = false
    private var isOverlayFocusable = false

    // Floating Gemini Live sheet UI references
    private var currentThemeConfig: AppThemeConfig = AppThemeConfig()
    private var currentPalette: OverlayGlassPalette = OverlayGlassPalette.from(currentThemeConfig)
    private var overlayRoot: View? = null
    private var overlayParams: WindowManager.LayoutParams? = null
    private var activeModelToast: Toast? = null
    private var sparkleBadgeView: TextView? = null
    private var titleView: TextView? = null
    private var statusView: TextView? = null
    private var answerContainer: LinearLayout? = null
    private var answerScroll: ScrollView? = null
    private var controlsRow: LinearLayout? = null
    private var modelSliderView: LiquidGlassModelSliderView? = null
    private var modelTipRow: LinearLayout? = null
    private var modelTipText: TextView? = null
    private var modelTipActionBtn: TextView? = null
    private var stagedPreviewRow: LinearLayout? = null
    private var stagedPreviewImage: ImageView? = null
    private var stagedPreviewTitleView: TextView? = null
    private var stagedPreviewSubtitleView: TextView? = null
    private var clearPreviewBtnView: TextView? = null
    private var askBarRow: LinearLayout? = null
    private var askInputView: EditText? = null
    private var askSubmitBtn: TextView? = null
    private var miniCircleBtnView: TextView? = null
    private var circleActionBtn: TextView? = null
    private var solveActionBtn: TextView? = null
    private var copyActionBtn: TextView? = null
    private var openAppActionBtn: TextView? = null
    private var collapseButtonView: TextView? = null
    private var closeButtonView: TextView? = null
    private var isOverlayCollapsed = true
    private var lastRenderedAnswerKey: String = ""

    // Full-screen Circle-to-Search lasso selector overlay
    private var selectorOverlayRoot: View? = null
    private var selectorLassoView: CircleLassoOverlayView? = null
    private var selectorBannerView: LinearLayout? = null
    private var selectorHintView: TextView? = null
    private var selectorCancelBtnView: TextView? = null

    private var sessionOwnerUid: String? = null
    private var authStateListener: FirebaseAuth.AuthStateListener? = null

    private val projectionCallback = object : MediaProjection.Callback() {
        override fun onStop() {
            mainHandler.post {
                stopSessionAndSelf()
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        AppThemeStore.ensureInitialized(applicationContext)
        currentThemeConfig = AppThemeStore.state.value
        currentPalette = OverlayGlassPalette.from(currentThemeConfig)
        studyAssistant = GeminiStudyAssistant(applicationContext)
        cloudSyncRepository = CloudSyncRepository(applicationContext)
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        ensureNotificationChannel()

        sessionOwnerUid = runCatching { Firebase.auth.currentUser?.uid }.getOrNull()
        val listener = FirebaseAuth.AuthStateListener { auth ->
            val currentUid = auth.currentUser?.uid
            val owner = sessionOwnerUid
            if (currentUid.isNullOrBlank() || (owner != null && currentUid != owner)) {
                mainHandler.post {
                    activeAnalyzeJob?.cancel()
                    activeAnalyzeJob = null
                    clearStagedSelection(refreshUi = false)
                    ScreenAssistStateHolder.clearForSignOut()
                    stopSessionAndSelf()
                }
            }
        }
        authStateListener = listener
        runCatching { Firebase.auth.addAuthStateListener(listener) }

        serviceScope.launch {
            AppThemeStore.state.collectLatest { cfg ->
                if (cfg != currentThemeConfig) {
                    currentThemeConfig = cfg
                    currentPalette = OverlayGlassPalette.from(cfg)
                    applyThemeToOverlay()
                }
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
                val resultData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(EXTRA_RESULT_DATA)
                }
                if (resultCode != Activity.RESULT_OK || resultData == null) {
                    stopSessionAndSelf()
                    return START_NOT_STICKY
                }
                startProjectionSession(resultCode, resultData)
            }

            ACTION_SCAN_NOW -> {
                if (ScreenAssistStateHolder.state.value.isRunning) {
                    clearStagedSelection(refreshUi = false)
                    triggerSolveNow(cropRegion = null)
                }
            }

            ACTION_CANCEL_SOLVE -> {
                cancelSolving()
            }

            ACTION_OPEN_CIRCLE_PICKER -> {
                if (ScreenAssistStateHolder.state.value.isRunning) {
                    openCircleToSearchSelector()
                }
            }

            ACTION_STOP -> {
                stopSessionAndSelf()
            }
        }
        return START_NOT_STICKY
    }

    private fun startProjectionSession(resultCode: Int, resultData: Intent) {
        val signedInUid = runCatching { Firebase.auth.currentUser?.uid }.getOrNull()
        if (signedInUid.isNullOrBlank()) {
            ScreenAssistStateHolder.clearForSignOut()
            stopSelf()
            return
        }
        sessionOwnerUid = signedInUid
        val initialNotif = buildNotification("Ready — tap Circle or Solve")
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ServiceCompat.startForeground(
                    this,
                    NOTIF_ID,
                    initialNotif,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
                )
            } else {
                startForeground(NOTIF_ID, initialNotif)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to enter mediaProjection foreground mode", e)
            ScreenAssistStateHolder.update {
                it.copy(
                    isRunning = false,
                    errorMessage = "Could not start live screen sharing on this device."
                )
            }
            stopSelf()
            return
        }

        teardownProjectionOnly()

        val projectionManager =
            getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val projection = try {
            projectionManager.getMediaProjection(resultCode, resultData)
        } catch (e: Exception) {
            Log.e(TAG, "getMediaProjection failed", e)
            null
        }
        if (projection == null) {
            ScreenAssistStateHolder.update {
                it.copy(
                    isRunning = false,
                    errorMessage = "Screen share permission was not granted."
                )
            }
            stopSessionAndSelf()
            return
        }

        mediaProjection = projection
        projection.registerCallback(projectionCallback, mainHandler)

        resolveCaptureDimensions()

        val reader = ImageReader.newInstance(
            captureWidth,
            captureHeight,
            PixelFormat.RGBA_8888,
            2
        )
        imageReader = reader

        virtualDisplay = try {
            projection.createVirtualDisplay(
                "DueTodayLiveScreen",
                captureWidth,
                captureHeight,
                screenDensityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                reader.surface,
                null,
                mainHandler
            )
        } catch (e: Exception) {
            Log.e(TAG, "createVirtualDisplay failed", e)
            null
        }

        if (virtualDisplay == null) {
            ScreenAssistStateHolder.update {
                it.copy(
                    isRunning = false,
                    errorMessage = "Could not create virtual screen capture."
                )
            }
            stopSessionAndSelf()
            return
        }

        val initialModel = loadSelectedAiModel(this).effectiveFor(ScreenAssistStateHolder.latestAiAccessStatus)
        ScreenAssistStateHolder.setSelectedModel(initialModel)
        clearStagedSelection(refreshUi = false)
        isOverlayCollapsed = true
        ScreenAssistStateHolder.update {
            it.copy(
                isRunning = true,
                isAnalyzing = false,
                hasCustomRegion = false,
                statusText = "Tap ◯ Circle to search screen",
                errorMessage = null,
                selectedModel = initialModel
            )
        }

        attachOverlayIfPermitted()
        refreshOverlayUi()
    }

    private fun setOverlayFocusable(focusable: Boolean) {
        val params = overlayParams ?: return
        val root = overlayRoot ?: return
        if (isOverlayFocusable == focusable) return
        isOverlayFocusable = focusable
        params.flags = if (focusable) {
            (params.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv()) or
                WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
        } else {
            params.flags or
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
        }
        runCatching { windowManager.updateViewLayout(root, params) }
        if (!focusable) {
            val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
            askInputView?.let { input ->
                imm?.hideSoftInputFromWindow(input.windowToken, 0)
                input.clearFocus()
            }
        }
    }

    private fun clearStagedSelection(refreshUi: Boolean = true) {
        stagedPreviewImage?.setImageBitmap(null)
        stagedCroppedBitmap?.let { bmp ->
            if (!bmp.isRecycled) bmp.recycle()
        }
        stagedCroppedBitmap = null
        activeCropRegion = null
        hasPendingCircledArea = false
        if (refreshUi) {
            val st = ScreenAssistStateHolder.state.value
            if (st.isRunning && !st.isAnalyzing) {
                ScreenAssistStateHolder.update {
                    it.copy(
                        hasCustomRegion = false,
                        statusText = "Ready — tap Circle or Solve Screen"
                    )
                }
            }
            refreshOverlayUi()
        }
    }

    private fun stageCircledRegion(selectedNormalizedRect: RectF) {
        activeAnalyzeJob?.cancel()
        activeAnalyzeJob = null
        clearStagedSelection(refreshUi = false)

        serviceScope.launch {
            // Brief delay so the full-screen Circle to Search overlay is completely gone before frame capture
            delay(130L)
            val captured = withContext(Dispatchers.Default) {
                grabMaskedFrameBitmap(selectedNormalizedRect)
            }
            if (!ScreenAssistStateHolder.state.value.isRunning) {
                captured?.recycle()
                return@launch
            }
            activeCropRegion = selectedNormalizedRect
            stagedCroppedBitmap = captured
            hasPendingCircledArea = captured != null
            isOverlayCollapsed = false
            overlayRoot?.visibility = View.VISIBLE

            if (captured == null) {
                ScreenAssistStateHolder.update {
                    it.copy(
                        isAnalyzing = false,
                        hasCustomRegion = false,
                        errorMessage = null,
                        statusText = "Waiting for screen frame — tap ◯ Circle again"
                    )
                }
                refreshOverlayUi()
                return@launch
            }

            ScreenAssistStateHolder.update {
                it.copy(
                    isAnalyzing = false,
                    hasCustomRegion = true,
                    errorMessage = null,
                    statusText = "Area circled — ask a question (optional), press Enter or Ask"
                )
            }
            refreshOverlayUi()
        }
    }

    private fun exitCircleToSearchOnly() {
        removeSelectorOverlay()
        overlayRoot?.visibility = View.VISIBLE
        val st = ScreenAssistStateHolder.state.value
        if (st.isRunning && !st.isAnalyzing) {
            ScreenAssistStateHolder.update {
                it.copy(
                    errorMessage = null,
                    statusText = "Circle to Search off — tap ◯ Circle anytime"
                )
            }
        }
        refreshOverlayUi()
    }

    private fun cancelSolving() {
        val wasAnalyzing = ScreenAssistStateHolder.state.value.isAnalyzing
        activeAnalyzeJob?.cancel()
        activeAnalyzeJob = null
        if (!wasAnalyzing) return

        ScreenAssistStateHolder.update {
            it.copy(
                isAnalyzing = false,
                errorMessage = null,
                statusText = "Solving stopped"
            )
        }
        updateNotification("Solving stopped — tap Circle or Solve")
        refreshOverlayUi()
    }

    private fun triggerSolveNow(
        cropRegion: RectF?,
        customQuestion: String = "",
        useStagedBitmap: Boolean = false,
        keepStagedPreview: Boolean = false
    ) {
        setOverlayFocusable(false)
        activeAnalyzeJob?.cancel()
        activeAnalyzeJob = null

        val stagedToUse: Bitmap? = if (useStagedBitmap) {
            val bmp = stagedCroppedBitmap
            if (bmp != null && !bmp.isRecycled) {
                if (keepStagedPreview) {
                    bmp.copy(bmp.config ?: Bitmap.Config.ARGB_8888, false)
                } else {
                    stagedPreviewImage?.setImageBitmap(null)
                    stagedCroppedBitmap = null
                    bmp
                }
            } else {
                null
            }
        } else {
            clearStagedSelection(refreshUi = false)
            null
        }

        activeCropRegion = cropRegion
        hasPendingCircledArea = keepStagedPreview && stagedCroppedBitmap != null && cropRegion != null
        isOverlayCollapsed = false

        val trimmedQuestion = customQuestion.trim()
        val isCropped = cropRegion != null
        val solvingLabel = when {
            trimmedQuestion.isNotEmpty() -> "Answering your question…"
            isCropped -> "Solving circled area…"
            else -> "Solving full screen…"
        }

        ScreenAssistStateHolder.update {
            it.copy(
                isAnalyzing = true,
                hasCustomRegion = isCropped,
                statusText = solvingLabel,
                errorMessage = null
            )
        }
        refreshOverlayUi()
        updateNotification(solvingLabel)

        activeAnalyzeJob = serviceScope.launch {
            var bitmap: Bitmap? = stagedToUse
            try {
                if (bitmap == null) {
                    val wasVisible = overlayRoot?.visibility == View.VISIBLE
                    if (wasVisible) {
                        overlayRoot?.visibility = View.INVISIBLE
                    }
                    try {
                        delay(120L)
                        bitmap = withContext(Dispatchers.Default) {
                            grabMaskedFrameBitmap(cropRegion)
                        }
                    } finally {
                        if (wasVisible &&
                            ScreenAssistStateHolder.state.value.isRunning &&
                            selectorOverlayRoot == null
                        ) {
                            overlayRoot?.visibility = View.VISIBLE
                        }
                    }
                }
                if (bitmap == null) {
                    ScreenAssistStateHolder.update {
                        it.copy(
                            isAnalyzing = false,
                            statusText = "Waiting for screen frame — try again"
                        )
                    }
                    return@launch
                }

                val currentUser = runCatching { Firebase.auth.currentUser }.getOrNull()
                if (currentUser == null || (sessionOwnerUid != null && currentUser.uid != sessionOwnerUid)) {
                    ScreenAssistStateHolder.clearForSignOut()
                    mainHandler.post { stopSessionAndSelf() }
                    return@launch
                }
                val liveSub = withContext(Dispatchers.IO) {
                    cloudSyncRepository.getAiSubscriptionOnce(currentUser.uid)
                } ?: ScreenAssistStateHolder.latestAiSubscription
                val access = evaluateAiAccess(
                    email = currentUser.email,
                    subscription = liveSub,
                    isEmailVerified = currentUser.isEmailVerified
                )
                ScreenAssistStateHolder.latestAiAccessStatus = access
                ScreenAssistStateHolder.latestAiSubscription = liveSub

                if (!access.canUseCircleToSearch) {
                    val lockMsg = when {
                        access.circleTrialClaimed && access.circleTrialRemaining <= 0 ->
                            "All ${access.circleTrialLimit} free 3.8 Flash Circle to Search messages used. Open DueToday Study Helper to unlock a pack via AlipayHK."
                        access.reason == AiAccessReason.QUOTA_REACHED ->
                            "Monthly limit reached (${access.requestsUsed}/${access.monthlyLimit}). Open DueToday Study Helper to renew or upgrade."
                        access.reason == AiAccessReason.EXPIRED ->
                            "Your Gemini plan expired. Open DueToday Study Helper to renew via AlipayHK."
                        else ->
                            "Claim 5 free 3.8 Flash Circle to Search messages or unlock a pack in DueToday Study Helper."
                    }
                    ScreenAssistStateHolder.update {
                        it.copy(
                            isAnalyzing = false,
                            errorMessage = lockMsg,
                            statusText = if (access.circleTrialClaimed && access.circleTrialRemaining <= 0) {
                                "5 free trial messages used"
                            } else {
                                "AI plan required"
                            }
                        )
                    }
                    updateNotification("Open DueToday to unlock Circle to Search")
                    return@launch
                }

                val selectedModel = loadSelectedAiModel(this@ScreenAssistService).effectiveFor(access)
                ScreenAssistStateHolder.setSelectedModel(selectedModel)

                val (answer, usedModel) = withContext(Dispatchers.IO) {
                    studyAssistant.analyzeScreenFrame(
                        bitmap = bitmap,
                        syncedWorkspaceContext = ScreenAssistStateHolder.latestWorkspaceContext,
                        isCroppedRegion = isCropped,
                        customQuestion = trimmedQuestion,
                        accessStatus = access,
                        preferredModel = selectedModel
                    )
                }
                if (!ScreenAssistStateHolder.state.value.isRunning) return@launch

                if (!access.isAdmin && currentUser != null && answer.isNotBlank()) {
                    val updatedSub = withContext(Dispatchers.IO) {
                        when {
                            access.allowed -> cloudSyncRepository.consumeAiRequestQuota(
                                userId = currentUser.uid,
                                usedModel = usedModel,
                                cachedSubscription = liveSub
                            ).getOrNull()
                            access.isUsingCircleTrial -> cloudSyncRepository.consumeCircleToSearchTrialQuota(
                                userId = currentUser.uid,
                                cachedSubscription = liveSub
                            ).getOrNull()
                            else -> null
                        }
                    }
                    if (updatedSub != null) {
                        ScreenAssistStateHolder.latestAiSubscription = updatedSub
                        ScreenAssistStateHolder.latestAiAccessStatus = evaluateAiAccess(
                            email = currentUser.email,
                            subscription = updatedSub,
                            isEmailVerified = currentUser.isEmailVerified
                        )
                    }
                }

                ScreenAssistStateHolder.update {
                    it.copy(
                        isAnalyzing = false,
                        latestAnswer = answer,
                        errorMessage = null,
                        updatedAtMillis = System.currentTimeMillis(),
                        lastUsedModel = usedModel,
                        statusText = if (isCropped) {
                            "Solved circled area · ${usedModel.shortLabel}"
                        } else {
                            "Solved full screen · ${usedModel.shortLabel}"
                        }
                    )
                }
                val summaryLine = toCleanPlainText(answer)
                    .lineSequence()
                    .firstOrNull { it.isNotBlank() }
                    ?: "Answers updated"
                updateNotification(summaryLine.take(120))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "Screen solve failed", e)
                if (!ScreenAssistStateHolder.state.value.isRunning) return@launch
                ScreenAssistStateHolder.update {
                    it.copy(
                        isAnalyzing = false,
                        errorMessage = e.message ?: "Could not solve screen right now.",
                        statusText = "Could not solve — try circling again"
                    )
                }
                updateNotification("Solve failed — tap Circle or Solve")
            } finally {
                bitmap?.let { if (!it.isRecycled) it.recycle() }
                refreshOverlayUi()
            }
        }
    }

    private fun resolveCaptureDimensions() {
        val dm = DisplayMetrics()
        @Suppress("DEPRECATION")
        windowManager.defaultDisplay?.getRealMetrics(dm)
        screenWidthPx = max(360, dm.widthPixels)
        screenHeightPx = max(640, dm.heightPixels)
        screenDensityDpi = max(160, dm.densityDpi)

        val longest = max(screenWidthPx, screenHeightPx)
        val scale = min(1f, MAX_CAPTURE_EDGE_PX.toFloat() / longest.toFloat())
        captureWidth = max(240, (screenWidthPx * scale).roundToInt())
        captureHeight = max(240, (screenHeightPx * scale).roundToInt())
    }

    private fun grabMaskedFrameBitmap(cropRegion: RectF?): Bitmap? {
        val reader = imageReader ?: return null
        val image = try {
            reader.acquireLatestImage()
        } catch (_: Exception) {
            null
        } ?: return null

        return try {
            val plane = image.planes[0]
            val buffer = plane.buffer
            val pixelStride = plane.pixelStride
            val rowStride = plane.rowStride
            val rowPadding = rowStride - pixelStride * captureWidth
            val paddedWidth = captureWidth + rowPadding / pixelStride

            val rawBitmap = Bitmap.createBitmap(paddedWidth, captureHeight, Bitmap.Config.ARGB_8888)
            rawBitmap.copyPixelsFromBuffer(buffer)
            val fullFrame = Bitmap.createBitmap(rawBitmap, 0, 0, captureWidth, captureHeight)
            if (fullFrame !== rawBitmap) {
                rawBitmap.recycle()
            }

            // Mask out our own floating Gemini card so Gemini never reads its own answers
            val overlay = overlayRoot
            val params = overlayParams
            if (overlay != null && overlay.visibility == View.VISIBLE && params != null && overlay.width > 0 && overlay.height > 0) {
                val scaleX = captureWidth.toFloat() / screenWidthPx.toFloat()
                val scaleY = captureHeight.toFloat() / screenHeightPx.toFloat()
                val left = (params.x * scaleX).coerceIn(0f, captureWidth.toFloat())
                val top = (params.y * scaleY).coerceIn(0f, captureHeight.toFloat())
                val right = ((params.x + overlay.width) * scaleX).coerceIn(left, captureWidth.toFloat())
                val bottom = ((params.y + overlay.height) * scaleY).coerceIn(top, captureHeight.toFloat())
                val canvas = Canvas(fullFrame)
                val maskPaint = Paint().apply {
                    color = currentPalette.backgroundBase
                    style = Paint.Style.FILL
                }
                canvas.drawRect(left, top, right, bottom, maskPaint)
            }

            if (cropRegion == null) {
                fullFrame
            } else {
                val leftPx = (cropRegion.left * captureWidth).roundToInt().coerceIn(0, captureWidth - 16)
                val topPx = (cropRegion.top * captureHeight).roundToInt().coerceIn(0, captureHeight - 16)
                val rightPx = (cropRegion.right * captureWidth).roundToInt().coerceIn(leftPx + 16, captureWidth)
                val bottomPx = (cropRegion.bottom * captureHeight).roundToInt().coerceIn(topPx + 16, captureHeight)
                val cropped = Bitmap.createBitmap(
                    fullFrame,
                    leftPx,
                    topPx,
                    rightPx - leftPx,
                    bottomPx - topPx
                )
                if (cropped !== fullFrame) {
                    fullFrame.recycle()
                }
                cropped
            }
        } catch (e: Exception) {
            Log.w(TAG, "Frame capture failed", e)
            null
        } finally {
            image.close()
        }
    }

    private fun openCircleToSearchSelector() {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Enable 'Appear on top' permission for Circle to Search.", Toast.LENGTH_SHORT).show()
            return
        }
        setOverlayFocusable(false)
        removeSelectorOverlay()
        overlayRoot?.visibility = View.INVISIBLE

        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()
        val p = currentPalette

        val root = object : FrameLayout(this) {
            override fun dispatchKeyEvent(event: KeyEvent): Boolean {
                if (event.keyCode == KeyEvent.KEYCODE_ESCAPE || event.keyCode == KeyEvent.KEYCODE_BACK) {
                    if (event.action == KeyEvent.ACTION_UP) {
                        exitCircleToSearchOnly()
                    }
                    return true
                }
                return super.dispatchKeyEvent(event)
            }
        }.apply {
            isFocusable = true
            isFocusableInTouchMode = true
        }

        val lassoView = CircleLassoOverlayView(this, p) { selectedNormalizedRect ->
            removeSelectorOverlay()
            if (selectedNormalizedRect != null) {
                stageCircledRegion(selectedNormalizedRect)
            } else {
                exitCircleToSearchOnly()
            }
        }
        selectorLassoView = lassoView
        root.addView(
            lassoView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        // Floating top Circle-to-Search Liquid Glass pill banner
        val banner = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), dp(10), dp(10), dp(10))
            background = LiquidGlassViewDrawable(
                fillColor = p.cardFill,
                cornerRadiusPx = dp(999).toFloat(),
                palette = p,
                strokeWidthPx = dp(1).toFloat()
            )
            elevation = dp(12).toFloat()
        }
        selectorBannerView = banner

        val hintTv = TextView(this).apply {
            text = "✦ Circle anything to get the answer"
            setTextColor(p.textPrimary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
            typeface = Typeface.DEFAULT_BOLD
            setPadding(0, 0, dp(10), 0)
        }
        selectorHintView = hintTv
        val cancelBtn = makeGlassPillButton("Esc", primary = false) {
            exitCircleToSearchOnly()
        }
        selectorCancelBtnView = cancelBtn
        banner.addView(hintTv)
        banner.addView(cancelBtn)

        root.addView(
            banner,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.TOP or Gravity.CENTER_HORIZONTAL
            ).apply {
                topMargin = dp(48)
            }
        )

        val windowType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        // Focusable so Back / hardware Escape cleanly turns off Circle to Search ONLY (never removing the floating pop-up)
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            windowType,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        )

        try {
            windowManager.addView(root, params)
            selectorOverlayRoot = root
            root.requestFocus()
        } catch (e: Exception) {
            Log.w(TAG, "Could not attach Circle to Search overlay", e)
            overlayRoot?.visibility = View.VISIBLE
        }
    }

    private fun removeSelectorOverlay() {
        val view = selectorOverlayRoot ?: return
        runCatching { windowManager.removeView(view) }
        selectorOverlayRoot = null
        selectorLassoView = null
        selectorBannerView = null
        selectorHintView = null
        selectorCancelBtnView = null
    }

    private fun attachOverlayIfPermitted() {
        if (overlayRoot != null) return
        if (!Settings.canDrawOverlays(this)) return

        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()
        val p = currentPalette

        val expandedWidthPx = min((screenWidthPx * 0.92f).roundToInt(), dp(410))

        val card = object : LinearLayout(this) {
            override fun dispatchKeyEvent(event: KeyEvent): Boolean {
                if (event.keyCode == KeyEvent.KEYCODE_ESCAPE || event.keyCode == KeyEvent.KEYCODE_BACK) {
                    if (event.action == KeyEvent.ACTION_UP) {
                        setOverlayFocusable(false)
                        if (!isOverlayCollapsed) {
                            isOverlayCollapsed = true
                            refreshOverlayUi()
                        }
                    }
                    return true
                }
                return super.dispatchKeyEvent(event)
            }
        }.apply {
            orientation = LinearLayout.VERTICAL
            clipToOutline = true
            background = LiquidGlassViewDrawable(
                fillColor = p.cardFill,
                cornerRadiusPx = dp(24).toFloat(),
                palette = p,
                strokeWidthPx = dp(1).toFloat(),
                drawOpticalGrid = true,
                gridStepPx = dp(48).toFloat()
            )
            elevation = dp(16).toFloat()
        }

        val inner = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(12), dp(14), dp(12))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        // Draggable Header Bar
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        val sparkleBadge = TextView(this).apply {
            text = "✦"
            setTextColor(p.readableAccent)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            gravity = Gravity.CENTER
            background = LiquidGlassViewDrawable(
                fillColor = p.softAccentFill,
                cornerRadiusPx = dp(15).toFloat(),
                palette = p,
                strokeWidthPx = dp(1).toFloat(),
                overrideStrokeColor = p.accentStroke
            )
            layoutParams = LinearLayout.LayoutParams(dp(30), dp(30)).apply {
                marginEnd = dp(9)
            }
        }
        sparkleBadgeView = sparkleBadge

        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }

        val titleTv = TextView(this).apply {
            text = "Gemini • Circle to Search"
            setTextColor(p.textPrimary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f)
            typeface = Typeface.DEFAULT_BOLD
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        titleView = titleTv

        val statusTv = TextView(this).apply {
            text = "Ready — tap Circle or Solve"
            setTextColor(p.textSecondary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        statusView = statusTv
        titleCol.addView(titleTv)
        titleCol.addView(statusTv)

        val miniCircleBtn = makeGlassPillButton("◯ Circle", primary = true) {
            openCircleToSearchSelector()
        }
        (miniCircleBtn.layoutParams as LinearLayout.LayoutParams).marginEnd = dp(6)
        miniCircleBtnView = miniCircleBtn

        val collapseBtn = makeGlassPillButton("⌄", primary = false) {
            isOverlayCollapsed = !isOverlayCollapsed
            if (isOverlayCollapsed) {
                setOverlayFocusable(false)
            }
            refreshOverlayUi()
        }
        collapseButtonView = collapseBtn

        val closeBtn = makeGlassPillButton("✕", danger = true) {
            stopSessionAndSelf()
        }
        (closeBtn.layoutParams as LinearLayout.LayoutParams).marginStart = dp(6)
        closeButtonView = closeBtn

        header.addView(sparkleBadge)
        header.addView(titleCol)
        header.addView(miniCircleBtn)
        header.addView(collapseBtn)
        header.addView(closeBtn)

        // Controls row: Circle Area, Solve Screen / Stop Solving, Copy, App
        val controls = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(10)
            }
        }
        controlsRow = controls

        val circleBtn = makeGlassPillButton("◯ Circle", primary = true) {
            openCircleToSearchSelector()
        }
        circleActionBtn = circleBtn

        val solveBtn = makeGlassPillButton("Solve Screen", primary = false) {
            if (ScreenAssistStateHolder.state.value.isAnalyzing) {
                cancelSolving()
            } else {
                triggerSolveNow(cropRegion = null)
            }
        }
        (solveBtn.layoutParams as LinearLayout.LayoutParams).marginStart = dp(6)
        solveActionBtn = solveBtn

        val copyBtn = makeGlassPillButton("Copy", primary = false) {
            val raw = ScreenAssistStateHolder.state.value.latestAnswer
            if (raw.isNotBlank()) {
                val clean = toCleanPlainText(raw)
                val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                clipboard?.setPrimaryClip(ClipData.newPlainText("Gemini Answer", clean))
                Toast.makeText(this, "Copied plain text", Toast.LENGTH_SHORT).show()
            }
        }
        (copyBtn.layoutParams as LinearLayout.LayoutParams).marginStart = dp(6)
        copyBtn.visibility = View.GONE
        copyActionBtn = copyBtn

        val openAppChip = makeGlassPillButton("App", primary = false) {
            val openIntent = Intent(this, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            runCatching { startActivity(openIntent) }
        }
        (openAppChip.layoutParams as LinearLayout.LayoutParams).marginStart = dp(6)
        openAppActionBtn = openAppChip

        controls.addView(circleBtn)
        controls.addView(solveBtn)
        controls.addView(copyBtn)
        controls.addView(openAppChip)

        // Draggable Liquid Glass Model Selector Slider (Auto, 4 Neon, 4 Hydrogen, 3.8 Flash)
        val modelSlider = LiquidGlassModelSliderView(
            context = this,
            initialPalette = p,
            onSelect = { choice -> handleOverlayModelSelect(choice) }
        ).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(36)
            ).apply {
                topMargin = dp(8)
            }
        }
        modelSliderView = modelSlider

        // Smart Model Recommendation Strip for Circle to Search
        val tipRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), dp(6), dp(8), dp(6))
            background = LiquidGlassViewDrawable(
                fillColor = p.tipFill,
                cornerRadiusPx = dp(12).toFloat(),
                palette = p,
                strokeWidthPx = dp(1).toFloat(),
                overrideStrokeColor = p.tipStroke
            )
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(6)
            }
        }
        val tipTv = TextView(this).apply {
            setTextColor(p.tipText)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        modelTipText = tipTv
        val tipBtn = TextView(this).apply {
            setTextColor(p.onAccent)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            minHeight = dp(26)
            setPadding(dp(9), dp(3), dp(9), dp(3))
            background = LiquidGlassViewDrawable(
                fillColor = p.accent,
                cornerRadiusPx = dp(999).toFloat(),
                palette = p,
                strokeWidthPx = dp(1).toFloat(),
                isPrimaryAccent = true
            )
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                marginStart = dp(8)
            }
            visibility = View.GONE
        }
        modelTipActionBtn = tipBtn
        tipRow.addView(tipTv)
        tipRow.addView(tipBtn)
        modelTipRow = tipRow

        // Staged Circled Area Preview Row (shown after circling while waiting for student to press Ask)
        val previewRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), dp(7), dp(10), dp(7))
            background = LiquidGlassViewDrawable(
                fillColor = p.softAccentFill,
                cornerRadiusPx = dp(14).toFloat(),
                palette = p,
                strokeWidthPx = dp(1).toFloat(),
                overrideStrokeColor = p.accentStroke
            )
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(8)
            }
            visibility = View.GONE
        }
        val previewThumb = ImageView(this).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            background = GradientDrawable().apply {
                setColor(p.backgroundBase)
                cornerRadius = dp(8).toFloat()
            }
            clipToOutline = true
            layoutParams = LinearLayout.LayoutParams(dp(56), dp(38)).apply {
                marginEnd = dp(10)
            }
        }
        stagedPreviewImage = previewThumb

        val previewTextCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val previewTitleTv = TextView(this).apply {
            text = "Circled area ready"
            setTextColor(p.textPrimary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
            typeface = Typeface.DEFAULT_BOLD
        }
        stagedPreviewTitleView = previewTitleTv
        val previewSubTv = TextView(this).apply {
            text = "Add a question below (optional) & tap Ask"
            setTextColor(p.textSecondary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
        }
        stagedPreviewSubtitleView = previewSubTv
        previewTextCol.addView(previewTitleTv)
        previewTextCol.addView(previewSubTv)

        val clearPreviewBtn = makeGlassPillButton("Clear", primary = false) {
            clearStagedSelection(refreshUi = true)
        }
        clearPreviewBtnView = clearPreviewBtn
        previewRow.addView(previewThumb)
        previewRow.addView(previewTextCol)
        previewRow.addView(clearPreviewBtn)
        stagedPreviewRow = previewRow

        // Spacious scrollable answer sheet
        val answersStack = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        answerContainer = answersStack

        val scroll = ScrollView(this).apply {
            isVerticalScrollBarEnabled = true
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = LiquidGlassViewDrawable(
                fillColor = p.panelFill,
                cornerRadiusPx = dp(16).toFloat(),
                palette = p,
                strokeWidthPx = dp(1).toFloat(),
                overrideStrokeColor = p.subtleStroke
            )
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(215)
            ).apply {
                topMargin = dp(8)
            }
            addView(answersStack)
        }
        answerScroll = scroll

        // Bottom Gemini Floating Ask Pill Bar (lets students type a follow-up question or ask about screen)
        val submitAskAction: () -> Unit = {
            if (ScreenAssistStateHolder.state.value.isAnalyzing) {
                cancelSolving()
            } else {
                val question = askInputView?.text?.toString().orEmpty().trim()
                askInputView?.setText("")
                val useCrop = hasPendingCircledArea && activeCropRegion != null && stagedCroppedBitmap != null
                triggerSolveNow(
                    cropRegion = if (useCrop) activeCropRegion else null,
                    customQuestion = question,
                    useStagedBitmap = useCrop,
                    keepStagedPreview = useCrop
                )
            }
        }

        val askRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(12), dp(5), dp(6), dp(5))
            background = LiquidGlassViewDrawable(
                fillColor = p.inputFill,
                cornerRadiusPx = dp(999).toFloat(),
                palette = p,
                strokeWidthPx = dp(1).toFloat(),
                overrideStrokeColor = p.accentStroke
            )
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(8)
            }
        }
        askBarRow = askRow

        val askInput = EditText(this).apply {
            hint = "Ask about this screen…"
            setHintTextColor(p.textMuted)
            setTextColor(p.textPrimary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            background = null
            maxLines = 2
            imeOptions = EditorInfo.IME_ACTION_SEND
            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            setPadding(dp(2), dp(6), dp(8), dp(6))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnTouchListener { v, event ->
                if (event.actionMasked == MotionEvent.ACTION_DOWN) {
                    setOverlayFocusable(true)
                    v.requestFocus()
                    mainHandler.post {
                        val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
                        imm?.showSoftInput(v, InputMethodManager.SHOW_IMPLICIT)
                    }
                }
                false
            }
            setOnEditorActionListener { _, actionId, event ->
                val isEnterKey = event != null &&
                    event.keyCode == KeyEvent.KEYCODE_ENTER &&
                    event.action == KeyEvent.ACTION_DOWN
                if (actionId == EditorInfo.IME_ACTION_SEND ||
                    actionId == EditorInfo.IME_ACTION_DONE ||
                    actionId == EditorInfo.IME_NULL ||
                    isEnterKey
                ) {
                    submitAskAction()
                    true
                } else {
                    false
                }
            }
            setOnKeyListener { _, keyCode, event ->
                if (keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_UP) {
                    submitAskAction()
                    true
                } else {
                    false
                }
            }
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
                override fun afterTextChanged(s: Editable?) {
                    updateAskSubmitButtonStyle()
                    refreshModelSelectorUi()
                }
            })
        }
        askInputView = askInput

        val askBtn = makeGlassPillButton("Ask", primary = true) {
            submitAskAction()
        }
        askSubmitBtn = askBtn

        askRow.addView(askInput)
        askRow.addView(askBtn)

        inner.addView(header)
        inner.addView(controls)
        inner.addView(modelSlider)
        inner.addView(tipRow)
        inner.addView(previewRow)
        inner.addView(scroll)
        inner.addView(askRow)
        card.addView(inner)

        card.setOnTouchListener { _, event ->
            if (event.actionMasked == MotionEvent.ACTION_OUTSIDE && isOverlayFocusable) {
                setOverlayFocusable(false)
            }
            false
        }

        val windowType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val initialWidthPx = if (isOverlayCollapsed) {
            min((screenWidthPx * 0.88f).roundToInt(), dp(308))
        } else {
            expandedWidthPx
        }

        val params = WindowManager.LayoutParams(
            initialWidthPx,
            WindowManager.LayoutParams.WRAP_CONTENT,
            windowType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = max(0, (screenWidthPx - initialWidthPx) / 2)
            y = dp(76)
        }

        // Allow dragging the floating Gemini card smoothly by its header
        var dragStartX = 0
        var dragStartY = 0
        var touchStartX = 0f
        var touchStartY = 0f
        header.setOnTouchListener { _, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    dragStartX = params.x
                    dragStartY = params.y
                    touchStartX = event.rawX
                    touchStartY = event.rawY
                    true
                }

                MotionEvent.ACTION_MOVE -> {
                    params.x = (dragStartX + (event.rawX - touchStartX)).roundToInt()
                        .coerceIn(0, max(0, screenWidthPx - card.width))
                    params.y = (dragStartY + (event.rawY - touchStartY)).roundToInt()
                        .coerceIn(dp(24), max(dp(24), screenHeightPx - dp(80)))
                    runCatching { windowManager.updateViewLayout(card, params) }
                    true
                }

                else -> false
            }
        }

        try {
            windowManager.addView(card, params)
            overlayRoot = card
            overlayParams = params
        } catch (e: Exception) {
            Log.w(TAG, "Could not attach floating overlay", e)
        }
    }

    private fun applyGlassPillStyle(
        view: TextView,
        primary: Boolean = false,
        danger: Boolean = false,
        dangerStrong: Boolean = false
    ) {
        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()
        val p = currentPalette
        when {
            dangerStrong -> {
                view.setTextColor(Color.WHITE)
                view.background = LiquidGlassViewDrawable(
                    fillColor = p.dangerStrongBg,
                    cornerRadiusPx = dp(999).toFloat(),
                    palette = p,
                    strokeWidthPx = dp(1).toFloat(),
                    overrideStrokeColor = p.dangerStroke,
                    isPrimaryAccent = true
                )
            }
            danger -> {
                view.setTextColor(p.dangerFg)
                view.background = LiquidGlassViewDrawable(
                    fillColor = p.dangerBg,
                    cornerRadiusPx = dp(999).toFloat(),
                    palette = p,
                    strokeWidthPx = dp(1).toFloat(),
                    overrideStrokeColor = p.dangerStroke
                )
            }
            primary -> {
                view.setTextColor(p.onAccent)
                view.background = LiquidGlassViewDrawable(
                    fillColor = p.accent,
                    cornerRadiusPx = dp(999).toFloat(),
                    palette = p,
                    strokeWidthPx = dp(1).toFloat(),
                    isPrimaryAccent = true
                )
            }
            else -> {
                view.setTextColor(p.textPrimary)
                view.background = LiquidGlassViewDrawable(
                    fillColor = p.pillFill,
                    cornerRadiusPx = dp(999).toFloat(),
                    palette = p,
                    strokeWidthPx = dp(1).toFloat()
                )
            }
        }
    }

    private fun makeGlassPillButton(
        label: String,
        primary: Boolean = false,
        danger: Boolean = false,
        onClick: () -> Unit
    ): TextView {
        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()
        return TextView(this).apply {
            text = label
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            minHeight = dp(34)
            setPadding(dp(12), dp(6), dp(12), dp(6))
            applyGlassPillStyle(this, primary = primary, danger = danger)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            setOnClickListener { onClick() }
        }
    }

    private fun applyThemeToOverlay() {
        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()
        val p = currentPalette

        overlayRoot?.background = LiquidGlassViewDrawable(
            fillColor = p.cardFill,
            cornerRadiusPx = dp(24).toFloat(),
            palette = p,
            strokeWidthPx = dp(1).toFloat(),
            drawOpticalGrid = true,
            gridStepPx = dp(48).toFloat()
        )
        sparkleBadgeView?.apply {
            setTextColor(p.readableAccent)
            background = LiquidGlassViewDrawable(
                fillColor = p.softAccentFill,
                cornerRadiusPx = dp(15).toFloat(),
                palette = p,
                strokeWidthPx = dp(1).toFloat(),
                overrideStrokeColor = p.accentStroke
            )
        }
        titleView?.setTextColor(p.textPrimary)
        statusView?.setTextColor(p.textSecondary)
        miniCircleBtnView?.let { applyGlassPillStyle(it, primary = true) }
        collapseButtonView?.let { applyGlassPillStyle(it, primary = false) }
        closeButtonView?.let { applyGlassPillStyle(it, danger = true) }
        circleActionBtn?.let { applyGlassPillStyle(it, primary = true) }
        copyActionBtn?.let { applyGlassPillStyle(it, primary = false) }
        openAppActionBtn?.let { applyGlassPillStyle(it, primary = false) }
        clearPreviewBtnView?.let { applyGlassPillStyle(it, primary = false) }
        stagedPreviewRow?.background = LiquidGlassViewDrawable(
            fillColor = p.softAccentFill,
            cornerRadiusPx = dp(14).toFloat(),
            palette = p,
            strokeWidthPx = dp(1).toFloat(),
            overrideStrokeColor = p.accentStroke
        )
        stagedPreviewImage?.background = GradientDrawable().apply {
            setColor(p.backgroundBase)
            cornerRadius = dp(8).toFloat()
        }
        stagedPreviewTitleView?.setTextColor(p.textPrimary)
        stagedPreviewSubtitleView?.setTextColor(p.textSecondary)
        answerScroll?.background = LiquidGlassViewDrawable(
            fillColor = p.panelFill,
            cornerRadiusPx = dp(16).toFloat(),
            palette = p,
            strokeWidthPx = dp(1).toFloat(),
            overrideStrokeColor = p.subtleStroke
        )
        askBarRow?.background = LiquidGlassViewDrawable(
            fillColor = p.inputFill,
            cornerRadiusPx = dp(999).toFloat(),
            palette = p,
            strokeWidthPx = dp(1).toFloat(),
            overrideStrokeColor = p.accentStroke
        )
        askInputView?.apply {
            setHintTextColor(p.textMuted)
            setTextColor(p.textPrimary)
        }
        modelTipText?.setTextColor(p.tipText)
        modelTipActionBtn?.let { applyGlassPillStyle(it, primary = true) }

        selectorBannerView?.background = LiquidGlassViewDrawable(
            fillColor = p.cardFill,
            cornerRadiusPx = dp(999).toFloat(),
            palette = p,
            strokeWidthPx = dp(1).toFloat()
        )
        selectorHintView?.setTextColor(p.textPrimary)
        selectorCancelBtnView?.let { applyGlassPillStyle(it, primary = false) }
        selectorLassoView?.updatePalette(p)

        lastRenderedAnswerKey = ""
        refreshOverlayUi()
    }

    private fun populateAnswerViews(state: ScreenAssistUiState) {
        val container = answerContainer ?: return
        val p = currentPalette
        val key = "${state.isAnalyzing}|${state.errorMessage}|${state.latestAnswer}|${currentThemeConfig.hashCode()}"
        if (key == lastRenderedAnswerKey) return
        lastRenderedAnswerKey = key

        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()

        container.removeAllViews()

        when {
            !state.errorMessage.isNullOrBlank() -> {
                container.addView(
                    TextView(this).apply {
                        text = state.errorMessage
                        setTextColor(p.dangerFg)
                        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
                    }
                )
            }

            state.isAnalyzing -> {
                container.addView(
                    TextView(this).apply {
                        text = if (state.hasCustomRegion) {
                            "✦ Solving your circled area… Tap Stop Solving anytime."
                        } else {
                            "✦ Solving everything on screen… Tap Stop Solving anytime."
                        }
                        setTextColor(p.readableAccent)
                        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
                        setLineSpacing(dp(2).toFloat(), 1.2f)
                    }
                )
            }

            state.latestAnswer.isNotBlank() -> {
                val lines = state.latestAnswer.replace("\r\n", "\n").split("\n")
                for (rawLine in lines) {
                    val trimmed = rawLine.trim()
                    if (trimmed.isEmpty()) continue

                    if (trimmed.startsWith("✅")) {
                        val answerOnly = trimmed.removePrefix("✅").trim()
                        // If a line is purely a question ending with ?, don't highlight it as an answer
                        if (answerOnly.endsWith("?") && answerOnly.length < 180) {
                            container.addView(
                                TextView(this).apply {
                                    text = cleanMarkdownLine(answerOnly)
                                    setTextColor(p.textSecondary)
                                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
                                    typeface = Typeface.DEFAULT_BOLD
                                    setPadding(0, dp(4), 0, dp(4))
                                }
                            )
                            continue
                        }

                        // Highlight ONLY the answer card; keep ✅ separate so selecting text copies pure plain text
                        val highlightRow = LinearLayout(this).apply {
                            orientation = LinearLayout.HORIZONTAL
                            setPadding(dp(11), dp(9), dp(11), dp(9))
                            background = LiquidGlassViewDrawable(
                                fillColor = p.answerHighlightBg,
                                cornerRadiusPx = dp(12).toFloat(),
                                palette = p,
                                strokeWidthPx = dp(1).toFloat(),
                                overrideStrokeColor = p.answerHighlightStroke
                            )
                            layoutParams = LinearLayout.LayoutParams(
                                LinearLayout.LayoutParams.MATCH_PARENT,
                                LinearLayout.LayoutParams.WRAP_CONTENT
                            ).apply {
                                bottomMargin = dp(8)
                            }
                        }

                        val badgeTv = TextView(this).apply {
                            text = "✅"
                            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
                            setPadding(0, 0, dp(7), 0)
                        }
                        val answerTv = TextView(this).apply {
                            text = cleanMarkdownLine(answerOnly)
                            setTextColor(p.answerHighlightText)
                            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
                            typeface = Typeface.DEFAULT_BOLD
                            setLineSpacing(dp(2).toFloat(), 1.18f)
                            setTextIsSelectable(true)
                            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                        }
                        highlightRow.addView(badgeTv)
                        highlightRow.addView(answerTv)
                        container.addView(highlightRow)
                    } else {
                        val isHeading = trimmed.startsWith("#")
                        val display = cleanMarkdownLine(trimmed.replace(Regex("^#{1,6}\\s+"), ""))
                        container.addView(
                            TextView(this).apply {
                                text = display
                                setTextColor(if (isHeading) p.readableAccent else p.textPrimary)
                                setTextSize(TypedValue.COMPLEX_UNIT_SP, if (isHeading) 14f else 13.5f)
                                if (isHeading) typeface = Typeface.DEFAULT_BOLD
                                setLineSpacing(dp(2).toFloat(), 1.18f)
                                setTextIsSelectable(true)
                                layoutParams = LinearLayout.LayoutParams(
                                    LinearLayout.LayoutParams.MATCH_PARENT,
                                    LinearLayout.LayoutParams.WRAP_CONTENT
                                ).apply {
                                    bottomMargin = dp(6)
                                }
                            }
                        )
                    }
                }
            }

            else -> {
                container.addView(
                    TextView(this).apply {
                        text = "Tap ◯ Circle to circle any question on screen (math, English, multiple choice, code, diagrams, or anything else), or tap Solve Screen."
                        setTextColor(p.textSecondary)
                        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
                        setLineSpacing(dp(2).toFloat(), 1.2f)
                    }
                )
            }
        }
    }

    private fun cleanMarkdownLine(line: String): String =
        line
            .replace(Regex("\\*\\*(.*?)\\*\\*"), "$1")
            .replace(Regex("__(.*?)__"), "$1")
            .replace(Regex("`([^`]+)`"), "$1")
            .trim()

    private fun toCleanPlainText(raw: String): String =
        raw.replace("\r\n", "\n")
            .lines()
            .joinToString("\n") { line ->
                cleanMarkdownLine(
                    line.replace(Regex("^\\s*✅\\s*"), "")
                        .replace(Regex("^\\s*#{1,6}\\s+"), "")
                )
            }
            .replace(Regex("\n{3,}"), "\n\n")
            .trim()

    private fun updateAskSubmitButtonStyle() {
        val state = ScreenAssistStateHolder.state.value
        val hasTypedQuestion = !askInputView?.text?.toString().isNullOrBlank()
        val isPendingCircle = hasPendingCircledArea && activeCropRegion != null
        askSubmitBtn?.apply {
            text = when {
                state.isAnalyzing -> "■ Stop"
                isPendingCircle || hasTypedQuestion -> "Ask"
                else -> "Solve"
            }
            applyGlassPillStyle(
                view = this,
                primary = !state.isAnalyzing,
                dangerStrong = state.isAnalyzing
            )
        }
    }

    private fun handleOverlayModelSelect(choice: AiModelChoice) {
        val access = ScreenAssistStateHolder.latestAiAccessStatus
        if (!choice.isAllowedFor(access)) {
            val reqOpt = choice.requiredPaymentOption()
            activeModelToast?.cancel()
            activeModelToast = Toast.makeText(
                this,
                "${choice.fullLabel} requires ${reqOpt.displayName} (HK$${reqOpt.priceHkd}). Open DueToday to add it.",
                Toast.LENGTH_SHORT
            ).also { it.show() }
            return
        }
        saveSelectedAiModel(this, choice)
        ScreenAssistStateHolder.setSelectedModel(choice)
        refreshModelSelectorUi()
        activeModelToast?.cancel()
        activeModelToast = Toast.makeText(this, "Circle to Search model: ${choice.shortLabel}", Toast.LENGTH_SHORT)
            .also { it.show() }
    }

    private fun refreshModelSelectorUi() {
        val access = ScreenAssistStateHolder.latestAiAccessStatus
        val currentSelected = loadSelectedAiModel(this).effectiveFor(access)
        val typedQuestion = askInputView?.text?.toString().orEmpty()
        val rec = recommendCircleToSearchModel(
            selectedModel = currentSelected,
            accessStatus = access,
            questionText = typedQuestion
        )
        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()
        val p = currentPalette

        val sliderSegments = AiModelChoice.entries.map { choice ->
            val allowed = choice.isAllowedFor(access)
            val isSelected = choice == currentSelected
            val isRecommended = rec.isUpgradeTip && choice == rec.recommendedChoice && !isSelected
            val shortName = when (choice) {
                AiModelChoice.AUTO -> "Auto"
                AiModelChoice.NEON -> "4 Neon"
                AiModelChoice.HYDROGEN -> "4 Hydro"
                AiModelChoice.FLASH_38 -> "3.8 Flash"
            }
            val prefix = when {
                !allowed -> "🔒 "
                isRecommended -> "★ "
                choice == AiModelChoice.AUTO && isSelected -> "✦ "
                else -> ""
            }
            ModelSliderSegment(
                choice = choice,
                label = "$prefix$shortName",
                allowed = allowed,
                recommended = isRecommended
            )
        }
        val activeIdx = AiModelChoice.entries.indexOf(currentSelected).coerceAtLeast(0)
        modelSliderView?.updatePalette(p)
        modelSliderView?.setSegments(sliderSegments, activeIdx)

        modelTipText?.setTextColor(p.tipText)
        modelTipText?.text = "✦ ${rec.message}"
        modelTipRow?.background = LiquidGlassViewDrawable(
            fillColor = if (rec.isUpgradeTip) p.tipUpgradeFill else p.tipFill,
            cornerRadiusPx = dp(12).toFloat(),
            palette = p,
            strokeWidthPx = dp(1).toFloat(),
            overrideStrokeColor = if (rec.isUpgradeTip) p.tipUpgradeStroke else p.tipStroke
        )
        val actionLabel = rec.actionLabel
        val tipBtn = modelTipActionBtn
        if (tipBtn != null) {
            if (!actionLabel.isNullOrBlank()) {
                val targetChoice = when (actionLabel) {
                    "Use Auto" -> AiModelChoice.AUTO
                    "4 Neon", "Use 4 Neon" -> AiModelChoice.NEON
                    "Use 4 Hydrogen" -> AiModelChoice.HYDROGEN
                    "Use 3.8 Flash" -> AiModelChoice.FLASH_38
                    else -> rec.recommendedChoice
                }
                tipBtn.text = actionLabel
                applyGlassPillStyle(tipBtn, primary = true)
                tipBtn.visibility = View.VISIBLE
                tipBtn.setOnClickListener {
                    handleOverlayModelSelect(targetChoice)
                }
            } else {
                tipBtn.visibility = View.GONE
            }
        }
    }

    private fun refreshOverlayUi() {
        val state = ScreenAssistStateHolder.state.value
        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()

        val isPendingCircle = hasPendingCircledArea && activeCropRegion != null

        titleView?.text = if (isOverlayCollapsed) {
            if (state.isAnalyzing) "Solving…" else "Circle Search"
        } else {
            "Gemini • Circle to Search"
        }
        statusView?.visibility = if (isOverlayCollapsed) View.GONE else View.VISIBLE
        statusView?.text = state.statusText.ifBlank { "Tap ◯ Circle to search screen" }
        miniCircleBtnView?.visibility = if (isOverlayCollapsed) View.VISIBLE else View.GONE
        collapseButtonView?.text = if (isOverlayCollapsed) "⌄" else "Mini"
        controlsRow?.visibility = if (isOverlayCollapsed) View.GONE else View.VISIBLE
        modelSliderView?.visibility = if (isOverlayCollapsed) View.GONE else View.VISIBLE
        modelTipRow?.visibility = if (isOverlayCollapsed) View.GONE else View.VISIBLE
        stagedPreviewRow?.visibility = if (!isOverlayCollapsed && isPendingCircle) View.VISIBLE else View.GONE
        answerScroll?.visibility = if (isOverlayCollapsed) View.GONE else View.VISIBLE
        askBarRow?.visibility = if (isOverlayCollapsed) View.GONE else View.VISIBLE

        stagedPreviewTitleView?.text = when {
            state.isAnalyzing -> "Solving circled area…"
            state.latestAnswer.isBlank() -> "Circled area ready"
            else -> "Circled area"
        }
        stagedPreviewSubtitleView?.text = "Type a question (optional) & press Enter or Ask"

        if (isPendingCircle && stagedCroppedBitmap != null && !stagedCroppedBitmap!!.isRecycled) {
            stagedPreviewImage?.setImageBitmap(stagedCroppedBitmap)
        } else {
            stagedPreviewImage?.setImageBitmap(null)
        }

        askInputView?.hint = if (isPendingCircle) {
            "Ask about circled area (or press Ask)…"
        } else {
            "Ask about this screen…"
        }

        solveActionBtn?.apply {
            text = if (state.isAnalyzing) "■ Stop Solving" else "Solve Screen"
            applyGlassPillStyle(
                view = this,
                primary = false,
                dangerStrong = state.isAnalyzing
            )
        }
        copyActionBtn?.visibility = if (!state.isAnalyzing && state.latestAnswer.isNotBlank()) {
            View.VISIBLE
        } else {
            View.GONE
        }

        refreshModelSelectorUi()
        updateAskSubmitButtonStyle()
        populateAnswerViews(state)

        val params = overlayParams
        val root = overlayRoot
        if (params != null && root != null) {
            val expandedWidthPx = min((screenWidthPx * 0.92f).roundToInt(), dp(410))
            val minimizedWidthPx = min((screenWidthPx * 0.88f).roundToInt(), dp(308))
            params.width = if (isOverlayCollapsed) minimizedWidthPx else expandedWidthPx
            runCatching { windowManager.updateViewLayout(root, params) }
        }
    }

    private fun removeOverlay() {
        setOverlayFocusable(false)
        clearStagedSelection(refreshUi = false)
        removeSelectorOverlay()
        val view = overlayRoot ?: return
        runCatching { windowManager.removeView(view) }
        overlayRoot = null
        overlayParams = null
        activeModelToast?.cancel()
        activeModelToast = null
        sparkleBadgeView = null
        titleView = null
        statusView = null
        answerContainer = null
        answerScroll = null
        controlsRow = null
        modelSliderView = null
        modelTipRow = null
        modelTipText = null
        modelTipActionBtn = null
        stagedPreviewRow = null
        stagedPreviewImage = null
        stagedPreviewTitleView = null
        stagedPreviewSubtitleView = null
        clearPreviewBtnView = null
        askBarRow = null
        askInputView = null
        askSubmitBtn = null
        miniCircleBtnView = null
        circleActionBtn = null
        solveActionBtn = null
        copyActionBtn = null
        openAppActionBtn = null
        collapseButtonView = null
        closeButtonView = null
        isOverlayFocusable = false
        lastRenderedAnswerKey = ""
    }

    private fun teardownProjectionOnly() {
        activeAnalyzeJob?.cancel()
        activeAnalyzeJob = null
        runCatching { virtualDisplay?.release() }
        virtualDisplay = null
        runCatching { imageReader?.close() }
        imageReader = null
        runCatching {
            mediaProjection?.unregisterCallback(projectionCallback)
            mediaProjection?.stop()
        }
        mediaProjection = null
    }

    private fun stopSessionAndSelf() {
        activeAnalyzeJob?.cancel()
        activeAnalyzeJob = null
        clearStagedSelection(refreshUi = false)
        teardownProjectionOnly()
        removeOverlay()
        ScreenAssistStateHolder.resetStopped()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        authStateListener?.let { listener ->
            runCatching { Firebase.auth.removeAuthStateListener(listener) }
        }
        authStateListener = null
        activeAnalyzeJob?.cancel()
        activeAnalyzeJob = null
        clearStagedSelection(refreshUi = false)
        teardownProjectionOnly()
        removeOverlay()
        ScreenAssistStateHolder.resetStopped()
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java) ?: return
            val channel = NotificationChannel(
                CHANNEL_ID,
                "DueToday Gemini Circle to Search",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Active while DueToday Gemini Live screen sharing is running."
                setShowBadge(false)
            }
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(contentText: String): Notification {
        val openAppPending = PendingIntent.getActivity(
            this,
            10,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_NEW_TASK
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val circlePending = PendingIntent.getService(
            this,
            11,
            Intent(this, ScreenAssistService::class.java).apply { action = ACTION_OPEN_CIRCLE_PICKER },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stopPending = PendingIntent.getService(
            this,
            12,
            Intent(this, ScreenAssistService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Gemini Circle to Search Active")
            .setContentText(contentText)
            .setStyle(NotificationCompat.BigTextStyle().bigText(contentText))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(openAppPending)
            .addAction(0, "Circle Area", circlePending)
            .addAction(0, "Stop", stopPending)
            .build()
    }

    private fun updateNotification(contentText: String) {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        runCatching { manager.notify(NOTIF_ID, buildNotification(contentText)) }
    }

    /**
     * Full-screen translucent Circle-to-Search canvas that lets the user draw a glowing
     * Gemini circle, scribble, or drag around any question on screen.
     */
    private class CircleLassoOverlayView(
        context: Context,
        initialPalette: OverlayGlassPalette,
        private val onRegionSelected: (RectF?) -> Unit
    ) : View(context) {

        private var palette: OverlayGlassPalette = initialPalette
        private val path = Path()
        private var minX = Float.MAX_VALUE
        private var minY = Float.MAX_VALUE
        private var maxX = Float.MIN_VALUE
        private var maxY = Float.MIN_VALUE
        private var hasMoved = false

        private val scrimPaint = Paint().apply {
            color = palette.lassoScrim
            style = Paint.Style.FILL
        }

        private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 22f
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
            alpha = 185
        }

        private val corePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 7f
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
            color = palette.lassoCore
        }

        fun updatePalette(next: OverlayGlassPalette) {
            palette = next
            scrimPaint.color = next.lassoScrim
            corePaint.color = next.lassoCore
            rebuildGlowShader(width, height)
            invalidate()
        }

        private fun rebuildGlowShader(w: Int, h: Int) {
            if (w > 0 && h > 0) {
                glowPaint.shader = LinearGradient(
                    0f,
                    0f,
                    w.toFloat(),
                    h.toFloat(),
                    palette.lassoGradient,
                    null,
                    Shader.TileMode.CLAMP
                )
            }
        }

        override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
            super.onSizeChanged(w, h, oldw, oldh)
            rebuildGlowShader(w, h)
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), scrimPaint)
            if (hasMoved) {
                canvas.drawPath(path, glowPaint)
                canvas.drawPath(path, corePaint)
            }
        }

        override fun onTouchEvent(event: MotionEvent): Boolean {
            val x = event.x.coerceIn(0f, width.toFloat())
            val y = event.y.coerceIn(0f, height.toFloat())
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    path.reset()
                    path.moveTo(x, y)
                    minX = x
                    maxX = x
                    minY = y
                    maxY = y
                    hasMoved = false
                    invalidate()
                    return true
                }

                MotionEvent.ACTION_MOVE -> {
                    path.lineTo(x, y)
                    minX = min(minX, x)
                    maxX = max(maxX, x)
                    minY = min(minY, y)
                    maxY = max(maxY, y)
                    hasMoved = true
                    invalidate()
                    return true
                }

                MotionEvent.ACTION_UP -> {
                    if (!hasMoved || width <= 0 || height <= 0) {
                        onRegionSelected(null)
                        return true
                    }
                    val padX = width * 0.025f
                    val padY = height * 0.02f
                    val left = ((minX - padX) / width.toFloat()).coerceIn(0f, 1f)
                    val top = ((minY - padY) / height.toFloat()).coerceIn(0f, 1f)
                    val right = ((maxX + padX) / width.toFloat()).coerceIn(left, 1f)
                    val bottom = ((maxY + padY) / height.toFloat()).coerceIn(top, 1f)
                    if ((right - left) < 0.04f || (bottom - top) < 0.03f) {
                        onRegionSelected(null)
                    } else {
                        onRegionSelected(RectF(left, top, right, bottom))
                    }
                    return true
                }

                MotionEvent.ACTION_CANCEL -> {
                    onRegionSelected(null)
                    return true
                }
            }
            return super.onTouchEvent(event)
        }
    }

    companion object {
        private const val TAG = "ScreenAssistService"
        private const val CHANNEL_ID = "duetoday_live_screen"
        private const val NOTIF_ID = 4108
        private const val MAX_CAPTURE_EDGE_PX = 1280

        const val ACTION_START = "com.example.action.SCREEN_ASSIST_START"
        const val ACTION_SCAN_NOW = "com.example.action.SCREEN_ASSIST_SCAN_NOW"
        const val ACTION_CANCEL_SOLVE = "com.example.action.SCREEN_ASSIST_CANCEL_SOLVE"
        const val ACTION_OPEN_CIRCLE_PICKER = "com.example.action.SCREEN_ASSIST_CIRCLE_PICKER"
        const val ACTION_STOP = "com.example.action.SCREEN_ASSIST_STOP"
        const val EXTRA_RESULT_CODE = "extra_result_code"
        const val EXTRA_RESULT_DATA = "extra_result_data"

        fun start(context: Context, resultCode: Int, data: Intent) {
            val intent = Intent(context, ScreenAssistService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_RESULT_CODE, resultCode)
                putExtra(EXTRA_RESULT_DATA, data)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun scanNow(context: Context) {
            val intent = Intent(context, ScreenAssistService::class.java).apply {
                action = ACTION_SCAN_NOW
            }
            context.startService(intent)
        }

        fun cancelSolve(context: Context) {
            val intent = Intent(context, ScreenAssistService::class.java).apply {
                action = ACTION_CANCEL_SOLVE
            }
            context.startService(intent)
        }

        fun openCirclePicker(context: Context) {
            val intent = Intent(context, ScreenAssistService::class.java).apply {
                action = ACTION_OPEN_CIRCLE_PICKER
            }
            context.startService(intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, ScreenAssistService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }
    }
}
