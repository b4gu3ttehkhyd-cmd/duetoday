package com.example.widgets

import android.content.Context
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.os.Build
import androidx.annotation.ColorInt
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Resolved ARGB palette for rendering a DueToday Liquid Optics widget on the home screen
 * or inside the in-app live preview.
 */
data class ResolvedWidgetPalette(
    val isDark: Boolean,
    @ColorInt val backgroundBaseColor: Int,
    @ColorInt val backgroundTopHighlightColor: Int,
    @ColorInt val cardSurfaceColor: Int,
    @ColorInt val borderColor: Int,
    val borderStrokeDp: Float,
    @ColorInt val primaryTextColor: Int,
    @ColorInt val secondaryTextColor: Int,
    @ColorInt val accentColor: Int,
    @ColorInt val onAccentColor: Int,
    @ColorInt val accentSoftColor: Int,
    @ColorInt val urgentColor: Int,
    @ColorInt val urgentSoftColor: Int,
    @ColorInt val successColor: Int,
    @ColorInt val successSoftColor: Int,
    @ColorInt val dividerColor: Int,
    val effectiveAlpha: Float,
    val isTransparentLook: Boolean,
    val isLiquidOptics: Boolean = true
)

object WidgetThemeResolver {

    fun isSystemDark(context: Context): Boolean {
        val uiMode = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        return uiMode == Configuration.UI_MODE_NIGHT_YES
    }

    fun isSamsungDevice(): Boolean {
        return Build.MANUFACTURER.equals("samsung", ignoreCase = true) ||
            Build.BRAND.equals("samsung", ignoreCase = true)
    }

