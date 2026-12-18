package com.example.ui.theme

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.sign

/**
 * Pure physics and resistance curves for Android rubber-band overscroll so unit tests
 * can verify progressive resistance, exact inverse recovery on mid-flight interrupts,
 * and soft spring return parameters.
 */
object RubberBandMath {
    /** Soft, continuous spring return with a tiny gentle settle — no snap, no stomp, no slam. */
    const val SOFT_SPRING_DAMPING_RATIO = 0.86f
    const val SOFT_SPRING_STIFFNESS = 135f

    fun dampedOffset(rawPullPx: Float, maxStretchPx: Float, dampingPx: Float): Float {
        if (!rawPullPx.isFinite() || rawPullPx == 0f || maxStretchPx <= 0f || dampingPx <= 0f) return 0f
        val magnitude = maxStretchPx * (1f - exp((-abs(rawPullPx) / dampingPx).toDouble()).toFloat())
        return sign(rawPullPx) * magnitude
    }

    /**
     * Exact inverse of [dampedOffset] so catching a rebounding surface mid-flight
     * resumes seamlessly from its current visual offset with zero jump.
     */
    fun inverseDampedPull(currentOffsetPx: Float, maxStretchPx: Float, dampingPx: Float): Float {
        if (!currentOffsetPx.isFinite() || abs(currentOffsetPx) < 0.05f || maxStretchPx <= 0f || dampingPx <= 0f) {
            return 0f
        }
        val ratio = (abs(currentOffsetPx) / maxStretchPx).coerceIn(0f, 0.985f)
        val rawMag = (-dampingPx * ln((1f - ratio).toDouble())).toFloat()
        return sign(currentOffsetPx) * rawMag
    }

    fun computeFlingEdgeBump(leftoverVelocityPxPerSec: Float, maxStretchPx: Float): Float {
        if (!leftoverVelocityPxPerSec.isFinite() || abs(leftoverVelocityPxPerSec) < 520f || maxStretchPx <= 0f) {
            return 0f
        }
        return (leftoverVelocityPxPerSec * 0.011f).coerceIn(-maxStretchPx * 0.38f, maxStretchPx * 0.38f)
    }
}

/**
 * Smooth, soft, zero-hang rubber-band overscroll for DueToday Android lists, tabs,
 * detail screens, sheets, and horizontal strips.
 *
 * Root-cause fixes:
 * - Implements [NestedScrollConnection.onPreFling] to consume edge-ward fling velocity when
 *   stretched so Compose's DefaultFlingBehavior never stalls for 2-3s decaying against the edge.
 * - Observes pointer lift on [PointerEventPass.Final] so releasing (even after pull-and-hold
 *   with zero velocity, or on short non-scrollable content) begins the gentle spring return
 *   immediately (0ms delay).
 * - Interruptible: touching down mid-return cancels the spring cleanly and picks up from the
 *   exact current visual offset via [RubberBandMath.inverseDampedPull].
 * - Soft progressive resistance + soft spring (dampingRatio=0.86, stiffness=135) with subtle
 *   settle — no snap, no stomp, no layout jump.
 * - Works on both top and bottom edges even when tab content is too short to scroll.
 * - Respects system reduced motion (disabled / instant settle).
 */
