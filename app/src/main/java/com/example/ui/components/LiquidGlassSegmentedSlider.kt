package com.example.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LocalAppThemeConfig
import com.example.ui.theme.computeLeadingEdgeStretchBounds
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.rememberReducedMotionEnabled
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

/**
 * Draggable & tappable Liquid Glass sliding segmented control with real optical lens
 * magnification matching [LiquidGlassBottomNav].
 *
 * Users can tap any segment or press-and-slide horizontally across the capsule track.
 * A refractive optical glass lens bubble follows the gesture with spring physics,
 * area-preserving liquid stretch/squash, base-layer punch-out masking, live 1.15x
 * optical magnification of the label/indicators inside the lens, and haptic detents.
 */
@Composable
fun <T> LiquidGlassSegmentedSlider(
    items: List<T>,
    selectedIndex: Int,
    onSelectIndex: (Int) -> Unit,
    modifier: Modifier = Modifier,
    height: Dp = 48.dp,
    enabled: Boolean = true,
    canSelectIndex: (Int) -> Boolean = { true },
    accentColor: Color? = null,
    itemTestTag: (index: Int, item: T) -> String = { _, _ -> "" },
    itemContent: @Composable (item: T, isSelected: Boolean, isHighlighted: Boolean) -> Unit
) {
    if (items.isEmpty()) return

    val safeSelectedIndex = selectedIndex.coerceIn(0, items.lastIndex)
    val latestItems by rememberUpdatedState(items)
    val latestSelectedIndex by rememberUpdatedState(safeSelectedIndex)
    val latestOnSelectIndex by rememberUpdatedState(onSelectIndex)
    val latestEnabled by rememberUpdatedState(enabled)
    val latestCanSelectIndex by rememberUpdatedState(canSelectIndex)

    val themeConfig = LocalAppThemeConfig.current
    val isLight = themeConfig.isLightSurface
    val resolvedAccent = accentColor ?: themeConfig.accentColor
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val reducedMotion = rememberReducedMotionEnabled()

    val innerPad = 4.dp
    val innerPadPx = with(density) { innerPad.toPx() }
    val baseBubbleHeightPx = with(density) { (height - innerPad * 2).coerceAtLeast(32.dp).toPx() }

    val thumbIndexAnim = remember { Animatable(safeSelectedIndex.toFloat()) }
    var isDragging by remember { mutableStateOf(false) }
    var dragVelocityPx by remember { mutableFloatStateOf(0f) }
    var lastHapticIndex by remember { mutableIntStateOf(safeSelectedIndex) }

    val slideSpring = remember {
        spring<Float>(
            dampingRatio = 0.64f,
            stiffness = 340f
        )
    }

    LaunchedEffect(safeSelectedIndex, items.size, reducedMotion) {
        if (!isDragging) {
            lastHapticIndex = safeSelectedIndex
            if (reducedMotion) {
                thumbIndexAnim.snapTo(safeSelectedIndex.toFloat())
            } else {
                thumbIndexAnim.animateTo(
                    targetValue = safeSelectedIndex.toFloat(),
                    animationSpec = slideSpring
                )
            }
        }
    }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .graphicsLayer { alpha = if (enabled) 1f else 0.62f }
            .liquidGlassSurface(
                shape = CircleShape,
                style = GlassSurfaceStyle.CLUSTER,
                cornerRadiusDp = height / 2,
                accentColor = resolvedAccent,
                elevation = 2.dp
            )
            .clip(CircleShape)
            .pointerInput(Unit) {
                detectTapGestures { offset ->
                    if (!latestEnabled) return@detectTapGestures
                    val currentItems = latestItems
                    if (currentItems.isEmpty()) return@detectTapGestures
                    val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                    val slotWidth = trackWidth / currentItems.size
                    val idx = ((offset.x - innerPadPx) / slotWidth)
                        .toInt()
                        .coerceIn(0, currentItems.lastIndex)
                    if (idx != latestSelectedIndex) {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        latestOnSelectIndex(idx)
                    }
                }
            }
            .pointerInput(Unit) {
                detectHorizontalDragGestures(
                    onDragStart = { startOffset ->
                        if (!latestEnabled) return@detectHorizontalDragGestures
                        val currentItems = latestItems
                        if (currentItems.isEmpty()) return@detectHorizontalDragGestures
                        isDragging = true
                        dragVelocityPx = 0f
                        val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                        val slotWidth = trackWidth / currentItems.size
                        val targetIdx = ((startOffset.x - innerPadPx) / slotWidth - 0.5f)
                            .coerceIn(0f, currentItems.lastIndex.toFloat())
                        val nearest = targetIdx.roundToInt().coerceIn(0, currentItems.lastIndex)
                        if (nearest != lastHapticIndex) {
                            lastHapticIndex = nearest
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            if (nearest != latestSelectedIndex && latestCanSelectIndex(nearest)) {
                                latestOnSelectIndex(nearest)
                            }
                        }
                        scope.launch {
                            thumbIndexAnim.snapTo(targetIdx)
                        }
                    },
                    onHorizontalDrag = { change, dragAmount ->
                        if (!latestEnabled || !isDragging) return@detectHorizontalDragGestures
                        val currentItems = latestItems
                        if (currentItems.isEmpty()) return@detectHorizontalDragGestures
                        change.consume()
                        val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                        val slotWidth = trackWidth / currentItems.size
                        dragVelocityPx = dragAmount * 48f
                        val nextVal = (thumbIndexAnim.value + dragAmount / slotWidth)
                            .coerceIn(0f, currentItems.lastIndex.toFloat())
                        val nearest = nextVal.roundToInt().coerceIn(0, currentItems.lastIndex)
                        if (nearest != lastHapticIndex) {
                            lastHapticIndex = nearest
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            if (nearest != latestSelectedIndex && latestCanSelectIndex(nearest)) {
                                latestOnSelectIndex(nearest)
                            }
                        }
                        scope.launch {
                            thumbIndexAnim.snapTo(nextVal)
                        }
                    },
                    onDragEnd = {
                        if (!isDragging) return@detectHorizontalDragGestures
                        val currentItems = latestItems
                        isDragging = false
                        dragVelocityPx = 0f
                        if (currentItems.isEmpty()) return@detectHorizontalDragGestures
                        val snapped = thumbIndexAnim.value
                            .roundToInt()
                            .coerceIn(0, currentItems.lastIndex)
                        val canSelect = latestCanSelectIndex(snapped)
                        if (snapped != latestSelectedIndex) {
                            latestOnSelectIndex(snapped)
                        }
                        val settleTarget = if (canSelect) snapped.toFloat() else latestSelectedIndex.toFloat()
                        scope.launch {
                            thumbIndexAnim.animateTo(
                                targetValue = settleTarget,
                                animationSpec = slideSpring
                            )
                        }
                    },
                    onDragCancel = {
                        if (!isDragging) return@detectHorizontalDragGestures
                        isDragging = false
                        dragVelocityPx = 0f
                        scope.launch {
                            thumbIndexAnim.animateTo(
                                targetValue = latestSelectedIndex.toFloat(),
                                animationSpec = slideSpring
                            )
                        }
                    }
                )
            }
    ) {
        val totalWidthPx = constraints.maxWidth.toFloat().coerceAtLeast(1f)
        val trackWidthPx = (totalWidthPx - innerPadPx * 2f).coerceAtLeast(1f)
        val slotWidthPx = trackWidthPx / items.size
        val slotWidthDp = with(density) { slotWidthPx.toDp() }
        val trackWidthDp = with(density) { trackWidthPx.toDp() }

        val currentFraction = thumbIndexAnim.value.coerceIn(0f, items.lastIndex.toFloat())

        // Front-edge-leading liquid stretch/squash matching LiquidGlassBottomNav
        val effectiveVelocityPx = if (isDragging) {
            dragVelocityPx
        } else {
            thumbIndexAnim.velocity * slotWidthPx
        }
        val leadingBounds = computeLeadingEdgeStretchBounds(
            baseStartPx = innerPadPx + currentFraction * slotWidthPx,
            baseLengthPx = slotWidthPx,
            minTrackPx = innerPadPx,
            maxTrackPx = (totalWidthPx - innerPadPx).coerceAtLeast(innerPadPx + 1f),
            velocityPxPerSec = effectiveVelocityPx,
            maxStretchFraction = 0.22f,
            reducedMotion = reducedMotion
        )
        val bubbleCurrentWidthPx = leadingBounds.lengthPx
        val bubbleCurrentHeightPx = baseBubbleHeightPx * leadingBounds.crossScale
        val bubbleLeftPx = leadingBounds.startPx
        val bubbleTopPx = innerPadPx + (baseBubbleHeightPx - bubbleCurrentHeightPx) * 0.5f
        val bubbleTrackLeftPx = bubbleLeftPx - innerPadPx

        // Layer 1: Base Track (masked out directly beneath the sliding lens bubble so text never doubles)
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPad)
                .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                .drawWithContent {
                    drawContent()
                    val maskStart = (bubbleTrackLeftPx - 2f).coerceAtLeast(0f)
                    val maskWidth = (bubbleCurrentWidthPx + 4f).coerceAtLeast(1f)
                    drawRoundRect(
                        color = Color.Transparent,
                        topLeft = Offset(maskStart, 0f),
                        size = Size(maskWidth, size.height),
                        cornerRadius = CornerRadius(size.height * 0.5f, size.height * 0.5f),
                        blendMode = BlendMode.Clear
                    )
                },
            verticalAlignment = Alignment.CenterVertically
        ) {
            items.forEachIndexed { index, item ->
                val isSelected = index == safeSelectedIndex
                val tag = itemTestTag(index, item)
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .semantics {
                            role = Role.Tab
                            selected = isSelected
                            onClick {
                                if (index != latestSelectedIndex) {
                                    latestOnSelectIndex(index)
                                }
                                true
                            }
                        }
                        .then(if (tag.isNotEmpty()) Modifier.testTag(tag) else Modifier),
                    contentAlignment = Alignment.Center
                ) {
                    itemContent(item, false, false)
                }
            }
        }

        // Layer 2: Sliding Magnifying Refractive Glass Lens Bubble + Magnified Inner Track
        val bubbleWidthDp = with(density) { bubbleCurrentWidthPx.toDp() }
        val bubbleHeightDp = with(density) { bubbleCurrentHeightPx.toDp() }
        val lensScale = if (isDragging) 1.18f else 1.14f
        val pivotFractionX = ((bubbleTrackLeftPx + bubbleCurrentWidthPx * 0.5f) / trackWidthPx)
            .coerceIn(0f, 1f)

        Box(
            modifier = Modifier
                .offset {
                    IntOffset(
                        x = bubbleLeftPx.roundToInt(),
                        y = bubbleTopPx.roundToInt()
                    )
                }
                .size(width = bubbleWidthDp, height = bubbleHeightDp)
                .liquidGlassSurface(
                    shape = CircleShape,
                    style = GlassSurfaceStyle.BUTTON,
                    cornerRadiusDp = bubbleHeightDp / 2,
                    accentColor = resolvedAccent,
                    elevation = if (isDragging) 8.dp else 4.dp
                )
                .drawBehind {
                    val corner = CornerRadius(size.height * 0.5f, size.height * 0.5f)
                    val topSheen = if (isLight) {
                        listOf(
                            Color.White.copy(alpha = 0.72f),
                            Color.White.copy(alpha = 0.28f)
                        )
                    } else {
                        listOf(
                            resolvedAccent.copy(alpha = 0.16f),
                            Color.White.copy(alpha = 0.04f),
                            resolvedAccent.copy(alpha = 0.12f)
                        )
                    }
                    drawRoundRect(
                        brush = Brush.verticalGradient(topSheen),
                        cornerRadius = corner
                    )

                    val strokePx = 1.dp.toPx()
                    val rimBrush = Brush.linearGradient(
                        colors = if (isLight) {
                            listOf(
                                Color.White.copy(alpha = 0.96f),
                                resolvedAccent.copy(alpha = 0.22f),
                                Color.White.copy(alpha = 0.85f)
                            )
                        } else {
                            listOf(
                                Color.White.copy(alpha = if (isDragging) 0.72f else 0.52f),
                                resolvedAccent.copy(alpha = 0.28f),
                                Color.White.copy(alpha = if (isDragging) 0.46f else 0.30f)
                            )
                        },
                        start = Offset(size.width * 0.5f, 0f),
                        end = Offset(size.width * 0.5f, size.height)
                    )
                    drawRoundRect(
                        brush = rimBrush,
                        topLeft = Offset(strokePx * 0.5f, strokePx * 0.5f),
                        size = Size(size.width - strokePx, size.height - strokePx),
                        cornerRadius = corner,
                        style = Stroke(width = strokePx)
                    )
                }
                .clip(CircleShape)
        ) {
            // Magnified inner track aligned to outer track coordinates and scaled around bubble center
            Row(
                modifier = Modifier
                    .wrapContentWidth(align = Alignment.Start, unbounded = true)
                    .requiredWidth(trackWidthDp)
                    .fillMaxHeight()
                    .graphicsLayer {
                        translationX = -bubbleTrackLeftPx
                        transformOrigin = TransformOrigin(pivotFractionX, 0.5f)
                        scaleX = lensScale
                        scaleY = lensScale
                    },
                verticalAlignment = Alignment.CenterVertically
            ) {
                items.forEach { item ->
                    Box(
                        modifier = Modifier
                            .width(slotWidthDp)
                            .fillMaxHeight(),
                        contentAlignment = Alignment.Center
                    ) {
                        itemContent(item, true, true)
                    }
                }
            }
        }
    }
}
