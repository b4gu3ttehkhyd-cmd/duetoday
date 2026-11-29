package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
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
    onPrimaryContainer = SoftPeriwinkle,
    secondary = AmberCoral,
    onSecondary = OnAmberCoral,
    secondaryContainer = DarkTerracottaContainer,
    onSecondaryContainer = AmberCoral,
    tertiary = MintSage,
    onTertiary = OnMintSage,
    tertiaryContainer = DarkSageContainer,
    onTertiaryContainer = MintSage,
    error = SoftCrimson,
    onError = OnSoftCrimson,
    errorContainer = DarkCrimsonContainer,
    onErrorContainer = SoftCrimson,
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
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun DueTodayTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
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
