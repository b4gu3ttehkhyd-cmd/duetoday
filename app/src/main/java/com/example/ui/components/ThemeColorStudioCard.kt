package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.ColorLens
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Palette
import androidx.compose.material.icons.outlined.RestartAlt
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.theme.AccentColorSwatches
import com.example.ui.theme.AppThemeConfig
import com.example.ui.theme.AppThemePreset
import com.example.ui.theme.AppThemePresets
import com.example.ui.theme.AppThemeStore
import com.example.ui.theme.BackgroundColorSwatches
import com.example.ui.theme.ColorSwatchOption
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.GlassTintSwatches
import com.example.ui.theme.LiquidGlassButton
import com.example.ui.theme.LiquidGlassSlider
import com.example.ui.theme.LiquidGlassToggle
import com.example.ui.theme.LocalAppThemeConfig
import com.example.ui.theme.argbToHexString
import com.example.ui.theme.argbToHsv
import com.example.ui.theme.hsvToArgb
import com.example.ui.theme.liquidGlassSurface
import kotlin.math.roundToInt

private enum class ThemeColorSlot(val labelRes: Int, val tag: String) {
    ACCENT(R.string.theme_studio_slot_accent, "theme_slot_accent"),
    BACKGROUND(R.string.theme_studio_slot_background, "theme_slot_background"),
    GLASS_TINT(R.string.theme_studio_slot_glass_tint, "theme_slot_glass_tint"),
    SECONDARY(R.string.theme_studio_slot_secondary, "theme_slot_secondary")
}

/**
 * Account card for one-tap theme presets & launching the full Color & Theme Studio sheet.
 */
