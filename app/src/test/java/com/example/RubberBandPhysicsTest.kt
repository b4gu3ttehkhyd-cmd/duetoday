package com.example

import com.example.ui.theme.DueTodayRubberBand
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RubberBandPhysicsTest {
    @Test
    fun rubberBandConstantsMatchSpec() {
        assertEquals(439f, DueTodayRubberBand.STIFFNESS, 0.0001f)
        assertEquals(41.9f, DueTodayRubberBand.DAMPING, 0.0001f)
        assertEquals(0.55f, DueTodayRubberBand.RESISTANCE, 0.0001f)
        assertEquals(442, DueTodayRubberBand.SETTLE_MS)
        assertTrue(DueTodayRubberBand.DAMPING_RATIO in 0.999f..1.0f)
    }

    @Test
    fun computeOffsetMatchesFormulaAndSymmetry() {
        val h = 800f
        val d = 120f
        val expected = (d * h * 0.55f) / (h + 0.55f * d)
        assertEquals(0f, DueTodayRubberBand.computeOffset(0f, h), 0.0001f)
        assertEquals(expected, DueTodayRubberBand.computeOffset(d, h), 0.001f)
        assertEquals(-expected, DueTodayRubberBand.computeOffset(-d, h), 0.001f)
    }

    @Test
    fun invertOffsetRoundTripsCleanly() {
        val h = 900f
        val d = 180f
        val y = DueTodayRubberBand.computeOffset(d, h)
        assertEquals(d, DueTodayRubberBand.invertOffset(y, h), 0.01f)
        assertEquals(-d, DueTodayRubberBand.invertOffset(-y, h), 0.01f)
    }
}
