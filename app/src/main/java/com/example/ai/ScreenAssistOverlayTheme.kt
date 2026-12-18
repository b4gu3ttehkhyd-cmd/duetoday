package com.example.ai

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.os.SystemClock
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import androidx.annotation.ColorInt
import androidx.compose.ui.graphics.toArgb
import androidx.core.graphics.ColorUtils
import com.example.data.cloud.AiModelChoice
import com.example.ui.theme.AppThemeConfig
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Resolved Liquid Glass ARGB palette for the native Android WindowManager overlays
 * (Gemini Live floating sheet and Circle-to-Search lasso overlay), dynamically derived
 * from [AppThemeConfig] so they always match the user's selected Liquid Glass theme.
 */
internal data class OverlayGlassPalette(
    val isLight: Boolean,
    @ColorInt val backgroundBase: Int,
    @ColorInt val cardFill: Int,
    @ColorInt val panelFill: Int,
    @ColorInt val pillFill: Int,
    @ColorInt val pillMutedFill: Int,
    @ColorInt val inputFill: Int,
    @ColorInt val accent: Int,
    @ColorInt val onAccent: Int,
    @ColorInt val readableAccent: Int,
    @ColorInt val secondary: Int,
    @ColorInt val glassTint: Int,
    val tintIntensity: Float,
    @ColorInt val ambientGlow: Int,
    @ColorInt val textPrimary: Int,
    @ColorInt val textSecondary: Int,
    @ColorInt val textMuted: Int,
    @ColorInt val subtleStroke: Int,
    @ColorInt val accentStroke: Int,
    @ColorInt val softAccentFill: Int,
    @ColorInt val tipFill: Int,
    @ColorInt val tipUpgradeFill: Int,
    @ColorInt val tipStroke: Int,
    @ColorInt val tipUpgradeStroke: Int,
    @ColorInt val tipText: Int,
    @ColorInt val dangerBg: Int,
    @ColorInt val dangerStrongBg: Int,
    @ColorInt val dangerFg: Int,
    @ColorInt val dangerStroke: Int,
    @ColorInt val answerHighlightBg: Int,
    @ColorInt val answerHighlightStroke: Int,
    @ColorInt val answerHighlightText: Int,
    val auraGradient: IntArray,
    val lassoGradient: IntArray,
    @ColorInt val lassoCore: Int,
    @ColorInt val lassoScrim: Int
) {
    companion object {
        fun from(config: AppThemeConfig): OverlayGlassPalette {
            val isLight = config.isLightSurface
            val bg = config.backgroundArgb
            val accent = config.accentArgb
            val onAccent = config.onAccentColor.toArgb()
            val readableAccent = config.readableAccentOnSurface.toArgb()
            val secondary = config.secondaryArgb
            val tint = config.glassTintArgb
            val tintIntensity = config.glassTintIntensity.coerceIn(0f, 1f)
            val ambientGlow = config.ambientGlowColor.toArgb()
            val textPrimary = config.onBackgroundColor.toArgb()
            val textSecondary = config.mutedTextColor.toArgb()
            val textMuted = ColorUtils.setAlphaComponent(textSecondary, if (isLight) 190 else 175)

            val surface = config.surfaceColor.toArgb()
            val surfaceVariant = config.surfaceVariantColor.toArgb()

            // Blend subtle glass veil into card base matching LiquidGlass.kt
            val tintedCardBase = if (tintIntensity > 0.01f) {
                ColorUtils.blendARGB(bg, tint, (tintIntensity * 0.16f).coerceIn(0f, 0.22f))
            } else {
                bg
            }
            val cardFill = ColorUtils.setAlphaComponent(tintedCardBase, if (isLight) 244 else 242)
            val panelFill = ColorUtils.setAlphaComponent(surface, if (isLight) 232 else 218)
            val pillFill = ColorUtils.setAlphaComponent(surfaceVariant, if (isLight) 224 else 216)
            val pillMutedFill = ColorUtils.setAlphaComponent(surfaceVariant, if (isLight) 140 else 120)
            val inputFill = ColorUtils.setAlphaComponent(surface, if (isLight) 242 else 228)

            val rimBase = if (tintIntensity > 0.05f) tint else if (isLight) 0xFF0E0E12.toInt() else Color.WHITE
            val subtleStroke = ColorUtils.setAlphaComponent(rimBase, if (isLight) 42 else 56)
            val accentStroke = ColorUtils.setAlphaComponent(
                if (tintIntensity > 0.05f) tint else readableAccent,
                if (isLight) 110 else 140
            )

            val softAccentFill = ColorUtils.setAlphaComponent(
                accent,
                if (isLight) 28 else 36
            )

            val tipFill = ColorUtils.setAlphaComponent(
                if (tintIntensity > 0.05f) tint else surfaceVariant,
                if (isLight) 38 else 64
            )
            val tipUpgradeFill = ColorUtils.setAlphaComponent(
                accent,
                if (isLight) 32 else 46
            )
            val tipStroke = ColorUtils.setAlphaComponent(rimBase, if (isLight) 44 else 68)
            val tipUpgradeStroke = ColorUtils.setAlphaComponent(readableAccent, if (isLight) 110 else 135)
            val tipText = if (isLight) {
                ColorUtils.blendARGB(textPrimary, readableAccent, 0.22f)
            } else {
                ColorUtils.blendARGB(Color.WHITE, readableAccent, 0.18f)
            }

            // Danger / stop tones harmonized with dark or light glass polarity
            val dangerBg = if (isLight) Color.argb(38, 200, 43, 82) else Color.argb(72, 200, 43, 82)
            val dangerStrongBg = if (isLight) Color.rgb(198, 36, 74) else Color.rgb(214, 48, 84)
            val dangerFg = if (isLight) Color.rgb(148, 20, 50) else Color.rgb(255, 218, 226)
            val dangerStroke = Color.argb(if (isLight) 95 else 130, 240, 96, 128)

            // Answer highlight matches Liquid Glass aesthetic (accented frost card with high readability)
            val highlightTint = if (config.isDefaultMonochrome) {
                if (isLight) 0xFF1F7A63.toInt() else 0xFFFFFFFF.toInt()
            } else {
                accent
            }
            val answerHighlightBg = ColorUtils.setAlphaComponent(
                highlightTint,
                if (config.isDefaultMonochrome) {
                    if (isLight) 28 else 34
                } else {
                    if (isLight) 26 else 38
                }
            )
            val answerHighlightStroke = ColorUtils.setAlphaComponent(
                highlightTint,
                if (isLight) 96 else 118
            )
            val answerHighlightText = textPrimary

            val auraMid = if (config.isDefaultMonochrome) {
                if (isLight) 0xFF6A6A78.toInt() else 0xFFB8B8C6.toInt()
            } else {
                secondary
            }
            val auraEnd = if (tintIntensity > 0.04f) tint else accent
            val auraGradient = intArrayOf(accent, auraMid, auraEnd)

            val lassoStart = accent
            val lassoMid = if (config.isDefaultMonochrome) {
                if (isLight) 0xFF525260.toInt() else 0xFFD4D4DF.toInt()
            } else {
                secondary
            }
            val lassoEnd = if (tintIntensity > 0.04f) tint else accent
            val lassoGradient = intArrayOf(lassoStart, lassoMid, lassoEnd)
            val lassoCore = if (isLight && ColorUtils.calculateLuminance(accent) < 0.25) {
                Color.WHITE
            } else {
                Color.WHITE
            }
            val lassoScrim = ColorUtils.setAlphaComponent(
                bg,
                if (isLight) 96 else 128
            )

            return OverlayGlassPalette(
                isLight = isLight,
                backgroundBase = bg,
                cardFill = cardFill,
                panelFill = panelFill,
                pillFill = pillFill,
                pillMutedFill = pillMutedFill,
                inputFill = inputFill,
                accent = accent,
                onAccent = onAccent,
                readableAccent = readableAccent,
                secondary = secondary,
                glassTint = tint,
                tintIntensity = tintIntensity,
                ambientGlow = ambientGlow,
                textPrimary = textPrimary,
                textSecondary = textSecondary,
                textMuted = textMuted,
                subtleStroke = subtleStroke,
                accentStroke = accentStroke,
                softAccentFill = softAccentFill,
                tipFill = tipFill,
                tipUpgradeFill = tipUpgradeFill,
                tipStroke = tipStroke,
                tipUpgradeStroke = tipUpgradeStroke,
                tipText = tipText,
                dangerBg = dangerBg,
                dangerStrongBg = dangerStrongBg,
                dangerFg = dangerFg,
                dangerStroke = dangerStroke,
                answerHighlightBg = answerHighlightBg,
                answerHighlightStroke = answerHighlightStroke,
                answerHighlightText = answerHighlightText,
                auraGradient = auraGradient,
                lassoGradient = lassoGradient,
                lassoCore = lassoCore,
                lassoScrim = lassoScrim
            )
        }
    }
}

