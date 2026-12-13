package com.example.ui.theme

import android.graphics.RuntimeShader
import android.os.Build
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Optical liquid-glass surface styles tuned to match the Liquid Optics shader specification
 * (IOR 1.72, bevel 0.92, dispersion 0.72, specular 0.36, Fresnel 0.42, light 300° / 38°).
 */
enum class GlassSurfaceStyle {
    CARD,
    SUBTLE_CARD,
    ACCENT_CARD,
    BUTTON,
    ACCENT_BUTTON,
    PILL,
    CLUSTER,
    FAB,
    RAIL,
    SHEET,
    INPUT
}

private const val LIQUID_SURFACE_AGSL = """
uniform float2 uSize;
uniform float uRadius;
uniform float uLightMode;
uniform float uAccentStrength;
uniform float uVeil;
uniform float4 uTint;
uniform float4 uAccent;
uniform float3 uLightDir;

float sdRoundRect(float2 p, float2 b, float r) {
    float2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

half4 main(float2 fragCoord) {
    float2 safeSize = max(uSize, float2(1.0, 1.0));
    float2 v = fragCoord / safeSize;
    float2 halfSize = safeSize * 0.5;
    float2 p = fragCoord - halfSize;
    float r = clamp(uRadius, 1.0, min(halfSize.x, halfSize.y));

    float d = sdRoundRect(p, halfSize - 0.5, r);
    float edgeAlpha = 1.0 - smoothstep(-1.0, 1.0, d);
    if (edgeAlpha <= 0.001) {
        return half4(0.0);
    }

    float minDim = min(safeSize.x, safeSize.y);
    float bevelPx = clamp(minDim * 0.30, 8.0, 26.0);
    float ed = clamp(-d / bevelPx, 0.0, 1.0);

    float eps = 1.5;
    float d0 = sdRoundRect(p, halfSize - 0.5, r);
    float2 grad = float2(
        sdRoundRect(p + float2(eps, 0.0), halfSize - 0.5, r) - d0,
        sdRoundRect(p + float2(0.0, eps), halfSize - 0.5, r) - d0
    );
    float gl = length(grad);
    grad = gl > 0.0001 ? (grad / gl) : float2(0.0);

    float slope = pow(1.0 - ed, 1.35) * (1.0 - smoothstep(0.65, 1.0, ed)) * 0.88;
    float3 N = normalize(float3(grad * slope, sqrt(max(0.10, 1.0 - slope * slope))));
    float3 V = float3(0.0, 0.0, 1.0);
    float3 L = normalize(uLightDir);
    float3 H = normalize(L + V);

    // Base glass veil with vertical studio gradient
    float3 col = uTint.rgb * mix(1.05, 0.94, v.y);

    // Accent glass tint wash (buttons, active chips, FABs, hero cards)
    if (uAccentStrength > 0.001) {
        col = mix(col, uAccent.rgb, uAccentStrength);
    }

    // Subtle RGB chromatic dispersion along beveled rim
    float disp = (1.0 - ed) * (1.0 - smoothstep(0.35, 0.90, ed)) * mix(0.14, 0.07, uLightMode);
    float3 prism = float3(
        clamp(-grad.x * 0.65 - grad.y * 0.45, 0.0, 1.0),
        clamp(abs(grad.y) * 0.45, 0.0, 1.0),
        clamp(grad.x * 0.65 + grad.y * 0.45, 0.0, 1.0)
    );
    col += (prism * 0.75 + uAccent.rgb * 0.30) * disp;

    // Specular gleam + Fresnel edge + crisp glass rim
    float spec = pow(max(dot(N, H), 0.0), 48.0) * mix(0.46, 0.58, uLightMode);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8) * mix(0.38, 0.48, uLightMode);
    float rim = smoothstep(0.14, 0.0, abs(ed - 0.06));

    float3 hi = mix(float3(1.0, 1.0, 1.0), float3(1.0, 0.995, 0.985), uLightMode);
    col += hi * spec;
    col += hi * fresnel * mix(0.42, 0.54, uLightMode);
    col += mix(hi, float3(0.18, 0.24, 0.36), uLightMode * 0.35) * rim * mix(0.32, 0.26, uLightMode);

    // Opposite-side caustic bounce
    float3 causticL = normalize(float3(-L.xy, 0.45));
    float caustic = pow(max(dot(N, causticL), 0.0), 5.0) * (1.0 - ed) * 0.16;
    col += mix(uAccent.rgb, hi, 0.55) * caustic;

    if (uLightMode > 0.5) {
        col -= (1.0 - smoothstep(0.0, 0.18, ed)) * 0.03;
    }

    float alpha = clamp(uVeil + spec * 0.26 + rim * 0.20, 0.0, 0.98) * edgeAlpha;
    return half4(clamp(col, 0.0, 1.0) * alpha, alpha);
}
"""

