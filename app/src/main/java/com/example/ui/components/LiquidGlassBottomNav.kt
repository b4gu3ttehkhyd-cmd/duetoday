package com.example.ui.components

import android.graphics.RuntimeShader
import android.os.Build
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredHeight
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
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
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.AppThemeConfig
import com.example.ui.theme.LIQUID_OPTICS_AGSL
import com.example.ui.theme.LocalAppThemeConfig
import com.example.ui.theme.SharedLightDir
import com.example.ui.theme.computeLeadingEdgeStretchBounds
import com.example.ui.theme.rememberReducedMotionEnabled
import kotlinx.coroutines.launch
import kotlin.math.roundToInt


data class LiquidGlassNavItem<T>(
    val id: T,
    val labelRes: Int,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    val testTag: String,
    val showBadge: Boolean = false
)

@Composable
fun <T> LiquidGlassBottomNav(
    items: List<LiquidGlassNavItem<T>>,
    selectedId: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
    externalPageFraction: Float? = null,
    onDraggingChange: (Boolean) -> Unit = {}
) {
    if (items.isEmpty()) return

    val colorScheme = MaterialTheme.colorScheme
    val themeConfig = LocalAppThemeConfig.current
    val isLightMode = themeConfig.isLightSurface
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val reducedMotion = rememberReducedMotionEnabled()

    val selectedIndex = remember(items, selectedId) {
        items.indexOfFirst { it.id == selectedId }.coerceAtLeast(0)
    }

    val latestItems by rememberUpdatedState(items)
    val latestSelectedIndex by rememberUpdatedState(selectedIndex)
    val latestOnSelect by rememberUpdatedState(onSelect)
    val latestOnDraggingChange by rememberUpdatedState(onDraggingChange)

    // Spring-animated floating bubble position in fractional tab units [0 .. items.lastIndex]
    val bubbleIndexAnim = remember { Animatable(selectedIndex.toFloat()) }
    var isDragging by remember { mutableStateOf(false) }
    var dragVelocityPx by remember { mutableFloatStateOf(0f) }
    var lastHapticIndex by remember { mutableIntStateOf(selectedIndex) }

    // Matches the snippet's stiffness = 340, damping = 26 (dampingRatio ≈ 0.705)
    val lensSpring = remember {
        spring<Float>(
            dampingRatio = 0.64f,
            stiffness = 340f
        )
    }

    LaunchedEffect(externalPageFraction, isDragging) {
        if (!isDragging && externalPageFraction != null) {
            val clamped = externalPageFraction.coerceIn(0f, items.lastIndex.toFloat())
            bubbleIndexAnim.snapTo(clamped)
            lastHapticIndex = clamped.roundToInt().coerceIn(0, items.lastIndex)
        }
    }

    LaunchedEffect(selectedIndex, externalPageFraction == null, reducedMotion) {
        if (!isDragging && externalPageFraction == null) {
            lastHapticIndex = selectedIndex
            if (reducedMotion) {
                bubbleIndexAnim.snapTo(selectedIndex.toFloat())
            } else {
                bubbleIndexAnim.animateTo(
                    targetValue = selectedIndex.toFloat(),
                    animationSpec = lensSpring
                )
            }
        }
    }

    val config = LocalConfiguration.current
    val vwPx = with(density) { config.screenWidthDp.dp.toPx() }.coerceAtLeast(1f)
    val vhPx = with(density) { config.screenHeightDp.dp.toPx() }.coerceAtLeast(1f)
    val gridPx = with(density) { 48.dp.toPx() }
    var dockWinX by remember { mutableFloatStateOf(0f) }
    var dockWinY by remember { mutableFloatStateOf(0f) }

    // Prepare exact Liquid Optics AGSL RuntimeShaders on Android 13+ (API 33+)
    val dockShader = remember {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            runCatching { RuntimeShader(LIQUID_OPTICS_AGSL) }.getOrNull()
        } else {
            null
        }
    }
    val bubbleShader = remember {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            runCatching { RuntimeShader(LIQUID_OPTICS_AGSL) }.getOrNull()
        } else {
            null
        }
    }

    val dockTint = themeConfig.glassTintColor
    val bubbleTint = themeConfig.glassTintColor
    val accentTint = themeConfig.accentColor
    val inactiveInk = themeConfig.onBackgroundColor.copy(alpha = 0.62f)
    val activeInk = themeConfig.readableAccentOnSurface

    val dockHeight = 64.dp
    val innerPad = 5.dp
    val innerPadPx = with(density) { innerPad.toPx() }
    val bubbleHeightPx = with(density) { (dockHeight - innerPad * 2).toPx() }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 12.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 520.dp)
                .height(dockHeight)
                .onGloballyPositioned { coords ->
                    val pos = coords.positionInWindow()
                    dockWinX = pos.x
                    dockWinY = pos.y
                }
                .shadow(
                    elevation = if (isLightMode) 14.dp else 20.dp,
                    shape = CircleShape,
                    ambientColor = Color.Black.copy(alpha = if (isLightMode) 0.16f else 0.55f),
                    spotColor = Color.Black.copy(alpha = if (isLightMode) 0.22f else 0.65f)
                )
                .clip(CircleShape)
                .pointerInput(Unit) {
                    detectTapGestures { offset ->
                        val currentItems = latestItems
                        if (currentItems.isEmpty()) return@detectTapGestures
                        val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                        val tabWidth = trackWidth / currentItems.size
                        val idx = ((offset.x - innerPadPx) / tabWidth)
                            .toInt()
                            .coerceIn(0, currentItems.lastIndex)
                        if (idx != latestSelectedIndex) {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            latestOnSelect(currentItems[idx].id)
                        }
                    }
                }
                .pointerInput(Unit) {
                    detectHorizontalDragGestures(
                        onDragStart = { startOffset ->
                            val currentItems = latestItems
                            if (currentItems.isEmpty()) return@detectHorizontalDragGestures
                            isDragging = true
                            latestOnDraggingChange(true)
                            dragVelocityPx = 0f
                            val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                            val tabWidth = trackWidth / currentItems.size
                            val targetIdx = ((startOffset.x - innerPadPx) / tabWidth - 0.5f)
                                .coerceIn(0f, currentItems.lastIndex.toFloat())
                            val nearest = targetIdx.roundToInt().coerceIn(0, currentItems.lastIndex)
                            if (nearest != lastHapticIndex) {
                                lastHapticIndex = nearest
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                if (nearest != latestSelectedIndex) {
                                    latestOnSelect(currentItems[nearest].id)
                                }
                            }
                            scope.launch {
                                bubbleIndexAnim.snapTo(targetIdx)
                            }
                        },
                        onHorizontalDrag = { change, dragAmount ->
                            val currentItems = latestItems
                            if (currentItems.isEmpty()) return@detectHorizontalDragGestures
                            change.consume()
                            val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                            val tabWidth = trackWidth / currentItems.size
                            dragVelocityPx = dragAmount * 48f
                            val nextVal = (bubbleIndexAnim.value + dragAmount / tabWidth)
                                .coerceIn(0f, currentItems.lastIndex.toFloat())
                            val nearest = nextVal.roundToInt().coerceIn(0, currentItems.lastIndex)
                            if (nearest != lastHapticIndex) {
                                lastHapticIndex = nearest
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                if (nearest != latestSelectedIndex) {
                                    latestOnSelect(currentItems[nearest].id)
                                }
                            }
                            scope.launch {
                                bubbleIndexAnim.snapTo(nextVal)
                            }
                        },
                        onDragEnd = {
                            val currentItems = latestItems
                            isDragging = false
                            latestOnDraggingChange(false)
                            dragVelocityPx = 0f
                            if (currentItems.isEmpty()) return@detectHorizontalDragGestures
                            val snapped = bubbleIndexAnim.value
                                .roundToInt()
                                .coerceIn(0, currentItems.lastIndex)
                            if (snapped != latestSelectedIndex) {
                                latestOnSelect(currentItems[snapped].id)
                            }
                            scope.launch {
                                bubbleIndexAnim.animateTo(
                                    targetValue = snapped.toFloat(),
                                    animationSpec = lensSpring
                                )
                            }
                        },
                        onDragCancel = {
                            isDragging = false
                            latestOnDraggingChange(false)
                            dragVelocityPx = 0f
                            scope.launch {
                                bubbleIndexAnim.animateTo(
                                    targetValue = latestSelectedIndex.toFloat(),
                                    animationSpec = lensSpring
                                )
                            }
                        }
                    )
                }
        ) {
            val dockWidthPx = constraints.maxWidth.toFloat().coerceAtLeast(1f)
            val trackWidthPx = (dockWidthPx - innerPadPx * 2f).coerceAtLeast(1f)
            val tabWidthPx = trackWidthPx / items.size
            val tabWidthDp = with(density) { tabWidthPx.toDp() }
            val trackWidthDp = with(density) { trackWidthPx.toDp() }

            // Compute live liquid velocity & front-edge-leading stretch/squash
            val effectiveVelocityPx = if (isDragging) {
                dragVelocityPx
            } else {
                bubbleIndexAnim.velocity * tabWidthPx
            }
            val leadingBounds = computeLeadingEdgeStretchBounds(
                baseStartPx = innerPadPx + bubbleIndexAnim.value * tabWidthPx,
                baseLengthPx = tabWidthPx,
                minTrackPx = innerPadPx,
                maxTrackPx = (dockWidthPx - innerPadPx).coerceAtLeast(innerPadPx + 1f),
                velocityPxPerSec = effectiveVelocityPx,
                maxStretchFraction = 0.24f,
                reducedMotion = reducedMotion
            )
            val bubbleCurrentWidthPx = leadingBounds.lengthPx
            val bubbleCurrentHeightPx = bubbleHeightPx * leadingBounds.crossScale
            val bubbleLeftPx = leadingBounds.startPx
            val bubbleTopPx = innerPadPx + (bubbleHeightPx - bubbleCurrentHeightPx) * 0.5f
            val bubbleTrackLeftPx = bubbleLeftPx - innerPadPx

            // Layer 1: Outer Liquid Glass Capsule Surface (exact Liquid Optics AGSL shader on API 33+)
            Canvas(modifier = Modifier.fillMaxSize()) {
                drawLiquidGlassSurface(
                    shader = dockShader,
                    winX = dockWinX,
                    winY = dockWinY,
                    vwPx = vwPx,
                    vhPx = vhPx,
                    gridPx = gridPx,
                    isLightMode = isLightMode,
                    isBubble = false,
                    tint = dockTint,
                    accent = accentTint,
                    themeConfig = themeConfig
                )
            }

            // Layer 2: Base Tab Track (masked out underneath the sliding lens bubble)
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPad)
                    .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                    .drawWithContent {
                        drawContent()
                        // Punch soft-edged optical mask under the sliding lens bubble so icons don't double up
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
                    val label = stringResource(item.labelRes)
                    val isSelected = index == selectedIndex
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .testTag(item.testTag)
                            .semantics(mergeDescendants = true) {
                                role = Role.Tab
                                selected = isSelected
                                contentDescription = label
                                onClick(label = label) {
                                    onSelect(item.id)
                                    true
                                }
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        LiquidGlassTabVisual(
                            label = label,
                            icon = item.unselectedIcon,
                            tint = inactiveInk,
                            fontWeight = FontWeight.Medium,
                            showBadge = item.showBadge,
                            badgeColor = colorScheme.tertiary
                        )
                    }
                }
            }

            // Layer 3: Sliding Refractive Glass Lens Bubble + Magnified Inner Track
            val bubbleWidthDp = with(density) { bubbleCurrentWidthPx.toDp() }
            val bubbleHeightDp = with(density) { bubbleCurrentHeightPx.toDp() }
            val lensScale = 1.13f

            Box(
                modifier = Modifier
                    .offset {
                        IntOffset(
                            x = bubbleLeftPx.roundToInt(),
                            y = bubbleTopPx.roundToInt()
                        )
                    }
                    .size(width = bubbleWidthDp, height = bubbleHeightDp)
                    .clip(CircleShape)
            ) {
                // Refractive optical bubble shader (live 1.32x lens magnification & RGB dispersion)
                Canvas(modifier = Modifier.fillMaxSize()) {
                    drawLiquidGlassSurface(
                        shader = bubbleShader,
                        winX = dockWinX + bubbleLeftPx,
                        winY = dockWinY + bubbleTopPx,
                        vwPx = vwPx,
                        vhPx = vhPx,
                        gridPx = gridPx,
                        isLightMode = isLightMode,
                        isBubble = true,
                        tint = bubbleTint,
                        accent = accentTint,
                        themeConfig = themeConfig
                    )
                }

                // Magnified tab track aligned to the dock coordinate space and scaled around bubble center
                val pivotFractionX = ((bubbleTrackLeftPx + bubbleCurrentWidthPx * 0.5f) / trackWidthPx)
                    .coerceIn(0f, 1f)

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
                        val label = stringResource(item.labelRes)
                        Box(
                            modifier = Modifier
                                .width(tabWidthDp)
                                .fillMaxHeight(),
                            contentAlignment = Alignment.Center
                        ) {
                            LiquidGlassTabVisual(
                                label = label,
                                icon = item.selectedIcon,
                                tint = activeInk,
                                fontWeight = FontWeight.Bold,
                                showBadge = item.showBadge,
                                badgeColor = colorScheme.tertiary
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * Floating vertical Liquid Glass navigation rail for tablets & foldables.
 *
 * Mirrors [LiquidGlassBottomNav] with a vertically centered capsule pill,
 * tap & vertical drag-to-scrub gesture physics, area-preserving liquid stretch/squash,
 * base-track punch-out masking, and a live magnifying optical glass lens bubble.
 */
@Composable
fun <T> LiquidGlassNavRail(
    items: List<LiquidGlassNavItem<T>>,
    selectedId: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
    externalPageFraction: Float? = null,
    onDraggingChange: (Boolean) -> Unit = {}
) {
    if (items.isEmpty()) return

    val colorScheme = MaterialTheme.colorScheme
    val themeConfig = LocalAppThemeConfig.current
    val isLightMode = themeConfig.isLightSurface
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val reducedMotion = rememberReducedMotionEnabled()

    val selectedIndex = remember(items, selectedId) {
        items.indexOfFirst { it.id == selectedId }.coerceAtLeast(0)
    }

    val latestItems by rememberUpdatedState(items)
    val latestSelectedIndex by rememberUpdatedState(selectedIndex)
    val latestOnSelect by rememberUpdatedState(onSelect)
    val latestOnDraggingChange by rememberUpdatedState(onDraggingChange)

    val bubbleIndexAnim = remember { Animatable(selectedIndex.toFloat()) }
    var isDragging by remember { mutableStateOf(false) }
    var dragVelocityPx by remember { mutableFloatStateOf(0f) }
    var lastHapticIndex by remember { mutableIntStateOf(selectedIndex) }

    val lensSpring = remember {
        spring<Float>(
            dampingRatio = 0.64f,
            stiffness = 340f
        )
    }

    LaunchedEffect(externalPageFraction, isDragging) {
        if (!isDragging && externalPageFraction != null) {
            val clamped = externalPageFraction.coerceIn(0f, items.lastIndex.toFloat())
            bubbleIndexAnim.snapTo(clamped)
            lastHapticIndex = clamped.roundToInt().coerceIn(0, items.lastIndex)
        }
    }

    LaunchedEffect(selectedIndex, externalPageFraction == null, reducedMotion) {
        if (!isDragging && externalPageFraction == null) {
            lastHapticIndex = selectedIndex
            if (reducedMotion) {
                bubbleIndexAnim.snapTo(selectedIndex.toFloat())
            } else {
                bubbleIndexAnim.animateTo(
                    targetValue = selectedIndex.toFloat(),
                    animationSpec = lensSpring
                )
            }
        }
    }

    val config = LocalConfiguration.current
    val vwPx = with(density) { config.screenWidthDp.dp.toPx() }.coerceAtLeast(1f)
    val vhPx = with(density) { config.screenHeightDp.dp.toPx() }.coerceAtLeast(1f)
    val gridPx = with(density) { 48.dp.toPx() }
    var railWinX by remember { mutableFloatStateOf(0f) }
    var railWinY by remember { mutableFloatStateOf(0f) }

    val railShader = remember {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            runCatching { RuntimeShader(LIQUID_OPTICS_AGSL) }.getOrNull()
        } else {
            null
        }
    }
    val bubbleShader = remember {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            runCatching { RuntimeShader(LIQUID_OPTICS_AGSL) }.getOrNull()
        } else {
            null
        }
    }

    val dockTint = themeConfig.glassTintColor
    val bubbleTint = themeConfig.glassTintColor
    val accentTint = themeConfig.accentColor
    val inactiveInk = themeConfig.onBackgroundColor.copy(alpha = 0.62f)
    val activeInk = themeConfig.readableAccentOnSurface

    val railWidth = 76.dp
    val innerPad = 6.dp
    val innerPadPx = with(density) { innerPad.toPx() }
    val bubbleBaseWidthPx = with(density) { (railWidth - innerPad * 2).toPx() }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxHeight()
            .padding(start = 12.dp, end = 6.dp, top = 12.dp, bottom = 12.dp),
        contentAlignment = Alignment.Center
    ) {
        val preferredHeight = (items.size * 68).dp + innerPad * 2
        val railHeight = preferredHeight.coerceAtMost(maxHeight.coerceAtLeast(240.dp))

        BoxWithConstraints(
            modifier = Modifier
                .width(railWidth)
                .height(railHeight)
                .onGloballyPositioned { coords ->
                    val pos = coords.positionInWindow()
                    railWinX = pos.x
                    railWinY = pos.y
                }
                .shadow(
                    elevation = if (isLightMode) 14.dp else 20.dp,
                    shape = CircleShape,
                    ambientColor = Color.Black.copy(alpha = if (isLightMode) 0.16f else 0.55f),
                    spotColor = Color.Black.copy(alpha = if (isLightMode) 0.22f else 0.65f)
                )
                .clip(CircleShape)
                .pointerInput(Unit) {
                    detectTapGestures { offset ->
                        val currentItems = latestItems
                        if (currentItems.isEmpty()) return@detectTapGestures
                        val trackHeight = (size.height - innerPadPx * 2f).coerceAtLeast(1f)
                        val tabHeight = trackHeight / currentItems.size
                        val idx = ((offset.y - innerPadPx) / tabHeight)
                            .toInt()
                            .coerceIn(0, currentItems.lastIndex)
                        if (idx != latestSelectedIndex) {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            latestOnSelect(currentItems[idx].id)
                        }
                    }
                }
                .pointerInput(Unit) {
                    detectVerticalDragGestures(
                        onDragStart = { startOffset ->
                            val currentItems = latestItems
                            if (currentItems.isEmpty()) return@detectVerticalDragGestures
                            isDragging = true
                            latestOnDraggingChange(true)
                            dragVelocityPx = 0f
                            val trackHeight = (size.height - innerPadPx * 2f).coerceAtLeast(1f)
                            val tabHeight = trackHeight / currentItems.size
                            val targetIdx = ((startOffset.y - innerPadPx) / tabHeight - 0.5f)
                                .coerceIn(0f, currentItems.lastIndex.toFloat())
                            val nearest = targetIdx.roundToInt().coerceIn(0, currentItems.lastIndex)
                            if (nearest != lastHapticIndex) {
                                lastHapticIndex = nearest
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                if (nearest != latestSelectedIndex) {
                                    latestOnSelect(currentItems[nearest].id)
                                }
                            }
                            scope.launch {
                                bubbleIndexAnim.snapTo(targetIdx)
                            }
                        },
                        onVerticalDrag = { change, dragAmount ->
                            val currentItems = latestItems
                            if (currentItems.isEmpty()) return@detectVerticalDragGestures
                            change.consume()
                            val trackHeight = (size.height - innerPadPx * 2f).coerceAtLeast(1f)
                            val tabHeight = trackHeight / currentItems.size
                            dragVelocityPx = dragAmount * 48f
                            val nextVal = (bubbleIndexAnim.value + dragAmount / tabHeight)
                                .coerceIn(0f, currentItems.lastIndex.toFloat())
                            val nearest = nextVal.roundToInt().coerceIn(0, currentItems.lastIndex)
                            if (nearest != lastHapticIndex) {
                                lastHapticIndex = nearest
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                if (nearest != latestSelectedIndex) {
                                    latestOnSelect(currentItems[nearest].id)
                                }
                            }
                            scope.launch {
                                bubbleIndexAnim.snapTo(nextVal)
                            }
                        },
                        onDragEnd = {
                            val currentItems = latestItems
                            isDragging = false
                            latestOnDraggingChange(false)
                            dragVelocityPx = 0f
                            if (currentItems.isEmpty()) return@detectVerticalDragGestures
                            val snapped = bubbleIndexAnim.value
                                .roundToInt()
                                .coerceIn(0, currentItems.lastIndex)
                            if (snapped != latestSelectedIndex) {
                                latestOnSelect(currentItems[snapped].id)
                            }
                            scope.launch {
                                bubbleIndexAnim.animateTo(
                                    targetValue = snapped.toFloat(),
                                    animationSpec = lensSpring
                                )
                            }
                        },
                        onDragCancel = {
                            isDragging = false
                            latestOnDraggingChange(false)
                            dragVelocityPx = 0f
                            scope.launch {
                                bubbleIndexAnim.animateTo(
                                    targetValue = latestSelectedIndex.toFloat(),
                                    animationSpec = lensSpring
                                )
                            }
                        }
                    )
                }
        ) {
            val railHeightPx = constraints.maxHeight.toFloat().coerceAtLeast(1f)
            val trackHeightPx = (railHeightPx - innerPadPx * 2f).coerceAtLeast(1f)
            val tabHeightPx = trackHeightPx / items.size
            val tabHeightDp = with(density) { tabHeightPx.toDp() }
            val trackHeightDp = with(density) { trackHeightPx.toDp() }

            // Live vertical liquid velocity & front-edge-leading stretch/squash
            val effectiveVelocityPx = if (isDragging) {
                dragVelocityPx
            } else {
                bubbleIndexAnim.velocity * tabHeightPx
            }
            val leadingBounds = computeLeadingEdgeStretchBounds(
                baseStartPx = innerPadPx + bubbleIndexAnim.value * tabHeightPx,
                baseLengthPx = tabHeightPx,
                minTrackPx = innerPadPx,
                maxTrackPx = (railHeightPx - innerPadPx).coerceAtLeast(innerPadPx + 1f),
                velocityPxPerSec = effectiveVelocityPx,
                maxStretchFraction = 0.24f,
                reducedMotion = reducedMotion
            )
            val bubbleCurrentHeightPx = leadingBounds.lengthPx
            val bubbleCurrentWidthPx = bubbleBaseWidthPx * leadingBounds.crossScale
            val bubbleTopPx = leadingBounds.startPx
            val bubbleLeftPx = innerPadPx + (bubbleBaseWidthPx - bubbleCurrentWidthPx) * 0.5f
            val bubbleTrackTopPx = bubbleTopPx - innerPadPx

            // Layer 1: Outer Liquid Glass Vertical Capsule Surface
            Canvas(modifier = Modifier.fillMaxSize()) {
                drawLiquidGlassSurface(
                    shader = railShader,
                    winX = railWinX,
                    winY = railWinY,
                    vwPx = vwPx,
                    vhPx = vhPx,
                    gridPx = gridPx,
                    isLightMode = isLightMode,
                    isBubble = false,
                    tint = dockTint,
                    accent = accentTint,
                    themeConfig = themeConfig
                )
            }

            // Layer 2: Base Vertical Tab Column (punched out cleanly underneath the sliding lens)
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPad)
                    .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                    .drawWithContent {
                        drawContent()
                        val maskStart = (bubbleTrackTopPx - 2f).coerceAtLeast(0f)
                        val maskHeight = (bubbleCurrentHeightPx + 4f).coerceAtLeast(1f)
                        val maskRadius = minOf(size.width, maskHeight) * 0.5f
                        drawRoundRect(
                            color = Color.Transparent,
                            topLeft = Offset(0f, maskStart),
                            size = Size(size.width, maskHeight),
                            cornerRadius = CornerRadius(maskRadius, maskRadius),
                            blendMode = BlendMode.Clear
                        )
                    },
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                items.forEachIndexed { index, item ->
                    val label = stringResource(item.labelRes)
                    val isSelected = index == selectedIndex
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f)
                            .testTag(item.testTag)
                            .semantics(mergeDescendants = true) {
                                role = Role.Tab
                                selected = isSelected
                                contentDescription = label
                                onClick(label = label) {
                                    latestOnSelect(item.id)
                                    true
                                }
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        LiquidGlassTabVisual(
                            label = label,
                            icon = item.unselectedIcon,
                            tint = inactiveInk,
                            fontWeight = FontWeight.Medium,
                            showBadge = item.showBadge,
                            badgeColor = colorScheme.tertiary
                        )
                    }
                }
            }

            // Layer 3: Sliding Magnifying Refractive Glass Lens Bubble + Magnified Inner Column
            val bubbleWidthDp = with(density) { bubbleCurrentWidthPx.toDp() }
            val bubbleHeightDp = with(density) { bubbleCurrentHeightPx.toDp() }
            val lensScale = if (isDragging) 1.16f else 1.13f

            Box(
                modifier = Modifier
                    .offset {
                        IntOffset(
                            x = bubbleLeftPx.roundToInt(),
                            y = bubbleTopPx.roundToInt()
                        )
                    }
                    .size(width = bubbleWidthDp, height = bubbleHeightDp)
                    .clip(CircleShape)
            ) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    drawLiquidGlassSurface(
                        shader = bubbleShader,
                        winX = railWinX + bubbleLeftPx,
                        winY = railWinY + bubbleTopPx,
                        vwPx = vwPx,
                        vhPx = vhPx,
                        gridPx = gridPx,
                        isLightMode = isLightMode,
                        isBubble = true,
                        tint = bubbleTint,
                        accent = accentTint,
                        themeConfig = themeConfig
                    )
                }

                val pivotFractionY = ((bubbleTrackTopPx + bubbleCurrentHeightPx * 0.5f) / trackHeightPx)
                    .coerceIn(0f, 1f)

                Column(
                    modifier = Modifier
                        .wrapContentHeight(align = Alignment.Top, unbounded = true)
                        .requiredHeight(trackHeightDp)
                        .fillMaxWidth()
                        .graphicsLayer {
                            translationY = -bubbleTrackTopPx
                            transformOrigin = TransformOrigin(0.5f, pivotFractionY)
                            scaleX = lensScale
                            scaleY = lensScale
                        },
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    items.forEach { item ->
                        val label = stringResource(item.labelRes)
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(tabHeightDp),
                            contentAlignment = Alignment.Center
                        ) {
                            LiquidGlassTabVisual(
                                label = label,
                                icon = item.selectedIcon,
                                tint = activeInk,
                                fontWeight = FontWeight.Bold,
                                showBadge = item.showBadge,
                                badgeColor = colorScheme.tertiary
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LiquidGlassTabVisual(
    label: String,
    icon: ImageVector,
    tint: Color,
    fontWeight: FontWeight,
    showBadge: Boolean,
    badgeColor: Color
) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically),
        modifier = Modifier.padding(horizontal = 2.dp)
    ) {
        BadgedBox(
            badge = {
                if (showBadge) {
                    Badge(containerColor = badgeColor)
                }
            }
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(19.dp)
            )
        }
        Text(
            text = label,
            color = tint,
            fontSize = 10.sp,
            lineHeight = 12.sp,
            fontWeight = fontWeight,
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis
        )
    }
}

