package com.example.ui.components

import android.graphics.RuntimeShader
import android.os.Build
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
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
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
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
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Optical liquid-glass shader written in AGSL (Android 13+ / API 33+).
 * Recreates the signed-distance capsule bevel, Fresnel rim, directional specular gleam,
 * chromatic RGB edge dispersion, and caustic bounce from the Liquid Glass specification.
 */
private const val LIQUID_GLASS_AGSL = """
uniform float2 uSize;
uniform float uLightMode;
uniform float uSurfaceType;
uniform float4 uTint;
uniform float4 uAccent;
uniform float3 uLightDir;

float smax(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / max(k, 0.0005);
    return max(a, b) + h * h * k * 0.25;
}

float sdCapsule(float2 p, float2 b, float rd) {
    float2 q = abs(p) - b + rd;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - rd;
}

float sdCapsuleSmooth(float2 p, float2 b, float rd, float k) {
    float2 q = abs(p) - b + rd;
    return min(smax(q.x, q.y, k), 0.0) + length(max(q, 0.0)) - rd;
}

half4 main(float2 fragCoord) {
    float2 safeSize = max(uSize, float2(1.0, 1.0));
    float2 v = fragCoord / safeSize;
    float aspect = safeSize.x / safeSize.y;
    float2 p = (v - 0.5) * float2(aspect, 1.0);
    float2 halfBox = float2(aspect * 0.5, 0.5);
    float rd = min(0.48, aspect * 0.48);
    float isBubble = step(0.5, uSurfaceType);
    float inset = mix(0.012, 0.016, isBubble);
    float2 hb = halfBox - inset;

    float d = sdCapsule(p, hb, rd);
    float alphaEdge = 1.0 - smoothstep(-0.012, 0.012, d);
    if (alphaEdge <= 0.001) {
        return half4(0.0);
    }

    float minDim = min(safeSize.x, safeSize.y);
    float bevelWidth = mix(6.0, min(24.0, minDim * 0.44), 0.92) / safeSize.y;
    float ed = clamp(-d / max(bevelWidth, 0.02), 0.0, 1.0);

    float sk = max(rd * 0.72, bevelWidth * 0.9);
    float eps = 0.004;
    float d0 = sdCapsuleSmooth(p, hb, rd, sk);
    float2 grad = float2(
        sdCapsuleSmooth(p + float2(eps, 0.0), hb, rd, sk) - d0,
        sdCapsuleSmooth(p + float2(0.0, eps), hb, rd, sk) - d0
    );
    float gl = length(grad);
    grad = gl > 0.0001 ? (grad / gl) : float2(0.0);

    float slope = pow(1.0 - ed, 1.2) * (1.0 - smoothstep(0.66, 1.0, ed)) * 0.92;
    float3 N = normalize(float3(grad * slope, sqrt(max(0.08, 1.0 - slope * slope))));
    float3 V = float3(0.0, 0.0, 1.0);
    float3 L = normalize(uLightDir);
    float3 H = normalize(L + V);

    // Base translucent glass body with subtle vertical depth gradient
    float3 baseCol = uTint.rgb;
    float verticalShade = mix(1.08, 0.92, v.y);
    baseCol *= verticalShade;

    // Chromatic RGB dispersion along the refractive bevel
    float dispFactor = (1.0 - ed) * (1.0 - smoothstep(0.45, 0.95, ed)) * mix(0.10, 0.20, isBubble);
    float3 prism = float3(
        clamp(-grad.x * 0.7 - grad.y * 0.4, 0.0, 1.0),
        clamp(abs(grad.y) * 0.55, 0.0, 1.0),
        clamp(grad.x * 0.7 + grad.y * 0.4, 0.0, 1.0)
    );
    float3 dispersionTint = mix(prism * 0.95 + uAccent.rgb * 0.35, prism * 0.55 + uAccent.rgb * 0.25, uLightMode);
    baseCol += dispersionTint * dispFactor;

    // Accent optical tint inside the sliding lens bubble
    float bubbleGlow = isBubble * mix(0.14, 0.24, 1.0 - ed);
    baseCol = mix(baseCol, uAccent.rgb, bubbleGlow * mix(0.55, 0.34, uLightMode));

    // Specular highlight & Fresnel rim lighting
    float spec = pow(max(dot(N, H), 0.0), 56.0) * mix(0.52, 0.82, isBubble);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8) * mix(0.42, 0.58, isBubble);
    float rimBand = smoothstep(0.11, 0.0, abs(ed - 0.05));

    float3 highlightCol = mix(float3(1.0, 1.0, 1.0), float3(1.0, 0.99, 0.97), uLightMode);
    float3 rimCol = mix(float3(1.0, 1.0, 1.0), float3(0.18, 0.24, 0.34), uLightMode * 0.45);

    baseCol += highlightCol * spec;
    baseCol += highlightCol * fresnel * mix(0.48, 0.62, uLightMode);
    baseCol += rimCol * rimBand * mix(0.32, 0.46, isBubble);

    // Opposite-side internal caustic bounce
    float3 causticL = normalize(float3(-L.xy, 0.45));
    float caustic = pow(max(dot(N, causticL), 0.0), 6.0) * (1.0 - ed) * mix(0.14, 0.36, isBubble);
    baseCol += mix(uAccent.rgb, highlightCol, 0.5) * caustic;

    // Subtle edge depth darkening in light mode for crisp silhouette separation
    if (uLightMode > 0.5) {
        baseCol -= (1.0 - smoothstep(0.0, 0.22, ed)) * mix(0.05, 0.035, isBubble);
    }

    float baseAlpha = isBubble > 0.5
        ? mix(0.34, 0.62, pow(1.0 - ed, 1.25))
        : mix(0.84, 0.94, pow(1.0 - ed, 1.3));
    if (uLightMode > 0.5) {
        baseAlpha = isBubble > 0.5
            ? mix(0.44, 0.72, pow(1.0 - ed, 1.2))
            : mix(0.86, 0.95, pow(1.0 - ed, 1.3));
    }

    float finalAlpha = clamp(baseAlpha + spec * 0.32 + rimBand * 0.22, 0.0, 0.98) * alphaEdge;
    float3 premul = clamp(baseCol, 0.0, 1.0) * finalAlpha;
    return half4(premul, finalAlpha);
}
"""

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
    modifier: Modifier = Modifier
) {
    if (items.isEmpty()) return

    val colorScheme = MaterialTheme.colorScheme
    val isLightMode = colorScheme.surface.luminance() > 0.5f
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    val selectedIndex = remember(items, selectedId) {
        items.indexOfFirst { it.id == selectedId }.coerceAtLeast(0)
    }

    // Spring-animated floating bubble position in fractional tab units [0 .. items.lastIndex]
    val bubbleIndexAnim = remember { Animatable(selectedIndex.toFloat()) }
    var isDragging by remember { mutableStateOf(false) }
    var dragVelocityPx by remember { mutableFloatStateOf(0f) }
    var lastHapticIndex by remember { mutableIntStateOf(selectedIndex) }

    // Matches the snippet's stiffness = 340, damping = 26 (dampingRatio ≈ 0.705)
    val lensSpring = remember {
        spring<Float>(
            dampingRatio = 0.72f,
            stiffness = 340f
        )
    }

    LaunchedEffect(selectedIndex) {
        if (!isDragging) {
            lastHapticIndex = selectedIndex
            bubbleIndexAnim.animateTo(
                targetValue = selectedIndex.toFloat(),
                animationSpec = lensSpring
            )
        }
    }

    // Light direction matching azimuth = 300°, elevation = 38°
    val lightDir = remember {
        val az = Math.toRadians(300.0)
        val el = Math.toRadians(38.0)
        Triple(
            (cos(az) * cos(el)).toFloat(),
            (sin(az) * cos(el)).toFloat(),
            sin(el).toFloat().coerceAtLeast(0.15f)
        )
    }

    // Prepare AGSL RuntimeShaders on Android 13+ (API 33+)
    val dockShader = remember {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            runCatching { RuntimeShader(LIQUID_GLASS_AGSL) }.getOrNull()
        } else {
            null
        }
    }
    val bubbleShader = remember {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            runCatching { RuntimeShader(LIQUID_GLASS_AGSL) }.getOrNull()
        } else {
            null
        }
    }

    val dockTint = if (isLightMode) {
        colorScheme.surface.copy(alpha = 0.92f)
    } else {
        Color(0xFF141821)
    }
    val bubbleTint = if (isLightMode) {
        colorScheme.surface
    } else {
        Color(0xFF232B3A)
    }
    val accentTint = colorScheme.primary
    val inactiveInk = colorScheme.onSurfaceVariant.copy(alpha = if (isLightMode) 0.78f else 0.70f)
    val activeInk = if (isLightMode) colorScheme.primary else colorScheme.onSurface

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
                .shadow(
                    elevation = if (isLightMode) 14.dp else 20.dp,
                    shape = CircleShape,
                    ambientColor = Color.Black.copy(alpha = if (isLightMode) 0.16f else 0.55f),
                    spotColor = Color.Black.copy(alpha = if (isLightMode) 0.22f else 0.65f)
                )
                .clip(CircleShape)
                .pointerInput(items) {
                    detectTapGestures { offset ->
                        val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                        val tabWidth = trackWidth / items.size
                        val idx = ((offset.x - innerPadPx) / tabWidth)
                            .toInt()
                            .coerceIn(0, items.lastIndex)
                        if (idx != selectedIndex) {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onSelect(items[idx].id)
                        }
                    }
                }
                .pointerInput(items) {
                    detectHorizontalDragGestures(
                        onDragStart = { startOffset ->
                            isDragging = true
                            dragVelocityPx = 0f
                            val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                            val tabWidth = trackWidth / items.size
                            val targetIdx = ((startOffset.x - innerPadPx) / tabWidth - 0.5f)
                                .coerceIn(0f, items.lastIndex.toFloat())
                            scope.launch {
                                bubbleIndexAnim.snapTo(targetIdx)
                            }
                        },
                        onHorizontalDrag = { change, dragAmount ->
                            change.consume()
                            val trackWidth = (size.width - innerPadPx * 2f).coerceAtLeast(1f)
                            val tabWidth = trackWidth / items.size
                            dragVelocityPx = dragAmount * 48f
                            val nextVal = (bubbleIndexAnim.value + dragAmount / tabWidth)
                                .coerceIn(0f, items.lastIndex.toFloat())
                            val nearest = nextVal.roundToInt().coerceIn(0, items.lastIndex)
                            if (nearest != lastHapticIndex) {
                                lastHapticIndex = nearest
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            }
                            scope.launch {
                                bubbleIndexAnim.snapTo(nextVal)
                            }
                        },
                        onDragEnd = {
                            isDragging = false
                            dragVelocityPx = 0f
                            val snapped = bubbleIndexAnim.value
                                .roundToInt()
                                .coerceIn(0, items.lastIndex)
                            onSelect(items[snapped].id)
                            scope.launch {
                                bubbleIndexAnim.animateTo(
                                    targetValue = snapped.toFloat(),
                                    animationSpec = lensSpring
                                )
                            }
                        },
                        onDragCancel = {
                            isDragging = false
                            dragVelocityPx = 0f
                            scope.launch {
                                bubbleIndexAnim.animateTo(
                                    targetValue = selectedIndex.toFloat(),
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

            // Compute live liquid velocity & area-preserving stretch/squash
            val effectiveVelocityPx = if (isDragging) {
                dragVelocityPx
            } else {
                bubbleIndexAnim.velocity * tabWidthPx
            }
            val stretchGain = (abs(effectiveVelocityPx) * 0.00028f).coerceIn(0f, 0.24f)
            val scaleXStretch = 1f + stretchGain
            val scaleYSquash = 1f / sqrt(scaleXStretch)

            val bubbleBaseWidthPx = tabWidthPx
            val bubbleCurrentWidthPx = (bubbleBaseWidthPx * scaleXStretch)
                .coerceAtMost(trackWidthPx)
            val bubbleCurrentHeightPx = bubbleHeightPx * scaleYSquash

            val rawBubbleLeftPx = innerPadPx + bubbleIndexAnim.value * tabWidthPx +
                (bubbleBaseWidthPx - bubbleCurrentWidthPx) * 0.5f
            val bubbleLeftPx = rawBubbleLeftPx.coerceIn(
                innerPadPx,
                (dockWidthPx - innerPadPx - bubbleCurrentWidthPx).coerceAtLeast(innerPadPx)
            )
            val bubbleTopPx = innerPadPx + (bubbleHeightPx - bubbleCurrentHeightPx) * 0.5f
            val bubbleTrackLeftPx = bubbleLeftPx - innerPadPx

            // Layer 1: Outer Liquid Glass Capsule Surface (AGSL shader on API 33+, Canvas fallback below)
            Canvas(modifier = Modifier.fillMaxSize()) {
                drawLiquidGlassSurface(
                    shader = dockShader,
                    isLightMode = isLightMode,
                    isBubble = false,
                    tint = dockTint,
                    accent = accentTint,
                    lightDir = lightDir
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
                // Refractive optical bubble shader / gradient
                Canvas(modifier = Modifier.fillMaxSize()) {
                    drawLiquidGlassSurface(
                        shader = bubbleShader,
                        isLightMode = isLightMode,
                        isBubble = true,
                        tint = bubbleTint,
                        accent = accentTint,
                        lightDir = lightDir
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
    isLightMode: Boolean,
    isBubble: Boolean,
    tint: Color,
    accent: Color,
    lightDir: Triple<Float, Float, Float>
) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && shader != null) {
        shader.setFloatUniform("uSize", size.width.coerceAtLeast(1f), size.height.coerceAtLeast(1f))
        shader.setFloatUniform("uLightMode", if (isLightMode) 1f else 0f)
        shader.setFloatUniform("uSurfaceType", if (isBubble) 1f else 0f)
        shader.setFloatUniform("uTint", tint.red, tint.green, tint.blue, tint.alpha)
        shader.setFloatUniform("uAccent", accent.red, accent.green, accent.blue, accent.alpha)
        shader.setFloatUniform("uLightDir", lightDir.first, lightDir.second, lightDir.third)
        drawRect(brush = ShaderBrush(shader))
        return
    }

    // Multi-layer optical glass fallback for API 24–32
    val radius = CornerRadius(size.height * 0.5f, size.height * 0.5f)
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
                    Color.White.copy(alpha = 0.24f),
                    accent.copy(alpha = 0.22f),
                    Color.White.copy(alpha = 0.10f)
                )
            }
        )
    } else {
        Brush.verticalGradient(
            colors = if (isLightMode) {
                listOf(
                    tint.copy(alpha = 0.94f),
                    tint.copy(alpha = 0.88f)
                )
            } else {
                listOf(
                    tint.copy(alpha = 0.90f),
                    tint.copy(alpha = 0.84f)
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
            radius = size.width * 0.65f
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
    drawRoundRect(
        brush = borderBrush,
        topLeft = Offset(strokeWidth * 0.5f, strokeWidth * 0.5f),
        size = Size(size.width - strokeWidth, size.height - strokeWidth),
        cornerRadius = CornerRadius(
            (size.height - strokeWidth) * 0.5f,
            (size.height - strokeWidth) * 0.5f
        ),
        style = Stroke(width = strokeWidth)
    )
}
