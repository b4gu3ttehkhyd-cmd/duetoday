package com.example.ai

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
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
import android.text.TextUtils
import android.util.DisplayMetrics
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.example.MainActivity
import com.example.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Foreground mediaProjection service that watches the student's screen with explicit user consent,
 * automatically detects when new questions appear, solves them with Gemini, and displays the
 * answers in a draggable, collapsible DueToday floating card (and in the ongoing notification).
 */
class ScreenAssistService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mainHandler = Handler(Looper.getMainLooper())
    private lateinit var studyAssistant: GeminiStudyAssistant
    private lateinit var windowManager: WindowManager

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var watchJob: Job? = null
    private var activeAnalyzeJob: Job? = null

    private var screenWidthPx = 1080
    private var screenHeightPx = 2340
    private var screenDensityDpi = 320
    private var captureWidth = 720
    private var captureHeight = 1560

    private var lastAnalyzedLuma: IntArray? = null
    private var lastObservedLuma: IntArray? = null
    private var lastScanCompletedMs = 0L

    // Floating overlay UI references
    private var overlayRoot: View? = null
    private var overlayParams: WindowManager.LayoutParams? = null
    private var statusView: TextView? = null
    private var answerView: TextView? = null
    private var answerScroll: ScrollView? = null
    private var controlsRow: LinearLayout? = null
    private var autoChipView: TextView? = null
    private var scanChipView: TextView? = null
    private var collapseButtonView: TextView? = null
    private var isOverlayCollapsed = false

    private val projectionCallback = object : MediaProjection.Callback() {
        override fun onStop() {
            mainHandler.post {
                stopSessionAndSelf()
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        studyAssistant = GeminiStudyAssistant(applicationContext)
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        ensureNotificationChannel()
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
                    triggerScanNow(manual = true)
                }
            }

            ACTION_TOGGLE_AUTO -> {
                toggleAutoMode()
            }

            ACTION_STOP -> {
                stopSessionAndSelf()
            }
        }
        return START_NOT_STICKY
    }

    private fun startProjectionSession(resultCode: Int, resultData: Intent) {
        // Android 14+ requires startForeground with FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
        // BEFORE acquiring MediaProjection.
        val initialNotif = buildNotification("Watching screen for questions…")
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

        lastAnalyzedLuma = null
        lastObservedLuma = null
        lastScanCompletedMs = 0L

        ScreenAssistStateHolder.update {
            it.copy(
                isRunning = true,
                isAnalyzing = false,
                statusText = "Watching screen…",
                errorMessage = null
            )
        }

        attachOverlayIfPermitted()
        refreshOverlayUi()

        watchJob?.cancel()
        watchJob = serviceScope.launch {
            delay(1200L)
            if (isActive && ScreenAssistStateHolder.state.value.autoSolve) {
                triggerScanNow(manual = false)
            }
            while (isActive) {
                delay(WATCH_POLL_INTERVAL_MS)
                val current = ScreenAssistStateHolder.state.value
                if (!current.isRunning || !current.autoSolve || current.isAnalyzing) continue
                if (System.currentTimeMillis() - lastScanCompletedMs < MIN_AUTO_COOLDOWN_MS) continue

                val candidate = withContext(Dispatchers.Default) { grabMaskedFrameBitmap() } ?: continue
                val luma = withContext(Dispatchers.Default) { computeLumaGrid(candidate) }
                val prevAnalyzed = lastAnalyzedLuma
                val prevObserved = lastObservedLuma
                lastObservedLuma = luma

                val diffFromAnalyzed = if (prevAnalyzed != null) meanAbsDiff(luma, prevAnalyzed) else 255f
                val diffFromPrevPoll = if (prevObserved != null) meanAbsDiff(luma, prevObserved) else 0f

                if (diffFromAnalyzed >= CHANGE_DIFF_THRESHOLD && diffFromPrevPoll < 15f) {
                    analyzeBitmap(candidate, luma)
                } else {
                    candidate.recycle()
                }
            }
        }
    }

    private fun toggleAutoMode() {
        val nextAuto = !ScreenAssistStateHolder.state.value.autoSolve
        ScreenAssistStateHolder.update {
            it.copy(
                autoSolve = nextAuto,
                statusText = when {
                    it.isAnalyzing -> it.statusText
                    nextAuto -> "Watching screen…"
                    else -> "Auto paused (tap Scan)"
                }
            )
        }
        refreshOverlayUi()
    }

    private fun triggerScanNow(manual: Boolean) {
        if (ScreenAssistStateHolder.state.value.isAnalyzing) return
        serviceScope.launch {
            val bitmap = withContext(Dispatchers.Default) { grabMaskedFrameBitmap() }
            if (bitmap == null) {
                if (manual) {
                    ScreenAssistStateHolder.update {
                        it.copy(statusText = "Waiting for screen frame…")
                    }
                    refreshOverlayUi()
                }
                return@launch
            }
            val luma = withContext(Dispatchers.Default) { computeLumaGrid(bitmap) }
            analyzeBitmap(bitmap, luma)
        }
    }

    private fun analyzeBitmap(bitmap: Bitmap, luma: IntArray) {
        activeAnalyzeJob?.cancel()
        lastAnalyzedLuma = luma
        lastObservedLuma = luma

        ScreenAssistStateHolder.update {
            it.copy(
                isAnalyzing = true,
                statusText = "Reading screen & solving…",
                errorMessage = null
            )
        }
        refreshOverlayUi()
        updateNotification("Reading screen & solving…")

        activeAnalyzeJob = serviceScope.launch {
            try {
                val answer = withContext(Dispatchers.IO) {
                    studyAssistant.analyzeScreenFrame(
                        bitmap = bitmap,
                        syncedWorkspaceContext = ScreenAssistStateHolder.latestWorkspaceContext
                    )
                }
                if (!ScreenAssistStateHolder.state.value.isRunning) return@launch
                ScreenAssistStateHolder.update {
                    it.copy(
                        isAnalyzing = false,
                        latestAnswer = answer,
                        errorMessage = null,
                        updatedAtMillis = System.currentTimeMillis(),
                        statusText = if (it.autoSolve) "Watching for changes…" else "Ready (tap Scan)"
                    )
                }
                val summaryLine = answer.lineSequence().firstOrNull { it.isNotBlank() }
                    ?: "Answers updated"
                updateNotification(summaryLine.take(120))
            } catch (e: Exception) {
                Log.w(TAG, "Screen solve failed", e)
                if (!ScreenAssistStateHolder.state.value.isRunning) return@launch
                ScreenAssistStateHolder.update {
                    it.copy(
                        isAnalyzing = false,
                        errorMessage = e.message ?: "Could not solve screen right now.",
                        statusText = "Scan failed — tap Scan"
                    )
                }
                updateNotification("Scan failed — tap Scan in overlay")
            } finally {
                bitmap.recycle()
                lastScanCompletedMs = System.currentTimeMillis()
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

    private fun grabMaskedFrameBitmap(): Bitmap? {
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
            val cropped = Bitmap.createBitmap(rawBitmap, 0, 0, captureWidth, captureHeight)
            if (cropped !== rawBitmap) {
                rawBitmap.recycle()
            }

            // Mask out our own floating DueToday card on the captured copy so Gemini never
            // reads its own previous answers and the user experiences zero screen flicker.
            val overlay = overlayRoot
            val params = overlayParams
            if (overlay != null && params != null && overlay.width > 0 && overlay.height > 0) {
                val scaleX = captureWidth.toFloat() / screenWidthPx.toFloat()
                val scaleY = captureHeight.toFloat() / screenHeightPx.toFloat()
                val left = (params.x * scaleX).coerceIn(0f, captureWidth.toFloat())
                val top = (params.y * scaleY).coerceIn(0f, captureHeight.toFloat())
                val right = ((params.x + overlay.width) * scaleX).coerceIn(left, captureWidth.toFloat())
                val bottom = ((params.y + overlay.height) * scaleY).coerceIn(top, captureHeight.toFloat())
                val canvas = Canvas(cropped)
                val maskPaint = Paint().apply {
                    color = Color.rgb(18, 22, 31)
                    style = Paint.Style.FILL
                }
                canvas.drawRect(left, top, right, bottom, maskPaint)
            }
            cropped
        } catch (e: Exception) {
            Log.w(TAG, "Frame capture failed", e)
            null
        } finally {
            image.close()
        }
    }

    private fun computeLumaGrid(bitmap: Bitmap): IntArray {
        val small = Bitmap.createScaledBitmap(bitmap, DIFF_W, DIFF_H, false)
        val pixels = IntArray(DIFF_W * DIFF_H)
        small.getPixels(pixels, 0, DIFF_W, 0, 0, DIFF_W, DIFF_H)
        if (small !== bitmap) {
            small.recycle()
        }
        val out = IntArray(pixels.size)
        for (i in pixels.indices) {
            val c = pixels[i]
            val r = (c shr 16) and 0xFF
            val g = (c shr 8) and 0xFF
            val b = c and 0xFF
            out[i] = (r * 77 + g * 150 + b * 29) shr 8
        }
        return out
    }

    private fun meanAbsDiff(a: IntArray, b: IntArray): Float {
        if (a.size != b.size || a.isEmpty()) return 255f
        var sum = 0L
        for (i in a.indices) {
            sum += abs(a[i] - b[i])
        }
        return sum.toFloat() / a.size.toFloat()
    }

    private fun attachOverlayIfPermitted() {
        if (overlayRoot != null) return
        if (!Settings.canDrawOverlays(this)) return

        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = GradientDrawable().apply {
                setColor(Color.argb(242, 18, 23, 34))
                cornerRadius = dp(18).toFloat()
                setStroke(dp(1), Color.argb(110, 125, 179, 255))
            }
            elevation = dp(10).toFloat()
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

        val dotView = View(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.rgb(52, 211, 153))
            }
            layoutParams = LinearLayout.LayoutParams(dp(8), dp(8)).apply {
                marginEnd = dp(8)
            }
        }

        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }

        val titleTv = TextView(this).apply {
            text = "DueToday Live"
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            typeface = Typeface.DEFAULT_BOLD
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }

        val statusTv = TextView(this).apply {
            text = "Watching screen…"
            setTextColor(Color.rgb(156, 173, 200))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        statusView = statusTv
        titleCol.addView(titleTv)
        titleCol.addView(statusTv)

        val collapseBtn = makeHeaderPillButton("Hide") {
            isOverlayCollapsed = !isOverlayCollapsed
            refreshOverlayUi()
        }
        collapseButtonView = collapseBtn

        val closeBtn = makeHeaderPillButton("✕", bgColor = Color.rgb(92, 34, 42)) {
            stopSessionAndSelf()
        }
        (closeBtn.layoutParams as LinearLayout.LayoutParams).marginStart = dp(6)

        header.addView(dotView)
        header.addView(titleCol)
        header.addView(collapseBtn)
        header.addView(closeBtn)

        // Controls row
        val controls = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(8)
            }
        }
        controlsRow = controls

        val autoChip = makeHeaderPillButton("Auto: ON", bgColor = Color.rgb(37, 84, 156)) {
            toggleAutoMode()
        }
        autoChipView = autoChip

        val scanChip = makeHeaderPillButton("Scan Now", bgColor = Color.rgb(42, 54, 78)) {
            triggerScanNow(manual = true)
        }
        (scanChip.layoutParams as LinearLayout.LayoutParams).marginStart = dp(6)
        scanChipView = scanChip

        val openAppChip = makeHeaderPillButton("App", bgColor = Color.rgb(36, 44, 60)) {
            val openIntent = Intent(this, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            runCatching { startActivity(openIntent) }
        }
        (openAppChip.layoutParams as LinearLayout.LayoutParams).marginStart = dp(6)

        controls.addView(autoChip)
        controls.addView(scanChip)
        controls.addView(openAppChip)

        // Scrollable answer box
        val answerTv = TextView(this).apply {
            text = "Open a worksheet, quiz, or problem on screen — answers will appear here automatically."
            setTextColor(Color.rgb(238, 243, 255))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
            setLineSpacing(dp(2).toFloat(), 1.15f)
            setTextIsSelectable(true)
        }
        answerView = answerTv

        val scroll = ScrollView(this).apply {
            isVerticalScrollBarEnabled = true
            setPadding(dp(10), dp(8), dp(10), dp(8))
            background = GradientDrawable().apply {
                setColor(Color.rgb(26, 33, 48))
                cornerRadius = dp(12).toFloat()
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(190)
            ).apply {
                topMargin = dp(8)
            }
            addView(answerTv)
        }
        answerScroll = scroll

        card.addView(header)
        card.addView(controls)
        card.addView(scroll)

        val windowType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = WindowManager.LayoutParams(
            dp(312),
            WindowManager.LayoutParams.WRAP_CONTENT,
            windowType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = dp(16)
            y = dp(90)
        }

        // Allow dragging the floating helper cleanly by its header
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

    private fun makeHeaderPillButton(
        label: String,
        bgColor: Int = Color.rgb(38, 48, 68),
        onClick: () -> Unit
    ): TextView {
        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()
        return TextView(this).apply {
            text = label
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            minHeight = dp(32)
            setPadding(dp(10), dp(5), dp(10), dp(5))
            background = GradientDrawable().apply {
                setColor(bgColor)
                cornerRadius = dp(999).toFloat()
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            setOnClickListener { onClick() }
        }
    }

    private fun refreshOverlayUi() {
        val state = ScreenAssistStateHolder.state.value
        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).roundToInt()

        statusView?.text = state.statusText.ifBlank { "Watching screen…" }
        collapseButtonView?.text = if (isOverlayCollapsed) "Show" else "Hide"
        controlsRow?.visibility = if (isOverlayCollapsed) View.GONE else View.VISIBLE
        answerScroll?.visibility = if (isOverlayCollapsed) View.GONE else View.VISIBLE

        autoChipView?.apply {
            text = if (state.autoSolve) "Auto: ON" else "Auto: OFF"
            background = GradientDrawable().apply {
                setColor(if (state.autoSolve) Color.rgb(37, 84, 156) else Color.rgb(44, 52, 68))
                cornerRadius = dp(999).toFloat()
            }
        }
        scanChipView?.apply {
            text = if (state.isAnalyzing) "Solving…" else "Scan Now"
            isEnabled = !state.isAnalyzing
            alpha = if (state.isAnalyzing) 0.65f else 1f
        }
        answerView?.text = when {
            !state.errorMessage.isNullOrBlank() -> state.errorMessage
            state.latestAnswer.isNotBlank() -> state.latestAnswer
            state.isAnalyzing -> "Reading your screen and solving…"
            else -> "Open a worksheet, quiz, or problem on screen — answers will appear here automatically."
        }
        val params = overlayParams
        val root = overlayRoot
        if (params != null && root != null) {
            params.width = if (isOverlayCollapsed) dp(236) else dp(312)
            runCatching { windowManager.updateViewLayout(root, params) }
        }
    }

    private fun removeOverlay() {
        val view = overlayRoot ?: return
        runCatching { windowManager.removeView(view) }
        overlayRoot = null
        overlayParams = null
        statusView = null
        answerView = null
        answerScroll = null
        controlsRow = null
        autoChipView = null
        scanChipView = null
        collapseButtonView = null
    }

    private fun teardownProjectionOnly() {
        watchJob?.cancel()
        watchJob = null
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
        teardownProjectionOnly()
        removeOverlay()
        ScreenAssistStateHolder.resetStopped()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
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
                "DueToday Live Screen Helper",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Active while DueToday is watching your screen to show answers."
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
        val scanPending = PendingIntent.getService(
            this,
            11,
            Intent(this, ScreenAssistService::class.java).apply { action = ACTION_SCAN_NOW },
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
            .setContentTitle("DueToday Live Screen Active")
            .setContentText(contentText)
            .setStyle(NotificationCompat.BigTextStyle().bigText(contentText))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(openAppPending)
            .addAction(0, "Scan Now", scanPending)
            .addAction(0, "Stop", stopPending)
            .build()
    }

    private fun updateNotification(contentText: String) {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        runCatching { manager.notify(NOTIF_ID, buildNotification(contentText)) }
    }

    companion object {
        private const val TAG = "ScreenAssistService"
        private const val CHANNEL_ID = "duetoday_live_screen"
        private const val NOTIF_ID = 4108
        private const val WATCH_POLL_INTERVAL_MS = 3500L
        private const val MIN_AUTO_COOLDOWN_MS = 5000L
        private const val CHANGE_DIFF_THRESHOLD = 9.5f
        private const val MAX_CAPTURE_EDGE_PX = 1080
        private const val DIFF_W = 32
        private const val DIFF_H = 18

        const val ACTION_START = "com.example.action.SCREEN_ASSIST_START"
        const val ACTION_SCAN_NOW = "com.example.action.SCREEN_ASSIST_SCAN_NOW"
        const val ACTION_TOGGLE_AUTO = "com.example.action.SCREEN_ASSIST_TOGGLE_AUTO"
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

        fun toggleAuto(context: Context) {
            val intent = Intent(context, ScreenAssistService::class.java).apply {
                action = ACTION_TOGGLE_AUTO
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
