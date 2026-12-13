package com.example.ui.theme

import androidx.compose.ui.graphics.Color

// Pure Monochrome Liquid Optics Palette — Exact match to user's screenshot & code
// Core tokens: --lg-bg: #030305, --lg-ink: #FFFFFF, --lg-ink-dim: rgba(255,255,255,0.64),
// --lg-accent / --lg-on-color: #FFFFFF, tint: #FFFFFF (tintDensity: 0), glass surface: #111116 / #18181E.

val LiquidObsidianBg = Color(0xFF030305)
val LiquidObsidianCanvas = Color(0xFF020204)
val LiquidGlassTint = Color(0xFFFFFFFF)
val LiquidGlassSurface = Color(0xFF18181E)
val LiquidGlassBorder = Color(0x2EFFFFFF) // rgba(255, 255, 255, 0.18)
val LiquidCrimsonAccent = Color(0xFFFFFFFF)
val LiquidCrimsonOrb = Color(0xFFFFFFFF)
val LiquidInkWhite = Color(0xFFFFFFFF)
val LiquidInkDim = Color(0xFFA3A3B0) // ~rgba(255, 255, 255, 0.64)

// Light Palette — Crisp Monochrome Liquid Glass (#F2F2F6 + #0E0E12 Ink)
val WarmAlabaster = Color(0xFFF2F2F6)
val CrispIvory = Color(0xFFFFFFFF)
val SoftParchment = Color(0xFFE7E7EE)
val WarmDivider = Color(0xFFD4D4DE)
val CharcoalInk = Color(0xFF0E0E12)
val SlateMuted = Color(0xFF5A5A66)

val DeepIndigo = Color(0xFF111116)
val DeepIndigoContainer = Color(0xFFE6E6EE)
val OnDeepIndigoContainer = Color(0xFF0E0E12)

val WarmTerracotta = Color(0xFF3A3A46)
val WarmTerracottaContainer = Color(0xFFECECF4)
val OnWarmTerracottaContainer = Color(0xFF18181E)

val ForestSage = Color(0xFF2E8B73)
val ForestSageContainer = Color(0xFFD6F2EA)
val OnForestSageContainer = Color(0xFF0A362B)

val CrimsonInk = Color(0xFFD6324A)
val CrimsonContainer = Color(0xFFFEE2E6)
val OnCrimsonContainer = Color(0xFF520A16)

// Dark Palette — Pure Obsidian & Crystal White Liquid Glass (#030305 + #FFFFFF Accent)
val MidnightSlate = Color(0xFF030305)
val DeepDesk = Color(0xFF111116)
val ElevatedSlate = Color(0xFF18181E)
val DarkOutline = Color(0xFF2D2D38)
val SoftPaperInk = Color(0xFFFFFFFF)
val MutedSilverInk = Color(0xFFA3A3B0)

val SoftPeriwinkle = Color(0xFFFFFFFF)
val OnSoftPeriwinkle = Color(0xFF0E0E12)
val DarkIndigoContainer = Color(0xFF262630)

val AmberCoral = Color(0xFFD4D4DF)
val OnAmberCoral = Color(0xFF0E0E12)
val DarkTerracottaContainer = Color(0xFF20202A)

val MintSage = Color(0xFF6AD4B5)
val OnMintSage = Color(0xFF062E23)
val DarkSageContainer = Color(0xFF15362D)

val SoftCrimson = Color(0xFFFF4D67)
val OnSoftCrimson = Color(0xFF470611)
val DarkCrimsonContainer = Color(0xFF3A1820)

// Deterministic Academic Course Accent Swatches (cool monochrome + clean pastel optics)
val CourseAccentPalette = listOf(
    Color(0xFFFFFFFF), // Pure Crystal White
    Color(0xFFA8B4CC), // Brushed Silver
    Color(0xFF6AD4B5), // Glacial Mint
    Color(0xFF7CB4FF), // Ice Blue
    Color(0xFFB5A4FF), // Soft Quartz
    Color(0xFF64D2E8), // Clear Cyan
    Color(0xFFF0C27B), // Champagne Gold
    Color(0xFF9EA4B8), // Cool Graphite
)

fun courseAccentColor(colorIndex: Int): Color {
    val safeIndex = ((colorIndex % CourseAccentPalette.size) + CourseAccentPalette.size) % CourseAccentPalette.size
    return CourseAccentPalette[safeIndex]
}