private fun DrawScope.drawLiquidGlassSurface(
    shader: RuntimeShader?,
    winX: Float,
    winY: Float,
    vwPx: Float,
    vhPx: Float,
    gridPx: Float,
    isLightMode: Boolean,
    isBubble: Boolean,
    tint: Color,
    accent: Color,
    themeConfig: AppThemeConfig
) {
    val bgBase = themeConfig.backgroundColor
    val ambientGlow = themeConfig.ambientGlowColor
    val tintDensity = themeConfig.glassTintIntensity

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && shader != null) {
        val w = size.width.coerceAtLeast(1f)
        val h = size.height.coerceAtLeast(1f)
        val pillRadiusPx = minOf(w, h) * 0.5f
        shader.setFloatUniform("uSize", w, h)
        shader.setFloatUniform("uRect", winX / vwPx, winY / vhPx, w / vwPx, h / vhPx)
        shader.setFloatUniform("uViewport", vwPx, vhPx)
        shader.setFloatUniform("uGridPx", gridPx)
        shader.setFloatUniform("uRadiusPx", pillRadiusPx)
        shader.setFloatUniform("uLightMode", if (isLightMode) 1f else 0f)
        shader.setFloatUniform("uSurfaceType", if (isBubble) 1f else 0f)
        shader.setFloatUniform("uZoom", if (isBubble) 1.24f else 1.0f)
        shader.setFloatUniform("uMinRim", if (isBubble) 0.42f else 0.22f)
        shader.setFloatUniform("uVeil", if (isBubble) 0.04f else 0.24f)
        shader.setFloatUniform("uAccentMix", 0.0f)
        shader.setFloatUniform("uTint", tint.red, tint.green, tint.blue)
        shader.setFloatUniform("uAccent", accent.red, accent.green, accent.blue)
        shader.setFloatUniform("uBgBase", bgBase.red, bgBase.green, bgBase.blue)
        shader.setFloatUniform("uAmbientGlow", ambientGlow.red, ambientGlow.green, ambientGlow.blue)
        shader.setFloatUniform("uTintDensity", tintDensity)
        shader.setFloatUniform(
            "uLightDir",
            SharedLightDir.first,
            SharedLightDir.second,
            SharedLightDir.third
        )
        drawRect(brush = ShaderBrush(shader))
        return
    }

    // Multi-layer optical glass fallback for API 24–32
    val pillR = minOf(size.width, size.height) * 0.5f
    val radius = CornerRadius(pillR, pillR)
    val baseFill = if (isBubble) {
        Brush.verticalGradient(
            colors = if (isLightMode) {
                listOf(
                    Color.White.copy(alpha = 0.88f),
                    accent.copy(alpha = 0.14f),
                    Color.White.copy(alpha = 0.62f)
                )
            } else {
                listOf(
                    tint.copy(alpha = 0.14f),
                    accent.copy(alpha = 0.10f),
                    tint.copy(alpha = 0.30f)
                )
            }
        )
    } else {
        Brush.verticalGradient(
            colors = if (isLightMode) {
                listOf(
                    themeConfig.surfaceColor.copy(alpha = 0.94f),
                    themeConfig.surfaceVariantColor.copy(alpha = 0.88f)
                )
            } else {
                listOf(
                    themeConfig.surfaceColor.copy(alpha = 0.88f),
                    themeConfig.backgroundColor.copy(alpha = 0.84f)
                )
            }
        )
    }

    drawRoundRect(
        brush = baseFill,
        cornerRadius = radius
    )

    // Top-left specular caustic highlight
    drawRoundRect(
        brush = Brush.radialGradient(
            colors = listOf(
                Color.White.copy(alpha = if (isBubble) (if (isLightMode) 0.55f else 0.30f) else (if (isLightMode) 0.35f else 0.14f)),
                Color.Transparent
            ),
            center = Offset(size.width * 0.25f, size.height * 0.12f),
            radius = maxOf(size.width, size.height) * 0.65f
        ),
        cornerRadius = radius
    )

    // Chromatic rim + Fresnel edge border
    val strokeWidth = if (isBubble) 1.35.dp.toPx() else 1.dp.toPx()
    val borderBrush = Brush.linearGradient(
        colors = if (isLightMode) {
            listOf(
                Color.White.copy(alpha = 0.95f),
                accent.copy(alpha = if (isBubble) 0.35f else 0.18f),
                Color.Black.copy(alpha = 0.10f),
                Color.White.copy(alpha = 0.72f)
            )
        } else {
            listOf(
                Color.White.copy(alpha = if (isBubble) 0.58f else 0.30f),
                accent.copy(alpha = if (isBubble) 0.42f else 0.20f),
                Color.White.copy(alpha = 0.08f),
                Color.White.copy(alpha = if (isBubble) 0.38f else 0.18f)
            )
        },
        start = Offset(0f, 0f),
        end = Offset(size.width, size.height)
    )
    val strokeRadius = ((minOf(size.width, size.height) - strokeWidth) * 0.5f).coerceAtLeast(0f)
    drawRoundRect(
        brush = borderBrush,
        topLeft = Offset(strokeWidth * 0.5f, strokeWidth * 0.5f),
        size = Size(size.width - strokeWidth, size.height - strokeWidth),
        cornerRadius = CornerRadius(strokeRadius, strokeRadius),
        style = Stroke(width = strokeWidth)
    )
}
