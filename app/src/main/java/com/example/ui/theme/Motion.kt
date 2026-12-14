package com.example.ui.theme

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
import androidx.compose.ui.unit.dp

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
            dampingRatio = 0.78f,
            stiffness = Spring.StiffnessMediumLow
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
 * Per-tab monotonic entrance key provided by MainTabContent.
 * Value 0 means the page is pre-composed offscreen (render immediately at 1f so finger-swipe peeks
 * never flash blank); values > 0 replay the Web-style staggered fade-up cascade on tab switch.
 */
val LocalTabEntranceKey = compositionLocalOf { 0 }

/**
 * Mirrors Web's `.anim-stagger` (`staggerFadeUp 0.46s var(--ease-elegant)` with 42ms step delay)
 * for cards and headers inside the 6 main tabs.
 */
fun Modifier.tabStaggeredEntrance(
    index: Int,
    offsetYDp: Float = 16f
): Modifier = composed {
    val entranceKey = LocalTabEntranceKey.current
    val density = LocalDensity.current
    val offsetYPx = remember(density, offsetYDp) { with(density) { offsetYDp.dp.toPx() } }
    val progress = remember(entranceKey) { Animatable(if (entranceKey == 0) 1f else 0f) }

    LaunchedEffect(entranceKey) {
        if (entranceKey > 0) {
            val delayMs = (index.coerceIn(0, 7)) * 38
            progress.animateTo(
                targetValue = 1f,
                animationSpec = tween(
                    durationMillis = 440,
                    delayMillis = delayMs,
                    easing = DueTodayMotion.EaseElegant
                )
            )
        }
    }

    this.graphicsLayer {
        val t = progress.value
        if (t < 0.999f) {
            alpha = t
            translationY = (1f - t) * offsetYPx
            val scale = 0.988f + 0.012f * t
            scaleX = scale
            scaleY = scale
        }
    }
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