private val SharedLightDir: Triple<Float, Float, Float> by lazy {
    val az = Math.toRadians(300.0)
    val el = Math.toRadians(38.0)
    Triple(
        (cos(az) * cos(el)).toFloat(),
        (sin(az) * cos(el)).toFloat(),
        sin(el).toFloat().coerceAtLeast(0.15f)
    )
}

/**
 * Full-screen atmospheric optical backdrop that gives translucent liquid-glass cards,
 * buttons, chips, and floating navigation docks luminous depth in both light and dark modes.
 */
@Composable
fun LiquidGlassBackdrop(
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    val colorScheme = MaterialTheme.colorScheme
    val isLight = colorScheme.surface.luminance() > 0.5f

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(colorScheme.background)
            .drawBehind {
                val w = size.width
                val h = size.height
                if (w <= 0f || h <= 0f) return@drawBehind

                // Primary ambient light orb (top-right indigo/periwinkle)
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            colorScheme.primary.copy(alpha = if (isLight) 0.13f else 0.22f),
                            Color.Transparent
                        ),
                        center = Offset(w * 0.88f, h * 0.08f),
                        radius = w * 0.85f
                    ),
                    center = Offset(w * 0.88f, h * 0.08f),
                    radius = w * 0.85f
                )

                // Secondary warm caustic orb (upper-left terracotta/amber)
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            colorScheme.secondary.copy(alpha = if (isLight) 0.10f else 0.15f),
                            Color.Transparent
                        ),
                        center = Offset(w * 0.12f, h * 0.28f),
                        radius = w * 0.72f
                    ),
                    center = Offset(w * 0.12f, h * 0.28f),
                    radius = w * 0.72f
                )

                // Tertiary sage orb (lower-center behind floating liquid glass dock)
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            colorScheme.tertiary.copy(alpha = if (isLight) 0.11f else 0.16f),
                            Color.Transparent
                        ),
                        center = Offset(w * 0.55f, h * 0.90f),
                        radius = w * 0.78f
                    ),
                    center = Offset(w * 0.55f, h * 0.90f),
                    radius = w * 0.78f
                )

                // Subtle architectural refraction micro-grid (inspired by the Liquid Optics stage)
                val gridStep = 44.dp.toPx()
                val gridColor = if (isLight) {
                    colorScheme.primary.copy(alpha = 0.032f)
                } else {
                    Color.White.copy(alpha = 0.036f)
                }
                var gx = (w % gridStep) * 0.5f
                while (gx < w) {
                    drawLine(gridColor, Offset(gx, 0f), Offset(gx, h), strokeWidth = 1f)
                    gx += gridStep
                }
                var gy = (h % gridStep) * 0.5f
                while (gy < h) {
                    drawLine(gridColor, Offset(0f, gy), Offset(w, gy), strokeWidth = 1f)
                    gy += gridStep
                }
            },
        content = content
    )
}

/**
 * Applies the native Liquid Glass material treatment (AGSL RuntimeShader on Android 13+,
 * multi-layer optical specular + Fresnel gradient fallback on API 24-32) to any Compose element.
 */
