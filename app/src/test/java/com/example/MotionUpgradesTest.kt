package com.example

import androidx.compose.animation.core.Spring
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.shouldTriggerCompletionConfetti
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MotionUpgradesTest {

    @Test
    fun springTokens_haveExpectedPhysicalFeelAndNoBounceForText() {
        val soft = DueTodayMotion.softSpring<Float>()
        val noBounce = DueTodayMotion.noBounceSpring<Float>()
        val menu = DueTodayMotion.menuSpring<Float>()
        val ring = DueTodayMotion.ringSpring<Float>()

        assertTrue(soft.dampingRatio in 0.80f..0.90f)
        assertTrue(soft.stiffness >= 340f)
        assertEquals(Spring.DampingRatioNoBouncy, noBounce.dampingRatio, 0.0001f)
        assertTrue(menu.dampingRatio in 0.82f..0.92f)
        assertTrue(ring.dampingRatio in 0.78f..0.90f)
    }

    @Test
    fun completionConfetti_firesOnlyWhenAllTodayDoneOrDueTodaySubmitted() {
        // Partial completion -> never
        assertFalse(
            shouldTriggerCompletionConfetti(
                prevPendingDueToday = 3,
                nextPendingDueToday = 2,
                nextTotalDueToday = 3
            )
        )

        // Completing the last due-today assignment -> fires
        assertTrue(
            shouldTriggerCompletionConfetti(
                prevPendingDueToday = 1,
                nextPendingDueToday = 0,
                nextTotalDueToday = 2
            )
        )

        // Delete action -> never
        assertFalse(
            shouldTriggerCompletionConfetti(
                prevPendingDueToday = 1,
                nextPendingDueToday = 0,
                nextTotalDueToday = 1,
                isDeleteAction = true
            )
        )

        // Undo or marking back as due -> never
        assertFalse(
            shouldTriggerCompletionConfetti(
                prevPendingDueToday = 1,
                nextPendingDueToday = 0,
                nextTotalDueToday = 1,
                isUndoOrMarkDue = true
            )
        )

        // Newly submitted due-today assignment on Canvas refresh -> fires
        assertTrue(
            shouldTriggerCompletionConfetti(
                prevPendingDueToday = 2,
                nextPendingDueToday = 1,
                nextTotalDueToday = 2,
                newlySubmittedDueToday = true
            )
        )

        // Empty today list -> never
        assertFalse(
            shouldTriggerCompletionConfetti(
                prevPendingDueToday = 0,
                nextPendingDueToday = 0,
                nextTotalDueToday = 0
            )
        )
    }
}
