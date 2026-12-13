package com.example.widgets

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.security.SecureCredentialsStore
import com.example.ui.focus.FocusTimerUiState
import com.example.ui.theme.DueTodayTheme
import com.example.ui.widgets.SamsungWallpaperBackdrop
import com.example.ui.widgets.WidgetCustomizerPanel
import com.example.ui.widgets.WidgetLivePreviewCanvas
import com.example.ui.widgets.WidgetPreviewSize
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Native Android & Samsung One UI Widget Configuration / Reconfiguration Activity.
 * Invoked automatically when a user long-presses any placed DueToday widget and taps "Settings"
 * in Samsung One UI, or taps the gear button directly on a widget.
 */
class WidgetConfigActivity : ComponentActivity() {

    private var appWidgetId: Int = AppWidgetManager.INVALID_APPWIDGET_ID

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Ensure canceling leaves placement/reconfiguration clean
        setResult(Activity.RESULT_CANCELED)

        appWidgetId = intent?.extras?.getInt(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish()
            return
        }

        val manager = AppWidgetManager.getInstance(this)
        val providerClassName = runCatching {
            manager.getAppWidgetInfo(appWidgetId)?.provider?.className
        }.getOrNull()
        val kind = DueTodayWidgetUpdater.kindForProviderClassName(providerClassName)
            ?: DueTodayWidgetKind.TODAY_OVERVIEW

        val initialConfig = WidgetConfigStore.loadForWidget(this, appWidgetId, kind)

        enableEdgeToEdge()
        setContent {
            DueTodayTheme {
                WidgetConfigScreen(
                    appWidgetId = appWidgetId,
                    kind = kind,
                    initialConfig = initialConfig,
                    onCancel = { finish() },
                    onSaveAndFinish = { updatedConfig ->
                        WidgetConfigStore.saveForWidget(this, appWidgetId, updatedConfig)
                        WidgetConfigStore.saveTemplate(this, updatedConfig)
                        val resultIntent = Intent().apply {
                            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                        }
                        setResult(Activity.RESULT_OK, resultIntent)
                        finish()
                    }
                )
            }
        }
    }
}

@Composable
private fun WidgetConfigScreen(
    appWidgetId: Int,
    kind: DueTodayWidgetKind,
    initialConfig: WidgetStyleConfig,
    onCancel: () -> Unit,
    onSaveAndFinish: (WidgetStyleConfig) -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val scope = rememberCoroutineScope()

    var config by remember { mutableStateOf(initialConfig) }
    var isSaving by remember { mutableStateOf(false) }
    var wallpaper by remember { mutableStateOf(SamsungWallpaperBackdrop.GALAXY_AURORA) }
    var previewDarkMode by remember { mutableStateOf(WidgetThemeResolver.isSystemDark(context)) }
    var previewSize by remember {
        mutableStateOf(
            when (kind) {
                DueTodayWidgetKind.FOCUS_TIMER -> WidgetPreviewSize.STRIP_4X1
                DueTodayWidgetKind.PINNED_NOTES -> WidgetPreviewSize.COMPACT_2X2
                DueTodayWidgetKind.DEADLINES_LIST -> WidgetPreviewSize.TALL_4X3
                else -> WidgetPreviewSize.STANDARD_4X2
            }
        )
    }
    var snapshot by remember {
        mutableStateOf(
            WidgetDataSnapshot(
                nowMillis = System.currentTimeMillis(),
                courses = emptyList(),
                allItems = emptyList(),
                allClasses = emptyList(),
                allNotes = emptyList(),
                focusState = FocusTimerUiState()
            )
        )
    }

    LaunchedEffect(Unit) {
        snapshot = withContext(Dispatchers.IO) {
            WidgetDataSnapshot.loadFromDevice(context)
        }
    }

    Scaffold(
        modifier = Modifier.fillMaxSize(),
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets.safeDrawing,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                IconButton(
                    onClick = onCancel,
                    modifier = Modifier.testTag("widget_config_cancel_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Close,
                        contentDescription = stringResource(R.string.courses_cancel)
                    )
                }

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = stringResource(R.string.widget_config_eyebrow),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.secondary
                    )
                    Text(
                        text = kind.title,
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onBackground,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        },
        bottomBar = {
            Surface(
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 2.dp
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 12.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Button(
                        enabled = !isSaving,
                        onClick = {
                            isSaving = true
                            scope.launch {
                                withContext(Dispatchers.IO) {
                                    WidgetConfigStore.saveForWidget(context, appWidgetId, config)
                                    WidgetConfigStore.saveTemplate(context, config)
                                    if (kind == DueTodayWidgetKind.GRADES_PULSE) {
                                        SecureCredentialsStore(context).setExcludedGradeCourseIds(
                                            config.excludedGradeCourseIds
                                        )
                                        val placed = DueTodayWidgetUpdater.getPlacedWidgets(context)
                                        WidgetConfigStore.syncExcludedGradeCourseIds(
                                            context,
                                            config.excludedGradeCourseIds,
                                            placed
                                        )
                                        DueTodayWidgetUpdater.refreshAllNow(context)
                                    } else {
                                        DueTodayWidgetUpdater.refreshSingleNow(context, appWidgetId, kind)
                                    }
                                }
                                onSaveAndFinish(config)
                            }
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .widthIn(max = 600.dp)
                            .height(50.dp)
                            .testTag("widget_config_apply_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Check,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = if (isSaving) {
                                stringResource(R.string.widget_config_applying)
                            } else {
                                stringResource(R.string.widget_config_apply)
                            }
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
                item(key = "config_live_preview") {
                    WidgetLivePreviewCanvas(
                        config = config,
                        snapshot = snapshot,
                        wallpaper = wallpaper,
                        onSelectWallpaper = { wallpaper = it },
                        previewDarkMode = previewDarkMode,
                        onTogglePreviewDarkMode = { previewDarkMode = it },
                        previewSize = previewSize,
                        onSelectPreviewSize = { previewSize = it }
                    )
                }

                item(key = "config_customizer_panel") {
                    WidgetCustomizerPanel(
                        config = config,
                        courses = snapshot.courses,
                        onConfigChange = { config = it }
                    )
                }

                item(key = "config_bottom_spacer") {
                    Spacer(modifier = Modifier.height(12.dp))
                }
            }
        }
    }
}
