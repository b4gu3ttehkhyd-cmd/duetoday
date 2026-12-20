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
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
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
import androidx.compose.ui.platform.LocalContext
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

private data class SwarmBoxSpec(
    val leftFrac: Float,
    val topFrac: Float,
    val widthFrac: Float,
    val heightFrac: Float,
    val startAt: Float,
    val endAt: Float,
    val cornerDp: Float = 16f
)

private data class SwarmCursorSpec(
    val startX: Float,
    val startY: Float,
    val boxIndex: Int,
    val phaseOffset: Float
)

/**
 * Two-phase cold-launch intro for DueToday Android, matching the web/PWA sequence:
 * 1. Crisp 3x3 planner grid + checkmark icon reveal + DueToday wordmark (~900ms).
 * 2. Short, strictly non-scrolling monochrome swarm overlay (~1250ms) fading cleanly
 *    into the live workspace. Blocks all touch/scroll input until complete.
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

    val isLightSurface = LocalAppThemeConfig.current.isLightSurface
    val bgColor = MaterialTheme.colorScheme.background
    val inkColor = MaterialTheme.colorScheme.onBackground
    val accentColor = MaterialTheme.colorScheme.primary
    val cursorFill = if (isLightSurface) Color(0xFF111114) else Color(0xFFF6F6F9)
    val cursorOutline = if (isLightSurface) Color(0xFFFFFFFF) else Color(0xFF0A0A0D)
    val guideColor = inkColor.copy(alpha = if (isLightSurface) 0.14f else 0.16f)
    val wireColor = inkColor.copy(alpha = if (isLightSurface) 0.36f else 0.42f)
    val boxFillColor = inkColor.copy(alpha = if (isLightSurface) 0.04f else 0.055f)

    // Timeline animatables: Phase 1 (0..1 = 920ms), Phase 2 (0..1 = 1300ms), Exit alpha
    val iconProgress = remember { Animatable(0f) }
    val iconAlpha = remember { Animatable(1f) }
    val swarmProgress = remember { Animatable(0f) }
    val overlayAlpha = remember { Animatable(1f) }

    val boxSpecs = remember {
        listOf(
            // Header bar
            SwarmBoxSpec(leftFrac = 0.05f, topFrac = 0.06f, widthFrac = 0.56f, heightFrac = 0.055f, startAt = 0.02f, endAt = 0.34f, cornerDp = 12f),
            // Hero / pulse card
            SwarmBoxSpec(leftFrac = 0.05f, topFrac = 0.14f, widthFrac = 0.90f, heightFrac = 0.16f, startAt = 0.08f, endAt = 0.46f, cornerDp = 20f),
            // Secondary card row left
            SwarmBoxSpec(leftFrac = 0.05f, topFrac = 0.33f, widthFrac = 0.43f, heightFrac = 0.12f, startAt = 0.18f, endAt = 0.54f, cornerDp = 16f),
            // Secondary card row right
            SwarmBoxSpec(leftFrac = 0.52f, topFrac = 0.33f, widthFrac = 0.43f, heightFrac = 0.12f, startAt = 0.22f, endAt = 0.58f, cornerDp = 16f),
            // Main list cards
            SwarmBoxSpec(leftFrac = 0.05f, topFrac = 0.49f, widthFrac = 0.90f, heightFrac = 0.105f, startAt = 0.28f, endAt = 0.66f, cornerDp = 16f),
            SwarmBoxSpec(leftFrac = 0.05f, topFrac = 0.62f, widthFrac = 0.90f, heightFrac = 0.105f, startAt = 0.34f, endAt = 0.72f, cornerDp = 16f),
            // Bottom dock shell
            SwarmBoxSpec(leftFrac = 0.06f, topFrac = 0.875f, widthFrac = 0.88f, heightFrac = 0.075f, startAt = 0.40f, endAt = 0.78f, cornerDp = 32f)
        )
    }

    val cursorSpecs = remember {
        listOf(
            SwarmCursorSpec(startX = 0.16f, startY = 0.04f, boxIndex = 0, phaseOffset = 0.0f),
            SwarmCursorSpec(startX = 0.82f, startY = 0.12f, boxIndex = 1, phaseOffset = 0.9f),
            SwarmCursorSpec(startX = 0.20f, startY = 0.44f, boxIndex = 2, phaseOffset = 1.8f),
            SwarmCursorSpec(startX = 0.78f, startY = 0.46f, boxIndex = 3, phaseOffset = 2.6f),
            SwarmCursorSpec(startX = 0.30f, startY = 0.68f, boxIndex = 4, phaseOffset = 3.5f),
            SwarmCursorSpec(startX = 0.72f, startY = 0.84f, boxIndex = 6, phaseOffset = 4.4f)
        )
    }

    LaunchedEffect(animationsDisabled) {
        if (animationsDisabled) {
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
        onFinished()
    }

    Box(
        modifier = modifier
            .fillMaxSize()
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

                // Subtle monochrome alignment guides
                val guideAlpha = (sin(sp * PI).toFloat() * 0.95f).coerceIn(0f, 1f)
                if (guideAlpha > 0.01f) {
                    val colX = w * 0.05f
                    val colRightX = w * 0.95f
                    val dashEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 10f), 0f)
                    drawLine(
                        color = guideColor.copy(alpha = guideColor.alpha * guideAlpha),
                        start = Offset(colX, 0f),
                        end = Offset(colX, h),
                        strokeWidth = 1.dp.toPx(),
                        pathEffect = dashEffect
                    )
                    drawLine(
                        color = guideColor.copy(alpha = guideColor.alpha * guideAlpha),
                        start = Offset(colRightX, 0f),
                        end = Offset(colRightX, h),
                        strokeWidth = 1.dp.toPx(),
                        pathEffect = dashEffect
                    )
                }

                // Wireframe boxes drawn in-place (zero camera scroll)
                val boxDash = PathEffect.dashPathEffect(floatArrayOf(8f, 6f), 0f)
                boxSpecs.forEach { spec ->
                    val localT = ((sp - spec.startAt) / (spec.endAt - spec.startAt)).coerceIn(0f, 1f)
                    if (localT <= 0f) return@forEach
                    val eased = IntroEaseOutExpo.transform(localT)
                    val targetX = spec.leftFrac * w
                    val targetY = spec.topFrac * h
                    val targetW = spec.widthFrac * w
                    val targetH = spec.heightFrac * h
                    val curW = (targetW * eased).coerceAtLeast(2f)
                    val curH = (targetH * (0.28f + 0.72f * eased)).coerceAtLeast(2f)
                    val fade = if (sp > 0.78f) ((1f - sp) / 0.22f).coerceIn(0f, 1f) else 1f
                    val rPx = spec.cornerDp.dp.toPx()

                    drawRoundRect(
                        color = boxFillColor.copy(alpha = boxFillColor.alpha * fade),
                        topLeft = Offset(targetX, targetY),
                        size = Size(curW, curH),
                        cornerRadius = CornerRadius(rPx, rPx)
                    )
                    drawRoundRect(
                        color = wireColor.copy(alpha = wireColor.alpha * fade),
                        topLeft = Offset(targetX, targetY),
                        size = Size(curW, curH),
                        cornerRadius = CornerRadius(rPx, rPx),
                        style = Stroke(width = 1.25.dp.toPx(), pathEffect = if (localT < 0.99f) boxDash else null)
                    )

                    // Tiny monochrome corner resize handles while dragging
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

                // Crisp monochrome swarm cursors moving across the boxes
                val cursorFade = when {
                    sp < 0.08f -> sp / 0.08f
                    sp > 0.84f -> (1f - sp) / 0.16f
                    else -> 1f
                }.coerceIn(0f, 1f)
                if (cursorFade > 0.01f) {
                    cursorSpecs.forEach { c ->
                        val spec = boxSpecs[c.boxIndex]
                        val localT = ((sp - spec.startAt) / (spec.endAt - spec.startAt)).coerceIn(0f, 1f)
                        val eased = IntroEaseOutExpo.transform(localT)
                        val startPx = Offset(c.startX * w, c.startY * h)
                        val targetPx = Offset(
                            (spec.leftFrac + spec.widthFrac * eased) * w,
                            (spec.topFrac + spec.heightFrac * (0.28f + 0.72f * eased)) * h
                        )
                        val cx = if (sp < spec.startAt) {
                            val approach = (sp / spec.startAt.coerceAtLeast(0.01f)).coerceIn(0f, 1f)
                            val ae = IntroEaseOutExpo.transform(approach)
                            startPx.x + (spec.leftFrac * w - startPx.x) * ae
                        } else {
                            targetPx.x + cos(sp * 9f + c.phaseOffset) * 2.dp.toPx() * (if (localT >= 1f) 1f else 0f)
                        }
                        val cy = if (sp < spec.startAt) {
                            val approach = (sp / spec.startAt.coerceAtLeast(0.01f)).coerceIn(0f, 1f)
                            val ae = IntroEaseOutExpo.transform(approach)
                            startPx.y + (spec.topFrac * h - startPx.y) * ae
                        } else {
                            targetPx.y + sin(sp * 8f + c.phaseOffset) * 2.dp.toPx() * (if (localT >= 1f) 1f else 0f)
                        }
                        drawMonochromePointerCursor(
                            origin = Offset(cx, cy),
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
                            val w = 20f * s * scale
                            val cx = (tx + 10f) * s
                            val cy = (ty + 10f) * s
                            val tl = Offset(cx - w / 2f, cy - w / 2f)
                            val cr = CornerRadius(5.5f * s * scale, 5.5f * s * scale)
                            drawRoundRect(
                                color = tileFill.copy(alpha = tileFill.alpha * e),
                                topLeft = tl,
                                size = Size(w, w),
                                cornerRadius = cr
                            )
                            drawRoundRect(
                                color = tileStroke.copy(alpha = tileStroke.alpha * e),
                                topLeft = tl,
                                size = Size(w, w),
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