    fun resolve(
        context: Context,
        config: WidgetStyleConfig,
        overrideDarkMode: Boolean? = null
    ): ResolvedWidgetPalette {
        val systemDark = overrideDarkMode ?: isSystemDark(context)
        val useDark = when (config.themeMode) {
            WidgetThemeMode.LIQUID_OPTICS -> true // Signature obsidian liquid glass
            WidgetThemeMode.ONE_UI_DYNAMIC,
            WidgetThemeMode.MATCH_SYSTEM,
            WidgetThemeMode.FROSTED_GLASS -> systemDark
            WidgetThemeMode.LIGHT_PAPER -> false
            WidgetThemeMode.DARK_SLATE,
            WidgetThemeMode.AMOLED_BLACK -> true
        }

        val rawOpacityFraction = (config.backgroundOpacity.coerceIn(0, 100) / 100f)
        val effectiveAlpha = if (useDark && config.matchDarkModeDim && rawOpacityFraction in 0.15f..0.95f) {
            (rawOpacityFraction * 0.94f).coerceIn(0f, 1f)
        } else {
            rawOpacityFraction
        }
        val isTransparentLook = effectiveAlpha < 0.35f
        val isLiquidOptics = config.themeMode == WidgetThemeMode.LIQUID_OPTICS ||
            config.themeMode == WidgetThemeMode.FROSTED_GLASS ||
            config.themeMode == WidgetThemeMode.AMOLED_BLACK

        val dynamicAccent = readSystemDynamicColor(
            context = context,
            lightRes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) android.R.color.system_accent1_600 else 0,
            darkRes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) android.R.color.system_accent1_200 else 0,
            useDark = useDark,
            fallback = if (useDark) 0xFFFFFFFF.toInt() else 0xFF14141A.toInt()
        )

        val accentColor = when (config.accentPreset) {
            WidgetAccentPreset.DYNAMIC -> dynamicAccent
            else -> if (useDark) config.accentPreset.darkArgb else config.accentPreset.lightArgb
        }

        val onAccentColor = if (ColorUtils.calculateLuminance(accentColor) > 0.45) {
            0xFF0A0A0E.toInt()
        } else {
            0xFFFFFFFF.toInt()
        }

        val baseBg = when (config.themeMode) {
            WidgetThemeMode.LIQUID_OPTICS -> 0xFF0B0B10.toInt()
            WidgetThemeMode.ONE_UI_DYNAMIC -> readSystemDynamicColor(
                context = context,
                lightRes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) android.R.color.system_neutral1_50 else 0,
                darkRes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) android.R.color.system_neutral1_900 else 0,
                useDark = useDark,
                fallback = if (useDark) 0xFF0E0E14.toInt() else 0xFFF2F2F6.toInt()
            )
            WidgetThemeMode.MATCH_SYSTEM -> if (useDark) 0xFF0B0B10.toInt() else 0xFFF2F2F6.toInt()
            WidgetThemeMode.LIGHT_PAPER -> 0xFFF4F4F8.toInt()
            WidgetThemeMode.DARK_SLATE -> 0xFF101016.toInt()
            WidgetThemeMode.AMOLED_BLACK -> 0xFF030305.toInt()
            WidgetThemeMode.FROSTED_GLASS -> if (useDark) 0xFF13131A.toInt() else 0xFFF5F5FA.toInt()
        }

        val topHighlight = when {
            config.themeMode == WidgetThemeMode.LIQUID_OPTICS -> 0x26FFFFFF
            config.themeMode == WidgetThemeMode.FROSTED_GLASS && useDark -> 0x2EFFFFFF
            config.themeMode == WidgetThemeMode.FROSTED_GLASS && !useDark -> 0x70FFFFFF
            useDark -> 0x16FFFFFF
            else -> 0x36FFFFFF
        }

        val primaryText = when {
            isTransparentLook && !useDark -> 0xFF0B0B10.toInt()
            isTransparentLook && useDark -> 0xFFFFFFFF.toInt()
            useDark -> 0xFFFFFFFF.toInt()
            else -> 0xFF121218.toInt()
        }

        val secondaryText = when {
            isTransparentLook && !useDark -> 0xFF2C2C36.toInt()
            isTransparentLook && useDark -> 0xFFD2D2DC.toInt()
            useDark -> 0xFFA3A3B0.toInt()
            else -> 0xFF5A5A68.toInt()
        }

        val cardSurfaceAlpha = when {
            effectiveAlpha < 0.15f -> if (useDark) 0x38000000 else 0x5AFFFFFF
            effectiveAlpha < 0.45f -> if (useDark) 0x52121218 else 0x70FFFFFF
            config.themeMode == WidgetThemeMode.AMOLED_BLACK -> 0xFF111116.toInt()
            config.themeMode == WidgetThemeMode.LIQUID_OPTICS -> 0xFF181820.toInt()
            useDark -> 0xFF191922.toInt()
            config.themeMode == WidgetThemeMode.LIGHT_PAPER -> 0xFFEAEAF0.toInt()
            else -> 0xFFE8E8EF.toInt()
        }

        val borderColor = when (config.borderStyle) {
            WidgetBorderStyle.NONE -> Color.TRANSPARENT
            WidgetBorderStyle.HAIRLINE -> if (useDark) {
                ColorUtils.setAlphaComponent(0xFFFFFFFF.toInt(), if (isLiquidOptics) 56 else 38)
            } else {
                ColorUtils.setAlphaComponent(0xFF111118.toInt(), if (isLiquidOptics) 34 else 24)
            }
            WidgetBorderStyle.ACCENT_RIM -> ColorUtils.setAlphaComponent(accentColor, if (useDark) 150 else 120)
        }

        val borderStrokeDp = when (config.borderStyle) {
            WidgetBorderStyle.NONE -> 0f
            WidgetBorderStyle.HAIRLINE -> 1f
            WidgetBorderStyle.ACCENT_RIM -> 1.5f
        }

        // Refined warm platinum-amber for overdue emphasis (zero crimson/red) + signature mint for live/eco status
        val urgentColor = if (useDark) 0xFFF0C674.toInt() else 0xFFB06D10.toInt()
        val successColor = if (useDark) 0xFF6AD4B5.toInt() else 0xFF1F7A63.toInt()

        return ResolvedWidgetPalette(
            isDark = useDark,
            backgroundBaseColor = ColorUtils.setAlphaComponent(
                baseBg,
                (effectiveAlpha * 255f).roundToInt().coerceIn(0, 255)
            ),
            backgroundTopHighlightColor = topHighlight,
            cardSurfaceColor = cardSurfaceAlpha,
            borderColor = borderColor,
            borderStrokeDp = borderStrokeDp,
            primaryTextColor = primaryText,
            secondaryTextColor = secondaryText,
            accentColor = accentColor,
            onAccentColor = onAccentColor,
            accentSoftColor = ColorUtils.setAlphaComponent(accentColor, if (useDark) 44 else 28),
            urgentColor = urgentColor,
            urgentSoftColor = ColorUtils.setAlphaComponent(urgentColor, if (useDark) 48 else 28),
            successColor = successColor,
            successSoftColor = ColorUtils.setAlphaComponent(successColor, if (useDark) 48 else 28),
            dividerColor = if (useDark) 0x26FFFFFF else 0x1F121218,
            effectiveAlpha = effectiveAlpha,
            isTransparentLook = isTransparentLook,
            isLiquidOptics = isLiquidOptics
        )
    }

    @ColorInt
    private fun readSystemDynamicColor(
        context: Context,
        lightRes: Int,
        darkRes: Int,
        useDark: Boolean,
        @ColorInt fallback: Int
    ): Int {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return fallback
        val resId = if (useDark) darkRes else lightRes
        if (resId == 0) return fallback
        return runCatching { ContextCompat.getColor(context, resId) }.getOrDefault(fallback)
    }

    /**
     * Renders a crisp rounded Liquid Optics container background bitmap with smoked obsidian base,
     * subtle top glass sheen, iconic bottom-rim white caustic glow, and beveled specular border.
     */
    fun renderBackgroundBitmap(
        context: Context,
        config: WidgetStyleConfig,
        palette: ResolvedWidgetPalette,
        widthDp: Int,
        heightDp: Int
    ): Bitmap {
        val scale = context.resources.displayMetrics.density.coerceIn(1.5f, 2.5f)
        val wPx = (widthDp.coerceIn(110, 420) * scale).roundToInt().coerceAtLeast(160)
        val hPx = (heightDp.coerceIn(56, 420) * scale).roundToInt().coerceAtLeast(96)
        val radiusPx = config.cornerStyle.radiusDp * scale
        val strokePx = palette.borderStrokeDp * scale

        val bitmap = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val inset = max(strokePx / 2f, 1f)
        val rect = RectF(inset, inset, wPx - inset, hPx - inset)
        val clipPath = Path().apply { addRoundRect(rect, radiusPx, radiusPx, Path.Direction.CW) }

        canvas.save()
        canvas.clipPath(clipPath)

        if (Color.alpha(palette.backgroundBaseColor) > 0) {
            val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = palette.backgroundBaseColor
            }
            canvas.drawRoundRect(rect, radiusPx, radiusPx, bgPaint)

            // 1. Subtle top optical specular sheen
            if (palette.isLiquidOptics || config.themeMode == WidgetThemeMode.ONE_UI_DYNAMIC) {
                val sheenAlpha = (palette.effectiveAlpha * 0.90f).coerceIn(0.25f, 1f)
                val sheenTop = ColorUtils.setAlphaComponent(
                    palette.backgroundTopHighlightColor,
                    (Color.alpha(palette.backgroundTopHighlightColor) * sheenAlpha).roundToInt()
                )
                val sheenPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    style = Paint.Style.FILL
                    shader = LinearGradient(
                        0f,
                        0f,
                        0f,
                        hPx * 0.45f,
                        sheenTop,
                        Color.TRANSPARENT,
                        Shader.TileMode.CLAMP
                    )
                }
                canvas.drawRoundRect(rect, radiusPx, radiusPx, sheenPaint)
            }

            // 2. Signature Liquid Optics bottom-rim white caustic light bloom (lightAzimuth 275deg)
            if (palette.isLiquidOptics && palette.isDark) {
                val bloomIntensity = if (config.themeMode == WidgetThemeMode.AMOLED_BLACK) 0.55f else 1.0f
                val causticRadius = max(wPx * 0.58f, hPx * 0.85f)
                val causticCenterX = wPx * 0.52f
                val causticCenterY = hPx * 1.06f
                val causticPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    style = Paint.Style.FILL
                    shader = RadialGradient(
                        causticCenterX,
                        causticCenterY,
                        causticRadius,
                        intArrayOf(
                            ColorUtils.setAlphaComponent(0xFFFFFFFF.toInt(), (44 * bloomIntensity).roundToInt()),
                            ColorUtils.setAlphaComponent(0xFFFFFFFF.toInt(), (14 * bloomIntensity).roundToInt()),
                            Color.TRANSPARENT
                        ),
                        floatArrayOf(0f, 0.45f, 1f),
                        Shader.TileMode.CLAMP
                    )
                }
                canvas.drawRect(rect, causticPaint)
            }
        }

        canvas.restore()

        // 3. Beveled specular optical rim stroke
        if (strokePx > 0f && Color.alpha(palette.borderColor) > 0) {
            val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokePx
                if (palette.isLiquidOptics && config.borderStyle == WidgetBorderStyle.HAIRLINE) {
                    shader = if (palette.isDark) {
                        LinearGradient(
                            0f,
                            0f,
                            0f,
                            hPx.toFloat(),
                            intArrayOf(
                                0x4AFFFFFF,
                                0x1AFFFFFF,
                                0x24FFFFFF,
                                0x62FFFFFF
                            ),
                            floatArrayOf(0f, 0.35f, 0.78f, 1f),
                            Shader.TileMode.CLAMP
                        )
                    } else {
                        LinearGradient(
                            0f,
                            0f,
                            0f,
                            hPx.toFloat(),
                            intArrayOf(
                                0xCCFFFFFF.toInt(),
                                0x22121218,
                                0x38121218
                            ),
                            floatArrayOf(0f, 0.5f, 1f),
                            Shader.TileMode.CLAMP
                        )
                    }
                } else {
                    color = palette.borderColor
                }
            }
            canvas.drawRoundRect(rect, radiusPx, radiusPx, borderPaint)
        }

        return bitmap
    }

    /**
     * Renders a crisp rounded Liquid Optics pill/card surface bitmap for inner widget pills and buttons.
     */
    fun renderRoundedPillBitmap(
        context: Context,
        @ColorInt fillColor: Int,
        @ColorInt strokeColor: Int = Color.TRANSPARENT,
        widthDp: Int = 180,
        heightDp: Int = 44,
        cornerRadiusDp: Int = 14
    ): Bitmap {
        val scale = context.resources.displayMetrics.density.coerceIn(1.5f, 2.5f)
        val wPx = (widthDp.coerceIn(28, 320) * scale).roundToInt()
        val hPx = (heightDp.coerceIn(20, 120) * scale).roundToInt()
        val radiusPx = cornerRadiusDp * scale
        val strokePx = if (Color.alpha(strokeColor) > 0) 1f * scale else 0f

        val bitmap = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val inset = max(strokePx / 2f, 0.5f)
        val rect = RectF(inset, inset, wPx - inset, hPx - inset)

        val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = fillColor
        }
        canvas.drawRoundRect(rect, radiusPx, radiusPx, fillPaint)

        // Subtle glass sheen across pill top
        val isLightFill = ColorUtils.calculateLuminance(fillColor) > 0.6
        val sheenPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            shader = LinearGradient(
                0f,
                0f,
                0f,
                hPx * 0.55f,
                if (isLightFill) 0x33FFFFFF else 0x1EFFFFFF,
                Color.TRANSPARENT,
                Shader.TileMode.CLAMP
            )
        }
        canvas.drawRoundRect(rect, radiusPx, radiusPx, sheenPaint)

        if (strokePx > 0f) {
            val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokePx
                color = strokeColor
            }
            canvas.drawRoundRect(rect, radiusPx, radiusPx, strokePaint)
        }
        return bitmap
    }

    /**
     * Renders a crisp circular progress ring bitmap (used for Today Pulse & Focus Timer).
     */
    fun renderProgressRingBitmap(
        context: Context,
        progress: Float,
        @ColorInt activeColor: Int,
        @ColorInt trackColor: Int,
        sizeDp: Int = 52,
        strokeDp: Float = 5.5f
    ): Bitmap {
        val scale = context.resources.displayMetrics.density.coerceIn(2f, 3f)
        val sizePx = (sizeDp * scale).roundToInt().coerceAtLeast(64)
        val strokePx = strokeDp * scale
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val pad = strokePx / 2f + 2f
        val rect = RectF(pad, pad, sizePx - pad, sizePx - pad)

        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = strokePx
            color = trackColor
            strokeCap = Paint.Cap.ROUND
        }
        canvas.drawArc(rect, 0f, 360f, false, trackPaint)

        val sweep = (progress.coerceIn(0f, 1f) * 360f).coerceAtLeast(if (progress > 0f) 10f else 0f)
        if (sweep > 0f) {
            val activePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokePx
                color = activeColor
                strokeCap = Paint.Cap.ROUND
            }
            canvas.drawArc(rect, -90f, sweep, false, activePaint)
        }
        return bitmap
    }

    /**
     * Renders a rounded checkbox indicator bitmap with automatic high-contrast check ink.
     */
    fun renderCheckboxBitmap(
        context: Context,
        checked: Boolean,
        @ColorInt accentColor: Int,
        @ColorInt strokeColor: Int,
        sizeDp: Int = 22
    ): Bitmap {
        val scale = context.resources.displayMetrics.density.coerceIn(2f, 3f)
        val sizePx = (sizeDp * scale).roundToInt().coerceAtLeast(36)
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val strokePx = 2f * scale
        val pad = strokePx + 2f
        val rect = RectF(pad, pad, sizePx - pad, sizePx - pad)

        if (checked) {
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = accentColor
            }
            canvas.drawOval(rect, fillPaint)

            val checkInk = if (ColorUtils.calculateLuminance(accentColor) > 0.45) {
                0xFF0A0A0E.toInt()
            } else {
                Color.WHITE
            }
            val checkPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = 2.2f * scale
                color = checkInk
                strokeCap = Paint.Cap.ROUND
                strokeJoin = Paint.Join.ROUND
            }
            val cx = sizePx / 2f
            val cy = sizePx / 2f
            val r = sizePx * 0.22f
            canvas.drawLine(cx - r, cy, cx - r * 0.2f, cy + r * 0.78f, checkPaint)
            canvas.drawLine(cx - r * 0.2f, cy + r * 0.78f, cx + r * 1.05f, cy - r * 0.7f, checkPaint)
        } else {
            val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokePx
                color = strokeColor
            }
            canvas.drawOval(rect, ringPaint)
        }
        return bitmap
    }

    fun renderColorDotBitmap(
        context: Context,
        @ColorInt dotColor: Int,
        sizeDp: Int = 10
    ): Bitmap {
        val scale = context.resources.displayMetrics.density.coerceIn(2f, 3f)
        val sizePx = (sizeDp * scale).roundToInt().coerceAtLeast(18)
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = dotColor
        }
        canvas.drawCircle(sizePx / 2f, sizePx / 2f, sizePx / 2f - 1f, paint)
        return bitmap
    }
}
