package com.example.ui.theme

import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.snap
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
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/**
 * Centralized spring and easing tokens tuned for 60/120Hz fluidity
 * and aligned with the Web/iOS PWA motion language.
 */
object DueTodayMotion {
    val EaseOutSoft = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
    val EaseOutExpo = EaseOutSoft
    val EaseElegant = CubicBezierEasing(0.16f, 1f, 0.3f, 1f)
    val EaseInOutStandard = CubicBezierEasing(0.4f, 0f, 0.2f, 1f)

    /**
     * Physical spring matching Web `--ease-spring` (subtle ~1.7% overshoot, snappy settle).
     * Use for cards, list item placement, and surface lifts — never for opacity or text.
     */
    fun <T> softSpring(
        dampingRatio: Float = 0.84f,
        stiffness: Float = 380f,
        visibilityThreshold: T? = null
    ) = spring<T>(
        dampingRatio = dampingRatio,
        stiffness = stiffness,
        visibilityThreshold = visibilityThreshold
    )

    /**
     * Critically damped spring (zero bounce overshoot) for text, opacity, and reading surfaces.
     */
    fun <T> noBounceSpring(
        stiffness: Float = 420f,
        visibilityThreshold: T? = null
    ) = spring<T>(
        dampingRatio = Spring.DampingRatioNoBouncy,
        stiffness = stiffness,
        visibilityThreshold = visibilityThreshold
    )

    /**
     * Menu, popover, and dialog entrance spring.
     */
    fun <T> menuSpring(
        visibilityThreshold: T? = null
    ) = spring<T>(
        dampingRatio = 0.86f,
        stiffness = 420f,
        visibilityThreshold = visibilityThreshold
    )

    /**
     * Smooth spring for progress ring stroke draws (Focus dial & Today/Widget rings).
     */
    fun <T> ringSpring(
        visibilityThreshold: T? = null
    ) = spring<T>(
        dampingRatio = 0.82f,
        stiffness = 260f,
        visibilityThreshold = visibilityThreshold
    )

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

    fun <T> fastFadeTween(durationMillis: Int = 200) = tween<T>(
        durationMillis = durationMillis,
        easing = EaseOutSoft
    )

    fun <T> exitTween(durationMillis: Int = 145) = tween<T>(
        durationMillis = durationMillis,
        easing = EaseInOutStandard
    )