/**
 * Custom Liquid Optics glass drawable for Android Views (WindowManager overlay card, pills, inputs).
 * Renders the translucent tinted base, subtle top optical sheen, bottom-rim caustic glow
 * (lightAzimuth 275°), optional faint 48dp refraction grid, and beveled specular rim stroke.
 */
internal class LiquidGlassViewDrawable(
    @ColorInt private val fillColor: Int,
    private val cornerRadiusPx: Float,
    private val palette: OverlayGlassPalette,
    private val strokeWidthPx: Float = 2f,
    @ColorInt private val overrideStrokeColor: Int? = null,
    private val isPrimaryAccent: Boolean = false,
    private val drawOpticalGrid: Boolean = false,
    private val gridStepPx: Float = 144f
) : Drawable() {

    private val rect = RectF()
    private val clipPath = Path()
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val sheenPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val causticPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val gridPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1f
    }
    private val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = strokeWidthPx
    }

    override fun draw(canvas: Canvas) {
        val b = bounds
        if (b.width() <= 0 || b.height() <= 0) return

        val w = b.width().toFloat()
        val h = b.height().toFloat()
        val inset = max(strokeWidthPx * 0.5f, 0.5f)
        rect.set(b.left + inset, b.top + inset, b.right - inset, b.bottom - inset)
        val r = cornerRadiusPx.coerceAtMost(minOf(rect.width(), rect.height()) * 0.5f)

        clipPath.reset()
        clipPath.addRoundRect(rect, r, r, Path.Direction.CW)

        canvas.save()
        canvas.clipPath(clipPath)

        // 1. Base optical fill
        fillPaint.color = fillColor
        canvas.drawRoundRect(rect, r, r, fillPaint)

        // 2. Ambient depth orb + faint 48dp optical grid for primary cards
        if (drawOpticalGrid) {
            val orbRadius = max(w, h) * 0.62f
            val orbAlpha = if (palette.isLight) {
                (26 + palette.tintIntensity * 28f).roundToInt().coerceIn(16, 62)
            } else {
                (14 + palette.tintIntensity * 32f).roundToInt().coerceIn(12, 56)
            }
            causticPaint.shader = RadialGradient(
                b.left + w * 0.34f,
                b.top + h * 0.22f,
                orbRadius,
                intArrayOf(
                    ColorUtils.setAlphaComponent(palette.ambientGlow, orbAlpha),
                    Color.TRANSPARENT
                ),
                null,
                Shader.TileMode.CLAMP
            )
            canvas.drawRect(rect, causticPaint)

            if (gridStepPx >= 16f) {
                gridPaint.color = if (palette.isLight) {
                    Color.argb(12, 14, 14, 18)
                } else {
                    Color.argb(10, 255, 255, 255)
                }
                var gx = b.left + (w % gridStepPx) * 0.5f
                while (gx < b.right) {
                    canvas.drawLine(gx, b.top.toFloat(), gx, b.bottom.toFloat(), gridPaint)
                    gx += gridStepPx
                }
                var gy = b.top + (h % gridStepPx) * 0.5f
                while (gy < b.bottom) {
                    canvas.drawLine(b.left.toFloat(), gy, b.right.toFloat(), gy, gridPaint)
                    gy += gridStepPx
                }
            }
        }

        // 3. Subtle top specular glass sheen
        val topSheenAlpha = when {
            isPrimaryAccent -> if (ColorUtils.calculateLuminance(fillColor) > 0.5) 42 else 36
            palette.isLight -> 72
            else -> 24
        }
        sheenPaint.shader = LinearGradient(
            rect.left,
            rect.top,
            rect.left,
            rect.top + rect.height() * 0.48f,
            Color.argb(topSheenAlpha, 255, 255, 255),
            Color.TRANSPARENT,
            Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(rect, r, r, sheenPaint)

        // 4. Bottom caustic optical bloom (matching lightAzimuth=275°, lightElevation=10°)
        if (!isPrimaryAccent) {
            val causticColor = if (palette.tintIntensity > 0.03f) palette.glassTint else Color.WHITE
            val causticAlpha = if (palette.isLight) 66 else 36
            val cRadius = max(rect.width() * 0.62f, rect.height() * 0.72f)
            causticPaint.shader = RadialGradient(
                rect.centerX(),
                rect.bottom,
                cRadius,
                intArrayOf(
                    ColorUtils.setAlphaComponent(causticColor, causticAlpha),
                    Color.TRANSPARENT
                ),
                null,
                Shader.TileMode.CLAMP
            )
            canvas.drawRect(rect, causticPaint)
        }

        canvas.restore()

        // 5. Crisp beveled specular glass rim
        if (strokeWidthPx > 0f) {
            rimPaint.strokeWidth = strokeWidthPx
            if (overrideStrokeColor != null) {
                rimPaint.shader = null
                rimPaint.color = overrideStrokeColor
            } else {
                val rimTint = if (palette.tintIntensity > 0.05f) palette.glassTint else Color.WHITE
                rimPaint.shader = if (palette.isLight) {
                    LinearGradient(
                        rect.centerX(),
                        rect.top,
                        rect.centerX(),
                        rect.bottom,
                        intArrayOf(
                            Color.argb(210, 255, 255, 255),
                            Color.argb(30, 14, 14, 18),
                            ColorUtils.setAlphaComponent(rimTint, 165)
                        ),
                        floatArrayOf(0f, 0.5f, 1f),
                        Shader.TileMode.CLAMP
                    )
                } else {
                    LinearGradient(
                        rect.centerX(),
                        rect.top,
                        rect.centerX(),
                        rect.bottom,
                        intArrayOf(
                            ColorUtils.setAlphaComponent(rimTint, 76),
                            ColorUtils.setAlphaComponent(rimTint, 34),
                            ColorUtils.setAlphaComponent(rimTint, 124)
                        ),
                        floatArrayOf(0f, 0.45f, 1f),
                        Shader.TileMode.CLAMP
                    )
                }
            }
            canvas.drawRoundRect(rect, r, r, rimPaint)
        }
    }

    override fun setAlpha(alpha: Int) {
        fillPaint.alpha = alpha
        invalidateSelf()
    }

    override fun setColorFilter(colorFilter: ColorFilter?) {
        fillPaint.colorFilter = colorFilter
        invalidateSelf()
    }

    override fun getOutline(outline: Outline) {
        val b = bounds
        if (b.width() <= 0 || b.height() <= 0) return
        val r = cornerRadiusPx.coerceAtMost(minOf(b.width(), b.height()) * 0.5f)
        outline.setRoundRect(b, r)
    }

    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}

