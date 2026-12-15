package com.example.ui.theme

import android.os.SystemClock
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Centralized spring and easing tokens tuned for 60/120Hz fluidity
 * and aligned with the Web/iOS PWA motion language.
 */
object DueTodayMotion {
    val EaseOutExpo = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
    val EaseElegant = CubicBezierEasing(0.16f, 1f, 0.3f, 1f)
    val EaseInOutStandard = CubicBezierEasing(0.4f, 0f, 0.2f, 1f)

    fun <T> spatialSpring(
        dampingRatio: Float = 0.88f,
        stiffness: Float = Spring.StiffnessLow
    ) = spring<T>(
        dampingRatio = dampingRatio,
        stiffness = stiffness
    )

    fun <T> elegantNavSpring(
        dampingRatio: Float = 0.86f,
        stiffness: Float = 320f
    ) = spring<T>(
        dampingRatio = dampingRatio,
        stiffness = stiffness
    )

    fun <T> expressiveSpring(
        dampingRatio: Float = 0.74f,
        stiffness: Float = Spring.StiffnessMediumLow
    ) = spring<T>(
        dampingRatio = dampingRatio,
        stiffness = stiffness
    )

    fun <T> fastFadeTween(durationMillis: Int = 260) = tween<T>(
        durationMillis = durationMillis,
        easing = EaseElegant
    )

    fun <T> entranceTween(durationMillis: Int = 380, delayMillis: Int = 0) = tween<T>(
        durationMillis = durationMillis,
        delayMillis = delayMillis,
        easing = EaseElegant
    )
}

/**
 * Hardware-accelerated press feedback using graphicsLayer so scrolling and taps
 * never trigger layout or measure passes.
 */
fun Modifier.pressScale(
    interactionSource: InteractionSource,
    pressedScale: Float = 0.975f
): Modifier = composed {
    val isPressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (isPressed) pressedScale else 1f,
        animationSpec = spring(
            dampingRatio = 0.55f,
            stiffness = 420f
        ),
        label = "press_scale"
    )
    this.graphicsLayer {
        scaleX = scale
        scaleY = scale
    }
}

/**
 * Staggered entrance animation for initial screen / hero sections.
 * Uses graphicsLayer so only draw/render nodes update.
 */
fun Modifier.staggeredEntrance(
    index: Int = 0,
    key: Any? = Unit,
    offsetYPx: Float = 22f
): Modifier = composed {
    val progress = remember(key) { Animatable(0f) }
    LaunchedEffect(key) {
        val delayMs = (index.coerceIn(0, 6)) * 38
        progress.animateTo(
            targetValue = 1f,
            animationSpec = DueTodayMotion.entranceTween(durationMillis = 380, delayMillis = delayMs)
        )
    }
    this.graphicsLayer {
        val t = progress.value
        alpha = t
        translationY = (1f - t) * offsetYPx
    }
}

/**
 * Monotonic tab-switch key & entry timestamp provided by MainTabContent.
 * Matching Web's `.anim-stagger`, items visible when the tab opens play the exact staggered
 * upward reveal, while items scrolled into view later render immediately at 1f.
 */
val LocalTabEntranceKey = compositionLocalOf { 0 }
val LocalTabEnteredAtMs = compositionLocalOf { 0L }

/**
 * Bouncy spring staggered reveal for cards, headers, chips, and buttons inside the 6 main tabs.
 * Each item glides up from +26dp and plumps from 0.93x with true underdamped spring overshoot
 * (staggered 38ms down the viewport), while items scrolled into view later render immediately at 1f.
 */