    fun <T> entranceTween(durationMillis: Int = 240, delayMillis: Int = 0) = tween<T>(
        durationMillis = durationMillis,
        delayMillis = delayMillis,
        easing = EaseOutSoft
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
    offsetYDp: Float = 24f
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
    val shouldAnimate = !reducedMotion && initialElapsedMs < 520L
    val alphaAnim = remember(entranceKey, reducedMotion) { Animatable(if (shouldAnimate) 0f else 1f) }
    val slideAnim = remember(entranceKey, reducedMotion) { Animatable(if (shouldAnimate) 0f else 1f) }
    val scaleAnim = remember(entranceKey, reducedMotion) { Animatable(if (shouldAnimate) 0.955f else 1f) }

    LaunchedEffect(entranceKey, reducedMotion) {
        if (shouldAnimate) {
            val delayMs = ((index.coerceIn(0, 7)) * 32L - initialElapsedMs).coerceAtLeast(0L)
            if (delayMs > 0L) {
                delay(delayMs)
            }
            launch {
                alphaAnim.animateTo(
                    targetValue = 1f,
                    animationSpec = tween(
                        durationMillis = 200,
                        easing = DueTodayMotion.EaseOutSoft
                    )
                )
            }
            launch {
                slideAnim.animateTo(
                    targetValue = 1f,
                    animationSpec = DueTodayMotion.softSpring()
                )
            }
            launch {
                scaleAnim.animateTo(
                    targetValue = 1f,
                    animationSpec = DueTodayMotion.softSpring(stiffness = 360f)
                )
            }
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
                    easing = DueTodayMotion.EaseOutSoft
                )
            )
        }
        launch {
            slideAnim.animateTo(
                targetValue = 1f,
                animationSpec = DueTodayMotion.softSpring()
            )
        }
        launch {
            scaleAnim.animateTo(
                targetValue = 1f,
                animationSpec = DueTodayMotion.softSpring(stiffness = 360f)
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
 * Responsive directional tab-switching transition (fast entrance, faster exit)
 * honoring genuine system reduced-motion settings only.
 */
fun webTabTransition(isForward: Boolean, density: Density, reducedMotion: Boolean = false): ContentTransform {
    if (reducedMotion) {
        return ContentTransform(
            targetContentEnter = fadeIn(animationSpec = tween(durationMillis = 100)),
            initialContentExit = fadeOut(animationSpec = tween(durationMillis = 80)),
            sizeTransform = SizeTransform(clip = false)
        )
    }
    val minShiftPx = with(density) { 36.dp.toPx().roundToInt() }
    val minExitShiftPx = with(density) { 22.dp.toPx().roundToInt() }
    val enterSlide = slideInHorizontally(
        animationSpec = spring(
            dampingRatio = 0.88f,
            stiffness = 380f,
            visibilityThreshold = IntOffset(1, 1)
        )
    ) { width ->
        val dist = maxOf(minShiftPx, width / 12)
        if (isForward) dist else -dist
    }
    val enterFade = fadeIn(
        animationSpec = tween(durationMillis = 190, easing = DueTodayMotion.EaseElegant)
    )
    val enterScale = scaleIn(
        initialScale = 0.978f,
        animationSpec = spring(dampingRatio = 0.88f, stiffness = 380f)
    )
    val exitSlide = slideOutHorizontally(
        animationSpec = spring(
            dampingRatio = 0.94f,
            stiffness = 500f,
            visibilityThreshold = IntOffset(1, 1)
        )
    ) { width ->
        val dist = maxOf(minExitShiftPx, width / 16)
        if (isForward) -dist else dist
    }
    val exitFade = fadeOut(
        animationSpec = tween(durationMillis = 125, easing = DueTodayMotion.EaseInOutStandard)
    )
    val exitScale = scaleOut(
        targetScale = 0.986f,
        animationSpec = spring(dampingRatio = 0.94f, stiffness = 500f)
    )

    return ContentTransform(
        targetContentEnter = enterSlide + enterFade + enterScale,
        initialContentExit = exitSlide + exitFade + exitScale,
        sizeTransform = SizeTransform(clip = false)
    )
}

/**
 * Spring FAB pop-in, honoring genuine system reduced-motion.
 */
fun webFabPopTransition(density: Density, reducedMotion: Boolean = false): ContentTransform {
    if (reducedMotion) {
        return ContentTransform(
            targetContentEnter = fadeIn(animationSpec = tween(durationMillis = 120)),
            initialContentExit = fadeOut(animationSpec = tween(durationMillis = 90)),
            sizeTransform = SizeTransform(clip = false)
        )
    }
    val risePx = with(density) { 16.dp.toPx().roundToInt() }
    val enter = fadeIn(animationSpec = tween(durationMillis = 190, easing = DueTodayMotion.EaseElegant)) +
        scaleIn(initialScale = 0.84f, animationSpec = spring(dampingRatio = 0.72f, stiffness = 420f)) +
        slideInVertically(animationSpec = spring(dampingRatio = 0.76f, stiffness = 400f)) { risePx }
    val exit = fadeOut(animationSpec = tween(durationMillis = 115, easing = DueTodayMotion.EaseInOutStandard)) +
        scaleOut(targetScale = 0.88f, animationSpec = tween(durationMillis = 115, easing = DueTodayMotion.EaseInOutStandard))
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
    reducedMotion: Boolean = false,
    isForward: (initial: S, target: S) -> Boolean
): AnimatedContentTransitionScope<S>.() -> ContentTransform = {
    if (reducedMotion) {
        fadeIn(animationSpec = tween(100))
            .togetherWith(fadeOut(animationSpec = tween(80)))
            .using(SizeTransform(clip = false))
    } else {
        val forward = isForward(initialState, targetState)
        val enterSlide = slideInHorizontally(
            animationSpec = spring(
                dampingRatio = 0.88f,
                stiffness = 380f,
                visibilityThreshold = IntOffset(1, 1)
            )
        ) { width -> if (forward) width / 12 else -width / 12 }
        val exitSlide = slideOutHorizontally(
            animationSpec = spring(
                dampingRatio = 0.94f,
                stiffness = 500f,
                visibilityThreshold = IntOffset(1, 1)
            )
        ) { width -> if (forward) -width / 16 else width / 16 }

        (enterSlide + fadeIn(animationSpec = tween(190, easing = DueTodayMotion.EaseElegant)))
            .togetherWith(exitSlide + fadeOut(animationSpec = tween(125, easing = DueTodayMotion.EaseInOutStandard)))
            .using(SizeTransform(clip = false))
    }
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
    val morphRotation = remember { Animatable(0f) }
    var initialized by remember { mutableStateOf(false) }
    LaunchedEffect(imageVector) {
        if (!initialized) {
            initialized = true
        } else {
            morphRotation.snapTo(-24f)
            morphRotation.animateTo(
                targetValue = 0f,
                animationSpec = tween(durationMillis = 290, easing = DueTodayMotion.EaseElegant)
            )
        }
    }
    AnimatedContent(
        targetState = imageVector,
        transitionSpec = {
            (fadeIn(animationSpec = tween(durationMillis = 280, easing = DueTodayMotion.EaseElegant)) +
                scaleIn(initialScale = 0.72f, animationSpec = tween(durationMillis = 290, easing = DueTodayMotion.EaseElegant)))
                .togetherWith(
                    fadeOut(animationSpec = tween(durationMillis = 180, easing = DueTodayMotion.EaseInOutStandard)) +
                        scaleOut(targetScale = 0.76f, animationSpec = tween(durationMillis = 180, easing = DueTodayMotion.EaseInOutStandard))
                )
        },
        label = "crossfade_icon"
    ) { iconVec ->
        Icon(
            imageVector = iconVec,
            contentDescription = contentDescription,
            modifier = modifier.graphicsLayer {
                rotationZ = morphRotation.value
            },
            tint = tint
        )
    }
}

/**
 * ~300ms rotational cross-morph between Play and Pause icons.
 * Interruptible via animateFloatAsState; instant swap under system reduced motion.
 */
@Composable
fun MorphingPlayPauseIcon(
    isRunning: Boolean,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    tint: Color = LocalContentColor.current
) {
    val reducedMotion = rememberReducedMotionEnabled()
    if (reducedMotion) {
        Icon(
            imageVector = if (isRunning) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
            contentDescription = contentDescription,
            modifier = modifier,
            tint = tint
        )
        return
    }
    val progress by animateFloatAsState(
        targetValue = if (isRunning) 1f else 0f,
        animationSpec = tween(durationMillis = 300, easing = DueTodayMotion.EaseElegant),
        label = "morph_play_pause"
    )
    Box(
        modifier = modifier,
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = Icons.Outlined.PlayArrow,
            contentDescription = if (!isRunning) contentDescription else null,
            tint = tint,
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    alpha = (1f - progress).coerceIn(0f, 1f)
                    rotationZ = progress * 90f
                    val s = 1f - 0.35f * progress
                    scaleX = s
                    scaleY = s
                }
        )
        Icon(
            imageVector = Icons.Outlined.Pause,
            contentDescription = if (isRunning) contentDescription else null,
            tint = tint,
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    alpha = progress.coerceIn(0f, 1f)
                    rotationZ = (progress - 1f) * 90f
                    val s = 0.65f + 0.35f * progress
                    scaleX = s
                    scaleY = s
                }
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
    val tabularStyle = remember(style) { style.copy(fontFeatureSettings = "tnum") }
    val reducedMotion = rememberReducedMotionEnabled()
    if (reducedMotion || text.none { it.isDigit() }) {
        Text(
            text = text,
            style = tabularStyle,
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
                        (slideInVertically(
                            spring(
                                dampingRatio = 0.86f,
                                stiffness = 420f,
                                visibilityThreshold = IntOffset(1, 1)
                            )
                        ) { h ->
                            if (goingUp) h else -h
                        } + fadeIn(tween(180, easing = DueTodayMotion.EaseElegant)))
                            .togetherWith(
                                slideOutVertically(
                                    spring(
                                        dampingRatio = 0.92f,
                                        stiffness = 520f,
                                        visibilityThreshold = IntOffset(1, 1)
                                    )
                                ) { h ->
                                    if (goingUp) -h else h
                                } + fadeOut(tween(120, easing = DueTodayMotion.EaseInOutStandard))
                            )
                            .using(SizeTransform(clip = true))
                    },
                    label = "odometer_digit_$index"
                ) { digitChar ->
                    Text(
                        text = digitChar.toString(),
                        style = tabularStyle,
                        color = color,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            } else {
                Text(
                    text = ch.toString(),
                    style = tabularStyle,
                    color = color,
                    maxLines = 1,
                    softWrap = false
                )
            }
        }
    }
}

/**
 * Smoothly counts numeric values (counts, percentages, minutes, grades) up or down with
 * tabular numerals (`tnum`) so layout width never jitters. Interruptible mid-flight and
 * guaranteed to land on the exact final formatted value; instant under reduced motion.
 */
@Composable
fun AnimatedCounterText(
    targetValue: Float,
    format: (Float) -> String,
    modifier: Modifier = Modifier,
    style: TextStyle = LocalTextStyle.current,
    color: Color = Color.Unspecified
) {
    val tabularStyle = remember(style) { style.copy(fontFeatureSettings = "tnum") }
    val reducedMotion = rememberReducedMotionEnabled()
    val animated = remember { Animatable(targetValue) }
    val exactFinal = remember(targetValue) { format(targetValue) }

    LaunchedEffect(targetValue, reducedMotion) {
        if (reducedMotion || !targetValue.isFinite()) {
            animated.snapTo(targetValue)
        } else {
            animated.animateTo(
                targetValue = targetValue,
                animationSpec = spring(
                    dampingRatio = 0.92f,
                    stiffness = 220f,
                    visibilityThreshold = 0.05f
                )
            )
            animated.snapTo(targetValue)
        }
    }

    val displayText = if (reducedMotion || abs(animated.value - targetValue) < 0.05f) {
        exactFinal
    } else {
        format(animated.value)
    }

    Text(
        text = displayText,
        style = tabularStyle,
        color = color,
        maxLines = 1,
        softWrap = false,
        modifier = modifier.semantics {
            contentDescription = exactFinal
        }
    )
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
 * Tracks exact window bounds of tapped cards so full-screen detail views expand
 * directly out of the tapped card's slot and shrink cleanly back into that same
 * slot on Back/close without losing list scroll position.
 */
class CardOriginRegistry {
    private val liveBounds = LinkedHashMap<String, Rect>()
    private var capturedKey: String? = null
    private var capturedRect: Rect? = null

    fun updateBounds(key: String, rect: Rect) {
        if (rect.width <= 0f || rect.height <= 0f) return
        liveBounds[key] = rect
        if (liveBounds.size > 160) {
            val oldest = liveBounds.keys.firstOrNull()
            if (oldest != null && oldest != key) liveBounds.remove(oldest)
        }
    }

    fun capture(key: String, fallbackRect: Rect? = null) {
        capturedKey = key
        capturedRect = liveBounds[key] ?: fallbackRect
    }

    fun getOrigin(key: String?): Rect? {
        if (key.isNullOrBlank()) return capturedRect
        return liveBounds[key] ?: if (capturedKey == key) capturedRect else null
    }
}

val LocalCardOriginRegistry = compositionLocalOf<CardOriginRegistry?> { null }

/**
 * Registers a card's live window bounds in [LocalCardOriginRegistry] for continuous
 * card-to-detail expansion and reverse-collapse motion.
 */
fun Modifier.registerCardOrigin(cardKey: String): Modifier = composed {
    val registry = LocalCardOriginRegistry.current
    if (registry == null) return@composed this
    this.onGloballyPositioned { coords ->
        if (coords.isAttached) {
            registry.updateBounds(cardKey, coords.boundsInWindow())
        }
    }
}

/**
 * Continuous card-to-detail container: expands the detail surface from [originRect]
 * (250ms ease-out) and shrinks it back into [originRect] on Back/close (160ms —
 * strictly faster exit than entrance). Handles rapid open/close seamlessly via
 * [Animatable] cancellation and respects genuine system reduced-motion settings.
 */
@Composable
fun CardToDetailOverlay(
    visible: Boolean,
    originRect: Rect?,
    onExitFinished: () -> Unit = {},
    content: @Composable () -> Unit
) {
    val reducedMotion = rememberReducedMotionEnabled()
    var isMounted by remember { mutableStateOf(visible) }
    val progress = remember { Animatable(if (visible) 1f else 0f) }
    var containerSize by remember { mutableStateOf(IntSize.Zero) }
    var activeOrigin by remember { mutableStateOf(originRect) }

    if (originRect != null) {
        activeOrigin = originRect
    }
    if (visible && !isMounted) {
        isMounted = true
    }

    LaunchedEffect(visible, reducedMotion) {
        if (visible) {
            isMounted = true
            if (reducedMotion) {
                progress.snapTo(1f)
            } else {
                progress.animateTo(
                    targetValue = 1f,
                    animationSpec = spring(
                        dampingRatio = 0.88f,
                        stiffness = 420f,
                        visibilityThreshold = 0.002f
                    )
                )
            }
        } else if (isMounted) {
            if (reducedMotion) {
                progress.snapTo(0f)
            } else {
                progress.animateTo(
                    targetValue = 0f,
                    animationSpec = spring(
                        dampingRatio = 0.92f,
                        stiffness = 560f,
                        visibilityThreshold = 0.002f
                    )
                )
            }
            isMounted = false
            onExitFinished()
        }
    }

    if (!isMounted) return

    Box(
        modifier = Modifier
            .fillMaxSize()
            .onGloballyPositioned { containerSize = it.size }
    ) {
        val t = progress.value.coerceIn(0f, 1f)
        if (!reducedMotion && t > 0.001f && t < 0.999f) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = 0.24f * t))
            )
        }
        val origin = activeOrigin
        val containerW = containerSize.width.toFloat()
        val containerH = containerSize.height.toFloat()
        Box(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    if (reducedMotion || t >= 0.999f) {
                        alpha = 1f
                        scaleX = 1f
                        scaleY = 1f
                        translationX = 0f
                        translationY = 0f
                        clip = false
                    } else if (origin != null && containerW > 1f && containerH > 1f) {
                        val startSx = (origin.width / containerW).coerceIn(0.24f, 1f)
                        val startSy = (origin.height / containerH).coerceIn(0.14f, 1f)
                        val startDx = (origin.left + origin.width / 2f) - (containerW / 2f)
                        val startDy = (origin.top + origin.height / 2f) - (containerH / 2f)
                        scaleX = startSx + (1f - startSx) * t
                        scaleY = startSy + (1f - startSy) * t
                        translationX = startDx * (1f - t)
                        translationY = startDy * (1f - t)
                        alpha = (0.18f + 0.82f * (t / 0.45f).coerceIn(0f, 1f)).coerceIn(0f, 1f)
                        val cornerDp = ((1f - t) * 22f).dp
                        shape = RoundedCornerShape(cornerDp)
                        clip = true
                    } else {
                        val s = 0.94f + 0.06f * t
                        scaleX = s
                        scaleY = s
                        translationY = (1f - t) * 32f
                        alpha = t
                    }
                }
        ) {
            content()
        }
    }
}