fun Modifier.dueTodayRubberBandOverscroll(
    orientation: Orientation = Orientation.Vertical,
    maxStretch: Dp = if (orientation == Orientation.Vertical) 56.dp else 38.dp,
    enabled: Boolean = true
): Modifier = composed {
    val reducedMotion = rememberReducedMotionEnabled()
    if (!enabled || reducedMotion) return@composed this

    val scope = rememberCoroutineScope()
    val density = LocalDensity.current
    val maxStretchPx = with(density) { maxStretch.toPx() }
    val dampingPx = with(density) { (if (orientation == Orientation.Vertical) 148.dp else 118.dp).toPx() }
    val glowDepthPx = with(density) { 26.dp.toPx() }
    val touchSlopPx = with(density) { 8.dp.toPx() }
    val primaryTint = MaterialTheme.colorScheme.primary

    val overscrollAnim = remember(orientation) { Animatable(0f) }

    val controller = remember(orientation, maxStretchPx, dampingPx) {
        object {
            var virtualPull = 0f
            var isPointerDown = false
            var lastNestedPostScrollEventMs = 0L
            var returnJob: Job? = null

            fun cancelReturn() {
                returnJob?.cancel()
                returnJob = null
            }

            fun catchFromCurrentOffset() {
                cancelReturn()
                val current = overscrollAnim.value
                virtualPull = if (abs(current) > 0.25f) {
                    RubberBandMath.inverseDampedPull(current, maxStretchPx, dampingPx)
                } else {
                    0f
                }
            }

            fun applyVirtualDelta(delta: Float) {
                cancelReturn()
                virtualPull = (virtualPull + delta).coerceIn(-dampingPx * 4.2f, dampingPx * 4.2f)
                val damped = RubberBandMath.dampedOffset(virtualPull, maxStretchPx, dampingPx)
                scope.launch {
                    overscrollAnim.snapTo(damped)
                }
            }

            fun unwindOppositeDelta(delta: Float): Float {
                val prev = virtualPull
                val next = prev + delta
                val consumedAxis = if (sign(next) != sign(prev) || abs(next) < 0.5f) {
                    virtualPull = 0f
                    -prev
                } else {
                    virtualPull = next
                    delta
                }
                val damped = RubberBandMath.dampedOffset(virtualPull, maxStretchPx, dampingPx)
                scope.launch {
                    overscrollAnim.snapTo(damped)
                }
                return consumedAxis
            }

            fun startGentleReturn(initialVelocityPxPerSec: Float = 0f) {
                virtualPull = 0f
                val current = overscrollAnim.value
                if (abs(current) <= 0.25f) {
                    if (current != 0f) {
                        scope.launch { overscrollAnim.snapTo(0f) }
                    }
                    return
                }
                cancelReturn()
                // Soft, continuous spring return — immediate start, gentle settle, zero stomp.
                val clampedVel = initialVelocityPxPerSec.coerceIn(-420f, 420f)
                returnJob = scope.launch {
                    overscrollAnim.animateTo(
                        targetValue = 0f,
                        initialVelocity = clampedVel,
                        animationSpec = spring(
                            dampingRatio = RubberBandMath.SOFT_SPRING_DAMPING_RATIO,
                            stiffness = RubberBandMath.SOFT_SPRING_STIFFNESS
                        )
                    )
                }
            }

            fun applySoftFlingBumpAndReturn(leftoverVelocity: Float) {
                val bump = RubberBandMath.computeFlingEdgeBump(leftoverVelocity, maxStretchPx)
                if (abs(bump) < 1f) return
                cancelReturn()
                returnJob = scope.launch {
                    overscrollAnim.animateTo(
                        targetValue = bump,
                        animationSpec = spring(
                            dampingRatio = 0.96f,
                            stiffness = 320f
                        )
                    )
                    overscrollAnim.animateTo(
                        targetValue = 0f,
                        animationSpec = spring(
                            dampingRatio = RubberBandMath.SOFT_SPRING_DAMPING_RATIO,
                            stiffness = RubberBandMath.SOFT_SPRING_STIFFNESS
                        )
                    )
                }
            }
        }
    }

    DisposableEffect(controller) {
        onDispose {
            controller.cancelReturn()
        }
    }

    val connection = remember(controller, orientation) {
        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                if (source != NestedScrollSource.UserInput) return Offset.Zero
                val delta = if (orientation == Orientation.Vertical) available.y else available.x
                if (delta == 0f || abs(controller.virtualPull) < 0.5f) return Offset.Zero

                // Reversing pull direction unwinds smoothly back to 0 without trapping normal scroll.
                if (sign(delta) != sign(controller.virtualPull)) {
                    controller.lastNestedPostScrollEventMs = android.os.SystemClock.uptimeMillis()
                    val consumedAxis = controller.unwindOppositeDelta(delta)
                    return if (orientation == Orientation.Vertical) {
                        Offset(0f, consumedAxis)
                    } else {
                        Offset(consumedAxis, 0f)
                    }
                }
                return Offset.Zero
            }

            override fun onPostScroll(
                consumed: Offset,
                available: Offset,
                source: NestedScrollSource
            ): Offset {
                if (source != NestedScrollSource.UserInput) return Offset.Zero
                val remaining = if (orientation == Orientation.Vertical) available.y else available.x
                if (abs(remaining) < 0.25f) return Offset.Zero

                controller.lastNestedPostScrollEventMs = android.os.SystemClock.uptimeMillis()
                controller.applyVirtualDelta(remaining)
                return if (orientation == Orientation.Vertical) {
                    Offset(0f, remaining)
                } else {
                    Offset(remaining, 0f)
                }
            }

            override suspend fun onPreFling(available: Velocity): Velocity {
                // CRITICAL ROOT-CAUSE FIX:
                // When already stretched at an edge, consume the edge-ward fling velocity right away
                // and launch the gentle return spring immediately. Without this, LazyColumn's
                // DefaultFlingBehavior runs a 2-3s decay animation before calling onPostFling,
                // freezing the pulled surface in place for 2-3 seconds and then popping back.
                val hasStretch = abs(controller.virtualPull) > 0.25f || abs(overscrollAnim.value) > 0.25f
                if (!hasStretch) return Velocity.Zero

                val axisVel = if (orientation == Orientation.Vertical) available.y else available.x
                controller.startGentleReturn(initialVelocityPxPerSec = axisVel * 0.12f)
                return if (orientation == Orientation.Vertical) {
                    Velocity(0f, available.y)
                } else {
                    Velocity(available.x, 0f)
                }
            }

            override suspend fun onPostFling(consumed: Velocity, available: Velocity): Velocity {
                val leftoverVel = if (orientation == Orientation.Vertical) available.y else available.x
                val alreadyReturning = controller.returnJob?.isActive == true
                if (!alreadyReturning && abs(controller.virtualPull) < 0.5f && abs(overscrollAnim.value) < 0.5f) {
                    if (abs(leftoverVel) >= 520f) {
                        controller.applySoftFlingBumpAndReturn(leftoverVel)
                    }
                } else if (!alreadyReturning && (abs(controller.virtualPull) > 0.25f || abs(overscrollAnim.value) > 0.25f)) {
                    controller.startGentleReturn(initialVelocityPxPerSec = leftoverVel * 0.1f)
                }
                return Velocity.Zero
            }
        }
    }

    // Non-consuming Final-pass pointer observer:
    // 1. Immediately catches mid-flight rebounds on pointer down (zero jump on rapid pulls).
    // 2. Provides short-content overscroll fallback when a LazyColumn/Column has nothing to scroll
    //    so both top and bottom edges still stretch gently.
    // 3. Immediately launches the gentle return spring on finger lift (0ms delay), even after
    //    pull-and-hold with zero fling velocity.
    val releaseAndShortContentModifier = Modifier.pointerInput(controller, orientation, touchSlopPx) {
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Final)
            controller.isPointerDown = true
            controller.catchFromCurrentOffset()

            val pointerId = down.id
            val startPos = down.position
            var prevPos = startPos
            var fallbackAxisLocked = false
            var fallbackCancelled = false

            while (true) {
                val event = awaitPointerEvent(PointerEventPass.Final)
                val tracked = event.changes.firstOrNull { it.id == pointerId }
                val anyPressed = event.changes.any { it.pressed }

                if (tracked != null && tracked.pressed) {
                    val cur = tracked.position
                    val stepX = cur.x - prevPos.x
                    val stepY = cur.y - prevPos.y
                    prevPos = cur

                    val nestedActive = (android.os.SystemClock.uptimeMillis() - controller.lastNestedPostScrollEventMs) < 40L
                    if (!nestedActive && !tracked.isConsumed && !fallbackCancelled) {
                        val totalDx = cur.x - startPos.x
                        val totalDy = cur.y - startPos.y
                        val primaryTotal = if (orientation == Orientation.Vertical) abs(totalDy) else abs(totalDx)
                        val crossTotal = if (orientation == Orientation.Vertical) abs(totalDx) else abs(totalDy)

                        if (!fallbackAxisLocked) {
                            if (crossTotal > touchSlopPx && crossTotal > primaryTotal * 1.15f) {
                                fallbackCancelled = true
                            } else if (primaryTotal > touchSlopPx && primaryTotal > crossTotal * 1.25f) {
                                fallbackAxisLocked = true
                            }
                        }

                        if (fallbackAxisLocked) {
                            val stepAxis = if (orientation == Orientation.Vertical) stepY else stepX
                            if (abs(stepAxis) >= 0.25f) {
                                controller.applyVirtualDelta(stepAxis)
                            }
                        }
                    } else if (tracked.isConsumed && !nestedActive) {
                        // A child interactive control (slider, drag handle, swipe card) consumed the gesture.
                        fallbackCancelled = true
                    }
                }

                if (!anyPressed) {
                    controller.isPointerDown = false
                    if (abs(controller.virtualPull) > 0.25f || abs(overscrollAnim.value) > 0.25f) {
                        controller.startGentleReturn()
                    }
                    break
                }
            }
        }
    }

    this
        .then(releaseAndShortContentModifier)
        .nestedScroll(connection)
        .graphicsLayer {
            val offset = overscrollAnim.value
            if (orientation == Orientation.Vertical) {
                translationY = offset
            } else {
                translationX = offset
            }
        }
        .drawWithContent {
            drawContent()
            val offset = overscrollAnim.value
            val intensity = (abs(offset) / maxStretchPx).coerceIn(0f, 1f)
            if (intensity > 0.03f) {
                val glowColor = primaryTint.copy(alpha = 0.20f * intensity)
                val depth = (glowDepthPx * (0.45f + 0.55f * intensity)).coerceAtMost(
                    if (orientation == Orientation.Vertical) size.height * 0.20f else size.width * 0.20f
                )
                if (orientation == Orientation.Vertical) {
                    if (offset > 0f) {
                        drawRect(
                            brush = Brush.verticalGradient(
                                colors = listOf(glowColor, Color.Transparent),
                                startY = 0f,
                                endY = depth
                            ),
                            topLeft = Offset.Zero,
                            size = Size(size.width, depth)
                        )
                    } else {
                        drawRect(
                            brush = Brush.verticalGradient(
                                colors = listOf(Color.Transparent, glowColor),
                                startY = size.height - depth,
                                endY = size.height
                            ),
                            topLeft = Offset(0f, size.height - depth),
                            size = Size(size.width, depth)
                        )
                    }
                } else {
                    if (offset > 0f) {
                        drawRect(
                            brush = Brush.horizontalGradient(
                                colors = listOf(glowColor, Color.Transparent),
                                startX = 0f,
                                endX = depth
                            ),
                            topLeft = Offset.Zero,
                            size = Size(depth, size.height)
                        )
                    } else {
                        drawRect(
                            brush = Brush.horizontalGradient(
                                colors = listOf(Color.Transparent, glowColor),
                                startX = size.width - depth,
                                endX = size.width
                            ),
                            topLeft = Offset(size.width - depth, 0f),
                            size = Size(depth, size.height)
                        )
                    }
                }
            }
        }
}
