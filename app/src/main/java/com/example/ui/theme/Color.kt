package com.example.ui.theme

import androidx.compose.ui.graphics.Color

// Liquid Optics Palette — Exact colors from user's Liquid Glass specification
// Core tokens: --lg-bg: #030305, --lg-ink: #FFFFFF, --lg-ink-dim: rgba(255,255,255,0.64),
// --lg-accent / --lg-on-color: #C82B52, radial glow: #9E1B3B, glass tint: #111116 / #18181E,
// light fallback: #F2F2F6 / #0E0E12.

val LiquidObsidianBg = Color(0xFF030305)
val LiquidObsidianCanvas = Color(0xFF020204)
val LiquidGlassTint = Color(0xFF111116)
val LiquidGlassSurface = Color(0xFF18181E)
val LiquidGlassBorder = Color(0x2EFFFFFF) // rgba(255, 255, 255, 0.18)
val LiquidCrimsonAccent = Color(0xFFC82B52)
val LiquidCrimsonOrb = Color(0xFF9E1B3B)
val LiquidInkWhite = Color(0xFFFFFFFF)
val LiquidInkDim = Color(0xFFA3A3B0) // ~rgba(255, 255, 255, 0.64)

// Light Palette — Liquid Optics Light (#F2F2F6 + #C82B52 Crimson + #0E0E12 Ink)
val WarmAlabaster = Color(0xFFF2F2F6)
val CrispIvory = Color(0xFFFFFFFF)
val SoftParchment = Color(0xFFE7E7EE)
val WarmDivider = Color(0xFFD5D5E0)
val CharcoalInk = Color(0xFF0E0E12)
val SlateMuted = Color(0xFF5A5A66)

val DeepIndigo = Color(0xFFC82B52)
val DeepIndigoContainer = Color(0xFFFCE0E7)
val OnDeepIndigoContainer = Color(0xFF5A0B20)

val WarmTerracotta = Color(0xFF9E1B3B)
val WarmTerracottaContainer = Color(0xFFF9D8E0)
val OnWarmTerracottaContainer = Color(0xFF470818)

val ForestSage = Color(0xFF2E8B73)
val ForestSageContainer = Color(0xFFD6F2EA)
val OnForestSageContainer = Color(0xFF0A362B)

val CrimsonInk = Color(0xFFD6324A)
val CrimsonContainer = Color(0xFFFEE2E6)
val OnCrimsonContainer = Color(0xFF520A16)

// Dark Palette — Liquid Optics Obsidian (#030305 + #111116 Glass + #C82B52 Crimson + #FFFFFF Ink)
val MidnightSlate = Color(0xFF030305)
val DeepDesk = Color(0xFF111116)
val ElevatedSlate = Color(0xFF18181E)
val DarkOutline = Color(0xFF2D2D38)
val SoftPaperInk = Color(0xFFFFFFFF)
val MutedSilverInk = Color(0xFFA3A3B0)

val SoftPeriwinkle = Color(0xFFC82B52)
val OnSoftPeriwinkle = Color(0xFFFFFFFF)
val DarkIndigoContainer = Color(0xFF3E101E)

val AmberCoral = Color(0xFFE8567A)
val OnAmberCoral = Color(0xFFFFFFFF)
val DarkTerracottaContainer = Color(0xFF35111C)

val MintSage = Color(0xFF6AD4B5)
val OnMintSage = Color(0xFF062E23)
val DarkSageContainer = Color(0xFF15362D)

val SoftCrimson = Color(0xFFFF6B81)
val OnSoftCrimson = Color(0xFF470611)
val DarkCrimsonContainer = Color(0xFF4A101B)

// Deterministic Academic Course Accent Swatches (harmonized with Obsidian & Ruby Crimson)
val CourseAccentPalette = listOf(
    Color(0xFFC82B52), // Signature Ruby Crimson
    Color(0xFFE8567A), // Rose Quartz
    Color(0xFF6AD4B5), // Glacial Mint
    Color(0xFF9B6BFF), // Amethyst
    Color(0xFFF09D51), // Warm Amber
    Color(0xFF4CC3E8), // Cyan Glass
    Color(0xFFD94B8B), // Magenta Berry
    Color(0xFF8C94B0), // Cool Silver Slate
)

fun courseAccentColor(colorIndex: Int): Color {
    val safeIndex = ((colorIndex % CourseAccentPalette.size) + CourseAccentPalette.size) % CourseAccentPalette.size
    return CourseAccentPalette[safeIndex]
}