/**
 * Crisp ease-out entrance for modal dialogs and sheets so they emerge smoothly
 * from their anchored surface rather than hard-cutting in. Respects reduced motion.
 */
fun Modifier.dialogSurfaceEntrance(): Modifier = composed {
    val reducedMotion = rememberReducedMotionEnabled()
    if (reducedMotion) return@composed this
    val density = LocalDensity.current
    val shiftPx = remember(density) { with(density) { 14.dp.toPx() } }
    val progress = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        progress.animateTo(
            targetValue = 1f,
            animationSpec = DueTodayMotion.menuSpring(visibilityThreshold = 0.002f)
        )
    }
    this.graphicsLayer {
        val raw = progress.value
        val t = raw.coerceIn(0f, 1f)
        val s = (0.93f + 0.07f * raw).coerceIn(0.93f, 1.015f)
        scaleX = s
        scaleY = s
        translationY = (1f - raw) * shiftPx
        alpha = t
    }
}

/**
 * Pure Part 3 motion math: area-preserving toggle thumb squash during travel.
 * Peaks gently mid-travel (progress = 0.5) and settles cleanly to (1, 1) at endpoints or under reduced motion.
 */
data class ToggleSquashFactors(
    val scaleX: Float,
    val scaleY: Float
)

fun computeToggleSquashFactors(
    progress: Float,
    reducedMotion: Boolean = false
): ToggleSquashFactors {
    if (reducedMotion || !progress.isFinite()) {
        return ToggleSquashFactors(1f, 1f)
    }
    val p = progress.coerceIn(0f, 1f)
    val bell = sin(p * PI).toFloat().coerceIn(0f, 1f)
    if (bell < 0.001f) return ToggleSquashFactors(1f, 1f)
    val sx = 1f + 0.16f * bell
    val sy = 1f / sqrt(sx)
    return ToggleSquashFactors(scaleX = sx, scaleY = sy)
}

