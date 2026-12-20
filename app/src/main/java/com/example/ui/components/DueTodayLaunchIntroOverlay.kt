package com.example.ui.components

import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.LocalAppThemeConfig
import kotlinx.coroutines.delay
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

private val IntroEaseOutExpo = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

data class SwarmMeasuredTarget(
    val id: String,
    val boundsInRoot: Rect,
    val cornerDp: Float,
    val isNavShell: Boolean = false
)

private data class SwarmBoxSpec(
    val id: String,
    val rect: Rect,
    val startAt: Float,
    val endAt: Float,
    val cornerDp: Float,
    val isNavShell: Boolean = false
)

private data class SwarmCursorSpec(
    val startXFrac: Float,
    val startYFrac: Float,
    val phaseOffset: Float
)

/**
 * Lightweight runtime bounds collector so the launch swarm wireframe draws directly over
 * the actual rendered Compose cards, header, and navigation rail/dock on any phone or tablet.
 * Stops collecting and clears itself once the launch intro completes.
 */
class SwarmBoundsRegistry(initialCollecting: Boolean = true) {
    var isCollecting by mutableStateOf(initialCollecting)
    private val targets = mutableStateMapOf<String, SwarmMeasuredTarget>()

    fun update(id: String, boundsInRoot: Rect, cornerDp: Float, isNavShell: Boolean = false) {
        if (!isCollecting) return
        if (boundsInRoot.width <= 1f || boundsInRoot.height <= 1f) {
            targets.remove(id)
            return
        }
        val prev = targets[id]
        if (
            prev == null ||
            prev.boundsInRoot != boundsInRoot ||
            prev.cornerDp != cornerDp ||
            prev.isNavShell != isNavShell
        ) {
            targets[id] = SwarmMeasuredTarget(
                id = id,
                boundsInRoot = boundsInRoot,
                cornerDp = cornerDp,
                isNavShell = isNavShell
            )
        }
    }

    fun remove(id: String) {
        targets.remove(id)
    }

    fun stopAndClear() {
        isCollecting = false
        targets.clear()
    }

    fun visibleTargets(
        overlayOriginInRoot: Offset,
        viewportWidth: Float,
        viewportHeight: Float
    ): List<SwarmMeasuredTarget> {
        if (viewportWidth <= 1f || viewportHeight <= 1f) return emptyList()
        val maxContentBoxes = 7
        val visible = targets.values
            .map { target ->
                target.copy(
                    boundsInRoot = target.boundsInRoot.translate(
                        translateX = -overlayOriginInRoot.x,
                        translateY = -overlayOriginInRoot.y
                    )
                )
            }
            .filter { target ->
                val r = target.boundsInRoot
                r.width >= 24f &&
                    r.height >= 16f &&
                    r.right > 4f &&
                    r.left < viewportWidth - 4f &&
                    r.bottom > 4f &&
                    r.top < viewportHeight - 4f
            }
            .map { target ->
                val r = target.boundsInRoot
                target.copy(
                    boundsInRoot = Rect(
                        left = r.left.coerceIn(0f, viewportWidth),
                        top = r.top.coerceIn(0f, viewportHeight),
                        right = r.right.coerceIn(0f, viewportWidth),
                        bottom = r.bottom.coerceIn(0f, viewportHeight)
                    )
                )
            }
            .filter { it.boundsInRoot.width >= 24f && it.boundsInRoot.height >= 16f }

        val navShells = visible.filter { it.isNavShell }
        val content = visible
            .filterNot { it.isNavShell }
            .sortedWith(compareBy<SwarmMeasuredTarget> { it.boundsInRoot.top }.thenBy { it.boundsInRoot.left })
            .take(maxContentBoxes)

        return content + navShells
    }
}

val LocalSwarmBoundsRegistry = compositionLocalOf<SwarmBoundsRegistry?> { null }

/**
 * Registers a visible screen container's real bounds for the cold-launch swarm intro.
 * Automatically unregisters on dispose and becomes a no-op once the intro finishes.
 */
