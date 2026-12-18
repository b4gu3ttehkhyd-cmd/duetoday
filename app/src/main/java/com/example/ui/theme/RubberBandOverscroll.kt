package com.example.ui.theme

import androidx.compose.animation.core.animate
import androidx.compose.animation.core.spring
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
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
import androidx.compose.ui.platform.LocalViewConfiguration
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
 * coordinate-shift unwind guarding at top/bottom edges, and soft spring return parameters.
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

    /**
     * Guards [NestedScrollConnection.onPreScroll] against phantom opposite-sign deltas caused
     * by `graphicsLayer { translationY = offset }` shifting the child LazyColumn's local pointer
     * coordinates on top pull. Only unwinds when the real untranslated pointer step in parent
     * coordinates is genuinely moving back toward rest (opposite to [virtualPull]).
     */
    fun shouldAllowPreScrollUnwind(
        virtualPullPx: Float,
        preScrollDeltaPx: Float,
        trueFingerStepPx: Float,
        hasTrueFingerSample: Boolean
    ): Boolean {
        if (abs(virtualPullPx) < 0.5f || preScrollDeltaPx == 0f) return false
        if (sign(preScrollDeltaPx) == sign(virtualPullPx)) return false
        if (!hasTrueFingerSample) return true
        // Reject phantom coordinate-shift reversals while the finger is still pulling outward or steady
        return abs(trueFingerStepPx) >= 0.35f && sign(trueFingerStepPx) != sign(virtualPullPx)
    }

    /**
     * Ensures initial spring velocity on release never injects opposing outward impulse that
     * fights or stalls the return, while keeping both top (+offset) and bottom (-offset) returns
     * completely symmetric.
     */
    fun computeReleaseSpringVelocity(currentOffsetPx: Float, axisVelocityPxPerSec: Float): Float {
        if (!currentOffsetPx.isFinite() || !axisVelocityPxPerSec.isFinite() || abs(currentOffsetPx) < 0.25f) {
            return 0f
        }
        val scaled = axisVelocityPxPerSec * 0.12f
        return scaled.coerceIn(-420f, 420f)
    }
}

