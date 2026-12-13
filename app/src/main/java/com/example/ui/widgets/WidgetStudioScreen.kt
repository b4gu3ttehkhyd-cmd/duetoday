package com.example.ui.widgets

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.AddToHomeScreen
import androidx.compose.material.icons.outlined.BatteryChargingFull
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.EventNote
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.Palette
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.StickyNote2
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.Today
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.Widgets
import androidx.compose.material3.Button
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ui.MainUiState
import com.example.ui.focus.FocusTimerUiState
import com.example.widgets.DueTodayWidgetKind
import com.example.widgets.DueTodayWidgetUpdater
import com.example.widgets.WidgetConfigStore
import com.example.widgets.WidgetDataSnapshot
import com.example.widgets.WidgetStyleConfig
import com.example.widgets.WidgetThemeResolver
import kotlinx.coroutines.launch

@Composable
fun WidgetStudioScreen(
    uiState: MainUiState,
    focusState: FocusTimerUiState,
    onDismiss: () -> Unit,
    onExcludedGradeCoursesChange: (Set<String>) -> Unit = {},
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }
    val isSamsung = remember { WidgetThemeResolver.isSamsungDevice() }

    var selectedKind by remember { mutableStateOf(DueTodayWidgetKind.TODAY_OVERVIEW) }
    var editingPlacedWidgetId by remember { mutableStateOf<Int?>(null) }
    var placedWidgets by remember { mutableStateOf(DueTodayWidgetUpdater.getPlacedWidgets(context)) }
    var config by remember(selectedKind, editingPlacedWidgetId) {
        mutableStateOf(
            (editingPlacedWidgetId?.let { id ->
                WidgetConfigStore.loadForWidget(context, id, selectedKind)
            } ?: WidgetConfigStore.loadTemplate(context, selectedKind)).let { loaded ->
                if (loaded.kind == DueTodayWidgetKind.GRADES_PULSE && editingPlacedWidgetId == null) {
                    loaded.copy(excludedGradeCourseIds = uiState.excludedGradeCourseIds)
                } else {
                    loaded
                }
            }
        )
    }
    var wallpaper by remember { mutableStateOf(SamsungWallpaperBackdrop.OBSIDIAN_OPTICS) }
    var previewDarkMode by remember { mutableStateOf(true) }
    var previewSize by remember(selectedKind) {
        mutableStateOf(defaultPreviewSizeFor(selectedKind))
    }

    LaunchedEffect(uiState.excludedGradeCourseIds, selectedKind, editingPlacedWidgetId) {
        if (config.kind == DueTodayWidgetKind.GRADES_PULSE &&
            editingPlacedWidgetId == null &&
            config.excludedGradeCourseIds != uiState.excludedGradeCourseIds
        ) {
            config = config.copy(excludedGradeCourseIds = uiState.excludedGradeCourseIds)
        }
    }

    // Live data snapshot built straight from the active app state
    val liveSnapshot = remember(
        uiState.courses,
        uiState.allItems,
        uiState.allClassSessions,
        uiState.personalNotes,
        uiState.excludedGradeCourseIds,
        config.kind,
        config.excludedGradeCourseIds,
        focusState
    ) {
        val effectiveExcluded = if (config.kind == DueTodayWidgetKind.GRADES_PULSE) {
            config.excludedGradeCourseIds
        } else {
            uiState.excludedGradeCourseIds
        }
        WidgetDataSnapshot(
            nowMillis = System.currentTimeMillis(),
            courses = uiState.courses,
            allItems = uiState.allItems,
            allClasses = uiState.allClassSessions,
            allNotes = uiState.personalNotes,
            focusState = focusState,
            excludedGradeCourseIds = effectiveExcluded
        )
    }

    LaunchedEffect(Unit) {
        placedWidgets = DueTodayWidgetUpdater.getPlacedWidgets(context)
    }

    val persistCurrentConfig: (WidgetStyleConfig) -> Unit = { updated ->
        val previousExcluded = config.excludedGradeCourseIds
        config = updated
        val placedId = editingPlacedWidgetId
        if (placedId != null) {
            WidgetConfigStore.saveForWidget(context, placedId, updated)
            DueTodayWidgetUpdater.refreshSingleAsync(context, placedId, updated.kind)
        } else {
            WidgetConfigStore.saveTemplate(context, updated)
        }
        if (updated.kind == DueTodayWidgetKind.GRADES_PULSE && updated.excludedGradeCourseIds != previousExcluded) {
            val placed = DueTodayWidgetUpdater.getPlacedWidgets(context)
            WidgetConfigStore.syncExcludedGradeCourseIds(context, updated.excludedGradeCourseIds, placed)
            onExcludedGradeCoursesChange(updated.excludedGradeCourseIds)
            DueTodayWidgetUpdater.refreshAllAsync(context)
        }
    }

    Scaffold(
        modifier = modifier.fillMaxSize(),
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets.safeDrawing,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            Surface(
                color = MaterialTheme.colorScheme.background,
                tonalElevation = 0.dp
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier.testTag("widget_studio_back_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                            contentDescription = stringResource(R.string.widget_studio_back_cd)
                        )
                    }

                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = stringResource(R.string.widget_studio_eyebrow),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.secondary
                        )
                        Text(
                            text = stringResource(R.string.widget_studio_title),
                            style = MaterialTheme.typography.titleLarge,
                            color = MaterialTheme.colorScheme.onBackground,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = MaterialTheme.colorScheme.primaryContainer
                    ) {
                        Text(
                            text = if (isSamsung) "One UI Ready" else "Galaxy Optimized",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 760.dp),
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                // 1. 6-Widget Kind Carousel
                item(key = "widget_kind_picker") {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = stringResource(R.string.widget_studio_choose_kind),
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            DueTodayWidgetKind.entries.forEach { kind ->
                                val selected = selectedKind == kind && editingPlacedWidgetId == null
                                val placedCount = placedWidgets.values.count { it == kind }
                                Surface(
                                    onClick = {
                                        editingPlacedWidgetId = null
                                        selectedKind = kind
                                    },
                                    shape = MaterialTheme.shapes.large,
                                    color = if (selected) {
                                        MaterialTheme.colorScheme.primaryContainer
                                    } else {
                                        MaterialTheme.colorScheme.surface
                                    },
                                    border = BorderStroke(
                                        width = if (selected) 1.5.dp else 1.dp,
                                        color = if (selected) {
                                            MaterialTheme.colorScheme.primary
                                        } else {
                                            MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)
                                        }
                                    ),
                                    modifier = Modifier.testTag("widget_kind_card_${kind.id}")
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Surface(
                                            shape = CircleShape,
                                            color = if (selected) {
                                                MaterialTheme.colorScheme.primary
                                            } else {
                                                MaterialTheme.colorScheme.surfaceVariant
                                            },
                                            modifier = Modifier.size(34.dp)
                                        ) {
                                            Box(contentAlignment = Alignment.Center) {
                                                Icon(
                                                    imageVector = iconForWidgetKind(kind),
                                                    contentDescription = null,
                                                    tint = if (selected) {
                                                        MaterialTheme.colorScheme.onPrimary
                                                    } else {
                                                        MaterialTheme.colorScheme.onSurfaceVariant
                                                    },
                                                    modifier = Modifier.size(18.dp)
                                                )
                                            }
                                        }
                                        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                Text(
                                                    text = kind.title,
                                                    style = MaterialTheme.typography.titleSmall,
                                                    color = if (selected) {
                                                        MaterialTheme.colorScheme.onPrimaryContainer
                                                    } else {
                                                        MaterialTheme.colorScheme.onSurface
                                                    }
                                                )
                                                Surface(
                                                    shape = RoundedCornerShape(999.dp),
                                                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.75f)
                                                ) {
                                                    Text(
                                                        text = kind.defaultGridLabel,
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                                    )
                                                }
                                            }
                                            Text(
                                                text = if (placedCount > 0) {
                                                    "$placedCount on Home screen"
                                                } else {
                                                    kind.subtitle
                                                },
                                                style = MaterialTheme.typography.labelSmall,
                                                color = if (placedCount > 0) {
                                                    MaterialTheme.colorScheme.tertiary
                                                } else {
                                                    MaterialTheme.colorScheme.onSurfaceVariant
                                                },
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier.widthIn(max = 175.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Editing placed widget banner if active
                editingPlacedWidgetId?.let { activeId ->
                    item(key = "editing_placed_banner") {
                        Surface(
                            shape = MaterialTheme.shapes.medium,
                            color = MaterialTheme.colorScheme.tertiaryContainer,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 14.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Editing Home Screen Widget #$activeId",
                                        style = MaterialTheme.typography.labelLarge,
                                        color = MaterialTheme.colorScheme.onTertiaryContainer
                                    )
                                    Text(
                                        text = "Changes update your Samsung home screen instantly.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onTertiaryContainer.copy(alpha = 0.85f)
                                    )
                                }
                                OutlinedButton(
                                    onClick = { editingPlacedWidgetId = null },
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                ) {
                                    Text("Done")
                                }
                            }
                        }
                    }
                }

                // 2. Interactive One UI Wallpaper Preview
                item(key = "widget_live_preview") {
                    WidgetLivePreviewCanvas(
                        config = config,
                        snapshot = liveSnapshot,
                        wallpaper = wallpaper,
                        onSelectWallpaper = { wallpaper = it },
                        previewDarkMode = previewDarkMode,
                        onTogglePreviewDarkMode = { previewDarkMode = it },
                        previewSize = previewSize,
                        onSelectPreviewSize = { previewSize = it }
                    )
                }

                // 3. Primary Pin / Apply Style Action Bar
                item(key = "widget_primary_actions") {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                val pinned = DueTodayWidgetUpdater.requestPinWidget(
                                    context = context,
                                    kind = selectedKind,
                                    config = config
                                )
                                scope.launch {
                                    placedWidgets = DueTodayWidgetUpdater.getPlacedWidgets(context)
                                    snackbarHostState.showSnackbar(
                                        if (pinned) {
                                            "Confirm in the Samsung Home Screen popup to place ${selectedKind.title}"
                                        } else {
                                            "Saved ${selectedKind.title} style! Long-press your Home Screen → Widgets → DueToday to place it."
                                        }
                                    )
                                }
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(52.dp)
                                .testTag("widget_pin_to_home_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.AddToHomeScreen,
                                contentDescription = null,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = stringResource(
                                    R.string.widget_studio_add_to_home,
                                    selectedKind.title
                                )
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            FilledTonalButton(
                                onClick = {
                                    val placed = DueTodayWidgetUpdater.getPlacedWidgets(context)
                                    WidgetConfigStore.applyStyleToAllPlacedAndTemplates(
                                        context = context,
                                        source = config,
                                        placedWidgetKinds = placed
                                    )
                                    DueTodayWidgetUpdater.refreshAllAsync(context)
                                    placedWidgets = placed
                                    scope.launch {
                                        snackbarHostState.showSnackbar(
                                            "Applied this Samsung style across all 6 DueToday widgets"
                                        )
                                    }
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("widget_apply_all_style_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Palette,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Sync Style to All", maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }

                            OutlinedButton(
                                onClick = {
                                    DueTodayWidgetUpdater.refreshAllAsync(context)
                                    placedWidgets = DueTodayWidgetUpdater.getPlacedWidgets(context)
                                    scope.launch {
                                        snackbarHostState.showSnackbar("Refreshed all DueToday widgets")
                                    }
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("widget_refresh_all_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Refresh,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Refresh All", maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }

                // 4. Active Placed Widgets List (tap to reconfigure any specific widget instance)
                if (placedWidgets.isNotEmpty()) {
                    item(key = "placed_widgets_section") {
                        Surface(
                            shape = MaterialTheme.shapes.large,
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.CheckCircle,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.tertiary,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Text(
                                        text = "Active Home Screen Widgets (${placedWidgets.size})",
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                                placedWidgets.forEach { (id, kind) ->
                                    val isEditingThis = editingPlacedWidgetId == id
                                    Surface(
                                        onClick = {
                                            selectedKind = kind
                                            editingPlacedWidgetId = id
                                        },
                                        shape = MaterialTheme.shapes.medium,
                                        color = if (isEditingThis) {
                                            MaterialTheme.colorScheme.primaryContainer
                                        } else {
                                            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)
                                        },
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("placed_widget_row_$id")
                                    ) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(horizontal = 12.dp, vertical = 10.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                                        ) {
                                            Icon(
                                                imageVector = iconForWidgetKind(kind),
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = "${kind.title} (#$id)",
                                                    style = MaterialTheme.typography.titleSmall,
                                                    color = MaterialTheme.colorScheme.onSurface
                                                )
                                                Text(
                                                    text = if (isEditingThis) "Currently editing live" else "Tap to customize this instance",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            Icon(
                                                imageVector = Icons.Outlined.Tune,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 5. Full Customization Inspector
                item(key = "widget_customizer_panel") {
                    WidgetCustomizerPanel(
                        config = config,
                        courses = uiState.courses,
                        onConfigChange = persistCurrentConfig
                    )
                }

                // 6. Samsung One UI Optimization & Smart Stack Guide Card
                item(key = "samsung_one_ui_tips") {
                    Surface(
                        shape = MaterialTheme.shapes.large,
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("samsung_one_ui_guide_card")
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Surface(
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.primaryContainer,
                                    modifier = Modifier.size(38.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = Icons.Outlined.Layers,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "SAMSUNG ONE UI OPTIMIZATION",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.secondary
                                    )
                                    Text(
                                        text = "Smart Stacks, Cover Screen & Live Sync",
                                        style = MaterialTheme.typography.titleMedium,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                            }

                            Text(
                                text = "• Smart Stack Ready: Long-press any 4×2 DueToday widget on Galaxy Home → tap Create stack to swipe between Today Pulse, Class Timetable, and Grades in one space.\n" +
                                    "• One UI Long-Press Settings: Long-press any placed widget → tap Settings to adjust transparency, AMOLED black, or course filters anytime.\n" +
                                    "• Galaxy Z Fold / Cover Screen: Widgets automatically reflow from 2×2 compact to 4×3 expanded when resized.\n" +
                                    "• Keep Countdowns Fresh: Set DueToday Battery to Unrestricted so Samsung Sleeping Apps never pauses class or Focus Timer updates.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            OutlinedButton(
                                onClick = {
                                    val intent = Intent(
                                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                        Uri.fromParts("package", context.packageName, null)
                                    ).apply {
                                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                    }
                                    runCatching { context.startActivity(intent) }
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("samsung_battery_settings_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.BatteryChargingFull,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("Open Galaxy App Battery Settings")
                            }
                        }
                    }
                }

                item(key = "widget_studio_bottom_spacer") {
                    Spacer(modifier = Modifier.height(20.dp))
                }
            }
        }
    }
}

private fun iconForWidgetKind(kind: DueTodayWidgetKind): ImageVector = when (kind) {
    DueTodayWidgetKind.TODAY_OVERVIEW -> Icons.Outlined.Today
    DueTodayWidgetKind.CLASS_SCHEDULE -> Icons.Outlined.CalendarMonth
    DueTodayWidgetKind.DEADLINES_LIST -> Icons.Outlined.EventNote
    DueTodayWidgetKind.FOCUS_TIMER -> Icons.Outlined.Timer
    DueTodayWidgetKind.PINNED_NOTES -> Icons.Outlined.StickyNote2
    DueTodayWidgetKind.GRADES_PULSE -> Icons.Outlined.School
}

private fun defaultPreviewSizeFor(kind: DueTodayWidgetKind): WidgetPreviewSize = when (kind) {
    DueTodayWidgetKind.FOCUS_TIMER -> WidgetPreviewSize.STRIP_4X1
    DueTodayWidgetKind.PINNED_NOTES -> WidgetPreviewSize.COMPACT_2X2
    DueTodayWidgetKind.DEADLINES_LIST -> WidgetPreviewSize.TALL_4X3
    else -> WidgetPreviewSize.STANDARD_4X2
}
