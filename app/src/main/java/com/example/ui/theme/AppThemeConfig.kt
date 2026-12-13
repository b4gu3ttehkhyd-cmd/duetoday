package com.example.ui.theme

import android.content.Context
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.toArgb
import androidx.core.graphics.ColorUtils
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Full customizable Liquid Glass color configuration for DueToday.
 * Default values reproduce the pure Obsidian Black (#030305) + Crystal White (#FFFFFF)
 * monochrome Liquid Optics aesthetic with 0% tint wash.
 */
@Immutable
data class AppThemeConfig(
    val backgroundArgb: Int = DEFAULT_BG_ARGB,
    val accentArgb: Int = DEFAULT_ACCENT_ARGB,
    val secondaryArgb: Int = DEFAULT_SECONDARY_ARGB,
    val glassTintArgb: Int = DEFAULT_GLASS_TINT_ARGB,
    val glassTintIntensity: Float = DEFAULT_GLASS_TINT_INTENSITY,
    val presetId: String = DEFAULT_PRESET_ID
) {
    val backgroundColor: Color get() = Color(backgroundArgb)
    val accentColor: Color get() = Color(accentArgb)
    val secondaryColor: Color get() = Color(secondaryArgb)
    val glassTintColor: Color get() = Color(glassTintArgb)

    val isLightSurface: Boolean
        get() = ColorUtils.calculateLuminance(backgroundArgb) > 0.45

    val isDefaultMonochrome: Boolean
        get() = backgroundArgb == DEFAULT_BG_ARGB &&
            accentArgb == DEFAULT_ACCENT_ARGB &&
            secondaryArgb == DEFAULT_SECONDARY_ARGB &&
            glassTintArgb == DEFAULT_GLASS_TINT_ARGB &&
            glassTintIntensity <= 0.005f

    val onBackgroundColor: Color
        get() = if (isLightSurface) Color(0xFF0E0E12) else Color(0xFFFFFFFF)

    val mutedTextColor: Color
        get() = if (isLightSurface) Color(0xFF5A5A66) else Color(0xFFA8A8B6)

    val onAccentColor: Color
        get() = contrastInkFor(accentArgb)

    val onSecondaryColor: Color
        get() = contrastInkFor(secondaryArgb)

    val surfaceColor: Color
        get() = if (isLightSurface) {
            lerp(backgroundColor, Color.White, 0.72f)
        } else {
            lerp(backgroundColor, Color.White, 0.068f)
        }

    val surfaceVariantColor: Color
        get() = if (isLightSurface) {
            lerp(backgroundColor, Color(0xFF101018), 0.06f)
        } else {
            lerp(backgroundColor, Color.White, 0.115f)
        }

    val outlineColor: Color
        get() = if (isLightSurface) {
            lerp(backgroundColor, Color(0xFF0E0E12), 0.16f)
        } else {
            lerp(backgroundColor, glassTintColor, 0.22f).copy(alpha = 0.42f)
                .compositeOver(surfaceVariantColor)
        }

    val ambientGlowColor: Color
        get() = if (glassTintIntensity > 0.01f) {
            glassTintColor
        } else if (accentArgb != DEFAULT_ACCENT_ARGB && accentArgb != 0xFF111116.toInt()) {
            accentColor
        } else {
            if (isLightSurface) Color(0xFFB4B8C4) else Color(0xFFDCE0EE)
        }

    /**
     * Ensures the accent color used for active text/icons on glass surfaces has enough contrast
     * against the chosen background.
     */
    val readableAccentOnSurface: Color
        get() {
            val contrast = ColorUtils.calculateContrast(accentArgb, backgroundArgb)
            return if (contrast >= 3.0) {
                accentColor
            } else {
                if (isLightSurface) lerp(accentColor, Color(0xFF0E0E12), 0.55f)
                else lerp(accentColor, Color.White, 0.55f)
            }
        }

    fun toMaterialColorScheme(): ColorScheme {
        val bg = backgroundColor
        val surf = surfaceColor
        val surfVar = surfaceVariantColor
        val primary = accentColor
        val onPrimary = onAccentColor
        val secondary = secondaryColor
        val onSecondary = onSecondaryColor
        val primaryContainer = primary.copy(alpha = if (isLightSurface) 0.14f else 0.22f)
            .compositeOver(surf)
        val onPrimaryContainer = if (isLightSurface) {
            lerp(primary, Color(0xFF0E0E12), 0.42f)
        } else {
            lerp(primary, Color.White, 0.65f)
        }
        val secondaryContainer = secondary.copy(alpha = if (isLightSurface) 0.14f else 0.18f)
            .compositeOver(surf)
        val onSecondaryContainer = if (isLightSurface) {
            Color(0xFF18181E)
        } else {
            lerp(secondary, Color.White, 0.65f)
        }
        val outline = outlineColor

        return if (isLightSurface) {
            lightColorScheme(
                primary = primary,
                onPrimary = onPrimary,
                primaryContainer = primaryContainer,
                onPrimaryContainer = onPrimaryContainer,
                secondary = secondary,
                onSecondary = onSecondary,
                secondaryContainer = secondaryContainer,
                onSecondaryContainer = onSecondaryContainer,
                tertiary = ForestSage,
                onTertiary = Color.White,
                tertiaryContainer = ForestSageContainer,
                onTertiaryContainer = OnForestSageContainer,
                error = CrimsonInk,
                onError = Color.White,
                errorContainer = CrimsonContainer,
                onErrorContainer = OnCrimsonContainer,
                background = bg,
                onBackground = onBackgroundColor,
                surface = surf,
                onSurface = onBackgroundColor,
                surfaceVariant = surfVar,
                onSurfaceVariant = mutedTextColor,
                outline = outline,
                outlineVariant = surfVar
            )
        } else {
            darkColorScheme(
                primary = primary,
                onPrimary = onPrimary,
                primaryContainer = primaryContainer,
                onPrimaryContainer = onPrimaryContainer,
                secondary = secondary,
                onSecondary = onSecondary,
                secondaryContainer = secondaryContainer,
                onSecondaryContainer = onSecondaryContainer,
                tertiary = MintSage,
                onTertiary = OnMintSage,
                tertiaryContainer = DarkSageContainer,
                onTertiaryContainer = MintSage,
                error = SoftCrimson,
                onError = OnSoftCrimson,
                errorContainer = DarkCrimsonContainer,
                onErrorContainer = Color(0xFFFFD6DC),
                background = bg,
                onBackground = onBackgroundColor,
                surface = surf,
                onSurface = onBackgroundColor,
                surfaceVariant = surfVar,
                onSurfaceVariant = mutedTextColor,
                outline = outline,
                outlineVariant = surfVar
            )
        }
    }

    companion object {
        const val DEFAULT_BG_ARGB: Int = 0xFF030305.toInt()
        const val DEFAULT_ACCENT_ARGB: Int = 0xFFFFFFFF.toInt()
        const val DEFAULT_SECONDARY_ARGB: Int = 0xFFD4D4DF.toInt()
        const val DEFAULT_GLASS_TINT_ARGB: Int = 0xFFFFFFFF.toInt()
        const val DEFAULT_GLASS_TINT_INTENSITY: Float = 0f
        const val DEFAULT_PRESET_ID: String = "obsidian_white"

        fun contrastInkFor(argb: Int): Color {
            return if (ColorUtils.calculateLuminance(argb) > 0.44) {
                Color(0xFF0E0E12)
            } else {
                Color(0xFFFFFFFF)
            }
        }
    }
}

@Immutable
data class AppThemePreset(
    val id: String,
    val name: String,
    val subtitle: String,
    val config: AppThemeConfig
)

@Immutable
data class ColorSwatchOption(
    val name: String,
    val argb: Int
)

val AppThemePresets: List<AppThemePreset> = listOf(
    AppThemePreset(
        id = "obsidian_white",
        name = "Obsidian & White",
        subtitle = "Default pure glass",
        config = AppThemeConfig(
            backgroundArgb = 0xFF030305.toInt(),
            accentArgb = 0xFFFFFFFF.toInt(),
            secondaryArgb = 0xFFD4D4DF.toInt(),
            glassTintArgb = 0xFFFFFFFF.toInt(),
            glassTintIntensity = 0f,
            presetId = "obsidian_white"
        )
    ),
    AppThemePreset(
        id = "midnight_ice",
        name = "Midnight Ice",
        subtitle = "Obsidian + glacier blue",
        config = AppThemeConfig(
            backgroundArgb = 0xFF050914.toInt(),
            accentArgb = 0xFF7CC4FF.toInt(),
            secondaryArgb = 0xFFAEE0FF.toInt(),
            glassTintArgb = 0xFF7CC4FF.toInt(),
            glassTintIntensity = 0.24f,
            presetId = "midnight_ice"
        )
    ),
    AppThemePreset(
        id = "emerald_glass",
        name = "Emerald Glass",
        subtitle = "Deep pine + mint glow",
        config = AppThemeConfig(
            backgroundArgb = 0xFF040D0B.toInt(),
            accentArgb = 0xFF6AD4B5.toInt(),
            secondaryArgb = 0xFFA5F0DA.toInt(),
            glassTintArgb = 0xFF6AD4B5.toInt(),
            glassTintIntensity = 0.24f,
            presetId = "emerald_glass"
        )
    ),
    AppThemePreset(
        id = "violet_prism",
        name = "Violet Prism",
        subtitle = "Velvet night + lavender",
        config = AppThemeConfig(
            backgroundArgb = 0xFF0B0614.toInt(),
            accentArgb = 0xFFC49BFF.toInt(),
            secondaryArgb = 0xFFE2CCFF.toInt(),
            glassTintArgb = 0xFFC49BFF.toInt(),
            glassTintIntensity = 0.26f,
            presetId = "violet_prism"
        )
    ),
    AppThemePreset(
        id = "amber_noir",
        name = "Amber Noir",
        subtitle = "Charcoal + champagne gold",
        config = AppThemeConfig(
            backgroundArgb = 0xFF0C0A05.toInt(),
            accentArgb = 0xFFF5C76B.toInt(),
            secondaryArgb = 0xFFFFE2A8.toInt(),
            glassTintArgb = 0xFFF5C76B.toInt(),
            glassTintIntensity = 0.22f,
            presetId = "amber_noir"
        )
    ),
    AppThemePreset(
        id = "rose_obsidian",
        name = "Rose Obsidian",
        subtitle = "Black glass + rose quartz",
        config = AppThemeConfig(
            backgroundArgb = 0xFF10060B.toInt(),
            accentArgb = 0xFFFF8FB1.toInt(),
            secondaryArgb = 0xFFFFC2D4.toInt(),
            glassTintArgb = 0xFFFF8FB1.toInt(),
            glassTintIntensity = 0.26f,
            presetId = "rose_obsidian"
        )
    ),
    AppThemePreset(
        id = "cyber_cyan",
        name = "Cyber Cyan",
        subtitle = "Deep ocean + neon aqua",
        config = AppThemeConfig(
            backgroundArgb = 0xFF030B10.toInt(),
            accentArgb = 0xFF5CE5F5.toInt(),
            secondaryArgb = 0xFFA6F4FC.toInt(),
            glassTintArgb = 0xFF5CE5F5.toInt(),
            glassTintIntensity = 0.24f,
            presetId = "cyber_cyan"
        )
    ),
    AppThemePreset(
        id = "crimson_glass",
        name = "Crimson Glass",
        subtitle = "Obsidian + ruby highlight",
        config = AppThemeConfig(
            backgroundArgb = 0xFF0E0407.toInt(),
            accentArgb = 0xFFFF5470.toInt(),
            secondaryArgb = 0xFFFF9EB0.toInt(),
            glassTintArgb = 0xFFFF5470.toInt(),
            glassTintIntensity = 0.24f,
            presetId = "crimson_glass"
        )
    ),
    AppThemePreset(
        id = "crystal_light",
        name = "Crystal Light",
        subtitle = "Frosted alabaster + ink",
        config = AppThemeConfig(
            backgroundArgb = 0xFFF2F2F6.toInt(),
            accentArgb = 0xFF111116.toInt(),
            secondaryArgb = 0xFF3A3A46.toInt(),
            glassTintArgb = 0xFFFFFFFF.toInt(),
            glassTintIntensity = 0f,
            presetId = "crystal_light"
        )
    ),
    AppThemePreset(
        id = "paper_indigo",
        name = "Paper Indigo",
        subtitle = "Warm paper + cobalt",
        config = AppThemeConfig(
            backgroundArgb = 0xFFF6F4EE.toInt(),
            accentArgb = 0xFF3B5BDB.toInt(),
            secondaryArgb = 0xFF6B85EE.toInt(),
            glassTintArgb = 0xFF3B5BDB.toInt(),
            glassTintIntensity = 0.14f,
            presetId = "paper_indigo"
        )
    )
)

val AccentColorSwatches: List<ColorSwatchOption> = listOf(
    ColorSwatchOption("Crystal White", 0xFFFFFFFF.toInt()),
    ColorSwatchOption("Ice Blue", 0xFF7CC4FF.toInt()),
    ColorSwatchOption("Emerald Mint", 0xFF6AD4B5.toInt()),
    ColorSwatchOption("Violet Aura", 0xFFC49BFF.toInt()),
    ColorSwatchOption("Amber Gold", 0xFFF5C76B.toInt()),
    ColorSwatchOption("Rose Quartz", 0xFFFF8FB1.toInt()),
    ColorSwatchOption("Cyber Cyan", 0xFF5CE5F5.toInt()),
    ColorSwatchOption("Sunset Coral", 0xFFFF8F6B.toInt()),
    ColorSwatchOption("Crimson", 0xFFFF5470.toInt()),
    ColorSwatchOption("Electric Lime", 0xFFB8F26B.toInt()),
    ColorSwatchOption("Cobalt", 0xFF4C7BFF.toInt()),
    ColorSwatchOption("Obsidian Ink", 0xFF111116.toInt())
)

val BackgroundColorSwatches: List<ColorSwatchOption> = listOf(
    ColorSwatchOption("Obsidian", 0xFF030305.toInt()),
    ColorSwatchOption("Pure OLED", 0xFF000000.toInt()),
    ColorSwatchOption("Midnight Navy", 0xFF050914.toInt()),
    ColorSwatchOption("Deep Emerald", 0xFF040D0B.toInt()),
    ColorSwatchOption("Velvet Plum", 0xFF0B0614.toInt()),
    ColorSwatchOption("Espresso Noir", 0xFF0E0906.toInt()),
    ColorSwatchOption("Carbon Slate", 0xFF101218.toInt()),
    ColorSwatchOption("Crimson Dark", 0xFF0E0407.toInt()),
    ColorSwatchOption("Frosted Light", 0xFFF2F2F6.toInt()),
    ColorSwatchOption("Warm Paper", 0xFFF6F4EE.toInt())
)

val GlassTintSwatches: List<ColorSwatchOption> = listOf(
    ColorSwatchOption("Crystal Clear", 0xFFFFFFFF.toInt()),
    ColorSwatchOption("Ice Blue", 0xFF7CC4FF.toInt()),
    ColorSwatchOption("Mint Aura", 0xFF6AD4B5.toInt()),
    ColorSwatchOption("Violet Glow", 0xFFC49BFF.toInt()),
    ColorSwatchOption("Gold Shimmer", 0xFFF5C76B.toInt()),
    ColorSwatchOption("Rose Mist", 0xFFFF8FB1.toInt()),
    ColorSwatchOption("Aqua Prism", 0xFF5CE5F5.toInt()),
    ColorSwatchOption("Coral Glow", 0xFFFF8F6B.toInt()),
    ColorSwatchOption("Ruby Tint", 0xFFFF5470.toInt()),
    ColorSwatchOption("Lime Haze", 0xFFB8F26B.toInt())
)

fun argbToHexString(argb: Int): String {
    return String.format("#%06X", 0xFFFFFF and argb)
}

fun argbToHsv(argb: Int): FloatArray {
    val hsv = FloatArray(3)
    android.graphics.Color.colorToHSV(argb, hsv)
    return hsv
}

fun hsvToArgb(hue: Float, saturation: Float, value: Float): Int {
    return android.graphics.Color.HSVToColor(
        floatArrayOf(
            hue.coerceIn(0f, 360f),
            saturation.coerceIn(0f, 1f),
            value.coerceIn(0f, 1f)
        )
    )
}

val LocalAppThemeConfig = staticCompositionLocalOf { AppThemeConfig() }

/**
 * Local persistent store for the user's custom Liquid Glass color configuration.
 * Shared across MainActivity and WidgetConfigActivity with zero extra ViewModel plumbing.
 */
object AppThemeStore {
    private const val PREFS_NAME = "duetoday_app_theme_v1"
    private const val KEY_BG = "background_argb"
    private const val KEY_ACCENT = "accent_argb"
    private const val KEY_SECONDARY = "secondary_argb"
    private const val KEY_TINT = "glass_tint_argb"
    private const val KEY_TINT_INTENSITY = "glass_tint_intensity"
    private const val KEY_PRESET_ID = "preset_id"

    private val _state = MutableStateFlow(AppThemeConfig())
    val state: StateFlow<AppThemeConfig> = _state.asStateFlow()

    @Volatile
    private var initialized = false

    fun ensureInitialized(context: Context) {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            _state.value = AppThemeConfig(
                backgroundArgb = prefs.getInt(KEY_BG, AppThemeConfig.DEFAULT_BG_ARGB),
                accentArgb = prefs.getInt(KEY_ACCENT, AppThemeConfig.DEFAULT_ACCENT_ARGB),
                secondaryArgb = prefs.getInt(KEY_SECONDARY, AppThemeConfig.DEFAULT_SECONDARY_ARGB),
                glassTintArgb = prefs.getInt(KEY_TINT, AppThemeConfig.DEFAULT_GLASS_TINT_ARGB),
                glassTintIntensity = prefs.getFloat(KEY_TINT_INTENSITY, AppThemeConfig.DEFAULT_GLASS_TINT_INTENSITY)
                    .coerceIn(0f, 1f),
                presetId = prefs.getString(KEY_PRESET_ID, AppThemeConfig.DEFAULT_PRESET_ID)
                    ?: AppThemeConfig.DEFAULT_PRESET_ID
            )
            initialized = true
        }
    }

    fun update(context: Context, config: AppThemeConfig) {
        val normalized = config.copy(
            glassTintIntensity = config.glassTintIntensity.coerceIn(0f, 1f)
        )
        _state.value = normalized
        initialized = true
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putInt(KEY_BG, normalized.backgroundArgb)
            .putInt(KEY_ACCENT, normalized.accentArgb)
            .putInt(KEY_SECONDARY, normalized.secondaryArgb)
            .putInt(KEY_TINT, normalized.glassTintArgb)
            .putFloat(KEY_TINT_INTENSITY, normalized.glassTintIntensity)
            .putString(KEY_PRESET_ID, normalized.presetId)
            .apply()
    }

    fun applyPreset(context: Context, preset: AppThemePreset) {
        update(context, preset.config)
    }

    fun resetToDefault(context: Context) {
        update(context, AppThemeConfig())
    }
}