@Composable
fun Modifier.swarmTarget(
    id: String,
    cornerDp: Float = 20f,
    isNavShell: Boolean = false
): Modifier {
    val registry = LocalSwarmBoundsRegistry.current ?: return this
    DisposableEffect(registry, id) {
        onDispose { registry.remove(id) }
    }
    return this.onGloballyPositioned { coords ->
        if (!registry.isCollecting || !coords.isAttached) return@onGloballyPositioned
        registry.update(
            id = id,
            boundsInRoot = coords.boundsInRoot(),
            cornerDp = cornerDp,
            isNavShell = isNavShell
        )
    }
}

/**
 * Exact dp-based fallback matching MainActivity's phone (<600dp bottom dock) and
 * tablet (>=600dp left NavigationRail + 840dp centered content column) geometry.
 */
private fun buildAdaptiveFallbackSpecs(
    viewportWidthPx: Float,
    viewportHeightPx: Float,
    safeLeftPx: Float,
    safeTopPx: Float,
    safeRightPx: Float,
    safeBottomPx: Float,
    densityScale: Float
): List<SwarmBoxSpec> {
    fun dpToPx(dp: Float): Float = dp * densityScale
    val safeWidthPx = (viewportWidthPx - safeLeftPx - safeRightPx).coerceAtLeast(1f)
    val safeHeightPx = (viewportHeightPx - safeTopPx - safeBottomPx).coerceAtLeast(1f)
    val isTabletLayout = safeWidthPx >= dpToPx(600f)

    val specs = mutableListOf<SwarmBoxSpec>()
    val contentLeft: Float
    val contentRight: Float
    val contentBottomLimit: Float

    if (isTabletLayout) {
        val railWidth = dpToPx(76f)
        val railStart = safeLeftPx + dpToPx(12f)
        val railEndReserve = dpToPx(6f)
        val railPreferredH = dpToPx(6f * 68f + 12f)
        val railH = railPreferredH.coerceAtMost((safeHeightPx - dpToPx(24f)).coerceAtLeast(dpToPx(240f)))
        val railTop = safeTopPx + (safeHeightPx - railH) / 2f
        specs += SwarmBoxSpec(
            id = "fallback_nav_rail",
            rect = Rect(railStart, railTop, railStart + railWidth, railTop + railH),
            startAt = 0.08f,
            endAt = 0.48f,
            cornerDp = 38f,
            isNavShell = true
        )

        val paneLeft = railStart + railWidth + railEndReserve
        val paneWidth = (viewportWidthPx - safeRightPx - paneLeft).coerceAtLeast(dpToPx(280f))
        val maxContentWidth = dpToPx(840f).coerceAtMost(paneWidth)
        val centeredLeft = paneLeft + (paneWidth - maxContentWidth) / 2f
        contentLeft = centeredLeft + dpToPx(20f)
        contentRight = centeredLeft + maxContentWidth - dpToPx(20f)
        contentBottomLimit = viewportHeightPx - safeBottomPx - dpToPx(16f)
    } else {
        val maxDockW = dpToPx(520f)
        val dockW = (safeWidthPx - dpToPx(24f)).coerceIn(dpToPx(200f), maxDockW)
        val dockH = dpToPx(64f)
        val dockLeft = safeLeftPx + (safeWidthPx - dockW) / 2f
        val dockBottom = viewportHeightPx - safeBottomPx - dpToPx(8f)
        val dockTop = dockBottom - dockH
        specs += SwarmBoxSpec(
            id = "fallback_bottom_dock",
            rect = Rect(dockLeft, dockTop, dockLeft + dockW, dockBottom),
            startAt = 0.36f,
            endAt = 0.74f,
            cornerDp = 32f,
            isNavShell = true
        )

        val maxContentWidth = dpToPx(840f).coerceAtMost(safeWidthPx)
        val centeredLeft = safeLeftPx + (safeWidthPx - maxContentWidth) / 2f
        contentLeft = centeredLeft + dpToPx(20f)
        contentRight = centeredLeft + maxContentWidth - dpToPx(20f)
        contentBottomLimit = dockTop - dpToPx(16f)
    }

    val colW = (contentRight - contentLeft).coerceAtLeast(dpToPx(120f))
    val gap = dpToPx(14f)
    var y = safeTopPx + dpToPx(16f)

    // Header row
    val headerH = dpToPx(64f)
    if (y + headerH <= contentBottomLimit) {
        specs += SwarmBoxSpec(
            id = "fallback_header",
            rect = Rect(contentLeft, y, contentLeft + colW, y + headerH),
            startAt = 0.02f,
            endAt = 0.34f,
            cornerDp = 18f
        )
        y += headerH + gap
    }

    // Pulse card
    val pulseH = dpToPx(124f)
    if (y + pulseH <= contentBottomLimit) {
        specs += SwarmBoxSpec(
            id = "fallback_pulse",
            rect = Rect(contentLeft, y, contentLeft + colW, y + pulseH),
            startAt = 0.10f,
            endAt = 0.46f,
            cornerDp = 24f
        )
        y += pulseH + gap
    }

    // Section header
    val secH = dpToPx(26f)
    if (y + secH <= contentBottomLimit) {
        specs += SwarmBoxSpec(
            id = "fallback_section_classes",
            rect = Rect(contentLeft, y, contentLeft + colW, y + secH),
            startAt = 0.20f,
            endAt = 0.52f,
            cornerDp = 10f
        )
        y += secH + gap
    }

    // Class / list cards
    val cardH = dpToPx(84f)
    var idx = 0
    while (idx < 3 && y + cardH <= contentBottomLimit) {
        specs += SwarmBoxSpec(
            id = "fallback_card_$idx",
            rect = Rect(contentLeft, y, contentLeft + colW, y + cardH),
            startAt = (0.26f + idx * 0.07f).coerceAtMost(0.46f),
            endAt = (0.60f + idx * 0.07f).coerceAtMost(0.78f),
            cornerDp = 22f
        )
        y += cardH + gap
        idx++
    }

    return specs
}