/**
 * Pure Part 3 motion math: front-edge-leading tab/segment pill glide geometry.
 * Biases stretch asymmetrically toward the travel direction (72% leading edge, 28% trailing edge)
 * while clamping cleanly inside [minTrackPx, maxTrackPx].
 */
data class LeadingEdgeBounds(
    val startPx: Float,
    val lengthPx: Float,
    val crossScale: Float
)

fun computeLeadingEdgeStretchBounds(
    baseStartPx: Float,
    baseLengthPx: Float,
    minTrackPx: Float,
    maxTrackPx: Float,
    velocityPxPerSec: Float,
    maxStretchFraction: Float = 0.24f,
    reducedMotion: Boolean = false
): LeadingEdgeBounds {
    val safeTrackSpan = (maxTrackPx - minTrackPx).coerceAtLeast(1f)
    val safeBaseLen = baseLengthPx.coerceIn(1f, safeTrackSpan)
    val clampedBaseStart = baseStartPx.coerceIn(minTrackPx, (maxTrackPx - safeBaseLen).coerceAtLeast(minTrackPx))
    if (reducedMotion || !velocityPxPerSec.isFinite() || abs(velocityPxPerSec) < 1f) {
        return LeadingEdgeBounds(
            startPx = clampedBaseStart,
            lengthPx = safeBaseLen,
            crossScale = 1f
        )
    }
    val stretchGain = (abs(velocityPxPerSec) * 0.00028f).coerceIn(0f, maxStretchFraction.coerceIn(0f, 0.35f))
    val scaleAlong = 1f + stretchGain
    val crossScale = 1f / sqrt(scaleAlong)
    val stretchedLen = (safeBaseLen * scaleAlong).coerceAtMost(safeTrackSpan)
    val extraLen = (stretchedLen - safeBaseLen).coerceAtLeast(0f)
    // Front edge leads: 72% of stretch extends ahead of motion, 28% trails behind.
    val rawStart = if (velocityPxPerSec > 0f) {
        clampedBaseStart - extraLen * 0.28f
    } else {
        clampedBaseStart - extraLen * 0.72f
    }
    val clampedStart = rawStart.coerceIn(minTrackPx, (maxTrackPx - stretchedLen).coerceAtLeast(minTrackPx))
    return LeadingEdgeBounds(
        startPx = clampedStart,
        lengthPx = stretchedLen,
        crossScale = crossScale
    )
}

