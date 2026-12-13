package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.data.local.CourseEntity
import com.example.data.security.SecureCredentialsStore
import com.example.ui.focus.FocusTimerUiState
import com.example.widgets.DueTodayWidgetKind
import com.example.widgets.WidgetConfigStore
import com.example.widgets.WidgetDataSnapshot
import com.example.widgets.WidgetStyleConfig
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class GradeExclusionTest {

    private lateinit var context: Context

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        context.getSharedPreferences("duetoday_secure_account", Context.MODE_PRIVATE).edit().clear().commit()
        context.getSharedPreferences("duetoday_widget_configs", Context.MODE_PRIVATE).edit().clear().commit()
    }

    private fun sampleCourses(): List<CourseEntity> = listOf(
        CourseEntity(id = "math", name = "AP Calculus", courseCode = "MATH-401", colorIndex = 0, currentScore = 90.0, currentGrade = "A-"),
        CourseEntity(id = "eng", name = "English Literature", courseCode = "ENG-301", colorIndex = 1, currentScore = 100.0, currentGrade = "A+"),
        CourseEntity(id = "chapel", name = "Chapel", courseCode = "CHP-100", colorIndex = 2, currentScore = 0.0, currentGrade = null),
        CourseEntity(id = "homeroom", name = "Homeroom", courseCode = "HR-100", colorIndex = 3, currentScore = 0.0, currentGrade = null)
    )

    private fun sampleSnapshot(excludedIds: Set<String> = emptySet()): WidgetDataSnapshot {
        return WidgetDataSnapshot(
            nowMillis = 1_700_000_000_000L,
            courses = sampleCourses(),
            allItems = emptyList(),
            allClasses = emptyList(),
            allNotes = emptyList(),
            focusState = FocusTimerUiState(),
            excludedGradeCourseIds = excludedIds
        )
    }

    @Test
    fun `excluding chapel and homeroom restores true overall average and widget list`() {
        val unexcludedSnapshot = sampleSnapshot()
        assertEquals(47.5, unexcludedSnapshot.overallAverageScore() ?: -1.0, 0.01)
        assertEquals(4, unexcludedSnapshot.gradedCourses().size)

        val gradesConfig = WidgetStyleConfig(
            kind = DueTodayWidgetKind.GRADES_PULSE,
            excludedGradeCourseIds = setOf("chapel", "homeroom")
        )
        assertEquals(95.0, unexcludedSnapshot.overallAverageScore(gradesConfig) ?: -1.0, 0.01)
        val filteredCourses = unexcludedSnapshot.gradedCourses(gradesConfig).map { it.first.id }
        assertEquals(listOf("math", "eng"), filteredCourses)
    }

    @Test
    fun `excluding all courses returns null average and empty graded courses`() {
        val snapshot = sampleSnapshot(excludedIds = setOf("math", "eng", "chapel", "homeroom"))
        assertNull(snapshot.overallAverageScore())
        assertTrue(snapshot.gradedCourses().isEmpty())
    }

    @Test
    fun `widget config store round-trips and syncs excluded grade course ids`() {
        val template = WidgetConfigStore.defaultConfigFor(DueTodayWidgetKind.GRADES_PULSE)
            .copy(excludedGradeCourseIds = setOf("chapel"))
        WidgetConfigStore.saveTemplate(context, template)

        val widgetConfig = WidgetConfigStore.defaultConfigFor(DueTodayWidgetKind.GRADES_PULSE)
            .copy(excludedGradeCourseIds = setOf("chapel"))
        WidgetConfigStore.saveForWidget(context, 42, widgetConfig)

        val loadedWidget = WidgetConfigStore.loadForWidget(context, 42, DueTodayWidgetKind.GRADES_PULSE)
        assertEquals(setOf("chapel"), loadedWidget.excludedGradeCourseIds)

        WidgetConfigStore.syncExcludedGradeCourseIds(
            context = context,
            excludedCourseIds = setOf("chapel", "homeroom"),
            placedWidgetKinds = mapOf(
                42 to DueTodayWidgetKind.GRADES_PULSE,
                99 to DueTodayWidgetKind.TODAY_OVERVIEW
            )
        )

        val syncedTemplate = WidgetConfigStore.loadTemplate(context, DueTodayWidgetKind.GRADES_PULSE)
        val syncedWidget = WidgetConfigStore.loadForWidget(context, 42, DueTodayWidgetKind.GRADES_PULSE)
        val unrelatedWidget = WidgetConfigStore.loadForWidget(context, 99, DueTodayWidgetKind.TODAY_OVERVIEW)

        assertEquals(setOf("chapel", "homeroom"), syncedTemplate.excludedGradeCourseIds)
        assertEquals(setOf("chapel", "homeroom"), syncedWidget.excludedGradeCourseIds)
        assertTrue(unrelatedWidget.excludedGradeCourseIds.isEmpty())
    }

    @Test
    fun `secure credentials store persists and clears excluded grade course ids`() {
        val store = SecureCredentialsStore(context)
        assertTrue(store.metadata.value.excludedGradeCourseIds.isEmpty())

        store.setCourseGradeExcluded("chapel", true)
        store.setCourseGradeExcluded("homeroom", true)
        assertEquals(setOf("chapel", "homeroom"), store.metadata.value.excludedGradeCourseIds)

        // Fresh store instance reads persisted exclusions, and pre-existing widget template inherits them
        val reloadedStore = SecureCredentialsStore(context)
        assertEquals(setOf("chapel", "homeroom"), reloadedStore.metadata.value.excludedGradeCourseIds)
        val defaultGradesTemplate = WidgetConfigStore.loadTemplate(context, DueTodayWidgetKind.GRADES_PULSE)
        assertEquals(setOf("chapel", "homeroom"), defaultGradesTemplate.excludedGradeCourseIds)

        reloadedStore.setCourseGradeExcluded("chapel", false)
        assertEquals(setOf("homeroom"), reloadedStore.metadata.value.excludedGradeCourseIds)

        reloadedStore.resetForAccountSwitch(null)
        assertTrue(reloadedStore.metadata.value.excludedGradeCourseIds.isEmpty())
    }
}
