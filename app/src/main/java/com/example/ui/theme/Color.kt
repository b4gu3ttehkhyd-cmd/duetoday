package com.example.ui.theme

import androidx.compose.ui.graphics.Color

// Light Palette — Warm Editorial Paper & Deep Academic Indigo
val WarmAlabaster = Color(0xFFFAF8F4)
val CrispIvory = Color(0xFFFFFFFF)
val SoftParchment = Color(0xFFF2EDE5)
val WarmDivider = Color(0xFFE5DFD5)
val CharcoalInk = Color(0xFF161920)
val SlateMuted = Color(0xFF5A6170)

val DeepIndigo = Color(0xFF1F3A5F)
val DeepIndigoContainer = Color(0xFFD8E4F5)
val OnDeepIndigoContainer = Color(0xFF0E213B)

val WarmTerracotta = Color(0xFFC85A32)
val WarmTerracottaContainer = Color(0xFFFBE1D6)
val OnWarmTerracottaContainer = Color(0xFF471807)

val ForestSage = Color(0xFF2E6F5E)
val ForestSageContainer = Color(0xFFD4ECE5)
val OnForestSageContainer = Color(0xFF0C3329)

val CrimsonInk = Color(0xFFB3261E)
val CrimsonContainer = Color(0xFFFCE4E2)
val OnCrimsonContainer = Color(0xFF4A0A07)

// Dark Palette — Late-Night Editorial Study Desk
val MidnightSlate = Color(0xFF0E1218)
val DeepDesk = Color(0xFF161C26)
val ElevatedSlate = Color(0xFF202836)
val DarkOutline = Color(0xFF313B4D)
val SoftPaperInk = Color(0xFFF3F0EA)
val MutedSilverInk = Color(0xFFA6B0C2)

val SoftPeriwinkle = Color(0xFF9EC2F7)
val OnSoftPeriwinkle = Color(0xFF0C264A)
val DarkIndigoContainer = Color(0xFF233857)

val AmberCoral = Color(0xFFF08A62)
val OnAmberCoral = Color(0xFF491704)
val DarkTerracottaContainer = Color(0xFF532413)

val MintSage = Color(0xFF7AD1B8)
val OnMintSage = Color(0xFF06362A)
val DarkSageContainer = Color(0xFF1A473B)

val SoftCrimson = Color(0xFFF28B82)
val OnSoftCrimson = Color(0xFF560D09)
val DarkCrimsonContainer = Color(0xFF5C1916)

// Deterministic Academic Course Accent Swatches
val CourseAccentPalette = listOf(
    Color(0xFF2B59C3), // Cobalt
    Color(0xFFC85A32), // Terracotta
    Color(0xFF2E6F5E), // Forest Sage
    Color(0xFF7B4B94), // Academic Plum
    Color(0xFFC48A1E), // Ochre Gold
    Color(0xFF1D7A8A), // Deep Teal
    Color(0xFFB8446C), // Berry Rose
    Color(0xFF4F5D75), // Oxford Slate
)

fun courseAccentColor(colorIndex: Int): Color {
    val safeIndex = ((colorIndex % CourseAccentPalette.size) + CourseAccentPalette.size) % CourseAccentPalette.size
    return CourseAccentPalette[safeIndex]
}