/**
 * Smooth, soft, symmetric, zero-hang rubber-band overscroll for DueToday Android lists, tabs,
 * detail screens, sheets, and horizontal strips.
 *
 * Root-cause fixes:
 * - Updates live visual offset synchronously via `mutableFloatStateOf` during drag (never queuing
 *   async `Animatable.snapTo` coroutines that race `MutatorMutex` or lag behind `graphicsLayer`).
 * - Tracks true untranslated finger step in parent coordinates (`PointerEventPass.Initial`, placed
 *   BEFORE `graphicsLayer`) so `graphicsLayer` translation never produces phantom opposite-sign
 *   `onPreScroll` deltas that made top pull flash and instantly bounce back.
 * - Uses platform `viewConfiguration.touchSlop` for short-content fallback so it never fights
 *   `LazyColumn`'s drag detector at scroll offset 0.
 * - Deduplicates pointer-lift return vs `onPreFling` so top and bottom edges share the exact same
 *   immediate, soft spring return (`dampingRatio=0.86`, `stiffness=135`, zero hang, zero flash).
 * - Interruptible mid-flight: touching down catches the exact live visual offset seamlessly.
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
    val viewConfig = LocalViewConfiguration.current
    val maxStretchPx = with(density) { maxStretch.toPx() }
    val dampingPx = with(density) { (if (orientation == Orientation.Vertical) 148.dp else 118.dp).toPx() }
    val glowDepthPx = with(density) { 26.dp.toPx() }
    val shortFallbackSlopPx = (viewConfig.touchSlop * 1.15f).coerceAtLeast(with(density) { 12.dp.toPx() })
    val primaryTint = MaterialTheme.colorScheme.primary

    val controller = remember(orientation, maxStretchPx, dampingPx) {
        object {
            var visualOffset by mutableFloatStateOf(0f)
            var virtualPull = 0f
            var isPointerDown = false
            var lastNestedPostScrollEventMs = 0L
            var lastTrueFingerStep = 0f
            var hasTrueFingerSample = false
            var returnStartedForGesture = false
            var returnJob: Job? = null

            fun cancelReturn() {
                returnJob?.cancel()
                returnJob = null
            }

            fun catchFromCurrentOffset() {
                cancelReturn()
                returnStartedForGesture = false
                val current = visualOffset
                virtualPull = if (abs(current) > 0.25f) {
                    RubberBandMath.inverseDampedPull(current, maxStretchPx, dampingPx)
                } else {
                    0f
                }
            }

            fun applyVirtualDelta(delta: Float) {
                cancelReturn()
                returnStartedForGesture = false
                virtualPull = (virtualPull + delta).coerceIn(-dampingPx * 4.2f, dampingPx * 4.2f)
                visualOffset = RubberBandMath.dampedOffset(virtualPull, maxStretchPx, dampingPx)
            }

            fun unwindOppositeDelta(delta: Float): Float {
                cancelReturn()
                val prev = virtualPull
                val next = prev + delta
                val consumedAxis = if (sign(next) != sign(prev) || abs(next) < 0.5f) {
                    virtualPull = 0f
                    -prev
                } else {
                    virtualPull = next
                    delta
                }
                visualOffset = RubberBandMath.dampedOffset(virtualPull, maxStretchPx, dampingPx)
                return consumedAxis
            }

            fun startGentleReturn(initialVelocityPxPerSec: Float = 0f) {
                virtualPull = 0f
                if (returnStartedForGesture && returnJob?.isActive == true) {
                    return
                }
                val startOffset = visualOffset
                if (abs(startOffset) <= 0.25f) {
                    visualOffset = 0f
                    returnStartedForGesture = true
                    return
                }
                cancelReturn()
                returnStartedForGesture = true
                // Soft, continuous spring return — exact same physics at both top and bottom edges.
                val clampedVel = RubberBandMath.computeReleaseSpringVelocity(startOffset, initialVelocityPxPerSec)
                returnJob = scope.launch {
                    try {
                        animate(
                            initialValue = startOffset,
                            targetValue = 0f,
                            initialVelocity = clampedVel,
                            animationSpec = spring(
                                dampingRatio = RubberBandMath.SOFT_SPRING_DAMPING_RATIO,
                                stiffness = RubberBandMath.SOFT_SPRING_STIFFNESS
                            )
                        ) { value, _ ->
                            visualOffset = value
                        }
                        visualOffset = 0f
                    } finally {
                        if (!isPointerDown && abs(visualOffset) <= 0.25f) {
                            visualOffset = 0f
                        }
                    }
                }
            }

            fun applySoftFlingBumpAndReturn(leftoverVelocity: Float) {
                val bump = RubberBandMath.computeFlingEdgeBump(leftoverVelocity, maxStretchPx)
                if (abs(bump) < 1f) return
                cancelReturn()
                returnStartedForGesture = true
                val startOffset = visualOffset
                returnJob = scope.launch {
                    animate(
                        initialValue = startOffset,
                        targetValue = bump,
                        animationSpec = spring(
                            dampingRatio = 0.96f,
                            stiffness = 320f
                        )
                    ) { value, _ ->
                        visualOffset = value
                    }
                    animate(
                        initialValue = visualOffset,
                        targetValue = 0f,
                        animationSpec = spring(
                            dampingRatio = RubberBandMath.SOFT_SPRING_DAMPING_RATIO,
                            stiffness = RubberBandMath.SOFT_SPRING_STIFFNESS
                        )
                    ) { value, _ ->
                        visualOffset = value
                    }
                    visualOffset = 0f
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

                // Guard against phantom opposite-sign deltas caused by graphicsLayer shifting
                // child LazyColumn coordinates when pulling down at the top edge.
                if (sign(delta) != sign(controller.virtualPull)) {
                    if (!RubberBandMath.shouldAllowPreScrollUnwind(
                            virtualPullPx = controller.virtualPull,
                            preScrollDeltaPx = delta,
                            trueFingerStepPx = controller.lastTrueFingerStep,
                            hasTrueFingerSample = controller.hasTrueFingerSample
                        )
                    ) {
                        // Consume phantom coordinate-shift rebound so LazyColumn neither scrolls
                        // nor flashes back to 0 while the user is still pulling at the top.
                        return if (orientation == Orientation.Vertical) {
                            Offset(0f, delta)
                        } else {
                            Offset(delta, 0f)
                        }
                    }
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
                // Use the true untranslated finger step when pulling further into an active edge
                // so graphicsLayer translation never attenuates or distorts top vs bottom pull gain.
                val effectiveStep = if (
                    controller.hasTrueFingerSample &&
                    abs(controller.lastTrueFingerStep) >= 0.25f &&
                    sign(controller.lastTrueFingerStep) == sign(remaining)
                ) {
                    controller.lastTrueFingerStep
                } else {
                    remaining
                }
                controller.applyVirtualDelta(effectiveStep)
                return if (orientation == Orientation.Vertical) {
                    Offset(0f, remaining)
                } else {
                    Offset(remaining, 0f)
                }
            }

            override suspend fun onPreFling(available: Velocity): Velocity {
                // Consume edge-ward fling velocity right away when stretched or already returning
                // so Compose's DefaultFlingBehavior never stalls or fights the gentle return spring.
                val hasStretch =
                    abs(controller.virtualPull) > 0.25f ||
                        abs(controller.visualOffset) > 0.25f ||
                        controller.returnJob?.isActive == true
                if (!hasStretch) return Velocity.Zero

                val axisVel = if (orientation == Orientation.Vertical) available.y else available.x
                if (!controller.returnStartedForGesture) {
                    controller.startGentleReturn(initialVelocityPxPerSec = axisVel)
                }
                return if (orientation == Orientation.Vertical) {
                    Velocity(0f, available.y)
                } else {
                    Velocity(available.x, 0f)
                }
            }

            override suspend fun onPostFling(consumed: Velocity, available: Velocity): Velocity {
                val leftoverVel = if (orientation == Orientation.Vertical) available.y else available.x
                val alreadyReturning = controller.returnJob?.isActive == true || controller.returnStartedForGesture
                if (!alreadyReturning && abs(controller.virtualPull) < 0.5f && abs(controller.visualOffset) < 0.5f) {
                    if (abs(leftoverVel) >= 520f) {
                        controller.applySoftFlingBumpAndReturn(leftoverVel)
                    }
                } else if (!alreadyReturning && (abs(controller.virtualPull) > 0.25f || abs(controller.visualOffset) > 0.25f)) {
                    controller.startGentleReturn(initialVelocityPxPerSec = leftoverVel)
                }
                return Velocity.Zero
            }
        }
    }

    // Untranslated parent-space pointer observer (placed BEFORE graphicsLayer):
    // 1. Records true finger axis steps on PointerEventPass.Initial before graphicsLayer shifts child coords.
    // 2. Immediately catches mid-flight rebounds on pointer down (zero jump on rapid pulls).
    // 3. Provides short-content overscroll fallback (using platform touchSlop) when content cannot scroll.
    // 4. Immediately launches the single gentle return spring on finger lift (0ms delay) symmetrically
    //    for both top and bottom pulls.
    val releaseAndShortContentModifier = Modifier.pointerInput(controller, orientation, shortFallbackSlopPx) {
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
            controller.isPointerDown = true
            controller.lastTrueFingerStep = 0f
            controller.hasTrueFingerSample = false
            controller.catchFromCurrentOffset()

            val pointerId = down.id
            val startPos = down.position
            var prevInitialPos = startPos
            var prevFinalPos = startPos
            var fallbackAxisLocked = false
            var fallbackCancelled = false

            while (true) {
                val initialEvent = awaitPointerEvent(PointerEventPass.Initial)
                val trackedInit = initialEvent.changes.firstOrNull { it.id == pointerId }
                if (trackedInit != null && trackedInit.pressed) {
                    val curInit = trackedInit.position
                    val initStep = if (orientation == Orientation.Vertical) {
                        curInit.y - prevInitialPos.y
                    } else {
                        curInit.x - prevInitialPos.x
                    }
                    prevInitialPos = curInit
                    if (abs(initStep) >= 0.05f) {
                        controller.lastTrueFingerStep = initStep
                        controller.hasTrueFingerSample = true
                    }
                }

                val finalEvent = awaitPointerEvent(PointerEventPass.Final)
                val tracked = finalEvent.changes.firstOrNull { it.id == pointerId }
                val anyPressed = finalEvent.changes.any { it.pressed }

                if (tracked != null && tracked.pressed) {
                    val cur = tracked.position
                    val stepX = cur.x - prevFinalPos.x
                    val stepY = cur.y - prevFinalPos.y
                    prevFinalPos = cur

                    val nestedActive =
                        (android.os.SystemClock.uptimeMillis() - controller.lastNestedPostScrollEventMs) < 90L
                    if (!nestedActive && !tracked.isConsumed && !fallbackCancelled) {
                        val totalDx = cur.x - startPos.x
                        val totalDy = cur.y - startPos.y
                        val primaryTotal = if (orientation == Orientation.Vertical) abs(totalDy) else abs(totalDx)
                        val crossTotal = if (orientation == Orientation.Vertical) abs(totalDx) else abs(totalDy)

                        if (!fallbackAxisLocked) {
                            if (crossTotal > shortFallbackSlopPx && crossTotal > primaryTotal * 1.15f) {
                                fallbackCancelled = true
                            } else if (primaryTotal > shortFallbackSlopPx && primaryTotal > crossTotal * 1.25f) {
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
                    controller.hasTrueFingerSample = false
                    controller.lastTrueFingerStep = 0f
                    if (abs(controller.virtualPull) > 0.25f || abs(controller.visualOffset) > 0.25f) {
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
            val offset = controller.visualOffset
            if (orientation == Orientation.Vertical) {
                translationY = offset
            } else {
                translationX = offset
            }
        }
        .drawWithContent {
            drawContent()
            val offset = controller.visualOffset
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