private fun assignTimelineWindows(targets: List<SwarmMeasuredTarget>): List<SwarmBoxSpec> {
    if (targets.isEmpty()) return emptyList()
    val count = targets.size
    val maxStart = 0.38f
    val span = 0.36f
    return targets.mapIndexed { idx, target ->
        val progressFrac = if (count <= 1) 0f else idx.toFloat() / (count - 1).toFloat()
        val startAt = 0.02f + progressFrac * maxStart
        val endAt = (startAt + span).coerceAtMost(0.78f)
        SwarmBoxSpec(
            id = target.id,
            rect = target.boundsInRoot,
            startAt = startAt,
            endAt = endAt,
            cornerDp = target.cornerDp,
            isNavShell = target.isNavShell
        )
    }
}

/**
 * Two-phase cold-launch intro for DueToday Android, matching the web/PWA sequence:
 * 1. Crisp 3x3 planner grid + checkmark icon reveal + DueToday wordmark (~940ms).
 * 2. Short, strictly non-scrolling monochrome swarm overlay (~1220ms) snapped directly
 *    to the real rendered phone/tablet UI bounds, fading cleanly into the live workspace.
 * Blocks all touch/scroll input until complete.
 */
@Composable
fun DueTodayLaunchIntroOverlay(
    onFinished: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val animationsDisabled = remember(context) {
        runCatching {
            Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1f
            ) == 0f
        }.getOrDefault(false)
    }

    val registry = LocalSwarmBoundsRegistry.current
    val isLightSurface = LocalAppThemeConfig.current.isLightSurface
    val bgColor = MaterialTheme.colorScheme.background
    val inkColor = MaterialTheme.colorScheme.onBackground
    val accentColor = MaterialTheme.colorScheme.primary
    val cursorFill = if (isLightSurface) Color(0xFF111114) else Color(0xFFF6F6F9)
    val cursorOutline = if (isLightSurface) Color(0xFFFFFFFF) else Color(0xFF0A0A0D)
    val guideColor = inkColor.copy(alpha = if (isLightSurface) 0.14f else 0.16f)
    val wireColor = inkColor.copy(alpha = if (isLightSurface) 0.38f else 0.44f)
    val boxFillColor = inkColor.copy(alpha = if (isLightSurface) 0.04f else 0.06f)

    val iconProgress = remember { Animatable(0f) }
    val iconAlpha = remember { Animatable(1f) }
    val swarmProgress = remember { Animatable(0f) }
    val overlayAlpha = remember { Animatable(1f) }
    var overlayOriginInRoot by remember { mutableStateOf(Offset.Zero) }

    val cursorTemplates = remember {
        listOf(
            SwarmCursorSpec(startXFrac = 0.16f, startYFrac = 0.06f, phaseOffset = 0.0f),
            SwarmCursorSpec(startXFrac = 0.84f, startYFrac = 0.12f, phaseOffset = 0.9f),
            SwarmCursorSpec(startXFrac = 0.14f, startYFrac = 0.44f, phaseOffset = 1.8f),
            SwarmCursorSpec(startXFrac = 0.86f, startYFrac = 0.46f, phaseOffset = 2.6f),
            SwarmCursorSpec(startXFrac = 0.28f, startYFrac = 0.72f, phaseOffset = 3.5f),
            SwarmCursorSpec(startXFrac = 0.74f, startYFrac = 0.84f, phaseOffset = 4.4f)
        )
    }

    LaunchedEffect(animationsDisabled) {
        if (animationsDisabled) {
            registry?.stopAndClear()
            onFinished()
            return@LaunchedEffect
        }

        // Phase 1: crisp icon reveal + wordmark
        iconProgress.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 820, easing = LinearEasing)
        )
        delay(120)

        // Transition straight into Phase 2: short non-scrolling swarm
        iconAlpha.animateTo(
            targetValue = 0f,
            animationSpec = tween(durationMillis = 220, easing = IntroEaseOutExpo)
        )
        swarmProgress.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 1220, easing = LinearEasing)
        )

        // Smooth fade out to the live interactive app
        overlayAlpha.animateTo(
            targetValue = 0f,
            animationSpec = tween(durationMillis = 320, easing = IntroEaseOutExpo)
        )
        registry?.stopAndClear()
        onFinished()
    }

    val density = LocalDensity.current
    val layoutDirection = LocalLayoutDirection.current
    val safePadding = WindowInsets.safeDrawing.asPaddingValues()

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .onGloballyPositioned { coords ->
                overlayOriginInRoot = coords.positionInRoot()
            }
            .graphicsLayer { alpha = overlayAlpha.value }
            .pointerInput(Unit) {
                // Consume all pointer events while intro plays so taps/scrolls never leak underneath
                awaitPointerEventScope {
                    while (true) {
                        val event = awaitPointerEvent(PointerEventPass.Initial)
                        event.changes.forEach { it.consume() }
                    }
                }
            }
    ) {
        val safeLeftPx = with(density) { safePadding.calculateLeftPadding(layoutDirection).toPx() }
        val safeTopPx = with(density) { safePadding.calculateTopPadding().toPx() }
        val safeRightPx = with(density) { safePadding.calculateRightPadding(layoutDirection).toPx() }
        val safeBottomPx = with(density) { safePadding.calculateBottomPadding().toPx() }

        // Phase 2 backdrop + strictly non-scrolling monochrome swarm overlay
        val sp = swarmProgress.value
        if (sp > 0f || iconAlpha.value < 0.999f) {
            Canvas(
                modifier = Modifier
                    .fillMaxSize()
                    .background(bgColor.copy(alpha = (1f - sp * 0.65f).coerceIn(0.32f, 1f)))
            ) {
                val w = size.width
                val h = size.height

                val measured = registry?.visibleTargets(
                    overlayOriginInRoot = overlayOriginInRoot,
                    viewportWidth = w,
                    viewportHeight = h
                ).orEmpty()

                val boxSpecs = if (measured.isNotEmpty()) {
                    assignTimelineWindows(measured)
                } else {
                    buildAdaptiveFallbackSpecs(
                        viewportWidthPx = w,
                        viewportHeightPx = h,
                        safeLeftPx = safeLeftPx,
                        safeTopPx = safeTopPx,
                        safeRightPx = safeRightPx,
                        safeBottomPx = safeBottomPx,
                        densityScale = density.density
                    )
                }

                // Alignment guides snapped directly to real content column edges (or nav rail edge)
                val guideAlpha = (sin(sp * PI).toFloat() * 0.95f).coerceIn(0f, 1f)
                if (guideAlpha > 0.01f && boxSpecs.isNotEmpty()) {
                    val contentSpecs = boxSpecs.filterNot { it.isNavShell }.ifEmpty { boxSpecs }
                    val guideLeft = contentSpecs.minOf { it.rect.left }
                    val guideRight = contentSpecs.maxOf { it.rect.right }
                    val dashEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 10f), 0f)
                    drawLine(
                        color = guideColor.copy(alpha = guideColor.alpha * guideAlpha),
                        start = Offset(guideLeft, 0f),
                        end = Offset(guideLeft, h),
                        strokeWidth = 1.dp.toPx(),
                        pathEffect = dashEffect
                    )
                    drawLine(
                        color = guideColor.copy(alpha = guideColor.alpha * guideAlpha),
                        start = Offset(guideRight, 0f),
                        end = Offset(guideRight, h),
                        strokeWidth = 1.dp.toPx(),
                        pathEffect = dashEffect
                    )

                    // Optional subtle guide along the tablet left rail's right edge
                    boxSpecs.firstOrNull { it.isNavShell && it.rect.height > it.rect.width }?.let { rail ->
                        drawLine(
                            color = guideColor.copy(alpha = guideColor.alpha * guideAlpha * 0.85f),
                            start = Offset(rail.rect.right, 0f),
                            end = Offset(rail.rect.right, h),
                            strokeWidth = 1.dp.toPx(),
                            pathEffect = dashEffect
                        )
                    }
                }

                // Wireframe boxes drawn directly over measured UI bounds (zero camera scroll)
                val boxDash = PathEffect.dashPathEffect(floatArrayOf(8f, 6f), 0f)
                val boxFade = if (sp > 0.78f) ((1f - sp) / 0.22f).coerceIn(0f, 1f) else 1f
                boxSpecs.forEach { spec ->
                    val localT = ((sp - spec.startAt) / (spec.endAt - spec.startAt)).coerceIn(0f, 1f)
                    if (localT <= 0f) return@forEach
                    val eased = IntroEaseOutExpo.transform(localT)
                    val targetX = spec.rect.left
                    val targetY = spec.rect.top
                    val targetW = spec.rect.width
                    val targetH = spec.rect.height
                    val curW = (targetW * (if (spec.isNavShell && targetH > targetW) (0.38f + 0.62f * eased) else eased)).coerceAtLeast(2f)
                    val curH = (targetH * (if (spec.isNavShell && targetH > targetW) eased else (0.32f + 0.68f * eased))).coerceAtLeast(2f)
                    val maxRadius = (minOf(curW, curH) / 2f).coerceAtLeast(0f)
                    val rPx = spec.cornerDp.dp.toPx().coerceAtMost(maxRadius)

                    drawRoundRect(
                        color = boxFillColor.copy(alpha = boxFillColor.alpha * boxFade),
                        topLeft = Offset(targetX, targetY),
                        size = Size(curW, curH),
                        cornerRadius = CornerRadius(rPx, rPx)
                    )
                    drawRoundRect(
                        color = wireColor.copy(alpha = wireColor.alpha * boxFade),
                        topLeft = Offset(targetX, targetY),
                        size = Size(curW, curH),
                        cornerRadius = CornerRadius(rPx, rPx),
                        style = Stroke(width = 1.25.dp.toPx(), pathEffect = if (localT < 0.99f) boxDash else null)
                    )

                    // Tiny monochrome corner resize handle while dragging
                    if (localT in 0.05f..0.96f) {
                        val handleSize = 5.dp.toPx()
                        val hs = handleSize / 2f
                        drawRect(
                            color = cursorOutline,
                            topLeft = Offset(targetX + curW - hs, targetY + curH - hs),
                            size = Size(handleSize, handleSize)
                        )
                        drawRect(
                            color = cursorFill,
                            topLeft = Offset(targetX + curW - hs, targetY + curH - hs),
                            size = Size(handleSize, handleSize),
                            style = Stroke(width = 1.dp.toPx())
                        )
                    }
                }

                // Crisp monochrome swarm cursors moving across the resolved boxes
                val cursorFade = when {
                    sp < 0.08f -> sp / 0.08f
                    sp > 0.84f -> (1f - sp) / 0.16f
                    else -> 1f
                }.coerceIn(0f, 1f)
                if (cursorFade > 0.01f && boxSpecs.isNotEmpty()) {
                    val activeCursors = cursorTemplates.take(boxSpecs.size.coerceIn(1, cursorTemplates.size))
                    activeCursors.forEachIndexed { idx, c ->
                        val spec = boxSpecs[idx % boxSpecs.size]
                        val localT = ((sp - spec.startAt) / (spec.endAt - spec.startAt)).coerceIn(0f, 1f)
                        val eased = IntroEaseOutExpo.transform(localT)
                        val targetW = spec.rect.width
                        val targetH = spec.rect.height
                        val curW = targetW * (if (spec.isNavShell && targetH > targetW) (0.38f + 0.62f * eased) else eased)
                        val curH = targetH * (if (spec.isNavShell && targetH > targetW) eased else (0.32f + 0.68f * eased))
                        val startPx = Offset(c.startXFrac * w, c.startYFrac * h)
                        val targetPx = Offset(spec.rect.left + curW, spec.rect.top + curH)

                        val cx: Float
                        val cy: Float
                        if (sp < spec.startAt) {
                            val approach = (sp / spec.startAt.coerceAtLeast(0.01f)).coerceIn(0f, 1f)
                            val ae = IntroEaseOutExpo.transform(approach)
                            cx = startPx.x + (spec.rect.left - startPx.x) * ae
                            cy = startPx.y + (spec.rect.top - startPx.y) * ae
                        } else {
                            val settleJitter = if (localT >= 1f) 1f else 0f
                            cx = targetPx.x + cos(sp * 9f + c.phaseOffset) * 2.dp.toPx() * settleJitter
                            cy = targetPx.y + sin(sp * 8f + c.phaseOffset) * 2.dp.toPx() * settleJitter
                        }
                        drawMonochromePointerCursor(
                            origin = Offset(cx.coerceIn(0f, w - 12.dp.toPx()), cy.coerceIn(0f, h - 18.dp.toPx())),
                            fill = cursorFill.copy(alpha = cursorFade),
                            outline = cursorOutline.copy(alpha = cursorFade)
                        )
                    }
                }
            }
        }

        // Phase 1: Full-screen DueToday 3x3 Grid + Checkmark Icon Reveal + Wordmark
        val ia = iconAlpha.value
        if (ia > 0.01f) {
            val ip = iconProgress.value
            val wordmark = "DueToday"
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .graphicsLayer { alpha = ia }
                    .background(bgColor),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Canvas(modifier = Modifier.size(76.dp)) {
                        val s = size.minDimension / 96f
                        val tileFill = inkColor.copy(alpha = 0.14f)
                        val tileStroke = inkColor.copy(alpha = 0.22f)
                        val coords = listOf(
                            14f to 14f, 38f to 14f, 62f to 14f,
                            14f to 38f, 38f to 38f, 62f to 38f,
                            14f to 62f, 38f to 62f, 62f to 62f
                        )
                        coords.forEachIndexed { idx, (tx, ty) ->
                            val start = idx * 0.036f
                            val local = ((ip - start) / 0.28f).coerceIn(0f, 1f)
                            val e = IntroEaseOutExpo.transform(local)
                            if (e <= 0f) return@forEachIndexed
                            val scale = 0.72f + 0.28f * e
                            val tileW = 20f * s * scale
                            val cx = (tx + 10f) * s
                            val cy = (ty + 10f) * s
                            val tl = Offset(cx - tileW / 2f, cy - tileW / 2f)
                            val cr = CornerRadius(5.5f * s * scale, 5.5f * s * scale)
                            drawRoundRect(
                                color = tileFill.copy(alpha = tileFill.alpha * e),
                                topLeft = tl,
                                size = Size(tileW, tileW),
                                cornerRadius = cr
                            )
                            drawRoundRect(
                                color = tileStroke.copy(alpha = tileStroke.alpha * e),
                                topLeft = tl,
                                size = Size(tileW, tileW),
                                cornerRadius = cr,
                                style = Stroke(width = 1.5f * s)
                            )
                        }

                        // Checkmark halo + main stroke draw
                        val checkT = ((ip - 0.30f) / 0.32f).coerceIn(0f, 1f)
                        val checkE = IntroEaseOutExpo.transform(checkT)
                        if (checkE > 0f) {
                            val checkPath = Path().apply {
                                moveTo(24f * s, 51f * s)
                                lineTo(41f * s, 68f * s)
                                lineTo(74f * s, 30f * s)
                            }
                            val pm = PathMeasure()
                            pm.setPath(checkPath, false)
                            val seg = Path()
                            pm.getSegment(0f, pm.length * checkE, seg, true)
                            drawPath(
                                path = seg,
                                color = bgColor,
                                style = Stroke(
                                    width = 13f * s,
                                    cap = StrokeCap.Round,
                                    join = StrokeJoin.Round
                                )
                            )
                            drawPath(
                                path = seg,
                                color = accentColor,
                                style = Stroke(
                                    width = 8.5f * s,
                                    cap = StrokeCap.Round,
                                    join = StrokeJoin.Round
                                )
                            )
                        }
                    }

                    Row(horizontalArrangement = Arrangement.Center) {
                        wordmark.forEachIndexed { idx, ch ->
                            val start = 0.50f + idx * 0.032f
                            val local = ((ip - start) / 0.24f).coerceIn(0f, 1f)
                            val e = IntroEaseOutExpo.transform(local)
                            Text(
                                text = ch.toString(),
                                color = inkColor,
                                fontSize = 21.sp,
                                fontWeight = FontWeight.Bold,
                                letterSpacing = (-0.4).sp,
                                modifier = Modifier.graphicsLayer {
                                    alpha = e
                                    translationY = (1f - e) * 14f
                                }
                            )
                        }
                    }
                }
            }
        }
    }
}

private fun DrawScope.drawMonochromePointerCursor(
    origin: Offset,
    fill: Color,
    outline: Color
) {
    val scale = 1.05.dp.toPx()
    val path = Path().apply {
        moveTo(0f, 0f)
        lineTo(0f, 15.6f * scale)
        lineTo(4.2f * scale, 11.7f * scale)
        lineTo(7.3f * scale, 18.0f * scale)
        lineTo(9.7f * scale, 16.8f * scale)
        lineTo(6.6f * scale, 10.6f * scale)
        lineTo(12.2f * scale, 10.6f * scale)
        close()
    }
    translate(left = origin.x.roundToInt().toFloat(), top = origin.y.roundToInt().toFloat()) {
        drawPath(
            path = path,
            color = outline,
            style = Stroke(width = 2.6f * scale * 0.65f, join = StrokeJoin.Round)
        )
        drawPath(path = path, color = fill)
    }
}
