package com.example.ui.theme

import android.os.SystemClock
import android.provider.Settings
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.EaseOut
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
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.LocalOverscrollConfiguration
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Collections
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.roundToLong
import kotlin.math.sin
import kotlin.math.sqrt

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

    fun <T> fastFadeTween(durationMillis: Int = 220) = tween<T>(
        durationMillis = durationMillis,
        easing = EaseElegant
    )

    fun <T> exitTween(durationMillis: Int = 145) = tween<T>(
        durationMillis = durationMillis,
        easing = EaseInOutStandard
    )

    fun <T> entranceTween(durationMillis: Int = 260, delayMillis: Int = 0) = tween<T>(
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
    val reducedMotion = rememberReducedMotionEnabled()
    val progress = remember(key) { Animatable(if (reducedMotion) 1f else 0f) }
    LaunchedEffect(key, reducedMotion) {
        if (reducedMotion) {
            progress.snapTo(1f)
            return@LaunchedEffect
        }
        val delayMs = (index.coerceIn(0, 6)) * 28
        progress.animateTo(
            targetValue = 1f,
            animationSpec = DueTodayMotion.entranceTween(durationMillis = 260, delayMillis = delayMs)
        )
    }
    this.graphicsLayer {
        val t = if (reducedMotion) 1f else progress.value
        if (t < 0.999f) {
            alpha = t
            translationY = (1f - t) * offsetYPx
        }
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
    val reducedMotion = rememberReducedMotionEnabled()
    val entranceKey = LocalTabEntranceKey.current
    val enteredAtMs = LocalTabEnteredAtMs.current
    val density = LocalDensity.current
    val offsetYPx = remember(density, offsetYDp) { with(density) { offsetYDp.dp.toPx() } }

    val initialElapsedMs = remember(entranceKey) {
        if (entranceKey <= 0 || enteredAtMs <= 0L) Long.MAX_VALUE
        else (SystemClock.uptimeMillis() - enteredAtMs).coerceAtLeast(0L)
    }
    val shouldAnimate = !reducedMotion && initialElapsedMs < 460L
    val alphaAnim = remember(entranceKey) { Animatable(if (shouldAnimate) 0f else 1f) }
    val bounceAnim = remember(entranceKey) { Animatable(if (shouldAnimate) 0f else 1f) }
    val scaleAnim = remember(entranceKey) { Animatable(if (shouldAnimate) 0.93f else 1f) }

    LaunchedEffect(entranceKey, reducedMotion) {
        if (reducedMotion || !shouldAnimate) {
            alphaAnim.snapTo(1f)
            bounceAnim.snapTo(1f)
            scaleAnim.snapTo(1f)
            return@LaunchedEffect
        }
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

    this.graphicsLayer {
        if (reducedMotion) return@graphicsLayer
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
    val reducedMotion = rememberReducedMotionEnabled()
    val density = LocalDensity.current
    val offsetYPx = remember(density, offsetYDp) { with(density) { offsetYDp.dp.toPx() } }
    val alphaAnim = remember(key) { Animatable(if (reducedMotion) 1f else 0f) }
    val slideAnim = remember(key) { Animatable(if (reducedMotion) 1f else 0f) }
    val scaleAnim = remember(key) { Animatable(if (reducedMotion) 1f else 0.935f) }

    LaunchedEffect(key, reducedMotion) {
        if (reducedMotion) {
            alphaAnim.snapTo(1f)
            slideAnim.snapTo(1f)
            scaleAnim.snapTo(1f)
            return@LaunchedEffect
        }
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
        if (reducedMotion) return@graphicsLayer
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
 * Directional tab switching transition tuned to crisp 250ms entrance / 145ms exit.
 */
fun elegantTabTransition(isForward: Boolean): ContentTransform {
    val enterSlide = slideInHorizontally(
        animationSpec = tween(durationMillis = 250, easing = DueTodayMotion.EaseElegant)
    ) { width -> if (isForward) width / 16 else -width / 16 }
    val enterFade = fadeIn(
        animationSpec = tween(durationMillis = 240, easing = DueTodayMotion.EaseElegant)
    )
    val enterScale = scaleIn(
        initialScale = 0.985f,
        animationSpec = tween(durationMillis = 250, easing = DueTodayMotion.EaseElegant)
    )

    val exitSlide = slideOutHorizontally(
        animationSpec = tween(durationMillis = 145, easing = DueTodayMotion.EaseInOutStandard)
    ) { width -> if (isForward) -width / 22 else width / 22 }
    val exitFade = fadeOut(
        animationSpec = tween(durationMillis = 135, easing = DueTodayMotion.EaseInOutStandard)
    )
    val exitScale = scaleOut(
        targetScale = 0.988f,
        animationSpec = tween(durationMillis = 145, easing = DueTodayMotion.EaseInOutStandard)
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
        animationSpec = tween(durationMillis = 240, easing = DueTodayMotion.EaseElegant)
    ) { width -> if (forward) width / 14 else -width / 14 }
    val exitSlide = slideOutHorizontally(
        animationSpec = tween(durationMillis = 145, easing = DueTodayMotion.EaseInOutStandard)
    ) { width -> if (forward) -width / 18 else width / 18 }

    (enterSlide + fadeIn(animationSpec = tween(230, easing = DueTodayMotion.EaseElegant)))
        .togetherWith(exitSlide + fadeOut(animationSpec = tween(140, easing = DueTodayMotion.EaseInOutStandard)))
        .using(SizeTransform(clip = false))
}

/**
 * Smooth pop + fade transition for numbers, labels, and badges.
 */
fun tickerContentTransform(): ContentTransform = ContentTransform(
    targetContentEnter = fadeIn(animationSpec = tween(220, easing = DueTodayMotion.EaseElegant)) + scaleIn(
        initialScale = 0.93f,
        animationSpec = tween(220, easing = DueTodayMotion.EaseElegant)
    ),
    initialContentExit = fadeOut(animationSpec = tween(140, easing = DueTodayMotion.EaseInOutStandard)) + scaleOut(
        targetScale = 0.94f,
        animationSpec = tween(140, easing = DueTodayMotion.EaseInOutStandard)
    ),
    sizeTransform = SizeTransform(clip = false)
)

@Composable
fun rememberReducedMotionEnabled(): Boolean {
    val context = LocalContext.current
    return remember(context) {
        try {
            Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1f
            ) == 0f
        } catch (_: Throwable) {
            false
        }
    }
}

/**
 * Rolling digit odometer for counts, totals, percentages, and grades.
 * Each digit rolls vertically on change; falls back to static Text under reduced motion.
 */
@Composable
fun OdometerText(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = LocalTextStyle.current,
    color: Color = Color.Unspecified
) {
    val reducedMotion = rememberReducedMotionEnabled()
    if (reducedMotion || text.none { it.isDigit() }) {
        Text(
            text = text,
            style = style,
            color = color,
            maxLines = 1,
            softWrap = false,
            modifier = modifier
        )
        return
    }

    Row(
        modifier = modifier.semantics(mergeDescendants = true) {
            contentDescription = text
        },
        verticalAlignment = Alignment.CenterVertically
    ) {
        text.forEachIndexed { index, ch ->
            if (ch.isDigit()) {
                AnimatedContent(
                    targetState = ch,
                    transitionSpec = {
                        val goingUp = targetState >= initialState
                        (slideInVertically(tween(240, easing = DueTodayMotion.EaseElegant)) { h ->
                            if (goingUp) h else -h
                        } + fadeIn(tween(210, easing = DueTodayMotion.EaseElegant)))
                            .togetherWith(
                                slideOutVertically(tween(140, easing = DueTodayMotion.EaseInOutStandard)) { h ->
                                    if (goingUp) -h else h
                                } + fadeOut(tween(130, easing = DueTodayMotion.EaseInOutStandard))
                            )
                            .using(SizeTransform(clip = true))
                    },
                    label = "odometer_digit_$index"
                ) { digitChar ->
                    Text(
                        text = digitChar.toString(),
                        style = style,
                        color = color,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            } else {
                Text(
                    text = ch.toString(),
                    style = style,
                    color = color,
                    maxLines = 1,
                    softWrap = false
                )
            }
        }
    }
}

/**
 * Self-drawing checkmark: circle closes and tick draws itself cleanly when completed.
 * Renders inside an IconButton so the outer 48dp touch target is strictly preserved.
 */
@Composable
fun AnimatedCheckCircle(
    checked: Boolean,
    contentDescription: String,
    checkedTint: Color,
    uncheckedTint: Color,
    checkMarkColor: Color = MaterialTheme.colorScheme.onTertiary,
    size: Dp = 24.dp,
    modifier: Modifier = Modifier
) {
    val reducedMotion = rememberReducedMotionEnabled()
    var initialized by remember { mutableStateOf(false) }
    val fillProgress = remember { Animatable(if (checked) 1f else 0f) }
    val tickProgress = remember { Animatable(if (checked) 1f else 0f) }

    LaunchedEffect(checked) {
        if (!initialized) {
            initialized = true
            fillProgress.snapTo(if (checked) 1f else 0f)
            tickProgress.snapTo(if (checked) 1f else 0f)
            return@LaunchedEffect
        }
        if (reducedMotion) {
            fillProgress.snapTo(if (checked) 1f else 0f)
            tickProgress.snapTo(if (checked) 1f else 0f)
        } else if (checked) {
            fillProgress.snapTo(0f)
            tickProgress.snapTo(0f)
            launch {
                fillProgress.animateTo(
                    targetValue = 1f,
                    animationSpec = tween(durationMillis = 190, easing = DueTodayMotion.EaseElegant)
                )
            }
            launch {
                delay(55L)
                tickProgress.animateTo(
                    targetValue = 1f,
                    animationSpec = tween(durationMillis = 210, easing = DueTodayMotion.EaseElegant)
                )
            }
        } else {
            launch {
                tickProgress.animateTo(
                    targetValue = 0f,
                    animationSpec = tween(durationMillis = 120, easing = DueTodayMotion.EaseInOutStandard)
                )
            }
            launch {
                fillProgress.animateTo(
                    targetValue = 0f,
                    animationSpec = tween(durationMillis = 140, easing = DueTodayMotion.EaseInOutStandard)
                )
            }
        }
    }

    val tickPath = remember { Path() }
    val drawnTick = remember { Path() }
    val pathMeasure = remember { PathMeasure() }

    Canvas(
        modifier = modifier
            .size(size)
            .semantics { this.contentDescription = contentDescription }
    ) {
        val strokeWidth = 2.dp.toPx()
        val radius = (this.size.minDimension - strokeWidth) / 2f
        val center = Offset(this.size.width / 2f, this.size.height / 2f)
        val fp = fillProgress.value.coerceIn(0f, 1f)
        val tp = tickProgress.value.coerceIn(0f, 1f)

        // Base ring outline
        drawCircle(
            color = if (fp > 0.05f) checkedTint else uncheckedTint,
            radius = radius,
            center = center,
            style = Stroke(width = strokeWidth)
        )

        // Closing ring fill
        if (fp > 0f) {
            drawCircle(
                color = checkedTint.copy(alpha = fp),
                radius = radius * (0.82f + 0.18f * fp),
                center = center
            )
        }

        // Self-drawing checkmark stroke
        if (tp > 0f) {
            tickPath.reset()
            tickPath.moveTo(this.size.width * 0.27f, this.size.height * 0.52f)
            tickPath.lineTo(this.size.width * 0.43f, this.size.height * 0.68f)
            tickPath.lineTo(this.size.width * 0.74f, this.size.height * 0.35f)
            pathMeasure.setPath(tickPath, false)
            drawnTick.reset()
            pathMeasure.getSegment(0f, pathMeasure.length * tp, drawnTick, true)
            drawPath(
                path = drawnTick,
                color = checkMarkColor,
                style = Stroke(
                    width = 2.3.dp.toPx(),
                    cap = StrokeCap.Round,
                    join = StrokeJoin.Round
                )
            )
        }
    }
}

/**
 * Fast DueToday 3x3 Grid + Checkmark Logo Reveal (~650ms total).
 * - 9 grid tiles fade/scale with 30ms ease-out stagger.
 * - Checkmark draws in 250ms ease-out with subtle settle (no bounce).
 * - Respects reduced motion (static finished mark with <=150ms fade).
 */
@Composable
fun DueTodayLogoMark(
    modifier: Modifier = Modifier,
    size: Dp = 44.dp,
    tileColor: Color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.26f),
    checkColor: Color = MaterialTheme.colorScheme.onPrimary
) {
    val reducedMotion = rememberReducedMotionEnabled()
    val tileProgress = remember { List(9) { Animatable(if (reducedMotion) 1f else 0f) } }
    val checkProgress = remember { Animatable(if (reducedMotion) 1f else 0f) }
    val containerAlpha = remember { Animatable(if (reducedMotion) 0f else 1f) }
    val settleScale = remember { Animatable(1f) }

    LaunchedEffect(reducedMotion) {
        if (reducedMotion) {
            tileProgress.forEach { it.snapTo(1f) }
            checkProgress.snapTo(1f)
            containerAlpha.animateTo(1f, tween(durationMillis = 140, easing = DueTodayMotion.EaseElegant))
            return@LaunchedEffect
        }
        tileProgress.forEachIndexed { idx, anim ->
            launch {
                delay(idx * 30L)
                anim.animateTo(1f, tween(durationMillis = 200, easing = DueTodayMotion.EaseElegant))
            }
        }
        delay(240L)
        checkProgress.animateTo(1f, tween(durationMillis = 250, easing = DueTodayMotion.EaseElegant))
        settleScale.snapTo(1.03f)
        settleScale.animateTo(1f, tween(durationMillis = 150, easing = DueTodayMotion.EaseElegant))
    }

    val fullCheckPath = remember { Path() }
    val partialCheckPath = remember { Path() }
    val measure = remember { PathMeasure() }

    Canvas(
        modifier = modifier
            .size(size)
            .graphicsLayer {
                alpha = containerAlpha.value
                scaleX = settleScale.value
                scaleY = settleScale.value
            }
    ) {
        val pad = this.size.minDimension * 0.10f
        val gap = this.size.minDimension * 0.06f
        val tileSide = (this.size.minDimension - pad * 2f - gap * 2f) / 3f
        val corner = CornerRadius(tileSide * 0.28f, tileSide * 0.28f)

        for (row in 0 until 3) {
            for (col in 0 until 3) {
                val idx = row * 3 + col
                val p = tileProgress[idx].value.coerceIn(0f, 1f)
                if (p <= 0f) continue
                val scale = 0.74f + 0.26f * p
                val x = pad + col * (tileSide + gap)
                val y = pad + row * (tileSide + gap)
                val scaledSide = tileSide * scale
                val offset = (tileSide - scaledSide) / 2f
                drawRoundRect(
                    color = tileColor.copy(alpha = tileColor.alpha * p),
                    topLeft = Offset(x + offset, y + offset),
                    size = Size(scaledSide, scaledSide),
                    cornerRadius = corner
                )
            }
        }

        val cp = checkProgress.value.coerceIn(0f, 1f)
        if (cp > 0f) {
            fullCheckPath.reset()
            fullCheckPath.moveTo(this.size.width * 0.24f, this.size.height * 0.53f)
            fullCheckPath.lineTo(this.size.width * 0.43f, this.size.height * 0.71f)
            fullCheckPath.lineTo(this.size.width * 0.77f, this.size.height * 0.31f)
            measure.setPath(fullCheckPath, false)
            partialCheckPath.reset()
            measure.getSegment(0f, measure.length * cp, partialCheckPath, true)
            drawPath(
                path = partialCheckPath,
                color = checkColor,
                style = Stroke(
                    width = this.size.minDimension * 0.11f,
                    cap = StrokeCap.Round,
                    join = StrokeJoin.Round
                )
            )
        }
    }
}

/**
 * Rubber-band overscroll physics matching Web's exact specification:
 * - Resistance formula: d * h * 0.55 / (h + 0.55 * d)
 * - Release spring: stiffness 439, damping 41.9 (critically damped, zero overshoot, ~442ms settle)
 * - Respects system reduced motion (`ANIMATOR_DURATION_SCALE == 0f`).
 */
object DueTodayRubberBand {
    const val STIFFNESS: Float = 439f
    const val DAMPING: Float = 41.9f
    const val RESISTANCE: Float = 0.55f
    const val SETTLE_MS: Int = 442

    // Critical damping ratio: 41.9 / (2 * sqrt(439)) ~= 0.9999f (zero overshoot)
    val DAMPING_RATIO: Float = (DAMPING / (2f * sqrt(STIFFNESS))).coerceIn(0f, 1f)

    fun computeOffset(signedOverscrollPx: Float, viewportHeightPx: Float): Float {
        val d = abs(signedOverscrollPx)
        val h = viewportHeightPx.coerceAtLeast(1f)
        if (d <= 0f) return 0f
        val stretched = (d * h * RESISTANCE) / (h + RESISTANCE * d)
        return if (signedOverscrollPx >= 0f) stretched else -stretched
    }

    fun invertOffset(displayedOffsetPx: Float, viewportHeightPx: Float): Float {
        val y = abs(displayedOffsetPx)
        val h = viewportHeightPx.coerceAtLeast(1f)
        if (y <= 0f) return 0f
        val clampedY = y.coerceAtMost(h * 0.95f)
        val d = (clampedY * h) / (RESISTANCE * (h - clampedY))
        return if (displayedOffsetPx >= 0f) d else -d
    }

    fun <T> settleSpring() = spring<T>(
        dampingRatio = DAMPING_RATIO,
        stiffness = STIFFNESS
    )
}

/**
 * Wraps a scrollable tab screen (`Today`, `Classes`, `Due`, `Focus`, `Notes`, `Account`)
 * with soft top/bottom rubber-band overscroll and immediate gentle critically-damped bounce back.
 * Disables default platform overscroll inside the container so stretch never double-fires,
 * keeps all clicks and normal vertical/horizontal scrolling live, and respects reduced motion.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun RubberBandOverscrollContainer(
    key: Any? = Unit,
    isRefreshing: Boolean = false,
    onRefresh: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    val reducedMotion = rememberReducedMotionEnabled()
    val scope = rememberCoroutineScope()
    val density = LocalDensity.current
    val haptic = androidx.compose.ui.platform.LocalHapticFeedback.current
    val offsetAnim = remember(key) { Animatable(0f) }
    val rawOverscrollPx = remember(key) { mutableFloatStateOf(0f) }
    var viewportHeightPx by remember { mutableFloatStateOf(1f) }
    var thresholdCrossed by remember(key) { mutableStateOf(false) }
    val triggerDistancePx = remember(density) { with(density) { 68.dp.toPx() } }

    LaunchedEffect(key, reducedMotion) {
        if (reducedMotion && onRefresh == null) {
            rawOverscrollPx.floatValue = 0f
            offsetAnim.snapTo(0f)
        }
    }

    val releaseOverscroll: () -> Unit = remember(key, reducedMotion, onRefresh, isRefreshing) {
        {
            val pulledEnough = onRefresh != null && !isRefreshing && offsetAnim.value >= triggerDistancePx
            if (pulledEnough) {
                onRefresh?.invoke()
            }
            thresholdCrossed = false
            if (rawOverscrollPx.floatValue != 0f || abs(offsetAnim.value) > 0.1f) {
                rawOverscrollPx.floatValue = 0f
                scope.launch {
                    if (reducedMotion) {
                        offsetAnim.snapTo(0f)
                    } else {
                        offsetAnim.animateTo(
                            targetValue = 0f,
                            animationSpec = DueTodayRubberBand.settleSpring()
                        )
                    }
                }
            }
        }
    }

    val connection = remember(key, reducedMotion, onRefresh, isRefreshing) {
        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                if ((reducedMotion && onRefresh == null) || source != NestedScrollSource.UserInput) return Offset.Zero
                val currentRaw = rawOverscrollPx.floatValue
                if (currentRaw == 0f || available.y == 0f) return Offset.Zero

                // Unwind active stretch smoothly before normal list scroll resumes
                if ((currentRaw > 0f && available.y < 0f) || (currentRaw < 0f && available.y > 0f)) {
                    val consumedY = if (abs(available.y) >= abs(currentRaw)) {
                        rawOverscrollPx.floatValue = 0f
                        -currentRaw
                    } else {
                        rawOverscrollPx.floatValue = currentRaw + available.y
                        available.y
                    }
                    val target = DueTodayRubberBand.computeOffset(rawOverscrollPx.floatValue, viewportHeightPx)
                    scope.launch { offsetAnim.snapTo(target) }
                    if (onRefresh != null && target < triggerDistancePx) {
                        thresholdCrossed = false
                    }
                    return Offset(0f, consumedY)
                }
                return Offset.Zero
            }

            override fun onPostScroll(
                consumed: Offset,
                available: Offset,
                source: NestedScrollSource
            ): Offset {
                if ((reducedMotion && onRefresh == null) || source != NestedScrollSource.UserInput || abs(available.y) < 0.01f) {
                    return Offset.Zero
                }
                // Under reduced motion with pull-to-refresh enabled, only track downward top pull
                if (reducedMotion && available.y < 0f && rawOverscrollPx.floatValue <= 0f) {
                    return Offset.Zero
                }
                // Seamlessly catch mid-bounce without any pop
                if (rawOverscrollPx.floatValue == 0f && abs(offsetAnim.value) > 0.5f) {
                    rawOverscrollPx.floatValue = DueTodayRubberBand.invertOffset(offsetAnim.value, viewportHeightPx)
                }
                rawOverscrollPx.floatValue += available.y
                if (reducedMotion && rawOverscrollPx.floatValue < 0f) {
                    rawOverscrollPx.floatValue = 0f
                }
                val target = DueTodayRubberBand.computeOffset(rawOverscrollPx.floatValue, viewportHeightPx)
                scope.launch { offsetAnim.snapTo(target) }
                if (onRefresh != null && !isRefreshing) {
                    val nowCrossed = target >= triggerDistancePx
                    if (nowCrossed && !thresholdCrossed) {
                        thresholdCrossed = true
                        haptic.performHapticFeedback(androidx.compose.ui.hapticfeedback.HapticFeedbackType.LongPress)
                    } else if (!nowCrossed && thresholdCrossed) {
                        thresholdCrossed = false
                    }
                }
                return Offset(0f, available.y)
            }

            override suspend fun onPreFling(available: Velocity): Velocity {
                if (reducedMotion && onRefresh == null) return Velocity.Zero
                if (rawOverscrollPx.floatValue != 0f || abs(offsetAnim.value) > 0.1f) {
                    releaseOverscroll()
                    return Velocity(0f, available.y)
                }
                return Velocity.Zero
            }

            override suspend fun onPostFling(consumed: Velocity, available: Velocity): Velocity {
                if (reducedMotion && onRefresh == null) return Velocity.Zero
                if (rawOverscrollPx.floatValue != 0f || abs(offsetAnim.value) > 0.1f) {
                    releaseOverscroll()
                    return Velocity(0f, available.y)
                }
                return Velocity.Zero
            }
        }
    }

    val pullOffset = offsetAnim.value.coerceAtLeast(0f)
    val showPullIndicator = onRefresh != null && (pullOffset > 14f || isRefreshing)
    val pullProgress = (pullOffset / triggerDistancePx).coerceIn(0f, 1f)

    CompositionLocalProvider(LocalOverscrollConfiguration provides null) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .onSizeChanged { size ->
                    if (size.height > 0) {
                        viewportHeightPx = size.height.toFloat()
                    }
                }
                .pointerInput(key, reducedMotion, onRefresh) {
                    if (reducedMotion && onRefresh == null) return@pointerInput
                    awaitPointerEventScope {
                        while (true) {
                            val event = awaitPointerEvent(PointerEventPass.Final)
                            if (event.changes.none { it.pressed }) {
                                releaseOverscroll()
                            }
                        }
                    }
                }
                .nestedScroll(connection)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .graphicsLayer {
                        translationY = if (reducedMotion) 0f else offsetAnim.value
                    }
            ) {
                content()
            }

            if (showPullIndicator) {
                androidx.compose.material3.Surface(
                    shape = androidx.compose.foundation.shape.CircleShape,
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                    tonalElevation = 4.dp,
                    shadowElevation = 4.dp,
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .graphicsLayer {
                            val yPx = if (isRefreshing) 28f else (pullOffset * 0.45f).coerceIn(8f, 48f)
                            translationY = yPx
                            alpha = if (isRefreshing) 1f else pullProgress.coerceIn(0.2f, 1f)
                        }
                ) {
                    Row(
                        modifier = Modifier
                            .size(width = 148.dp, height = 34.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        if (isRefreshing) {
                            androidx.compose.material3.CircularProgressIndicator(
                                modifier = Modifier.size(14.dp),
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                        Text(
                            text = when {
                                isRefreshing -> "  Syncing…"
                                pullProgress >= 1f -> "Release to sync"
                                else -> "Pull to refresh"
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
            }
        }
    }
}

/**
 * Exact Staggered List Fade-In timing specification (matching Web SCSS spec):
 * - Delay for 1-based item i (capped at 5): i * sin(45deg) * 100ms ~= i * 70.71ms (71, 141, 212, 283, 354ms).
 * - Duration: 500ms, easing: EaseOut (fast initial appearance, gentle settle, no overshoot).
 * - Movement: translationY(-15% of item height) -> 0, alpha 0 -> 1.
 * - Robustness: reduced-motion instant visible, session-scoped no-rerun tracking by stable key,
 *   and try/finally snapTo(1f) so cancelled animations never leave an item hidden.
 */
object DueTodayStagger {
    val STEP_MS: Double = sin(Math.PI / 4.0) * 100.0
    const val DURATION_MS: Int = 500
    const val MAX_INDEX: Int = 5
    const val MAX_DELAY_MS: Long = 354L
    const val OFFSET_FRACTION: Float = -0.15f

    fun delayMillisFor(index1Based: Int): Long {
        val clamped = index1Based.coerceIn(1, MAX_INDEX)
        return (clamped * STEP_MS).roundToLong().coerceAtMost(MAX_DELAY_MS)
    }
}

object StaggeredListRegistry {
    private val seenKeys: MutableSet<String> = Collections.synchronizedSet(mutableSetOf())

    fun hasSeen(key: String): Boolean = seenKeys.contains(key)

    fun markSeen(key: String): Boolean = seenKeys.add(key)

    fun clear() {
        seenKeys.clear()
    }
}

fun Modifier.staggerListFadeIn(
    index1Based: Int,
    itemKey: String
): Modifier = composed {
    val reducedMotion = rememberReducedMotionEnabled()
    val alreadySeenOnMount = remember(itemKey) { StaggeredListRegistry.hasSeen(itemKey) }
    val shouldAnimate = !reducedMotion && !alreadySeenOnMount
    val progress = remember(itemKey) { Animatable(if (shouldAnimate) 0f else 1f) }
    var itemHeightPx by remember(itemKey) { mutableFloatStateOf(0f) }

    LaunchedEffect(itemKey, reducedMotion) {
        if (reducedMotion || !shouldAnimate) {
            StaggeredListRegistry.markSeen(itemKey)
            progress.snapTo(1f)
            return@LaunchedEffect
        }
        StaggeredListRegistry.markSeen(itemKey)
        try {
            delay(DueTodayStagger.delayMillisFor(index1Based))
            progress.animateTo(
                targetValue = 1f,
                animationSpec = tween(
                    durationMillis = DueTodayStagger.DURATION_MS,
                    easing = EaseOut
                )
            )
        } finally {
            progress.snapTo(1f)
        }
    }

    this
        .onSizeChanged { size ->
            if (size.height > 0) {
                itemHeightPx = size.height.toFloat()
            }
        }
        .graphicsLayer {
            val p = if (reducedMotion) 1f else progress.value.coerceIn(0f, 1f)
            if (p < 0.999f) {
                alpha = p
                translationY = DueTodayStagger.OFFSET_FRACTION * itemHeightPx * (1f - p)
            } else {
                alpha = 1f
                translationY = 0f
            }
        }
}
