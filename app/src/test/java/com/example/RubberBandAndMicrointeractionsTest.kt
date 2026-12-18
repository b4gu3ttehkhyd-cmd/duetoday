package com.example

import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.PersonalNoteEntity
import com.example.ui.ClassesSortOrder
import com.example.ui.DueSortOrder
import com.example.ui.NotesSortOrder
import com.example.ui.sortAcademicItems
import com.example.ui.sortClassSessions
import com.example.ui.sortPersonalNotes
import com.example.ui.theme.RubberBandMath
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class RubberBandAndMicrointeractionsTest {

    @Test
    fun rubberBandMath_providesProgressiveResistanceAndBoundedStretch() {
        val maxStretch = 56f
        val damping = 148f

        val small = RubberBandMath.dampedOffset(20f, maxStretch, damping)
        val medium = RubberBandMath.dampedOffset(140f, maxStretch, damping)
        val large = RubberBandMath.dampedOffset(900f, maxStretch, damping)

        assertTrue("Stretch must increase monotonically", small > 0f && medium > small && large > medium)
        assertTrue("Stretch must remain bounded below maxStretch", large <= maxStretch)
        assertEquals(
            "Bottom overscroll must be symmetric with top overscroll",
            -medium,
            RubberBandMath.dampedOffset(-140f, maxStretch, damping),
            0.001f
        )

        val nearEdgeSlope = (RubberBandMath.dampedOffset(20f, maxStretch, damping) - 0f) / 20f
        val deepPullSlope = (RubberBandMath.dampedOffset(320f, maxStretch, damping) -
            RubberBandMath.dampedOffset(300f, maxStretch, damping)) / 20f
        assertTrue("Resistance must progressively increase further past edge", deepPullSlope < nearEdgeSlope * 0.25f)
    }

    @Test
    fun rubberBandMath_inverseRoundTripsForInterruptibleMidFlightCatch() {
        val maxStretch = 56f
        val damping = 148f
        val pulls = listOf(-300f, -90f, -15f, 0f, 15f, 90f, 300f)

        for (raw in pulls) {
            val offset = RubberBandMath.dampedOffset(raw, maxStretch, damping)
            val recoveredRaw = RubberBandMath.inverseDampedPull(offset, maxStretch, damping)
            val reApplied = RubberBandMath.dampedOffset(recoveredRaw, maxStretch, damping)
            assertTrue(
                "Round-trip offset mismatch for raw=$raw: $reApplied vs $offset",
                abs(reApplied - offset) < 0.05f
            )
        }
    }

    @Test
    fun rubberBandMath_softSpringConstantsPreventHardStomp() {
        assertEquals(0.86f, RubberBandMath.SOFT_SPRING_DAMPING_RATIO, 0.001f)
        assertEquals(135f, RubberBandMath.SOFT_SPRING_STIFFNESS, 0.001f)
        assertEquals(0f, RubberBandMath.computeFlingEdgeBump(200f, 56f), 0.001f)
        val bump = RubberBandMath.computeFlingEdgeBump(1800f, 56f)
        assertTrue("Fling edge bump must be gentle and capped", bump > 0f && bump <= 56f * 0.38f + 0.001f)
    }

    @Test
    fun sortAcademicItems_sortsByDueDateNameAndStatusConsistently() {
        val a = sampleItem(id = "1", title = "Biology Lab", dueAt = 3000L, localDone = false, missing = false)
        val b = sampleItem(id = "2", title = "Algebra Quiz", dueAt = 1000L, localDone = true, missing = false)
        val c = sampleItem(id = "3", title = "Chemistry Essay", dueAt = 2000L, localDone = false, missing = true)

        assertEquals(
            listOf("2", "3", "1"),
            sortAcademicItems(listOf(a, b, c), DueSortOrder.DUE_DATE).map { it.id }
        )
        assertEquals(
            listOf("2", "1", "3"),
            sortAcademicItems(listOf(a, b, c), DueSortOrder.NAME).map { it.id }
        )
        assertEquals(
            listOf("3", "1", "2"),
            sortAcademicItems(listOf(a, b, c), DueSortOrder.STATUS).map { it.id }
        )
    }

    @Test
    fun sortClassSessions_sortsByTimeAndName() {
        val physics = ClassSessionEntity(
            id = 1L, className = "Physics", courseCode = "PHY", location = "201",
            instructor = "Dr. A", dayOfWeek = 1, startMinuteOfDay = 540, endMinuteOfDay = 600, colorIndex = 0
        )
        val art = ClassSessionEntity(
            id = 2L, className = "Art", courseCode = "ART", location = "104",
            instructor = "Ms. B", dayOfWeek = 1, startMinuteOfDay = 660, endMinuteOfDay = 720, colorIndex = 1
        )
        assertEquals(listOf(1L, 2L), sortClassSessions(listOf(art, physics), ClassesSortOrder.TIME).map { it.id })
        assertEquals(listOf(2L, 1L), sortClassSessions(listOf(physics, art), ClassesSortOrder.NAME).map { it.id })
    }

    @Test
    fun sortPersonalNotes_respectsCustomOrderAndPinnedPriority() {
        val n1 = PersonalNoteEntity(id = 10L, title = "Zebra", isPinned = false, isCompleted = false, updatedAtMillis = 100L)
        val n2 = PersonalNoteEntity(id = 20L, title = "Alpha", isPinned = false, isCompleted = true, updatedAtMillis = 200L)
        val n3 = PersonalNoteEntity(id = 30L, title = "Middle", isPinned = true, isCompleted = false, updatedAtMillis = 50L)

        // Custom order puts 10 before 20, while pinned note 30 stays first
        assertEquals(
            listOf(30L, 10L, 20L),
            sortPersonalNotes(listOf(n2, n1, n3), NotesSortOrder.CUSTOM, listOf(10L, 20L, 30L)).map { it.id }
        )
        assertEquals(
            listOf(20L, 30L, 10L),
            sortPersonalNotes(listOf(n1, n2, n3), NotesSortOrder.NAME, emptyList()).map { it.id }
        )
        assertEquals(
            listOf(30L, 10L, 20L),
            sortPersonalNotes(listOf(n2, n1, n3), NotesSortOrder.STATUS, emptyList()).map { it.id }
        )
    }

    private fun sampleItem(
        id: String,
        title: String,
        dueAt: Long?,
        localDone: Boolean,
        missing: Boolean
    ) = AcademicItemEntity(
        id = id,
        courseId = "c1",
        courseName = "Course",
        courseColorIndex = 0,
        title = title,
        itemType = "ASSIGNMENT",
        dueAtMillis = dueAt,
        isAllDay = false,
        pointsPossible = 100.0,
        descriptionPlain = "",
        htmlUrl = null,
        canvasSubmitted = false,
        canvasGraded = false,
        canvasMissing = missing,
        localCompleted = localDone,
        syncedAtMillis = 0L
    )
}