fun Modifier.tabStaggeredEntrance(
    index: Int,
    offsetYDp: Float = 26f
): Modifier = composed {
    val entranceKey = LocalTabEntranceKey.current
    val enteredAtMs = LocalTabEnteredAtMs.current
    val density = LocalDensity.current
    val offsetYPx = remember(density, offsetYDp) { with(density) { offsetYDp.dp.toPx() } }

    val initialElapsedMs = remember(entranceKey) {
        if (entranceKey <= 0 || enteredAtMs <= 0L) Long.MAX_VALUE
        else (SystemClock.uptimeMillis() - enteredAtMs).coerceAtLeast(0L)
    }
    val shouldAnimate = initialElapsedMs < 460L
    val alphaAnim = remember(entranceKey) { Animatable(if (shouldAnimate) 0f else 1f) }
    val bounceAnim = remember(entranceKey) { Animatable(if (shouldAnimate) 0f else 1f) }
    val scaleAnim = remember(entranceKey) { Animatable(if (shouldAnimate) 0.93f else 1f) }

    LaunchedEffect(entranceKey) {
        if (shouldAnimate) {
            val delayMs = ((index.coerceIn(0, 8)) * 38L - initialElapsedMs).coerceAtLeast(0L)
            if (delayMs > 0L) {
                delay(delayMs)
            }
            launch {
                alphaAnim.animateTo(
                    targetValue = 1f,
                    animationSpec = tween(
                        durationMillis = 220,
                        easing = DueTodayMotion.EaseElegant
                    )
                )
            }
            launch {
                bounceAnim.animateTo(
                    targetValue = 1f,
                    animationSpec = spring(
                        dampingRatio = 0.56f,
                        stiffness = 340f
                    )
                )
            }
            launch {
                scaleAnim.animateTo(
                    targetValue = 1f,
                    animationSpec = spring(
                        dampingRatio = 0.54f,
                        stiffness = 320f
                    )
                )
            }
        }
    }

    this.graphicsLayer {
        val a = alphaAnim.value.coerceIn(0f, 1f)
        val b = bounceAnim.value
        val s = scaleAnim.value
        if (a < 0.999f || abs(1f - b) > 0.0005f || abs(1f - s) > 0.0005f) {
            alpha = a
            translationY = (1f - b) * offsetYPx
            scaleX = s
            scaleY = s
        }
    }
}

/**
 * Expressive spring staggered entrance for sections inside full-screen Assignment Details
 * and Note Details screens. Keyed on the item/note ID so opening plays a fluid staggered
 * cascade while in-screen mutations (Pin, Done, Refresh) never replay the entrance.
 */
fun Modifier.detailSectionEntrance(
    index: Int,
    key: Any?,
    offsetYDp: Float = 26f
): Modifier = composed {
    val density = LocalDensity.current
    val offsetYPx = remember(density, offsetYDp) { with(density) { offsetYDp.dp.toPx() } }
    val alphaAnim = remember(key) { Animatable(0f) }
    val slideAnim = remember(key) { Animatable(0f) }
    val scaleAnim = remember(key) { Animatable(0.935f) }

    LaunchedEffect(key) {
        val delayMs = (index.coerceIn(0, 8)) * 45L
        if (delayMs > 0L) {
            delay(delayMs)
        }
        launch {
            alphaAnim.animateTo(
                targetValue = 1f,
                animationSpec = tween(
                    durationMillis = 220,
                    easing = DueTodayMotion.EaseElegant
                )
            )
        }
        launch {
            slideAnim.animateTo(
                targetValue = 1f,
                animationSpec = spring(
                    dampingRatio = 0.62f,
                    stiffness = 340f
                )
            )
        }
        launch {
            scaleAnim.animateTo(
                targetValue = 1f,
                animationSpec = spring(
                    dampingRatio = 0.60f,
                    stiffness = 320f
                )
            )
        }
    }

    this.graphicsLayer {
        val a = alphaAnim.value.coerceIn(0f, 1f)
        val b = slideAnim.value
        val s = scaleAnim.value
        if (a < 0.999f || abs(1f - b) > 0.0005f || abs(1f - s) > 0.0005f) {
            alpha = a
            translationY = (1f - b) * offsetYPx
            scaleX = s
            scaleY = s
        }
    }
}

/**
 * Bouncy spring directional tab transition: the incoming tab glides in from ±36dp and scales
 * from 0.965 -> 1.0 with an elastic spring overshoot & settle, while the outgoing tab tucks away cleanly.
 */
fun webTabTransition(isForward: Boolean, density: Density): ContentTransform {
    val shiftPx = with(density) { 36.dp.toPx().roundToInt() }
    val exitShiftPx = with(density) { 18.dp.toPx().roundToInt() }
    val enterSlide = slideInHorizontally(
        animationSpec = spring<IntOffset>(
            dampingRatio = 0.66f,
            stiffness = 360f
        )
    ) { if (isForward) shiftPx else -shiftPx }
    val enterFade = fadeIn(
        animationSpec = tween(durationMillis = 240, easing = DueTodayMotion.EaseElegant)
    )
    val enterScale = scaleIn(
        initialScale = 0.965f,
        animationSpec = spring(
            dampingRatio = 0.62f,
            stiffness = 340f
        )
    )
    val exitSlide = slideOutHorizontally(
        animationSpec = tween(durationMillis = 120, easing = DueTodayMotion.EaseInOutStandard)
    ) { if (isForward) -exitShiftPx else exitShiftPx }
    val exitFade = fadeOut(
        animationSpec = tween(durationMillis = 110, easing = DueTodayMotion.EaseInOutStandard)
    )
    val exitScale = scaleOut(
        targetScale = 0.975f,
        animationSpec = tween(durationMillis = 120, easing = DueTodayMotion.EaseInOutStandard)
    )

    return ContentTransform(
        targetContentEnter = enterSlide + enterFade + enterScale,
        initialContentExit = exitSlide + exitFade + exitScale,
        sizeTransform = SizeTransform(clip = false)
    )
}