fun Modifier.liquidGlassSurface(
    shape: Shape = RoundedCornerShape(22.dp),
    style: GlassSurfaceStyle = GlassSurfaceStyle.CARD,
    cornerRadiusDp: Dp = 22.dp,
    accentColor: Color? = null,
    elevation: Dp = when (style) {
        GlassSurfaceStyle.FAB -> 14.dp
        GlassSurfaceStyle.ACCENT_CARD, GlassSurfaceStyle.SHEET -> 10.dp
        GlassSurfaceStyle.CARD -> 6.dp
        GlassSurfaceStyle.ACCENT_BUTTON, GlassSurfaceStyle.BUTTON -> 4.dp
        else -> 0.dp
    }
): Modifier = composed {
    val colorScheme = MaterialTheme.colorScheme
    val isLight = colorScheme.surface.luminance() > 0.5f
    val resolvedAccent = accentColor ?: colorScheme.primary
    val density = LocalDensity.current
    val radiusPx = with(density) { cornerRadiusDp.toPx() }

    val shader = remember(style) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            runCatching { RuntimeShader(LIQUID_SURFACE_AGSL) }.getOrNull()
        } else {
            null
        }
    }

    val baseTint = when (style) {
        GlassSurfaceStyle.CARD -> if (isLight) Color(0xFFFDFBF8) else Color(0xFF171E2B)
        GlassSurfaceStyle.SUBTLE_CARD -> if (isLight) Color(0xFFF6F2EA) else Color(0xFF1C2433)
        GlassSurfaceStyle.ACCENT_CARD -> if (isLight) colorScheme.primaryContainer else Color(0xFF1D2C45)
        GlassSurfaceStyle.BUTTON -> if (isLight) Color(0xFFFBF9F5) else Color(0xFF1E2636)
        GlassSurfaceStyle.ACCENT_BUTTON, GlassSurfaceStyle.FAB -> resolvedAccent
        GlassSurfaceStyle.PILL -> if (isLight) Color(0xFFFAF7F1) else Color(0xFF1C2433)
        GlassSurfaceStyle.CLUSTER -> if (isLight) Color(0xFFF3EEE5) else Color(0xFF141B27)
        GlassSurfaceStyle.RAIL -> if (isLight) Color(0xFFFAF7F2) else Color(0xFF131924)
        GlassSurfaceStyle.SHEET -> if (isLight) Color(0xFFFDFBF8) else Color(0xFF151C28)
        GlassSurfaceStyle.INPUT -> if (isLight) Color(0xFFFDFBF8) else Color(0xFF192130)
    }

    val veilAlpha = when (style) {
        GlassSurfaceStyle.FAB -> if (isLight) 0.92f else 0.90f
        GlassSurfaceStyle.ACCENT_BUTTON -> if (isLight) 0.90f else 0.88f
        GlassSurfaceStyle.ACCENT_CARD -> if (isLight) 0.78f else 0.76f
        GlassSurfaceStyle.SHEET -> if (isLight) 0.94f else 0.92f
        GlassSurfaceStyle.RAIL -> if (isLight) 0.86f else 0.84f
        GlassSurfaceStyle.CARD -> if (isLight) 0.80f else 0.74f
        GlassSurfaceStyle.SUBTLE_CARD, GlassSurfaceStyle.CLUSTER -> if (isLight) 0.68f else 0.62f
        GlassSurfaceStyle.BUTTON, GlassSurfaceStyle.PILL -> if (isLight) 0.76f else 0.70f
        GlassSurfaceStyle.INPUT -> if (isLight) 0.82f else 0.74f
    }

    val accentMix = when (style) {
        GlassSurfaceStyle.ACCENT_BUTTON, GlassSurfaceStyle.FAB -> if (isLight) 0.72f else 0.68f
        GlassSurfaceStyle.ACCENT_CARD -> if (isLight) 0.16f else 0.22f
        GlassSurfaceStyle.BUTTON -> if (isLight) 0.04f else 0.07f
        else -> 0.0f
    }

    val shadowMod = if (elevation > 0.dp) {
        this.shadow(
            elevation = elevation,
            shape = shape,
            ambientColor = Color.Black.copy(alpha = if (isLight) 0.12f else 0.45f),
            spotColor = resolvedAccent.copy(alpha = if (isLight) 0.14f else 0.35f)
        )
    } else {
        this
    }

    shadowMod
        .clip(shape)
        .drawBehind {
            if (size.width < 1f || size.height < 1f) return@drawBehind
            val effectiveRadius = if (shape == CircleShape) {
                minOf(size.width, size.height) * 0.5f
            } else {
                radiusPx.coerceAtMost(minOf(size.width, size.height) * 0.5f)
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && shader != null) {
                shader.setFloatUniform("uSize", size.width, size.height)
                shader.setFloatUniform("uRadius", effectiveRadius)
                shader.setFloatUniform("uLightMode", if (isLight) 1f else 0f)
                shader.setFloatUniform("uAccentStrength", accentMix)
                shader.setFloatUniform("uVeil", veilAlpha)
                shader.setFloatUniform("uTint", baseTint.red, baseTint.green, baseTint.blue, baseTint.alpha)
                shader.setFloatUniform("uAccent", resolvedAccent.red, resolvedAccent.green, resolvedAccent.blue, 1f)
                shader.setFloatUniform("uLightDir", SharedLightDir.first, SharedLightDir.second, SharedLightDir.third)
                drawRect(brush = ShaderBrush(shader))
                return@drawBehind
            }

            // Fallback multi-layer optical glass renderer for API 24-32
            val outline = shape.createOutline(size, layoutDirection, this)
            val fillBrush = Brush.verticalGradient(
                colors = listOf(
                    baseTint.copy(alpha = (veilAlpha + 0.06f).coerceAtMost(0.96f)),
                    baseTint.copy(alpha = (veilAlpha - 0.05f).coerceAtLeast(0.45f))
                )
            )
            drawOutline(outline = outline, brush = fillBrush)

            // Top-left directional specular sheen
            drawOutline(
                outline = outline,
                brush = Brush.radialGradient(
                    colors = listOf(
                        Color.White.copy(alpha = if (isLight) 0.42f else 0.16f),
                        Color.Transparent
                    ),
                    center = Offset(size.width * 0.18f, size.height * 0.08f),
                    radius = maxOf(size.width, size.height) * 0.72f
                )
            )

            // Fresnel iridescent hairline rim
            val strokePx = 1.dp.toPx()
            val rimBrush = Brush.linearGradient(
                colors = if (isLight) {
                    listOf(
                        Color.White.copy(alpha = 0.92f),
                        resolvedAccent.copy(alpha = 0.20f),
                        Color.Black.copy(alpha = 0.08f),
                        Color.White.copy(alpha = 0.65f)
                    )
                } else {
                    listOf(
                        Color.White.copy(alpha = 0.34f),
                        resolvedAccent.copy(alpha = 0.28f),
                        Color.White.copy(alpha = 0.06f),
                        Color.White.copy(alpha = 0.22f)
                    )
                },
                start = Offset.Zero,
                end = Offset(size.width, size.height)
            )
            when (outline) {
                is Outline.Rounded -> {
                    drawRoundRect(
                        brush = rimBrush,
                        topLeft = Offset(strokePx * 0.5f, strokePx * 0.5f),
                        size = Size(size.width - strokePx, size.height - strokePx),
                        cornerRadius = CornerRadius(effectiveRadius, effectiveRadius),
                        style = Stroke(width = strokePx)
                    )
                }
                else -> {
                    drawOutline(outline = outline, brush = rimBrush, style = Stroke(width = strokePx))
                }
            }
        }
}