@Composable
fun ThemeColorStudioCard(
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val themeConfig = LocalAppThemeConfig.current
    var showStudioSheet by rememberSaveable { mutableStateOf(false) }
    var isExpanded by rememberSaveable { mutableStateOf(false) }

    val activePresetName = remember(themeConfig) {
        AppThemePresets.firstOrNull { it.id == themeConfig.presetId }?.name ?: "Custom Palette"
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .liquidGlassSurface(
                shape = RoundedCornerShape(26.dp),
                style = GlassSurfaceStyle.ACCENT_CARD,
                cornerRadiusDp = 26.dp,
                accentColor = MaterialTheme.colorScheme.primary,
                elevation = 8.dp
            )
            .testTag("account_theme_studio_card")
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .clickable {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        isExpanded = !isExpanded
                    }
                    .testTag("account_theme_studio_toggle"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.size(44.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Outlined.Palette,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }
                }

                Column(modifier = Modifier.weight(1f)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.theme_studio_card_title),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.primaryContainer
                        ) {
                            Text(
                                text = activePresetName,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    }
                    Text(
                        text = stringResource(R.string.theme_studio_card_subtitle),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Icon(
                    imageVector = if (isExpanded) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                    contentDescription = if (isExpanded) "Collapse colors" else "Expand colors",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            AnimatedVisibility(visible = isExpanded) {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    // Quick one-tap theme presets strip
                    LazyRow(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        contentPadding = PaddingValues(vertical = 2.dp)
                    ) {
                        items(AppThemePresets, key = { it.id }) { preset ->
                            val isSelected = themeConfig.presetId == preset.id
                            ThemePresetChip(
                                preset = preset,
                                selected = isSelected,
                                onClick = {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    AppThemeStore.applyPreset(context, preset)
                                }
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Button(
                            onClick = { showStudioSheet = true },
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                                .testTag("account_open_theme_studio_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Tune,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(stringResource(R.string.theme_studio_open_cta))
                        }

                        if (!themeConfig.isDefaultMonochrome) {
                            OutlinedButton(
                                onClick = {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    AppThemeStore.resetToDefault(context)
                                },
                                modifier = Modifier
                                    .height(48.dp)
                                    .testTag("account_theme_reset_quick_button"),
                                contentPadding = PaddingValues(horizontal = 14.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.RestartAlt,
                                    contentDescription = stringResource(R.string.theme_studio_reset_cta),
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showStudioSheet) {
        ThemeColorStudioSheet(
            onDismiss = { showStudioSheet = false }
        )
    }
}

@Composable
private fun ThemePresetChip(
    preset: AppThemePreset,
    selected: Boolean,
    onClick: () -> Unit
) {
    val borderColor = if (selected) {
        MaterialTheme.colorScheme.primary
    } else {
        MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)
    }
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (selected) 0.92f else 0.60f),
        border = BorderStroke(if (selected) 1.5.dp else 1.dp, borderColor),
        modifier = Modifier
            .defaultMinSize(minHeight = 48.dp)
            .testTag("theme_preset_${preset.id}")
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 11.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            // Dual-tone palette orb (Background outer, Accent inner)
            Box(
                modifier = Modifier
                    .size(26.dp)
                    .clip(CircleShape)
                    .background(preset.config.backgroundColor)
                    .border(
                        width = 1.5.dp,
                        color = preset.config.accentColor.copy(alpha = 0.85f),
                        shape = CircleShape
                    ),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    modifier = Modifier
                        .size(11.dp)
                        .clip(CircleShape)
                        .background(preset.config.accentColor)
                )
            }
            Text(
                text = preset.name,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ThemeColorStudioSheet(
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val themeConfig = LocalAppThemeConfig.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var selectedSlot by rememberSaveable { mutableStateOf(ThemeColorSlot.ACCENT) }
    var previewToggleOn by remember { mutableStateOf(true) }
    var previewSliderVal by remember { mutableFloatStateOf(0.68f) }

    val activeSlotArgb = when (selectedSlot) {
        ThemeColorSlot.ACCENT -> themeConfig.accentArgb
        ThemeColorSlot.BACKGROUND -> themeConfig.backgroundArgb
        ThemeColorSlot.GLASS_TINT -> themeConfig.glassTintArgb
        ThemeColorSlot.SECONDARY -> themeConfig.secondaryArgb
    }

    val activeHsv = remember(activeSlotArgb) { argbToHsv(activeSlotArgb) }
    val slotSwatches = when (selectedSlot) {
        ThemeColorSlot.ACCENT -> AccentColorSwatches
        ThemeColorSlot.BACKGROUND -> BackgroundColorSwatches
        ThemeColorSlot.GLASS_TINT -> GlassTintSwatches
        ThemeColorSlot.SECONDARY -> AccentColorSwatches
    }

    fun updateSlotColor(newArgb: Int) {
        val next = when (selectedSlot) {
            ThemeColorSlot.ACCENT -> themeConfig.copy(
                accentArgb = newArgb,
                presetId = "custom"
            )
            ThemeColorSlot.BACKGROUND -> {
                val nextConfig = themeConfig.copy(
                    backgroundArgb = newArgb,
                    presetId = "custom"
                )
                // If user switches to a very bright background while accent is pure white,
                // automatically nudge accent to obsidian ink so buttons stay crisp and visible!
                if (nextConfig.isLightSurface && nextConfig.accentArgb == AppThemeConfig.DEFAULT_ACCENT_ARGB) {
                    nextConfig.copy(accentArgb = 0xFF111116.toInt())
                } else if (!nextConfig.isLightSurface && nextConfig.accentArgb == 0xFF111116.toInt()) {
                    nextConfig.copy(accentArgb = AppThemeConfig.DEFAULT_ACCENT_ARGB)
                } else {
                    nextConfig
                }
            }
            ThemeColorSlot.GLASS_TINT -> themeConfig.copy(
                glassTintArgb = newArgb,
                glassTintIntensity = if (newArgb == AppThemeConfig.DEFAULT_GLASS_TINT_ARGB) {
                    themeConfig.glassTintIntensity
                } else {
                    themeConfig.glassTintIntensity.coerceAtLeast(0.24f)
                },
                presetId = "custom"
            )
            ThemeColorSlot.SECONDARY -> themeConfig.copy(
                secondaryArgb = newArgb,
                presetId = "custom"
            )
        }
        AppThemeStore.update(context, next)
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surface,
        contentColor = MaterialTheme.colorScheme.onSurface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .navigationBarsPadding()
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = stringResource(R.string.theme_studio_sheet_title),
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = stringResource(R.string.theme_studio_sheet_subtitle),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant
                ) {
                    Text(
                        text = argbToHexString(activeSlotArgb),
                        fontFamily = FontFamily.Monospace,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                    )
                }
            }

            // Live Interactive Liquid Glass Preview
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(themeConfig.backgroundColor)
                    .border(
                        width = 1.dp,
                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f),
                        shape = RoundedCornerShape(24.dp)
                    )
                    .padding(14.dp)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(20.dp),
                            style = GlassSurfaceStyle.CARD,
                            cornerRadiusDp = 20.dp
                        )
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.theme_studio_preview_title),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = stringResource(R.string.theme_studio_preview_subtitle),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        LiquidGlassToggle(
                            checked = previewToggleOn,
                            onCheckedChange = { previewToggleOn = it },
                            modifier = Modifier.testTag("theme_preview_toggle")
                        )
                    }

                    LiquidGlassSlider(
                        value = previewSliderVal,
                        onValueChange = { previewSliderVal = it },
                        showPercentage = true,
                        modifier = Modifier.testTag("theme_preview_slider")
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        LiquidGlassButton(
                            onClick = {},
                            primary = true,
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .testTag("theme_preview_primary_btn")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.AutoAwesome,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(stringResource(R.string.theme_studio_preview_cta))
                        }
                        LiquidGlassButton(
                            onClick = {},
                            primary = false,
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                            modifier = Modifier.testTag("theme_preview_secondary_btn")
                        ) {
                            Text(stringResource(R.string.theme_studio_preview_glass))
                        }
                    }
                }
            }

            // One-tap Curated Theme Presets
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = stringResource(R.string.theme_studio_presets_label),
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(AppThemePresets, key = { it.id }) { preset ->
                        ThemePresetChip(
                            preset = preset,
                            selected = themeConfig.presetId == preset.id,
                            onClick = {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                AppThemeStore.applyPreset(context, preset)
                            }
                        )
                    }
                }
            }

            // Color Slot Tabs: Accent (White) | Background | Glass Tint | Secondary
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = stringResource(R.string.theme_studio_customize_slot_label),
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(ThemeColorSlot.entries, key = { it.name }) { slot ->
                        val slotColor = when (slot) {
                            ThemeColorSlot.ACCENT -> themeConfig.accentColor
                            ThemeColorSlot.BACKGROUND -> themeConfig.backgroundColor
                            ThemeColorSlot.GLASS_TINT -> themeConfig.glassTintColor
                            ThemeColorSlot.SECONDARY -> themeConfig.secondaryColor
                        }
                        FilterChip(
                            selected = selectedSlot == slot,
                            onClick = { selectedSlot = slot },
                            label = { Text(stringResource(slot.labelRes)) },
                            leadingIcon = {
                                Box(
                                    modifier = Modifier
                                        .size(14.dp)
                                        .clip(CircleShape)
                                        .background(slotColor)
                                        .border(
                                            1.dp,
                                            MaterialTheme.colorScheme.outline,
                                            CircleShape
                                        )
                                )
                            },
                            modifier = Modifier.testTag(slot.tag)
                        )
                    }
                }
            }

            // Swatches for the active slot
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = stringResource(R.string.theme_studio_swatches_label),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    if (selectedSlot == ThemeColorSlot.GLASS_TINT) {
                        Surface(
                            onClick = {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                AppThemeStore.update(
                                    context,
                                    themeConfig.copy(
                                        glassTintArgb = themeConfig.accentArgb,
                                        glassTintIntensity = themeConfig.glassTintIntensity.coerceAtLeast(0.26f),
                                        presetId = "custom"
                                    )
                                )
                            },
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.primaryContainer,
                            modifier = Modifier.testTag("theme_match_accent_tint_button")
                        ) {
                            Text(
                                text = stringResource(R.string.theme_studio_match_accent),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }
                }

                ColorSwatchGrid(
                    swatches = slotSwatches,
                    selectedArgb = activeSlotArgb,
                    onSelect = { argb ->
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        updateSlotColor(argb)
                    }
                )
            }

            // Full-Spectrum Custom Color Mixer (Hue + Saturation + Brightness)
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.ColorLens,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = stringResource(R.string.theme_studio_custom_mixer_label),
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }

                // Rainbow Hue Bar
                RainbowHueSlider(
                    hue = activeHsv[0],
                    onHueChange = { newHue ->
                        val sat = if (activeHsv[1] < 0.12f) 0.72f else activeHsv[1]
                        val bri = when {
                            selectedSlot == ThemeColorSlot.BACKGROUND -> activeHsv[2].coerceAtLeast(0.08f)
                            activeHsv[2] < 0.25f -> 0.92f
                            else -> activeHsv[2]
                        }
                        updateSlotColor(hsvToArgb(newHue, sat, bri))
                    },
                    modifier = Modifier.testTag("theme_custom_hue_slider")
                )

                // Saturation Slider
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = stringResource(R.string.theme_studio_saturation_label),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    LiquidGlassSlider(
                        value = activeHsv[1],
                        onValueChange = { newSat ->
                            updateSlotColor(hsvToArgb(activeHsv[0], newSat, activeHsv[2]))
                        },
                        showPercentage = true,
                        accentColor = Color(activeSlotArgb),
                        modifier = Modifier.testTag("theme_custom_saturation_slider")
                    )
                }

                // Brightness Slider
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = stringResource(R.string.theme_studio_brightness_label),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    LiquidGlassSlider(
                        value = activeHsv[2],
                        onValueChange = { newBri ->
                            updateSlotColor(hsvToArgb(activeHsv[0], activeHsv[1], newBri))
                        },
                        showPercentage = true,
                        accentColor = Color(activeSlotArgb),
                        modifier = Modifier.testTag("theme_custom_brightness_slider")
                    )
                }
            }

            // Glass Tint Intensity Slider (controls optical glow & tinted refraction wash)
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = stringResource(R.string.theme_studio_glass_intensity_label),
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = if (themeConfig.glassTintIntensity <= 0.01f) {
                            stringResource(R.string.theme_studio_glass_crystal_clear)
                        } else {
                            "${(themeConfig.glassTintIntensity * 100f).roundToInt()}%"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                LiquidGlassSlider(
                    value = themeConfig.glassTintIntensity,
                    onValueChange = { intensity ->
                        AppThemeStore.update(
                            context,
                            themeConfig.copy(
                                glassTintIntensity = intensity,
                                presetId = "custom"
                            )
                        )
                    },
                    showPercentage = true,
                    accentColor = themeConfig.glassTintColor,
                    modifier = Modifier.testTag("theme_glass_tint_intensity_slider")
                )
            }

            // Bottom Actions: Reset + Done
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp, bottom = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        AppThemeStore.resetToDefault(context)
                    },
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("theme_studio_reset_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.RestartAlt,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(stringResource(R.string.theme_studio_reset_cta))
                }
                Button(
                    onClick = onDismiss,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("theme_studio_done_button")
                ) {
                    Text(stringResource(R.string.theme_studio_done_cta))
                }
            }
        }
    }
}