/**
 * Pure Part 3 fail-safe skeleton handoff state resolver.
 * Never traps the UI on a skeleton when data fails to load or returns empty.
 */
enum class SkeletonHandoffMode {
    SKELETON,
    CONTENT,
    EMPTY,
    ERROR
}

fun resolveSkeletonHandoffMode(
    isLoading: Boolean,
    hasData: Boolean,
    hasError: Boolean
): SkeletonHandoffMode = when {
    hasData -> SkeletonHandoffMode.CONTENT
    hasError -> SkeletonHandoffMode.ERROR
    isLoading -> SkeletonHandoffMode.SKELETON
    else -> SkeletonHandoffMode.EMPTY
}

/**
 * In-place skeleton-to-content handoff container.
 * Cross-morphs loading placeholders cleanly into live content, empty state, or error state
 * without layout jump, and respects reduced motion.
 */
@Composable
fun SkeletonHandoffHost(
    mode: SkeletonHandoffMode,
    modifier: Modifier = Modifier,
    skeletonContent: @Composable () -> Unit,
    emptyContent: @Composable () -> Unit,
    errorContent: @Composable () -> Unit = emptyContent,
    content: @Composable () -> Unit
) {
    val reducedMotion = rememberReducedMotionEnabled()
    AnimatedContent(
        targetState = mode,
        transitionSpec = {
            if (reducedMotion) {
                ContentTransform(
                    targetContentEnter = fadeIn(tween(1)),
                    initialContentExit = fadeOut(tween(1)),
                    sizeTransform = SizeTransform(clip = false)
                )
            } else {
                ContentTransform(
                    targetContentEnter = fadeIn(tween(220, easing = DueTodayMotion.EaseElegant)) +
                        scaleIn(initialScale = 0.985f, animationSpec = tween(220, easing = DueTodayMotion.EaseElegant)),
                    initialContentExit = fadeOut(tween(130, easing = DueTodayMotion.EaseInOutStandard)),
                    sizeTransform = SizeTransform(clip = false)
                )
            }
        },
        label = "skeleton_handoff_host",
        modifier = modifier.animateContentSize(
            animationSpec = if (reducedMotion) snap() else tween(220, easing = DueTodayMotion.EaseElegant)
        )
    ) { state ->
        when (state) {
            SkeletonHandoffMode.SKELETON -> skeletonContent()
            SkeletonHandoffMode.CONTENT -> content()
            SkeletonHandoffMode.EMPTY -> emptyContent()
            SkeletonHandoffMode.ERROR -> errorContent()
        }
    }
}