/**
 * Liquid Glass Card container with optional click interaction & spring press scale.
 */
@Composable
fun LiquidGlassCard(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(24.dp),
    cornerRadius: Dp = 24.dp,
    style: GlassSurfaceStyle = GlassSurfaceStyle.CARD,
    accentColor: Color? = null,
    onClick: (() -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(0.dp),
    content: @Composable ColumnScope.() -> Unit
) {
    val interactionSource = remember { MutableInteractionSource() }
    val clickMod = if (onClick != null) {
        Modifier
            .pressScale(interactionSource, pressedScale = 0.985f)
            .clickable(
                interactionSource = interactionSource,
                indication = ripple(),
                onClick = onClick
            )
    } else {
        Modifier
    }

    Column(
        modifier = modifier
            .liquidGlassSurface(
                shape = shape,
                style = style,
                cornerRadiusDp = cornerRadius,
                accentColor = accentColor
            )
            .then(clickMod)
            .padding(contentPadding),
        content = content
    )
}

/**
 * Pill-shaped Liquid Glass Floating Action Button (replaces boxy M3 FABs).
 */
@Composable
fun LiquidGlassFab(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: @Composable () -> Unit,
    label: String
) {
    val interactionSource = remember { MutableInteractionSource() }
    val colorScheme = MaterialTheme.colorScheme

    Row(
        modifier = modifier
            .pressScale(interactionSource, pressedScale = 0.94f)
            .height(54.dp)
            .defaultMinSize(minWidth = 54.dp)
            .liquidGlassSurface(
                shape = CircleShape,
                style = GlassSurfaceStyle.FAB,
                cornerRadiusDp = 27.dp,
                accentColor = colorScheme.primary,
                elevation = 16.dp
            )
            .clickable(
                interactionSource = interactionSource,
                indication = ripple(color = colorScheme.onPrimary),
                role = Role.Button,
                onClick = onClick
            )
            .padding(horizontal = 20.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(9.dp)
    ) {
        CompositionLocalProvider(LocalContentColor provides colorScheme.onPrimary) {
            icon()
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold,
                color = colorScheme.onPrimary,
                maxLines = 1
            )
        }
    }
}

/**
 * Pill-shaped Liquid Glass action button matching `.lg-btn` from the Liquid Optics system.
 */
@Composable
fun LiquidGlassButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    primary: Boolean = true,
    accentColor: Color? = null,
    contentPadding: PaddingValues = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
    content: @Composable RowScope.() -> Unit
) {
    val interactionSource = remember { MutableInteractionSource() }
    val colorScheme = MaterialTheme.colorScheme
    val contentColor = when {
        !enabled -> colorScheme.onSurfaceVariant.copy(alpha = 0.45f)
        primary -> colorScheme.onPrimary
        else -> colorScheme.onSurface
    }

    Row(
        modifier = modifier
            .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
            .then(if (enabled) Modifier.pressScale(interactionSource, 0.96f) else Modifier)
            .liquidGlassSurface(
                shape = CircleShape,
                style = if (primary) GlassSurfaceStyle.ACCENT_BUTTON else GlassSurfaceStyle.BUTTON,
                cornerRadiusDp = 24.dp,
                accentColor = accentColor ?: colorScheme.primary,
                elevation = if (primary && enabled) 8.dp else 2.dp
            )
            .clickable(
                enabled = enabled,
                interactionSource = interactionSource,
                indication = ripple(color = contentColor),
                role = Role.Button,
                onClick = onClick
            )
            .padding(contentPadding),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)
    ) {
        CompositionLocalProvider(LocalContentColor provides contentColor) {
            ProvideTextStyle(
                MaterialTheme.typography.labelLarge.copy(
                    fontWeight = FontWeight.Bold,
                    color = contentColor
                )
            ) {
                content()
            }
        }
    }
}

