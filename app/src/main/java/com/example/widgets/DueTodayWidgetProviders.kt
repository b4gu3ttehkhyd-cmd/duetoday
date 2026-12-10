package com.example.widgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Shared base [AppWidgetProvider] supporting responsive Samsung One UI resizing
 * (`onAppWidgetOptionsChanged`), clean instance config cleanup (`onDeleted`),
 * and asynchronous live Room/FocusTimer data loading (`goAsync`).
 */
abstract class BaseDueTodayWidgetProvider(
    private val kind: DueTodayWidgetKind
) : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        if (appWidgetIds.isEmpty()) return
        val pendingResult = goAsync()
        val appContext = context.applicationContext
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val snapshot = WidgetDataSnapshot.loadFromDevice(appContext)
                appWidgetIds.forEach { widgetId ->
                    DueTodayWidgetUpdater.updateSingleWidgetWithSnapshot(
                        context = appContext,
                        manager = appWidgetManager,
                        appWidgetId = widgetId,
                        kind = kind,
                        snapshot = snapshot
                    )
                }
            } finally {
                pendingResult.finish()
            }
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        val pendingResult = goAsync()
        val appContext = context.applicationContext
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val snapshot = WidgetDataSnapshot.loadFromDevice(appContext)
                DueTodayWidgetUpdater.updateSingleWidgetWithSnapshot(
                    context = appContext,
                    manager = appWidgetManager,
                    appWidgetId = appWidgetId,
                    kind = kind,
                    snapshot = snapshot,
                    overrideOptions = newOptions
                )
            } finally {
                pendingResult.finish()
            }
        }
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        super.onDeleted(context, appWidgetIds)
        WidgetConfigStore.deleteForWidgets(context, appWidgetIds)
    }
}

class TodayOverviewWidgetProvider : BaseDueTodayWidgetProvider(DueTodayWidgetKind.TODAY_OVERVIEW)

class ClassScheduleWidgetProvider : BaseDueTodayWidgetProvider(DueTodayWidgetKind.CLASS_SCHEDULE)

class DeadlinesWidgetProvider : BaseDueTodayWidgetProvider(DueTodayWidgetKind.DEADLINES_LIST)

class FocusTimerWidgetProvider : BaseDueTodayWidgetProvider(DueTodayWidgetKind.FOCUS_TIMER)

class NotesWidgetProvider : BaseDueTodayWidgetProvider(DueTodayWidgetKind.PINNED_NOTES)

class GradesWidgetProvider : BaseDueTodayWidgetProvider(DueTodayWidgetKind.GRADES_PULSE)
