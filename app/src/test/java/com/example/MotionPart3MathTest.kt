package com.example

import com.example.ui.components.AsyncButtonPhase
import com.example.ui.components.resolveNextAsyncButtonPhase
import com.example.ui.theme.SkeletonHandoffMode
import com.example.ui.theme.computeLeadingEdgeStretchBounds
import com.example.ui.theme.computeToggleSquashFactors
import com.example.ui.theme.resolveSkeletonHandoffMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MotionPart3MathTest {

    @Test
    fun toggleSquash_stretchesMidTravelAndPreservesArea() {
        val start = computeToggleSquashFactors(0f, reducedMotion = false)
        assertEquals(1f, start.scaleX, 0.0001f)
        assertEquals(1f, start.scaleY, 0.0001f)

        val mid = computeToggleSquashFactors(0.5f, reducedMotion = false)
        assertTrue("Expected horizontal stretch mid-travel", mid.scaleX > 1.12f)
        assertTrue("Expected subtle vertical squash mid-travel", mid.scaleY < 0.96f)
        // Area preservation: scaleX * scaleY^2 == 1
        assertEquals(1f, mid.scaleX * mid.scaleY * mid.scaleY, 0.001f)

        val end = computeToggleSquashFactors(1f, reducedMotion = false)
        assertEquals(1f, end.scaleX, 0.0001f)
        assertEquals(1f, end.scaleY, 0.0001f)
    }

    @Test
    fun toggleSquash_isIdentityUnderReducedMotion() {
        val midReduced = computeToggleSquashFactors(0.5f, reducedMotion = true)
        assertEquals(1f, midReduced.scaleX, 0.0001f)
        assertEquals(1f, midReduced.scaleY, 0.0001f)
    }

    @Test
    fun leadingEdgePillGlide_frontEdgeLeadsTravelDirection() {
        val movingRight = computeLeadingEdgeStretchBounds(
            baseStartPx = 100f,
            baseLengthPx = 80f,
            minTrackPx = 0f,
            maxTrackPx = 400f,
            velocityPxPerSec = 900f,
            reducedMotion = false
        )
        assertTrue("Expected pill length to expand during travel", movingRight.lengthPx > 80f)
        val rightGain = (movingRight.startPx + movingRight.lengthPx) - 180f
        val leftTrail = 100f - movingRight.startPx
        assertTrue("Expected leading right edge to extend further than trailing left edge", rightGain > leftTrail)

        val movingLeft = computeLeadingEdgeStretchBounds(
            baseStartPx = 200f,
            baseLengthPx = 80f,
            minTrackPx = 0f,
            maxTrackPx = 400f,
            velocityPxPerSec = -900f,
            reducedMotion = false
        )
        val leftLeadGain = 200f - movingLeft.startPx
        val rightTrailGain = (movingLeft.startPx + movingLeft.lengthPx) - 280f
        assertTrue("Expected leading left edge to extend further than trailing right edge", leftLeadGain > rightTrailGain)
    }

    @Test
    fun leadingEdgePillGlide_clampsWithinTrackAndRespectsReducedMotion() {
        val clamped = computeLeadingEdgeStretchBounds(
            baseStartPx = 315f,
            baseLengthPx = 80f,
            minTrackPx = 0f,
            maxTrackPx = 400f,
            velocityPxPerSec = 1800f,
            reducedMotion = false
        )
        assertTrue(clamped.startPx >= 0f)
        assertTrue(clamped.startPx + clamped.lengthPx <= 400.01f)

        val reduced = computeLeadingEdgeStretchBounds(
            baseStartPx = 100f,
            baseLengthPx = 80f,
            minTrackPx = 0f,
            maxTrackPx = 400f,
            velocityPxPerSec = 1200f,
            reducedMotion = true
        )
        assertEquals(100f, reduced.startPx, 0.0001f)
        assertEquals(80f, reduced.lengthPx, 0.0001f)
        assertEquals(1f, reduced.crossScale, 0.0001f)
    }

    @Test
    fun skeletonHandoff_isFailSafeOnErrorAndEmpty() {
        assertEquals(
            SkeletonHandoffMode.SKELETON,
            resolveSkeletonHandoffMode(isLoading = true, hasData = false, hasError = false)
        )
        assertEquals(
            SkeletonHandoffMode.CONTENT,
            resolveSkeletonHandoffMode(isLoading = false, hasData = true, hasError = false)
        )
        assertEquals(
            SkeletonHandoffMode.ERROR,
            resolveSkeletonHandoffMode(isLoading = true, hasData = false, hasError = true)
        )
        assertEquals(
            SkeletonHandoffMode.EMPTY,
            resolveSkeletonHandoffMode(isLoading = false, hasData = false, hasError = false)
        )
    }

    @Test
    fun asyncButtonPhase_preventsDoubleSubmitAndRecoversOnError() {
        assertTrue(AsyncButtonPhase.IDLE.isInteractive)
        assertFalse(AsyncButtonPhase.BUSY.isInteractive)
        assertFalse(AsyncButtonPhase.SUCCESS.isInteractive)

        assertEquals(
            AsyncButtonPhase.BUSY,
            resolveNextAsyncButtonPhase(wasBusy = false, isBusy = true, hasError = false)
        )
        assertEquals(
            AsyncButtonPhase.SUCCESS,
            resolveNextAsyncButtonPhase(wasBusy = true, isBusy = false, hasError = false)
        )
        assertEquals(
            AsyncButtonPhase.IDLE,
            resolveNextAsyncButtonPhase(wasBusy = true, isBusy = false, hasError = true)
        )
    }
}