/**
 * Native Jetpack Compose recreation of `.lg-toggle-box` from the Liquid Optics system:
 * translucent pill capsule, glowing accent wash + status dot, and spring-animated glass knob.
 */
@Composable
fun LiquidGlassToggle(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    accentColor: Color? = null
) {
    val colorScheme = MaterialTheme.colorScheme
    val isLight = colorScheme.surface.luminance() > 0.5f
    val onColor = accentColor ?: colorScheme.primary
    val haptic = LocalHapticFeedback.current

    val progress by animateFloatAsState(
        targetValue = if (checked) 1f else 0f,
        animationSpec = spring(dampingRatio = 0.68f, stiffness = 420f),
        label = "lg_toggle_progress"
    )
    val dotColor by animateColorAsState(
        targetValue = if (checked) onColor else colorScheme.onSurfaceVariant.copy(alpha = 0.45f),
        label = "lg_toggle_dot"
    )

    val trackW = 62.dp
    val trackH = 34.dp
    val knobW = 28.dp
    val knobH = 26.dp
    val travel = trackW - knobW - 8.dp

    Box(
        modifier = modifier
            .defaultMinSize(minWidth = 62.dp, minHeight = 48.dp)
            .semantics {
                role = Role.Switch
                stateDescription = if (checked) "On" else "Off"
            }
            .clickable(
                enabled = enabled,
                interactionSource = remember { MutableInteractionSource() },
                indication = null
            ) {
                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onCheckedChange(!checked)
            },
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(width = trackW, height = trackH)
                .liquidGlassSurface(
                    shape = CircleShape,
                    style = GlassSurfaceStyle.CLUSTER,
                    cornerRadiusDp = 17.dp,
                    accentColor = onColor
                )
        ) {
            // Inner glowing wash when ON
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(3.dp)
                    .clip(CircleShape)
                    .background(onColor.copy(alpha = progress * if (isLight) 0.24f else 0.30f))
            )

            // Status indicator dot opposite the knob
            Box(
                modifier = Modifier
                    .align(if (checked) Alignment.CenterStart else Alignment.CenterEnd)
                    .padding(horizontal = 10.dp)
                    .size(7.dp)
                    .clip(CircleShape)
                    .background(dotColor)
            )

            // Spring-sliding refractive glass knob
            val density = LocalDensity.current
            val travelPx = with(density) { travel.toPx() }
            Box(
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .padding(start = 4.dp)
                    .offset { IntOffset((travelPx * progress).roundToInt(), 0) }
                    .size(width = knobW, height = knobH)
                    .shadow(
                        elevation = 5.dp,
                        shape = CircleShape,
                        ambientColor = Color.Black.copy(alpha = 0.35f)
                    )
                    .liquidGlassSurface(
                        shape = CircleShape,
                        style = GlassSurfaceStyle.BUTTON,
                        cornerRadiusDp = 13.dp,
                        accentColor = onColor
                    )
            )
        }
    }
}