/**
 * Bouncy spring FAB pop-in matching Web's `--ease-spring` overshoot (`scale 0.78 -> 1`, `translateY 16dp -> 0`).
 */
fun webFabPopTransition(density: Density): ContentTransform {
    val risePx = with(density) { 16.dp.toPx().roundToInt() }
    val popSpring = spring<Float>(dampingRatio = 0.52f, stiffness = 380f)
    val enter = fadeIn(animationSpec = tween(durationMillis = 190, easing = DueTodayMotion.EaseElegant)) +
        scaleIn(initialScale = 0.78f, animationSpec = popSpring) +
        slideInVertically(animationSpec = spring<IntOffset>(dampingRatio = 0.52f, stiffness = 380f)) { risePx }
    val exit = fadeOut(animationSpec = tween(durationMillis = 120, easing = DueTodayMotion.EaseInOutStandard)) +
        scaleOut(targetScale = 0.84f, animationSpec = tween(durationMillis = 120, easing = DueTodayMotion.EaseInOutStandard))
    return ContentTransform(
        targetContentEnter = enter,
        initialContentExit = exit,
        sizeTransform = SizeTransform(clip = false)
    )
}

/**
 * Slower, editorial directional tab switching transition with gentle glide,
 * subtle depth scale, and unhurried deceleration curve.
 */
fun elegantTabTransition(isForward: Boolean): ContentTransform {
    val enterSlide = slideInHorizontally(
        animationSpec = tween(durationMillis = 480, easing = DueTodayMotion.EaseElegant)
    ) { width -> if (isForward) width / 16 else -width / 16 }
    val enterFade = fadeIn(
        animationSpec = tween(durationMillis = 440, delayMillis = 40, easing = DueTodayMotion.EaseElegant)
    )
    val enterScale = scaleIn(
        initialScale = 0.986f,
        animationSpec = tween(durationMillis = 480, easing = DueTodayMotion.EaseElegant)
    )

    val exitSlide = slideOutHorizontally(
        animationSpec = tween(durationMillis = 320, easing = DueTodayMotion.EaseInOutStandard)
    ) { width -> if (isForward) -width / 22 else width / 22 }
    val exitFade = fadeOut(
        animationSpec = tween(durationMillis = 260, easing = DueTodayMotion.EaseInOutStandard)
    )
    val exitScale = scaleOut(
        targetScale = 0.992f,
        animationSpec = tween(durationMillis = 300, easing = DueTodayMotion.EaseInOutStandard)
    )

    return ContentTransform(
        targetContentEnter = enterSlide + enterFade + enterScale,
        initialContentExit = exitSlide + exitFade + exitScale,
        sizeTransform = SizeTransform(clip = false)
    )
}

/**
 * Directional horizontal slide + fade transition for day-of-week and section switching.
 */
fun <S> directionalSlideTransition(
    isForward: (initial: S, target: S) -> Boolean
): AnimatedContentTransitionScope<S>.() -> ContentTransform = {
    val forward = isForward(initialState, targetState)
    val enterSlide = slideInHorizontally(
        animationSpec = tween(durationMillis = 380, easing = DueTodayMotion.EaseElegant)
    ) { width -> if (forward) width / 14 else -width / 14 }
    val exitSlide = slideOutHorizontally(
        animationSpec = tween(durationMillis = 260, easing = DueTodayMotion.EaseInOutStandard)
    ) { width -> if (forward) -width / 18 else width / 18 }

    (enterSlide + fadeIn(animationSpec = tween(360, easing = DueTodayMotion.EaseElegant)))
        .togetherWith(exitSlide + fadeOut(animationSpec = tween(220, easing = DueTodayMotion.EaseInOutStandard)))
        .using(SizeTransform(clip = false))
}

/**
 * Smooth pop + fade transition for numbers, labels, and badges.
 */
fun tickerContentTransform(): ContentTransform = ContentTransform(
    targetContentEnter = fadeIn(animationSpec = tween(240, easing = DueTodayMotion.EaseElegant)) + scaleIn(
        initialScale = 0.92f,
        animationSpec = DueTodayMotion.elegantNavSpring()
    ),
    initialContentExit = fadeOut(animationSpec = tween(180, easing = DueTodayMotion.EaseInOutStandard)) + scaleOut(
        targetScale = 0.94f,
        animationSpec = tween(180, easing = DueTodayMotion.EaseInOutStandard)
    ),
    sizeTransform = SizeTransform(clip = false)
)