/**
 * Subtle shimmer-capable skeleton placeholder cards matching DueToday's card geometry.
 * Automatically renders calm static bars when system reduced motion is enabled.
 */
@Composable
fun DueTodaySkeletonList(
    count: Int = 3,
    compact: Boolean = false,
    contentDescriptionLabel: String = "Loading content",
    modifier: Modifier = Modifier
) {
    val reducedMotion = rememberReducedMotionEnabled()
    val baseColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)
    val highlightColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.16f)

    val shimmerBrush = if (reducedMotion) {
        Brush.linearGradient(listOf(baseColor, baseColor))
    } else {
        val transition = rememberInfiniteTransition(label = "dt_skeleton_shimmer")
        val shift by transition.animateFloat(
            initialValue = -220f,
            targetValue = 720f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 1250, easing = LinearEasing),
                repeatMode = RepeatMode.Restart
            ),
            label = "dt_skeleton_shift"
        )
        Brush.linearGradient(
            colors = listOf(baseColor, highlightColor, baseColor),
            start = Offset(shift, 0f),
            end = Offset(shift + 240f, 80f)
        )
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) {
                contentDescription = contentDescriptionLabel
            },
        verticalArrangement = Arrangement.spacedBy(if (compact) 10.dp else 12.dp)
    ) {
        repeat(count.coerceIn(1, 6)) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(if (compact) 16.dp else 20.dp),
                        style = GlassSurfaceStyle.SUBTLE_CARD,
                        cornerRadiusDp = if (compact) 16.dp else 20.dp,
                        elevation = 0.dp
                    )
                    .padding(horizontal = 16.dp, vertical = if (compact) 12.dp else 15.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(if (compact) 28.dp else 24.dp)
                            .clip(CircleShape)
                            .background(shimmerBrush)
                    )
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(0.72f)
                                .height(13.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .background(shimmerBrush)
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(0.46f)
                                .height(10.dp)
                                .clip(RoundedCornerShape(5.dp))
                                .background(shimmerBrush)
                        )
                    }
                    Box(
                        modifier = Modifier
                            .width(54.dp)
                            .height(22.dp)
                            .clip(CircleShape)
                            .background(shimmerBrush)
                    )
                }
            }
        }
    }
}

/**
 * Expandable search field that smoothly expands from a compact pill into a full-width search bar
 * while keeping the TextField mounted so keyboard focus is preserved continuously across expand,
 * typing, clearing, and clean collapse on blur when empty.
 */
@Composable
fun ExpandableSearchField(
    query: String,
    onQueryChange: (String) -> Unit,
    placeholderText: String,
    clearContentDescription: String,
    inputTestTag: String = "schedule_search_input",
    clearTestTag: String = "schedule_clear_search",
    modifier: Modifier = Modifier
) {
    val reducedMotion = rememberReducedMotionEnabled()
    val focusRequester = remember { FocusRequester() }
    var isFocused by remember { mutableStateOf(false) }
    val isExpanded = isFocused || query.isNotEmpty()
    val widthFraction by animateFloatAsState(
        targetValue = if (isExpanded) 1f else 0.56f,
        animationSpec = if (reducedMotion) {
            snap()
        } else {
            spring(dampingRatio = 0.84f, stiffness = 420f)
        },
        label = "expandable_search_width"
    )

    Box(
        modifier = modifier.fillMaxWidth(),
        contentAlignment = Alignment.CenterStart
    ) {
        OutlinedTextField(
            value = query,
            onValueChange = onQueryChange,
            placeholder = {
                Text(
                    text = if (isExpanded) placeholderText else "Search…",
                    maxLines = 1
                )
            },
            leadingIcon = {
                Icon(imageVector = Icons.Outlined.Search, contentDescription = null)
            },
            trailingIcon = {
                AnimatedVisibility(
                    visible = query.isNotEmpty(),
                    enter = if (reducedMotion) fadeIn(tween(1)) else fadeIn(DueTodayMotion.fastFadeTween(140)) + scaleIn(
                        initialScale = 0.8f,
                        animationSpec = DueTodayMotion.expressiveSpring()
                    ),
                    exit = if (reducedMotion) fadeOut(tween(1)) else fadeOut(DueTodayMotion.fastFadeTween(120)) + scaleOut(targetScale = 0.8f)
                ) {
                    IconButton(
                        onClick = {
                            onQueryChange("")
                            runCatching { focusRequester.requestFocus() }
                        },
                        modifier = Modifier.testTag(clearTestTag)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Close,
                            contentDescription = clearContentDescription
                        )
                    }
                }
            },
            singleLine = true,
            shape = RoundedCornerShape(if (isExpanded) 16.dp else 999.dp),
            modifier = Modifier
                .fillMaxWidth(widthFraction)
                .widthIn(min = 180.dp)
                .focusRequester(focusRequester)
                .onFocusChanged { focusState ->
                    isFocused = focusState.isFocused
                }
                .testTag(inputTestTag)
        )
    }
}

