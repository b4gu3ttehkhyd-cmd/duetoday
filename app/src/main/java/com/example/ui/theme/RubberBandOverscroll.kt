package com.example.ui.theme

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.sign

/**
 * Pure resistance curve for Android rubber-band overscroll so unit tests can verify edge bounds.
 */
object RubberBandMath {
    fun dampedOffset(rawPullPx: Float, maxStretchPx: Float, dampingPx: Float): Float {
        if (rawPullPx == 0f || maxStretchPx <= 0f || dampingPx <= 0f) return 0f
        val magnitude = maxStretchPx * (1f - exp((-abs(rawPullPx) / dampingPx).toDouble()).toFloat())
        return sign(rawPullPx) * magnitude
    }
}

/**
 * Visible, subtle, theme-aware rubber-band overscroll for DueToday Android lists, sheets,
 * and horizontal sliders.
 * - Uses nestedScroll + compositor graphicsLayer translation + themed primary edge glow.
 * - Never jumps layout and never traps scroll (reversing direction unwinds cleanly to 0 before
 *   returning Offset.Zero to native scroll).
 * - Automatically disabled when system reduced-motion is enabled.
 */
fun Modifier.dueTodayRubberBandOverscroll(
    orientation: Orientation = Orientation.Vertical,
    maxStretch: Dp = if (orientation == Orientation.Vertical) 30.dp else 28.dp,
    enabled: Boolean = true
): Modifier = composed {
    val reducedMotion = rememberReducedMotionEnabled()
    if (!enabled || reducedMotion) return@composed this

    val scope = rememberCoroutineScope()
    val density = LocalDensity.current
    val maxStretchPx = with(density) { maxStretch.toPx() }
    val dampingPx = with(density) { 112.dp.toPx() }
    val glowDepthPx = with(density) { 26.dp.toPx() }
    val primaryTint = MaterialTheme.colorScheme.primary

    val overscrollAnim = remember(orientation) { Animatable(0f) }

    val connection = remember(orientation, maxStretchPx, dampingPx) {
        var virtualPull = 0f

        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                if (source != NestedScrollSource.UserInput) return Offset.Zero
                val delta = if (orientation == Orientation.Vertical) available.y else available.x
                if (delta == 0f || abs(virtualPull) < 0.5f) return Offset.Zero

                // If user pulls back in the opposite direction of current stretch, unwind smoothly
                // without trapping subsequent native scroll.
                if (sign(delta) != sign(virtualPull)) {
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
                    scope.launch { overscrollAnim.snapTo(damped) }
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

                virtualPull = (virtualPull + remaining).coerceIn(-dampingPx * 3.5f, dampingPx * 3.5f)
                val damped = RubberBandMath.dampedOffset(virtualPull, maxStretchPx, dampingPx)
                scope.launch { overscrollAnim.snapTo(damped) }
                return if (orientation == Orientation.Vertical) {
                    Offset(0f, remaining)
                } else {
                    Offset(remaining, 0f)
                }
            }

            override suspend fun onPostFling(consumed: Velocity, available: Velocity): Velocity {
                // Add a gentle damped impulse if a fast fling hits an edge, then spring back.
                val leftoverVel = if (orientation == Orientation.Vertical) available.y else available.x
                if (abs(virtualPull) < 0.5f && abs(leftoverVel) > 420f) {
                    val impulse = (leftoverVel * 0.018f).coerceIn(-maxStretchPx * 0.55f, maxStretchPx * 0.55f)
                    overscrollAnim.snapTo(impulse)
                }
                virtualPull = 0f
                if (abs(overscrollAnim.value) > 0.1f) {
                    overscrollAnim.animateTo(
                        targetValue = 0f,
                        animationSpec = spring(
                            dampingRatio = Spring.DampingRatioLowBouncy,
                            stiffness = Spring.StiffnessMediumLow
                        )
                    )
                }
                return Velocity.Zero
            }
        }
    }

    this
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
                val glowColor = primaryTint.copy(alpha = 0.26f * intensity)
                val depth = (glowDepthPx * (0.45f + 0.55f * intensity)).coerceAtMost(
                    if (orientation == Orientation.Vertical) size.height * 0.22f else size.width * 0.22f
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