/**
 * Native Jetpack Compose recreation of `.lg-slider-box` from the Liquid Optics system:
 * glass pill track container, luminous accent fill, refractive capsule thumb, and mono readout.
 */
@Composable
fun LiquidGlassSlider(
    value: Float,
    onValueChange: (Float) -> Unit,
    modifier: Modifier = Modifier,
    valueRange: ClosedFloatingPointRange<Float> = 0f..1f,
    showPercentage: Boolean = false,
    valueLabel: String? = null,
    accentColor: Color? = null
) {
    val colorScheme = MaterialTheme.colorScheme
    val accent = accentColor ?: colorScheme.primary
    val span = (valueRange.endInclusive - valueRange.start).coerceAtLeast(0.0001f)
    val fraction = ((value - valueRange.start) / span).coerceIn(0f, 1f)
    val density = LocalDensity.current
    val thumbW = 34.dp
    val thumbH = 22.dp
    val thumbWPx = with(density) { thumbW.toPx() }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(48.dp)
            .liquidGlassSurface(
                shape = CircleShape,
                style = GlassSurfaceStyle.CLUSTER,
                cornerRadiusDp = 24.dp,
                accentColor = accent
            )
            .padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        BoxWithConstraints(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
                .pointerInput(valueRange) {
                    detectTapGestures { offset ->
                        val usable = (size.width - thumbWPx).coerceAtLeast(1f)
                        val p = ((offset.x - thumbWPx * 0.5f) / usable).coerceIn(0f, 1f)
                        onValueChange(valueRange.start + p * span)
                    }
                }
                .pointerInput(valueRange) {
                    detectHorizontalDragGestures { change, _ ->
                        change.consume()
                        val usable = (size.width - thumbWPx).coerceAtLeast(1f)
                        val p = ((change.position.x - thumbWPx * 0.5f) / usable).coerceIn(0f, 1f)
                        onValueChange(valueRange.start + p * span)
                    }
                },
            contentAlignment = Alignment.CenterStart
        ) {
            val totalW = constraints.maxWidth.toFloat().coerceAtLeast(1f)
            val usableW = (totalW - thumbWPx).coerceAtLeast(1f)
            val thumbCenterX = thumbWPx * 0.5f + usableW * fraction
            val thumbLeftPx = (thumbCenterX - thumbWPx * 0.5f).coerceIn(0f, usableW)

            // Recessed glass track + glowing fill
            Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
            ) {
                val trackRadius = CornerRadius(size.height * 0.5f, size.height * 0.5f)
                drawRoundRect(
                    color = colorScheme.onSurfaceVariant.copy(alpha = 0.22f),
                    cornerRadius = trackRadius
                )
                val fillW = thumbCenterX.coerceIn(size.height, size.width)
                drawRoundRect(
                    brush = Brush.horizontalGradient(
                        listOf(accent.copy(alpha = 0.85f), accent)
                    ),
                    size = Size(fillW, size.height),
                    cornerRadius = trackRadius
                )
            }

            // Refractive glass pill thumb
            Box(
                modifier = Modifier
                    .offset { IntOffset(thumbLeftPx.roundToInt(), 0) }
                    .size(width = thumbW, height = thumbH)
                    .shadow(4.dp, CircleShape, ambientColor = Color.Black.copy(alpha = 0.35f))
                    .liquidGlassSurface(
                        shape = CircleShape,
                        style = GlassSurfaceStyle.BUTTON,
                        cornerRadiusDp = 11.dp,
                        accentColor = accent
                    )
            )
        }

        val formatted = valueLabel ?: if (showPercentage) {
            "${(fraction * 100f).roundToInt()}%"
        } else {
            null
        }
        if (formatted != null) {
            Text(
                text = formatted,
                fontFamily = FontFamily.Monospace,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = colorScheme.onSurface,
                maxLines = 1
            )
        }
    }
}

/**
 * Glass pill container for segmented controls / clusters (`.lg-cluster`).
 */
@Composable
fun LiquidGlassCluster(
    modifier: Modifier = Modifier,
    content: @Composable RowScope.() -> Unit
) {
    Row(
        modifier = modifier
            .liquidGlassSurface(
                shape = CircleShape,
                style = GlassSurfaceStyle.CLUSTER,
                cornerRadiusDp = 26.dp
            )
            .padding(4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        content = content
    )
}