/**
 * Origin-aware dialog entrance that grows smoothly out of a registered trigger bounds key
 * (falling back cleanly to [dialogSurfaceEntrance] when no trigger is registered).
 */
fun Modifier.originAwareDialogEntrance(originKey: String? = null): Modifier = composed {
    val reducedMotion = rememberReducedMotionEnabled()
    if (reducedMotion) return@composed this
    val registry = LocalCardOriginRegistry.current
    val originRect = remember(originKey, registry) {
        if (originKey.isNullOrBlank()) null else registry?.getOrigin(originKey)
    }
    val density = LocalDensity.current
    val defaultShiftPx = remember(density) { with(density) { 14.dp.toPx() } }
    val maxOriginOffsetPx = remember(density) { with(density) { 72.dp.toPx() } }
    var dialogRect by remember { mutableStateOf<Rect?>(null) }
    val progress = remember { Animatable(0f) }

    LaunchedEffect(originKey) {
        progress.animateTo(
            targetValue = 1f,
            animationSpec = DueTodayMotion.menuSpring(visibilityThreshold = 0.002f)
        )
    }

    this
        .onGloballyPositioned { coords ->
            if (coords.isAttached && dialogRect == null) {
                dialogRect = coords.boundsInWindow()
            }
        }
        .graphicsLayer {
            val raw = progress.value
            val t = raw.coerceIn(0f, 1f)
            val s = (0.91f + 0.09f * raw).coerceIn(0.91f, 1.015f)
            val dRect = dialogRect
            if (originRect != null && dRect != null) {
                val dx = (originRect.center.x - dRect.center.x).coerceIn(-maxOriginOffsetPx, maxOriginOffsetPx)
                val dy = (originRect.center.y - dRect.center.y).coerceIn(-maxOriginOffsetPx, maxOriginOffsetPx)
                translationX = dx * (1f - raw)
                translationY = dy * (1f - raw)
            } else {
                translationY = (1f - raw) * defaultShiftPx
            }
            scaleX = s
            scaleY = s
            alpha = t
        }
}

/**
 * Pure gating rule for completion confetti bursts: fires ONLY when
 * (a) completing an assignment brings today's pending due-today count from >0 to 0, OR
 * (b) a Canvas submission refresh confirms an assignment due today transitioned to submitted.
 * Never fires on partial taps, deletes, undo/mark-due, or empty lists.
 */
fun shouldTriggerCompletionConfetti(
    prevPendingDueToday: Int,
    nextPendingDueToday: Int,
    nextTotalDueToday: Int,
    newlySubmittedDueToday: Boolean = false,
    isDeleteAction: Boolean = false,
    isUndoOrMarkDue: Boolean = false
): Boolean {
    if (isDeleteAction || isUndoOrMarkDue) return false
    if (newlySubmittedDueToday) return true
    return prevPendingDueToday > 0 && nextPendingDueToday == 0 && nextTotalDueToday > 0
}

private data class ConfettiParticleSpec(
    val vxNorm: Float,
    val vyNorm: Float,
    val widthDp: Float,
    val heightDp: Float,
    val startRotDeg: Float,
    val rotSpeedDeg: Float,
    val colorIndex: Int,
    val isCircle: Boolean
)

/**
 * Short, tasteful, non-blocking Canvas confetti burst (< 1s, auto-cleaned).
 * Renders nothing under reduced motion so reduced-motion users see only the crisp checkmark.
 */
