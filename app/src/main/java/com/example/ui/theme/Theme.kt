package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp

val DueTodayShapes = Shapes(
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(22.dp),
    large = RoundedCornerShape(26.dp),
    extraLarge = RoundedCornerShape(32.dp)
)

@Composable
fun DueTodayTheme(
    darkTheme: Boolean = true,
    overrideConfig: AppThemeConfig? = null,
    content: @Composable () -> Unit
) {
    val context = LocalContext.current
    remember(context) {
        AppThemeStore.ensureInitialized(context)
        true
    }
    val storedConfig by AppThemeStore.state.collectAsState()
    val effectiveConfig = overrideConfig ?: storedConfig
    val colorScheme = remember(effectiveConfig) {
        effectiveConfig.toMaterialColorScheme()
    }

    CompositionLocalProvider(LocalAppThemeConfig provides effectiveConfig) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = Typography,
            shapes = DueTodayShapes,
            content = content
        )
    }
}
