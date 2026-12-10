package com.example.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Coordinates updates, active instance discovery, and Samsung One UI one-tap Home Screen pinning
 * across all 6 DueToday AppWidgetProviders.
 */
object DueTodayWidgetUpdater {

    private val widgetScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    fun providerClassFor(kind: DueTodayWidgetKind): Class<out AppWidgetProvider> = when (kind) {
        DueTodayWidgetKind.TODAY_OVERVIEW -> TodayOverviewWidgetProvider::class.java
        DueTodayWidgetKind.CLASS_SCHEDULE -> ClassScheduleWidgetProvider::class.java
        DueTodayWidgetKind.DEADLINES_LIST -> DeadlinesWidgetProvider::class.java
        DueTodayWidgetKind.FOCUS_TIMER -> FocusTimerWidgetProvider::class.java
        DueTodayWidgetKind.PINNED_NOTES -> NotesWidgetProvider::class.java
        DueTodayWidgetKind.GRADES_PULSE -> GradesWidgetProvider::class.java
    }

    fun kindForProviderClassName(className: String?): DueTodayWidgetKind? {
        if (className.isNullOrBlank()) return null
        return DueTodayWidgetKind.entries.firstOrNull { kind ->
            providerClassFor(kind).name == className
        }
    }

    fun getPlacedWidgets(context: Context): Map<Int, DueTodayWidgetKind> {
        val manager = AppWidgetManager.getInstance(context.applicationContext)
        val result = linkedMapOf<Int, DueTodayWidgetKind>()
        DueTodayWidgetKind.entries.forEach { kind ->
            val component = ComponentName(context.applicationContext, providerClassFor(kind))
            val ids = runCatching { manager.getAppWidgetIds(component) }.getOrDefault(IntArray(0))
            ids.forEach { id -> result[id] = kind }
        }
        return result
    }

    fun refreshAllAsync(context: Context) {
        val appContext = context.applicationContext
        widgetScope.launch {
            refreshAllNow(appContext)
        }
    }

    suspend fun refreshAllNow(context: Context) {
        val appContext = context.applicationContext
        val placed = getPlacedWidgets(appContext)
        if (placed.isEmpty()) return
        val snapshot = runCatching { WidgetDataSnapshot.loadFromDevice(appContext) }.getOrNull() ?: return
        val manager = AppWidgetManager.getInstance(appContext)
        placed.forEach { (widgetId, kind) ->
            updateSingleWidgetWithSnapshot(
                context = appContext,
                manager = manager,
                appWidgetId = widgetId,
                kind = kind,
                snapshot = snapshot
            )
        }
    }

    fun refreshSingleAsync(context: Context, appWidgetId: Int, kind: DueTodayWidgetKind) {
        val appContext = context.applicationContext
        widgetScope.launch {
            refreshSingleNow(appContext, appWidgetId, kind)
        }
    }

    suspend fun refreshSingleNow(context: Context, appWidgetId: Int, kind: DueTodayWidgetKind) {
        val appContext = context.applicationContext
        val snapshot = runCatching { WidgetDataSnapshot.loadFromDevice(appContext) }.getOrNull() ?: return
        val manager = AppWidgetManager.getInstance(appContext)
        updateSingleWidgetWithSnapshot(
            context = appContext,
            manager = manager,
            appWidgetId = appWidgetId,
            kind = kind,
            snapshot = snapshot
        )
    }

    fun updateSingleWidgetWithSnapshot(
        context: Context,
        manager: AppWidgetManager,
        appWidgetId: Int,
        kind: DueTodayWidgetKind,
        snapshot: WidgetDataSnapshot,
        overrideOptions: Bundle? = null
    ) {
        val config = WidgetConfigStore.loadForWidget(context, appWidgetId, kind)
        // Persist template snapshot on first update so later template edits don't unexpectedly mutate placed widgets
        if (!WidgetConfigStore.hasInstanceConfig(context, appWidgetId)) {
            WidgetConfigStore.saveForWidget(context, appWidgetId, config)
        }
        val options = overrideOptions ?: runCatching { manager.getAppWidgetOptions(appWidgetId) }.getOrNull()
        val views = WidgetRenderer.buildRemoteViews(
            context = context,
            appWidgetId = appWidgetId,
            kind = kind,
            config = config,
            snapshot = snapshot,
            options = options
        )
        runCatching {
            manager.updateAppWidget(appWidgetId, views)
            if (kind != DueTodayWidgetKind.FOCUS_TIMER) {
                manager.notifyAppWidgetViewDataChanged(appWidgetId, com.example.R.id.widget_list_view)
            }
        }
    }

    fun canRequestPinWidget(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        val manager = AppWidgetManager.getInstance(context.applicationContext)
        return runCatching { manager.isRequestPinAppWidgetSupported }.getOrDefault(false)
    }

    /**
     * Triggers Samsung One UI / Android 8+ native "Add widget to Home screen" dialog,
     * pre-saving the user's customized template so the newly placed widget immediately inherits it.
     */
    fun requestPinWidget(
        context: Context,
        kind: DueTodayWidgetKind,
        config: WidgetStyleConfig
    ): Boolean {
        val appContext = context.applicationContext
        WidgetConfigStore.saveTemplate(appContext, config.copy(kind = kind))
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        val manager = AppWidgetManager.getInstance(appContext)
        if (!runCatching { manager.isRequestPinAppWidgetSupported }.getOrDefault(false)) {
            return false
        }
        val component = ComponentName(appContext, providerClassFor(kind))
        val callbackIntent = Intent(appContext, WidgetActionReceiver::class.java).apply {
            action = WidgetActionReceiver.ACTION_REFRESH_ALL
        }
        val successCallback = PendingIntent.getBroadcast(
            appContext,
            kind.ordinal + 7700,
            callbackIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return runCatching {
            manager.requestPinAppWidget(component, null, successCallback)
        }.getOrDefault(false)
    }
}
