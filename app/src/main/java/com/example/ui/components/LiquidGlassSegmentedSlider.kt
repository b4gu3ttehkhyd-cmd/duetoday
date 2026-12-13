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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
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
import com.example.ui.theme.liquidGlassSurface
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Draggable & tappable Liquid Glass sliding segmented control.
 *
 * Users can either tap any segment or press-and-slide horizontally across the capsule
 * track. A unified refractive optical glass lens thumb follows the gesture with
 * spring physics, area-preserving liquid stretch/squash, and subtle haptic detents.
 */
@Composable
fun <T> LiquidGlassSegmentedSlider(
    items: List<T>,
    selectedIndex: Int,
    onSelectIndex: (Int) -> Unit,
    modifier: Modifier = Modifier,
    height: Dp = 48.dp,
    accentColor: Color? = null,
    itemTestTag: (index: Int, item: T) -> String = { _, _ -> "" },
    itemContent: @Composable (item: T, isSelected: Boolean, isHighlighted: Boolean) -> Unit
) {
    if (items.isEmpty()) return

    val safeSelectedIndex = selectedIndex.coerceIn(0, items.lastIndex)
    val themeConfig = LocalAppThemeConfig.current
    val isLight = themeConfig.isLightSurface
    val resolvedAccent = accentColor ?: themeConfig.accentColor
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    val innerPad = 4.dp
    val innerPadPx = with(density) { innerPad.toPx() }

    val thumbIndexAnim = remember { Animatable(safeSelectedIndex.toFloat()) }
    var isDragging by remember { mutableStateOf(false) }
    var dragVelocityPx by remember { mutableFloatStateOf(0f) }
    var lastHapticIndex by remember { mutableIntStateOf(safeSelectedIndex) }

    val slideSpring = remember {
        spring<Float>(
            dampingRatio = 0.72f,
            stiffness = 340f
        )
    }

    LaunchedEffect(safeSelectedIndex, items.size) {
        if (!isDragging) {
            lastHapticIndex = safeSelectedIndex
            thumbIndexAnim.animateTo(
                targetValue = safeSelectedIndex.toFloat(),
                animationSpec = slideSpring
            )
        }
    }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .liquidGlassSurface(
                shape = CircleShape,
                style = GlassSurfaceStyle.CLUSTER,
                cornerRadiusDp = height / 2,
                accentColor = resolvedAccent,
                elevation = 2.dp
            )
            .clip(CircleShape)
            .pointerInput(items, safeSelectedIndex) {
                detectTapGestures { offset ->
                    val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                    val slotWidth = trackWidth / items.size
                    val idx = ((offset.x - innerPadPx) / slotWidth)
                        .toInt()
                        .coerceIn(0, items.lastIndex)
                    if (idx != safeSelectedIndex) {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onSelectIndex(idx)
                    }
                }
            }
            .pointerInput(items, safeSelectedIndex) {
                detectHorizontalDragGestures(
                    onDragStart = { startOffset ->
                        isDragging = true
                        dragVelocityPx = 0f
                        val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                        val slotWidth = trackWidth / items.size
                        val targetIdx = ((startOffset.x - innerPadPx) / slotWidth - 0.5f)
                            .coerceIn(0f, items.lastIndex.toFloat())
                        val nearest = targetIdx.roundToInt().coerceIn(0, items.lastIndex)
                        if (nearest != lastHapticIndex) {
                            lastHapticIndex = nearest
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        }
                        scope.launch {
                            thumbIndexAnim.snapTo(targetIdx)
                        }
                    },
                    onHorizontalDrag = { change, dragAmount ->
                        change.consume()
                        val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                        val slotWidth = trackWidth / items.size
                        dragVelocityPx = dragAmount * 48f
                        val nextVal = (thumbIndexAnim.value + dragAmount / slotWidth)
                            .coerceIn(0f, items.lastIndex.toFloat())
                        val nearest = nextVal.roundToInt().coerceIn(0, items.lastIndex)
                        if (nearest != lastHapticIndex) {
                            lastHapticIndex = nearest
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        }
                        scope.launch {
                            thumbIndexAnim.snapTo(nextVal)
                        }
                    },
                    onDragEnd = {
                        isDragging = false
                        dragVelocityPx = 0f
                        val snapped = thumbIndexAnim.value
                            .roundToInt()
                            .coerceIn(0, items.lastIndex)
                        if (snapped != safeSelectedIndex) {
                            onSelectIndex(snapped)
                        }
                        scope.launch {
                            thumbIndexAnim.animateTo(
                                targetValue = snapped.toFloat(),
                                animationSpec = slideSpring
                            )
                        }
                    },
                    onDragCancel = {
                        isDragging = false
                        dragVelocityPx = 0f
                        scope.launch {
                            thumbIndexAnim.animateTo(
                                targetValue = safeSelectedIndex.toFloat(),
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
        val thumbHeight = (height - innerPad * 2).coerceAtLeast(32.dp)

        val currentFraction = thumbIndexAnim.value.coerceIn(0f, items.lastIndex.toFloat())
        val highlightedIndex = if (isDragging) {
            currentFraction.roundToInt().coerceIn(0, items.lastIndex)
        } else {
            safeSelectedIndex
        }

        val effectiveVelocityPx = if (isDragging) {
            dragVelocityPx
        } else {
            thumbIndexAnim.velocity * slotWidthPx
        }
        val stretch = (abs(effectiveVelocityPx) / 2600f).coerceIn(0f, 0.11f)
        val scaleX = 1f + stretch
        val scaleY = 1f / sqrt(scaleX)

        val thumbOffsetX = innerPadPx + currentFraction * slotWidthPx

        // Sliding Liquid Glass refractive lens pill thumb
        Box(
            modifier = Modifier
                .align(Alignment.CenterStart)
                .offset { IntOffset(thumbOffsetX.roundToInt(), 0) }
                .width(slotWidthDp)
                .height(thumbHeight)
                .graphicsLayer {
                    this.scaleX = scaleX
                    this.scaleY = scaleY
                    transformOrigin = TransformOrigin.Center
                }
                .liquidGlassSurface(
                    shape = CircleShape,
                    style = GlassSurfaceStyle.BUTTON,
                    cornerRadiusDp = thumbHeight / 2,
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
                                resolvedAccent.copy(alpha = 0.20f),
                                Color.White.copy(alpha = 0.85f)
                            )
                        } else {
                            listOf(
                                Color.White.copy(alpha = if (isDragging) 0.68f else 0.50f),
                                resolvedAccent.copy(alpha = 0.24f),
                                Color.White.copy(alpha = if (isDragging) 0.44f else 0.30f)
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
        )

        // Foreground labels & indicators sitting cleanly over the sliding pill
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPad),
            verticalAlignment = Alignment.CenterVertically
        ) {
            items.forEachIndexed { index, item ->
                val isSelected = index == safeSelectedIndex
                val isHighlighted = index == highlightedIndex
                val tag = itemTestTag(index, item)
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .semantics {
                            role = Role.Tab
                            selected = isSelected
                            onClick {
                                if (index != safeSelectedIndex) {
                                    onSelectIndex(index)
                                }
                                true
                            }
                        }
                        .then(if (tag.isNotEmpty()) Modifier.testTag(tag) else Modifier),
                    contentAlignment = Alignment.Center
                ) {
                    itemContent(item, isSelected, isHighlighted)
                }
            }
        }
    }
}