@Composable
private fun ColorSwatchGrid(
    swatches: List<ColorSwatchOption>,
    selectedArgb: Int,
    onSelect: (Int) -> Unit
) {
    val rows = remember(swatches) { swatches.chunked(6) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        rows.forEach { rowItems ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                rowItems.forEach { option ->
                    val isSelected = option.argb == selectedArgb
                    val checkInk = AppThemeConfig.contrastInkFor(option.argb)
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
                            .semantics {
                                role = Role.Button
                                contentDescription = option.name
                            }
                            .clickable { onSelect(option.argb) }
                            .testTag("theme_swatch_${option.name.lowercase().replace(' ', '_')}"),
                        contentAlignment = Alignment.Center
                    ) {
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(CircleShape)
                                .background(Color(option.argb))
                                .border(
                                    width = if (isSelected) 2.5.dp else 1.dp,
                                    color = if (isSelected) {
                                        MaterialTheme.colorScheme.primary
                                    } else {
                                        MaterialTheme.colorScheme.outline.copy(alpha = 0.7f)
                                    },
                                    shape = CircleShape
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            if (isSelected) {
                                Icon(
                                    imageVector = Icons.Outlined.Check,
                                    contentDescription = null,
                                    tint = checkInk,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                }
                repeat((6 - rowItems.size).coerceAtLeast(0)) {
                    Spacer(modifier = Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun RainbowHueSlider(
    hue: Float,
    onHueChange: (Float) -> Unit,
    modifier: Modifier = Modifier
) {
    val rainbowColors = remember {
        listOf(
            Color(0xFFFF3B30),
            Color(0xFFFFCC00),
            Color(0xFF34C759),
            Color(0xFF00C7BE),
            Color(0xFF007AFF),
            Color(0xFFAF52DE),
            Color(0xFFFF2D55),
            Color(0xFFFF3B30)
        )
    }
    val density = LocalDensity.current
    val thumbSize = 26.dp
    val thumbPx = with(density) { thumbSize.toPx() }
    val fraction = (hue / 360f).coerceIn(0f, 1f)

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(
            text = stringResource(R.string.theme_studio_hue_label),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp)
                .pointerInput(Unit) {
                    detectTapGestures { offset ->
                        val usable = (size.width - thumbPx).coerceAtLeast(1f)
                        val p = ((offset.x - thumbPx * 0.5f) / usable).coerceIn(0f, 1f)
                        onHueChange(p * 360f)
                    }
                }
                .pointerInput(Unit) {
                    detectHorizontalDragGestures { change, _ ->
                        change.consume()
                        val usable = (size.width - thumbPx).coerceAtLeast(1f)
                        val p = ((change.position.x - thumbPx * 0.5f) / usable).coerceIn(0f, 1f)
                        onHueChange(p * 360f)
                    }
                },
            contentAlignment = Alignment.CenterStart
        ) {
            val totalW = constraints.maxWidth.toFloat().coerceAtLeast(1f)
            val usableW = (totalW - thumbPx).coerceAtLeast(1f)
            val thumbLeft = (usableW * fraction).coerceIn(0f, usableW)

            Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(14.dp)
                    .padding(horizontal = 4.dp)
            ) {
                drawRoundRect(
                    brush = Brush.horizontalGradient(rainbowColors),
                    cornerRadius = CornerRadius(size.height * 0.5f, size.height * 0.5f)
                )
            }

            Box(
                modifier = Modifier
                    .offset { IntOffset(thumbLeft.roundToInt(), 0) }
                    .size(thumbSize)
                    .clip(CircleShape)
                    .background(Color(hsvToArgb(hue, 1f, 1f)))
                    .border(2.5.dp, Color.White, CircleShape)
            )
        }
    }
}
