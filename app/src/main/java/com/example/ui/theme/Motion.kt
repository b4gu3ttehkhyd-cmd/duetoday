package com.example.ui.theme

import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import androidx.compose.animation.AnimatedContent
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
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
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
    val reducedMotion = rememberReducedMotionEnabled()
    val isPressed by interactionSource.collectIsPressedAsState()
    if (reducedMotion) return@composed this
    val scale by animateFloatAsState(
        targetValue = if (isPressed) pressedScale else 1f,
        animationSpec = spring(
            dampingRatio = 0.72f,
            stiffness = 480f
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
    if (reducedMotion) return@composed this
    val progress = remember(key) { Animatable(0f) }
    LaunchedEffect(key) {
        val delayMs = (index.coerceIn(0, 6)) * 28
        progress.animateTo(
            targetValue = 1f,
            animationSpec = DueTodayMotion.entranceTween(durationMillis = 260, delayMillis = delayMs)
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
    offsetYDp: Float = 18f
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
    val alphaAnim = remember(entranceKey, reducedMotion) { Animatable(if (shouldAnimate) 0f else 1f) }
    val slideAnim = remember(entranceKey, reducedMotion) { Animatable(if (shouldAnimate) 0f else 1f) }

    LaunchedEffect(entranceKey, reducedMotion) {
        if (shouldAnimate) {
            val delayMs = ((index.coerceIn(0, 6)) * 24L - initialElapsedMs).coerceAtLeast(0L)
            if (delayMs > 0L) {
                delay(delayMs)
            }
            launch {
                alphaAnim.animateTo(
                    targetValue = 1f,
                    animationSpec = tween(
                        durationMillis = 190,
                        easing = DueTodayMotion.EaseElegant
                    )
                )
            }
            launch {
                slideAnim.animateTo(
                    targetValue = 1f,
                    animationSpec = tween(
                        durationMillis = 220,
                        easing = DueTodayMotion.EaseOutExpo
                    )
                )
            }
        }
    }

    this.graphicsLayer {
        val a = alphaAnim.value.coerceIn(0f, 1f)
        val b = slideAnim.value
        if (a < 0.999f || abs(1f - b) > 0.0005f) {
            alpha = a
            translationY = (1f - b) * offsetYPx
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
    offsetYDp: Float = 22f
): Modifier = composed {
    val reducedMotion = rememberReducedMotionEnabled()
    if (reducedMotion) return@composed this
    val density = LocalDensity.current
    val offsetYPx = remember(density, offsetYDp) { with(density) { offsetYDp.dp.toPx() } }
    val alphaAnim = remember(key) { Animatable(0f) }
    val slideAnim = remember(key) { Animatable(0f) }
    val scaleAnim = remember(key) { Animatable(0.96f) }

    LaunchedEffect(key) {
        val delayMs = (index.coerceIn(0, 7)) * 34L
        if (delayMs > 0L) {
            delay(delayMs)
        }
        launch {
            alphaAnim.animateTo(
                targetValue = 1f,
                animationSpec = tween(
                    durationMillis = 200,
                    easing = DueTodayMotion.EaseElegant
                )
            )
        }
        launch {
            slideAnim.animateTo(
                targetValue = 1f,
                animationSpec = spring(
                    dampingRatio = 0.78f,
                    stiffness = 380f
                )
            )
        }
        launch {
            scaleAnim.animateTo(
                targetValue = 1f,
                animationSpec = spring(
                    dampingRatio = 0.78f,
                    stiffness = 360f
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
 * Crisp directional tab transition (under 220ms) honoring reduced motion.
 */
fun webTabTransition(isForward: Boolean, density: Density, reducedMotion: Boolean = false): ContentTransform {
    if (reducedMotion) {
        return ContentTransform(
            targetContentEnter = fadeIn(animationSpec = tween(durationMillis = 120)),
            initialContentExit = fadeOut(animationSpec = tween(durationMillis = 90)),
            sizeTransform = SizeTransform(clip = false)
        )
    }
    val shiftPx = with(density) { 24.dp.toPx().roundToInt() }
    val exitShiftPx = with(density) { 14.dp.toPx().roundToInt() }
    val enterSlide = slideInHorizontally(
        animationSpec = tween(durationMillis = 210, easing = DueTodayMotion.EaseElegant)
    ) { if (isForward) shiftPx else -shiftPx }
    val enterFade = fadeIn(
        animationSpec = tween(durationMillis = 190, easing = DueTodayMotion.EaseElegant)
    )
    val exitSlide = slideOutHorizontally(
        animationSpec = tween(durationMillis = 115, easing = DueTodayMotion.EaseInOutStandard)
    ) { if (isForward) -exitShiftPx else exitShiftPx }
    val exitFade = fadeOut(
        animationSpec = tween(durationMillis = 105, easing = DueTodayMotion.EaseInOutStandard)
    )

    return ContentTransform(
        targetContentEnter = enterSlide + enterFade,
        initialContentExit = exitSlide + exitFade,
        sizeTransform = SizeTransform(clip = false)
    )
}

/**
 * Subtle FAB pop-in, honoring reduced motion.
 */
fun webFabPopTransition(density: Density, reducedMotion: Boolean = false): ContentTransform {
    if (reducedMotion) {
        return ContentTransform(
            targetContentEnter = fadeIn(animationSpec = tween(durationMillis = 120)),
            initialContentExit = fadeOut(animationSpec = tween(durationMillis = 90)),
            sizeTransform = SizeTransform(clip = false)
        )
    }
    val risePx = with(density) { 12.dp.toPx().roundToInt() }
    val enter = fadeIn(animationSpec = tween(durationMillis = 180, easing = DueTodayMotion.EaseElegant)) +
        scaleIn(initialScale = 0.88f, animationSpec = tween(durationMillis = 200, easing = DueTodayMotion.EaseOutExpo)) +
        slideInVertically(animationSpec = tween(durationMillis = 200, easing = DueTodayMotion.EaseOutExpo)) { risePx }
    val exit = fadeOut(animationSpec = tween(durationMillis = 110, easing = DueTodayMotion.EaseInOutStandard)) +
        scaleOut(targetScale = 0.90f, animationSpec = tween(durationMillis = 110, easing = DueTodayMotion.EaseInOutStandard))
    return ContentTransform(
        targetContentEnter = enter,
        initialContentExit = exit,
        sizeTransform = SizeTransform(clip = false)
    )
}

/**
 * Directional tab switching transition tuned to crisp 220ms entrance / 135ms exit.
 */
fun elegantTabTransition(isForward: Boolean, reducedMotion: Boolean = false): ContentTransform {
    if (reducedMotion) {
        return ContentTransform(
            targetContentEnter = fadeIn(animationSpec = tween(durationMillis = 120)),
            initialContentExit = fadeOut(animationSpec = tween(durationMillis = 90)),
            sizeTransform = SizeTransform(clip = false)
        )
    }
    val enterSlide = slideInHorizontally(
        animationSpec = tween(durationMillis = 220, easing = DueTodayMotion.EaseElegant)
    ) { width -> if (isForward) width / 16 else -width / 16 }
    val enterFade = fadeIn(
        animationSpec = tween(durationMillis = 210, easing = DueTodayMotion.EaseElegant)
    )
    val enterScale = scaleIn(
        initialScale = 0.985f,
        animationSpec = tween(durationMillis = 220, easing = DueTodayMotion.EaseElegant)
    )

    val exitSlide = slideOutHorizontally(
        animationSpec = tween(durationMillis = 135, easing = DueTodayMotion.EaseInOutStandard)
    ) { width -> if (isForward) -width / 22 else width / 22 }
    val exitFade = fadeOut(
        animationSpec = tween(durationMillis = 125, easing = DueTodayMotion.EaseInOutStandard)
    )
    val exitScale = scaleOut(
        targetScale = 0.988f,
        animationSpec = tween(durationMillis = 135, easing = DueTodayMotion.EaseInOutStandard)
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
        animationSpec = tween(durationMillis = 220, easing = DueTodayMotion.EaseElegant)
    ) { width -> if (forward) width / 14 else -width / 14 }
    val exitSlide = slideOutHorizontally(
        animationSpec = tween(durationMillis = 135, easing = DueTodayMotion.EaseInOutStandard)
    ) { width -> if (forward) -width / 18 else width / 18 }

    (enterSlide + fadeIn(animationSpec = tween(210, easing = DueTodayMotion.EaseElegant)))
        .togetherWith(exitSlide + fadeOut(animationSpec = tween(130, easing = DueTodayMotion.EaseInOutStandard)))
        .using(SizeTransform(clip = false))
}

/**
 * Smooth pop + fade transition for numbers, labels, and badges.
 */
fun tickerContentTransform(): ContentTransform = ContentTransform(
    targetContentEnter = fadeIn(animationSpec = tween(200, easing = DueTodayMotion.EaseElegant)) + scaleIn(
        initialScale = 0.94f,
        animationSpec = tween(200, easing = DueTodayMotion.EaseElegant)
    ),
    initialContentExit = fadeOut(animationSpec = tween(125, easing = DueTodayMotion.EaseInOutStandard)) + scaleOut(
        targetScale = 0.95f,
        animationSpec = tween(125, easing = DueTodayMotion.EaseInOutStandard)
    ),
    sizeTransform = SizeTransform(clip = false)
)

/**
 * Crossfade + subtle scale icon transition when state-toggling icons change (pin/visibility).
 * Falls back immediately to standard Icon when system reduced motion is enabled.
 */
@Composable
fun CrossfadeIcon(
    imageVector: ImageVector,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    tint: Color = LocalContentColor.current
) {
    val reducedMotion = rememberReducedMotionEnabled()
    if (reducedMotion) {
        Icon(
            imageVector = imageVector,
            contentDescription = contentDescription,
            modifier = modifier,
            tint = tint
        )
        return
    }
    AnimatedContent(
        targetState = imageVector,
        transitionSpec = {
            (fadeIn(animationSpec = tween(durationMillis = 170, easing = DueTodayMotion.EaseElegant)) +
                scaleIn(initialScale = 0.84f, animationSpec = tween(durationMillis = 170, easing = DueTodayMotion.EaseElegant)))
                .togetherWith(
                    fadeOut(animationSpec = tween(durationMillis = 110, easing = DueTodayMotion.EaseInOutStandard)) +
                        scaleOut(targetScale = 0.88f, animationSpec = tween(durationMillis = 110, easing = DueTodayMotion.EaseInOutStandard))
                )
        },
        label = "crossfade_icon"
    ) { iconVec ->
        Icon(
            imageVector = iconVec,
            contentDescription = contentDescription,
            modifier = modifier,
            tint = tint
        )
    }
}

private fun readReducedMotionSetting(context: android.content.Context): Boolean = runCatching {
    Settings.Global.getFloat(
        context.contentResolver,
        Settings.Global.ANIMATOR_DURATION_SCALE,
        1f
    ) == 0f
}.getOrDefault(false)

@Composable
fun rememberReducedMotionEnabled(): Boolean {
    val context = LocalContext.current
    var reduced by remember(context) { mutableStateOf(readReducedMotionSetting(context)) }
    DisposableEffect(context) {
        val resolver = context.contentResolver
        val uri = Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE)
        val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(selfChange: Boolean) {
                reduced = readReducedMotionSetting(context)
            }
        }
        runCatching {
            if (uri != null) {
                resolver.registerContentObserver(uri, false, observer)
            }
        }
        onDispose {
            runCatching { resolver.unregisterContentObserver(observer) }
        }
    }
    return reduced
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