@Composable
fun CompletionConfettiOverlay(
    burstKey: Long,
    modifier: Modifier = Modifier
) {
    val reducedMotion = rememberReducedMotionEnabled()
    if (reducedMotion || burstKey <= 0L) return

    var activeKey by remember { mutableStateOf(0L) }
    val progress = remember { Animatable(0f) }

    val primary = MaterialTheme.colorScheme.primary
    val tertiary = MaterialTheme.colorScheme.tertiary
    val secondary = MaterialTheme.colorScheme.secondary
    val palette = remember(primary, tertiary, secondary) {
        listOf(
            primary,
            tertiary,
            secondary,
            Color(0xFFE8A838),
            Color(0xFFE06C75)
        )
    }

    val particles = remember(burstKey) {
        val rng = Random(burstKey)
        List(28) { idx ->
            val spread = -PI * 0.88 + (PI * 0.76) * (idx.toDouble() / 27.0) + (rng.nextDouble() - 0.5) * 0.24
            val speed = 0.22 + rng.nextDouble() * 0.28
            ConfettiParticleSpec(
                vxNorm = (cos(spread) * speed).toFloat(),
                vyNorm = (sin(spread) * speed - 0.06).toFloat(),
                widthDp = 5.5f + rng.nextFloat() * 3.5f,
                heightDp = 3.2f + rng.nextFloat() * 2.5f,
                startRotDeg = rng.nextFloat() * 360f,
                rotSpeedDeg = (rng.nextFloat() - 0.5f) * 520f,
                colorIndex = idx % 5,
                isCircle = idx % 5 == 0
            )
        }
    }

    LaunchedEffect(burstKey) {
        if (burstKey <= 0L) return@LaunchedEffect
        activeKey = burstKey
        progress.snapTo(0f)
        progress.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 820, easing = LinearEasing)
        )
        if (activeKey == burstKey) {
            activeKey = 0L
        }
    }

    if (activeKey == 0L) return

    Canvas(
        modifier = modifier
            .fillMaxSize()
            .testTag("completion_confetti_overlay")
    ) {
        val t = progress.value.coerceIn(0f, 1f)
        val alpha = if (t < 0.65f) 1f else ((1f - t) / 0.35f).coerceIn(0f, 1f)
        if (alpha <= 0.01f) return@Canvas

        val originX = size.width * 0.5f
        val originY = (size.height * 0.30f).coerceAtMost(280.dp.toPx())
        val scale = size.minDimension
        val gravity = 0.62f * scale

        for (p in particles) {
            val x = originX + p.vxNorm * scale * t * 1.35f
            val y = originY + p.vyNorm * scale * t * 1.35f + 0.5f * gravity * t * t
            val w = p.widthDp.dp.toPx()
            val h = p.heightDp.dp.toPx()
            val rot = p.startRotDeg + p.rotSpeedDeg * t
            val color = palette[p.colorIndex % palette.size].copy(alpha = alpha)

            rotate(degrees = rot, pivot = Offset(x, y)) {
                if (p.isCircle) {
                    drawCircle(color = color, radius = h * 0.65f, center = Offset(x, y))
                } else {
                    drawRect(
                        color = color,
                        topLeft = Offset(x - w * 0.5f, y - h * 0.5f),
                        size = Size(w, h)
                    )
                }
            }
        }
    }
}

/**
 * Slow travelling light around the outer border of the Focus timer card and primary CTA only.
 * Drawn strictly as an outer border stroke so interior background and text contrast never change.
 * Automatically pauses when reduced motion is enabled, when the app is backgrounded, or when
 * the host card is scrolled off-screen.
 */
fun Modifier.borderBeam(
    cornerRadiusDp: Dp,
    accentColor: Color,
    strokeWidth: Dp = 1.75.dp,
    durationMillis: Int = 5200
): Modifier = composed {
    val reducedMotion = rememberReducedMotionEnabled()
    if (reducedMotion) return@composed this

    val lifecycleOwner = LocalLifecycleOwner.current
    var isResumed by remember(lifecycleOwner) {
        mutableStateOf(lifecycleOwner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED))
    }
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, _ ->
            isResumed = lifecycleOwner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val context = LocalContext.current
    val screenHeightPx = remember(context) {
        context.resources.displayMetrics.heightPixels.toFloat().coerceAtLeast(1f)
    }
    val screenWidthPx = remember(context) {
        context.resources.displayMetrics.widthPixels.toFloat().coerceAtLeast(1f)
    }
    var isOnScreen by remember { mutableStateOf(true) }

    val shouldAnimate = isResumed && isOnScreen
    val angle = if (shouldAnimate) {
        val transition = rememberInfiniteTransition(label = "border_beam_spin")
        val animatedAngle by transition.animateFloat(
            initialValue = 0f,
            targetValue = 360f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = durationMillis, easing = LinearEasing),
                repeatMode = RepeatMode.Restart
            ),
            label = "border_beam_angle"
        )
        animatedAngle
    } else {
        0f
    }

    this
        .onGloballyPositioned { coords ->
            if (!coords.isAttached) {
                isOnScreen = false
            } else {
                val rect = coords.boundsInWindow()
                val visible = rect.width > 0f &&
                    rect.height > 0f &&
                    rect.bottom > 0f &&
                    rect.top < screenHeightPx &&
                    rect.right > 0f &&
                    rect.left < screenWidthPx
                if (visible != isOnScreen) {
                    isOnScreen = visible
                }
            }
        }
        .drawWithContent {
            drawContent()
            if (!shouldAnimate || size.width <= 0f || size.height <= 0f) return@drawWithContent
            val strokePx = strokeWidth.toPx()
            val inset = strokePx * 0.5f
            val cornerPx = (cornerRadiusDp.toPx() - inset).coerceAtLeast(0f)
            val sweepBrush = Brush.sweepGradient(
                0.00f to Color.Transparent,
                0.76f to Color.Transparent,
                0.85f to accentColor.copy(alpha = 0.62f),
                0.94f to Color.Transparent,
                1.00f to Color.Transparent,
                center = center
            )
            rotate(degrees = angle, pivot = center) {
                drawRoundRect(
                    brush = sweepBrush,
                    topLeft = Offset(inset, inset),
                    size = Size(size.width - strokePx, size.height - strokePx),
                    cornerRadius = CornerRadius(cornerPx, cornerPx),
                    style = Stroke(width = strokePx)
                )
            }
        }
}