internal data class ModelSliderSegment(
    val choice: AiModelChoice,
    val label: String,
    val allowed: Boolean,
    val recommended: Boolean
)

/**
 * Draggable & tappable Liquid Glass segmented slider for the native WindowManager
 * Gemini Live / Circle to Search floating overlay. Matches [LiquidGlassSegmentedSlider]
 * with spring physics, area-preserving velocity stretch, optical 1.12x magnified lens
 * text inside the glass bubble, haptic detents, and locked-segment snap-back.
 */
internal class LiquidGlassModelSliderView(
    context: Context,
    initialPalette: OverlayGlassPalette,
    private val onSelect: (AiModelChoice) -> Unit
) : View(context) {

    private var palette: OverlayGlassPalette = initialPalette
    private var segments: List<ModelSliderSegment> = emptyList()
    private var selectedIndex: Int = 0

    private var currentPos: Float = 0f
    private var targetPos: Float = 0f
    private var velocity: Float = 0f
    private var isDragging: Boolean = false
    private var dragVelocityPx: Float = 0f
    private var downX: Float = 0f
    private var lastX: Float = 0f
    private var lastTouchMs: Long = 0L
    private var lastFrameMs: Long = 0L
    private var lastHapticIdx: Int = 0
    private var isAnimating: Boolean = false

    private val density = resources.displayMetrics.density
    private val touchSlopPx = 6f * density
    private val innerPadPx = 3f * density

    private val trackRect = RectF()
    private val bubbleRect = RectF()
    private val clipPath = Path()

    private val trackFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val trackSheenPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val trackRimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1f * density
    }

    private val bubbleFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val bubbleSheenPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val bubbleRimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1.1f * density
    }

    private val baseTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        textSize = 11f * density
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
    }

    private val lensTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        textSize = 11f * density
        typeface = Typeface.DEFAULT_BOLD
    }

    private val springStepRunnable = object : Runnable {
        override fun run() {
            if (!isAnimating) return
            val now = SystemClock.uptimeMillis()
            val dt = ((now - lastFrameMs).coerceIn(1L, 32L)) / 1000f
            lastFrameMs = now

            if (!isDragging) {
                // Critically tuned underdamped spring matching Compose LiquidGlassSegmentedSlider
                val stiffness = 340f
                val damping = 26.5f
                val displacement = targetPos - currentPos
                val accel = stiffness * displacement - damping * velocity
                velocity += accel * dt
                currentPos += velocity * dt

                if (abs(displacement) < 0.002f && abs(velocity) < 0.01f) {
                    currentPos = targetPos
                    velocity = 0f
                    isAnimating = false
                    invalidate()
                    return
                }
            }
            invalidate()
            if (isAnimating) {
                postOnAnimation(this)
            }
        }
    }

    init {
        isClickable = true
        isFocusable = true
    }

    fun updatePalette(next: OverlayGlassPalette) {
        palette = next
        invalidate()
    }

    fun setSegments(nextSegments: List<ModelSliderSegment>, nextSelectedIndex: Int) {
        val hadSegments = segments.isNotEmpty()
        segments = nextSegments
        val safeIdx = if (nextSegments.isEmpty()) 0 else nextSelectedIndex.coerceIn(0, nextSegments.lastIndex)
        selectedIndex = safeIdx
        targetPos = safeIdx.toFloat()
        if (!hadSegments) {
            currentPos = targetPos
            velocity = 0f
            lastHapticIdx = safeIdx
            invalidate()
        } else if (!isDragging) {
            lastHapticIdx = safeIdx
            startSpringLoop()
        } else {
            invalidate()
        }
    }

    private fun startSpringLoop() {
        if (!isAnimating) {
            isAnimating = true
            lastFrameMs = SystemClock.uptimeMillis()
            postOnAnimation(springStepRunnable)
        }
    }

    override fun onDetachedFromWindow() {
        super.onDetachedFromWindow()
        isAnimating = false
        removeCallbacks(springStepRunnable)
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (segments.isEmpty() || width <= 0) return false
        val trackW = (width - innerPadPx * 2f).coerceAtLeast(1f)
        val slotW = trackW / segments.size

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                parent?.requestDisallowInterceptTouchEvent(true)
                downX = event.x
                lastX = event.x
                lastTouchMs = SystemClock.uptimeMillis()
                isDragging = false
                dragVelocityPx = 0f
                return true
            }
            MotionEvent.ACTION_MOVE -> {
                val dxTotal = event.x - downX
                if (!isDragging && abs(dxTotal) > touchSlopPx) {
                    isDragging = true
                    velocity = 0f
                }
                if (isDragging) {
                    val now = SystemClock.uptimeMillis()
                    val dtSec = ((now - lastTouchMs).coerceIn(4L, 64L)) / 1000f
                    val dx = event.x - lastX
                    dragVelocityPx = dx / dtSec
                    lastX = event.x
                    lastTouchMs = now

                    val pos = ((event.x - innerPadPx) / slotW - 0.5f)
                        .coerceIn(0f, segments.lastIndex.toFloat())
                    currentPos = pos
                    val nearest = pos.roundToInt().coerceIn(0, segments.lastIndex)
                    if (nearest != lastHapticIdx) {
                        lastHapticIdx = nearest
                        performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                        val seg = segments[nearest]
                        if (seg.allowed && nearest != selectedIndex) {
                            selectedIndex = nearest
                            targetPos = nearest.toFloat()
                            onSelect(seg.choice)
                        }
                    }
                    invalidate()
                }
                return true
            }
            MotionEvent.ACTION_UP -> {
                parent?.requestDisallowInterceptTouchEvent(false)
                val targetIdx = if (isDragging) {
                    currentPos.roundToInt().coerceIn(0, segments.lastIndex)
                } else {
                    ((event.x - innerPadPx) / slotW).toInt().coerceIn(0, segments.lastIndex)
                }
                val wasDragging = isDragging
                isDragging = false
                dragVelocityPx = 0f

                val seg = segments[targetIdx]
                if (targetIdx != selectedIndex) {
                    performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                    if (seg.allowed) {
                        selectedIndex = targetIdx
                        targetPos = targetIdx.toFloat()
                    } else {
                        // Spring back to currently active model while still firing unlock toast
                        targetPos = selectedIndex.toFloat()
                    }
                    onSelect(seg.choice)
                } else if (wasDragging) {
                    targetPos = selectedIndex.toFloat()
                }
                startSpringLoop()
                return true
            }
            MotionEvent.ACTION_CANCEL -> {
                parent?.requestDisallowInterceptTouchEvent(false)
                isDragging = false
                dragVelocityPx = 0f
                targetPos = selectedIndex.toFloat()
                startSpringLoop()
                return true
            }
        }
        return super.onTouchEvent(event)
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f || segments.isEmpty()) return

        val p = palette
        val halfStroke = trackRimPaint.strokeWidth * 0.5f
        trackRect.set(halfStroke, halfStroke, w - halfStroke, h - halfStroke)
        val trackRadius = trackRect.height() * 0.5f

        // 1. Liquid Glass Capsule Track
        trackFillPaint.color = p.pillFill
        canvas.drawRoundRect(trackRect, trackRadius, trackRadius, trackFillPaint)

        trackSheenPaint.shader = LinearGradient(
            trackRect.left,
            trackRect.top,
            trackRect.left,
            trackRect.top + trackRect.height() * 0.52f,
            Color.argb(if (p.isLight) 78 else 22, 255, 255, 255),
            Color.TRANSPARENT,
            Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(trackRect, trackRadius, trackRadius, trackSheenPaint)

        trackRimPaint.color = p.subtleStroke
        canvas.drawRoundRect(trackRect, trackRadius, trackRadius, trackRimPaint)

        // Compute sliding bubble geometry + velocity stretch/squash
        val trackW = (w - innerPadPx * 2f).coerceAtLeast(1f)
        val slotW = trackW / segments.size
        val baseBubbleH = (h - innerPadPx * 2f).coerceAtLeast(12f)
        val clampedPos = currentPos.coerceIn(0f, segments.lastIndex.toFloat())

        val speedPx = if (isDragging) abs(dragVelocityPx) else abs(velocity * slotW)
        val stretchGain = (speedPx * 0.00024f).coerceIn(0f, 0.20f)
        val scaleXStretch = 1f + stretchGain
        val scaleYSquash = 1f / sqrt(scaleXStretch)

        val bubbleW = (slotW * scaleXStretch).coerceAtMost(trackW)
        val bubbleH = baseBubbleH * scaleYSquash
        val rawLeft = innerPadPx + clampedPos * slotW + (slotW - bubbleW) * 0.5f
        val bubbleLeft = rawLeft.coerceIn(innerPadPx, (w - innerPadPx - bubbleW).coerceAtLeast(innerPadPx))
        val bubbleTop = innerPadPx + (baseBubbleH - bubbleH) * 0.5f
        bubbleRect.set(bubbleLeft, bubbleTop, bubbleLeft + bubbleW, bubbleTop + bubbleH)
        val bubbleRadius = bubbleH * 0.5f

        val textBaselineY = h * 0.5f - (baseTextPaint.descent() + baseTextPaint.ascent()) * 0.5f

        // 2. Base Segment Labels (drawn cleanly outside the lens bubble)
        canvas.save()
        clipPath.reset()
        clipPath.addRoundRect(bubbleRect, bubbleRadius, bubbleRadius, Path.Direction.CW)
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
            canvas.clipOutPath(clipPath)
        }
        segments.forEachIndexed { idx, seg ->
            val cx = innerPadPx + slotW * (idx + 0.5f)
            baseTextPaint.color = when {
                !seg.allowed -> p.textMuted
                seg.recommended -> p.readableAccent
                else -> p.textSecondary
            }
            canvas.drawText(seg.label, cx, textBaselineY, baseTextPaint)
        }
        canvas.restore()

        // 3. Sliding Refractive Liquid Glass Lens Bubble
        bubbleFillPaint.shader = LinearGradient(
            bubbleRect.left,
            bubbleRect.top,
            bubbleRect.left,
            bubbleRect.bottom,
            if (p.isLight) {
                intArrayOf(
                    Color.argb(232, 255, 255, 255),
                    ColorUtils.setAlphaComponent(p.accent, 22),
                    Color.argb(205, 255, 255, 255)
                )
            } else {
                intArrayOf(
                    ColorUtils.setAlphaComponent(p.accent, 52),
                    Color.argb(24, 255, 255, 255),
                    ColorUtils.setAlphaComponent(p.accent, 38)
                )
            },
            floatArrayOf(0f, 0.54f, 1f),
            Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(bubbleRect, bubbleRadius, bubbleRadius, bubbleFillPaint)

        bubbleSheenPaint.shader = LinearGradient(
            bubbleRect.left,
            bubbleRect.top,
            bubbleRect.left,
            bubbleRect.top + bubbleRect.height() * 0.5f,
            Color.argb(if (p.isLight) 115 else 54, 255, 255, 255),
            Color.TRANSPARENT,
            Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(bubbleRect, bubbleRadius, bubbleRadius, bubbleSheenPaint)

        bubbleRimPaint.shader = LinearGradient(
            bubbleRect.centerX(),
            bubbleRect.top,
            bubbleRect.centerX(),
            bubbleRect.bottom,
            if (p.isLight) {
                intArrayOf(
                    Color.argb(245, 255, 255, 255),
                    ColorUtils.setAlphaComponent(p.accent, 68),
                    Color.argb(215, 255, 255, 255)
                )
            } else {
                intArrayOf(
                    Color.argb(if (isDragging) 190 else 140, 255, 255, 255),
                    ColorUtils.setAlphaComponent(p.accent, 86),
                    Color.argb(if (isDragging) 128 else 82, 255, 255, 255)
                )
            },
            floatArrayOf(0f, 0.5f, 1f),
            Shader.TileMode.CLAMP
        )
        val bInset = bubbleRimPaint.strokeWidth * 0.5f
        canvas.drawRoundRect(
            bubbleRect.left + bInset,
            bubbleRect.top + bInset,
            bubbleRect.right - bInset,
            bubbleRect.bottom - bInset,
            bubbleRadius,
            bubbleRadius,
            bubbleRimPaint
        )

        // 4. Magnified 1.12x Optical Lens Labels clipped inside the sliding bubble
        canvas.save()
        canvas.clipPath(clipPath)
        val lensScale = if (isDragging) 1.14f else 1.10f
        canvas.scale(lensScale, lensScale, bubbleRect.centerX(), bubbleRect.centerY())
        val lensBaselineY = h * 0.5f - (lensTextPaint.descent() + lensTextPaint.ascent()) * 0.5f
        segments.forEachIndexed { idx, seg ->
            val cx = innerPadPx + slotW * (idx + 0.5f)
            lensTextPaint.color = if (seg.allowed) p.readableAccent else p.textMuted
            canvas.drawText(seg.label, cx, lensBaselineY, lensTextPaint)
        }
        canvas.restore()
    }
}

