package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

private val LightColorScheme = lightColorScheme(
    primary = DeepIndigo,
    onPrimary = CrispIvory,
    primaryContainer = DeepIndigoContainer,
    onPrimaryContainer = OnDeepIndigoContainer,
    secondary = WarmTerracotta,
    onSecondary = CrispIvory,
    secondaryContainer = WarmTerracottaContainer,
    onSecondaryContainer = OnWarmTerracottaContainer,
    tertiary = ForestSage,
    onTertiary = CrispIvory,
    tertiaryContainer = ForestSageContainer,
    onTertiaryContainer = OnForestSageContainer,
    error = CrimsonInk,
    onError = CrispIvory,
    errorContainer = CrimsonContainer,
    onErrorContainer = OnCrimsonContainer,
    background = WarmAlabaster,
    onBackground = CharcoalInk,
    surface = CrispIvory,
    onSurface = CharcoalInk,
    surfaceVariant = SoftParchment,
    onSurfaceVariant = SlateMuted,
    outline = WarmDivider,
    outlineVariant = SoftParchment
)

private val DarkColorScheme = darkColorScheme(
    primary = SoftPeriwinkle,
    onPrimary = OnSoftPeriwinkle,
    primaryContainer = DarkIndigoContainer,
    onPrimaryContainer = Color(0xFFFFDCE5),
    secondary = AmberCoral,
    onSecondary = OnAmberCoral,
    secondaryContainer = DarkTerracottaContainer,
    onSecondaryContainer = Color(0xFFFFD0DC),
    tertiary = MintSage,
    onTertiary = OnMintSage,
    tertiaryContainer = DarkSageContainer,
    onTertiaryContainer = MintSage,
    error = SoftCrimson,
    onError = OnSoftCrimson,
    errorContainer = DarkCrimsonContainer,
    onErrorContainer = Color(0xFFFFD6DC),
    background = MidnightSlate,
    onBackground = SoftPaperInk,
    surface = DeepDesk,
    onSurface = SoftPaperInk,
    surfaceVariant = ElevatedSlate,
    onSurfaceVariant = MutedSilverInk,
    outline = DarkOutline,
    outlineVariant = ElevatedSlate
)

val DueTodayShapes = Shapes(
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(22.dp),
    large = RoundedCornerShape(26.dp),
    extraLarge = RoundedCornerShape(32.dp)
)

@Composable
fun DueTodayTheme(
    darkTheme: Boolean = true,
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        shapes = DueTodayShapes,
        content = content
    )
}
