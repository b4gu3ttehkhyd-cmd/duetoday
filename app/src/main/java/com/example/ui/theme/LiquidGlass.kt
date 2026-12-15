package com.example.ui.theme

import android.graphics.RuntimeShader
import android.os.Build
import androidx.compose.animation.animateColorAsState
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
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalConfiguration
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
 * Optical liquid-glass surface styles implementing the exact Liquid Optics shader specification:
 * ior=1.72, thickness=24, bevel=0.92, dispersion=0.72, frost=0.08, caustic=1.22,
 * lensZoom=1.32, tint=#111116, tintDensity=0.28, edgeBorder=0.24, cardVeil=0.26,
 * specular=0.36, fresnel=0.42, lightAzimuth=300°, lightElevation=38°.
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

/**
 * Pure Monochrome Liquid Optics shader port matching the user's screenshot & code:
 * ior=2.40, thickness=40, bevel=1.0, dispersion=1.0, frost=0.11, caustic=1.5, lensZoom=1.24,
 * tint=#FFFFFF, tintDensity=0, edgeBorder=0.24, cardVeil=0.26, specular=0, fresnel=0.02,
 * lightAzimuth=275°, lightElevation=10°, liquidMotion=0.74, accent=#FFFFFF, zero red glow.
 */
internal const val LIQUID_OPTICS_AGSL = """
uniform float2 uSize;
uniform float4 uRect;      // (left/vw, top/vh, width/vw, height/vh)
uniform float2 uViewport;  // (vw, vh) in px
uniform float uGridPx;     // 48dp in px
uniform float uRadiusPx;   // corner radius in px
uniform float uLightMode;  // 0.0 dark, 1.0 light
uniform float uSurfaceType;// 0.0 standard glass, 1.0 lens bubble/knob/button
uniform float uZoom;       // 1.0 standard, 1.24 lens bubble
uniform float uMinRim;     // extra rim boost for small controls
uniform float uVeil;       // card veil factor * 0.26
uniform float uAccentMix;  // accent wash strength (0.0 for clear glass, >0 for solid white CTA)
uniform float3 uTint;      // Glass tint color (default #FFFFFF)
uniform float3 uAccent;    // Primary accent color (default #FFFFFF dark / #111116 light)
uniform float3 uBgBase;    // Custom canvas background color (default #030305 dark / #F2F2F6 light)
uniform float3 uAmbientGlow; // Subtle optical depth orb color
uniform float uTintDensity;  // 0.0 clear crystal glass .. 1.0 vivid tinted glass
uniform float3 uLightDir;  // azimuth 275°, elevation 10°

float smax(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / max(k, 0.0005);
    return max(a, b) + h * h * k * 0.25;
}

float sd(float2 p, float2 b, float rd) {
    float2 q = abs(p) - b + rd;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - rd;
}

float sdS(float2 p, float2 b, float rd, float k) {
    float2 q = abs(p) - b + rd;
    return min(smax(q.x, q.y, k), 0.0) + length(max(q, 0.0)) - rd;
}

// Dynamic Liquid Optics stage backdrop (pure monochrome obsidian/alabaster at default)
float3 evalBg(float2 uv) {
    float2 u = clamp(uv, float2(0.002), float2(0.998));
    float2 px = u * uViewport;
    float3 base = uBgBase;

    // Subtle specular ambience so 2.40 IOR refraction reveals crisp optical depth
    float2 c1 = float2(uViewport.x * 0.38, uViewport.y * 0.42);
    float r1 = min(uViewport.x, uViewport.y) * 0.56;
    float d1 = clamp(1.0 - length(px - c1) / max(r1, 1.0), 0.0, 1.0);
    float orb1 = d1 * d1;
    float orbStrength = mix(0.055, 0.14, clamp(uTintDensity, 0.0, 1.0));
    base = mix(base, uAmbientGlow, orb1 * mix(orbStrength, orbStrength + 0.03, uLightMode));

    // Faint 48dp optical refraction grid
    float stepPx = max(uGridPx, 8.0);
    float2 off = mod(uViewport, stepPx) * 0.5;
    float2 gp = mod(px - off + stepPx * 0.5, stepPx) - stepPx * 0.5;
    float gx = 1.0 - smoothstep(0.0, 1.15, abs(gp.x));
    float gy = 1.0 - smoothstep(0.0, 1.15, abs(gp.y));
    float grid = max(gx, gy);
    float3 gridCol = mix(float3(1.0), float3(0.055, 0.055, 0.071), uLightMode);
    base = mix(base, gridCol, grid * mix(0.032, 0.05, uLightMode));

    return base;
}

float3 samp(float2 uv, float b) {
    if (b < 0.0005) return evalBg(uv);
    float o = b * 0.78;
    return evalBg(uv + float2(o, o)) * 0.25
         + evalBg(uv + float2(-o, o)) * 0.25
         + evalBg(uv + float2(o, -o)) * 0.25
         + evalBg(uv + float2(-o, -o)) * 0.25;
}

float3 sampD(float2 uv, float b) {
    if (b < 0.0005) return evalBg(uv);
    float o = b * 0.85;
    return (evalBg(uv + float2(0.0, o))
          + evalBg(uv + float2(o * 0.866, -o * 0.5))
          + evalBg(uv + float2(-o * 0.866, -o * 0.5))) * 0.3333333;
}

half4 main(float2 fragCoord) {
    float2 sz = max(uSize, float2(1.0, 1.0));
    float2 v = fragCoord / sz;
    float a = sz.x / sz.y;
    float2 p = (v - 0.5) * float2(a, 1.0);
    float2 h = float2(a * 0.5, 0.5);
    float isD = step(0.5, uSurfaceType);
    float lm = 0.74;
    float rawIns = isD > 0.5 ? mix(0.01, 0.03, clamp(lm * 0.45, 0.0, 1.0)) : 0.01;
    float ins = min(rawIns, min(h.x, h.y) * 0.08);
    float2 hb = h - ins;
    float maxRd = min(hb.x, hb.y) * 0.96;
    float rd = min(maxRd, uRadiusPx / sz.y);
    float d = sd(p, hb, rd);
    float al = 1.0 - smoothstep(-0.009, 0.009, d);
    if (al <= 0.001) return half4(0.0);

    float ior = 2.40;
    float thk = 40.0;
    float bev = 1.0;
    float dsp = 1.0;
    float frs = 0.11;
    float cst = 1.5;
    float td = clamp(uTintDensity, 0.0, 1.0);
    float spc = 0.0;
    float fres = 0.02;
    float eb = 0.24;

    float minD = min(sz.x, sz.y);
    float bw = mix(5.0, min(26.0, minD * 0.44), bev) / sz.y;
    float ed = clamp(-d / max(bw, 0.02), 0.0, 1.0);
    float2 bu = uRect.xy + v * uRect.zw;
    float br = frs * 0.013;
    float thS = thk / 16.0;

    if (ed >= 0.995 && isD < 0.5) {
        float3 col = samp(bu, br);
        float op = 0.18 * td;
        if (op > 0.001) col = col * exp(-(1.0 - uTint) * op * 2.8) + uTint * (op * 0.24);
        if (uVeil > 0.001) {
            float3 veilCol = mix(
                mix(uBgBase + float3(0.035), uTint, mix(0.06, 0.22, td)),
                mix(float3(0.97), uTint, mix(0.06, 0.18, td)),
                uLightMode
            );
            col = mix(col, veilCol, uVeil);
        }
        if (uAccentMix > 0.001) {
            col = mix(col, uAccent, uAccentMix);
        }
        return half4(clamp(col, 0.0, 1.0) * al, al);
    }

    float sk = max(rd * 1.188, bw * 0.9);
    float e = 0.004;
    float d0 = sdS(p, hb, rd, sk);
    float2 g = float2(
        sdS(p + float2(e, 0.0), hb, rd, sk) - d0,
        sdS(p + float2(0.0, e), hb, rd, sk) - d0
    );
    float gl2 = length(g);
    g = gl2 > 0.0001 ? (g / gl2) : float2(0.0);

    float sl = pow(1.0 - ed, 1.2) * (1.0 - smoothstep(0.65, 1.0, ed)) * 0.94;
    float3 N = normalize(float3(g * sl, sqrt(max(0.08, 1.0 - sl * sl))));
    float3 V = float3(0.0, 0.0, 1.0);

    bu -= (v - 0.5) * uRect.zw * (clamp((uZoom - 1.0) * 0.24, 0.0, 0.16) * (1.0 - ed * 0.35));

    float3 col;
    float dp = dsp * 0.055;
    float rs = 0.068 * thS;
    if (dp < 0.001 || (ed > 0.82 && isD < 0.5)) {
        col = samp(bu + refract(-V, N, 1.0 / ior).xy * rs, br);
    } else {
        col.r = sampD(bu + refract(-V, N, 1.0 / max(1.01, ior - dp)).xy * rs, br).r;
        col.g = sampD(bu + refract(-V, N, 1.0 / ior).xy * rs, br).g;
        col.b = sampD(bu + refract(-V, N, 1.0 / max(1.01, ior + dp)).xy * rs, br).b;
    }

    float op = mix(0.18, 1.0, pow(1.0 - ed, 1.45)) * td;
    col = col * exp(-(1.0 - uTint) * op * 2.8) + uTint * (op * 0.24);

    if (uVeil > 0.001) {
        float3 veilCol = mix(
            mix(uBgBase + float3(0.035), uTint, mix(0.06, 0.22, td)),
            mix(float3(0.97), uTint, mix(0.06, 0.18, td)),
            uLightMode
        );
        col = mix(col, veilCol, uVeil);
    }
    if (uAccentMix > 0.001) {
        col = mix(col, uAccent, uAccentMix * mix(0.86, 1.0, ed));
    }

    if (uLightMode > 0.5) {
        col -= (1.0 - smoothstep(0.0, 0.24, ed)) * 0.07;
    }

    float3 L = normalize(uLightDir);
    float3 H = normalize(L + V);
    float es = max(spc, uMinRim * 0.55);
    float ef = max(fres, uMinRim);
    float rm = smoothstep(0.09, 0.0, abs(ed - 0.045));
    float3 rimTint = mix(mix(float3(1.0), float3(0.16), uLightMode), uTint, td * 0.55);

    col += pow(max(dot(N, H), 0.0), 64.0) * 1.05 * es
         + pow(1.0 - max(dot(N, V), 0.0), 3.0) * ef * 0.52;
    col += rimTint * rm * max(eb, uMinRim) * 0.5;
    col += mix(float3(1.0), uTint, td * 0.45)
         * pow(max(dot(N, normalize(float3(-L.xy, 0.45))), 0.0), 6.0)
         * (1.0 - ed) * 0.28 * cst * mix(0.4, 1.0, isD);

    return half4(clamp(col, 0.0, 1.0) * al, al);
}
"""

internal val SharedLightDir: Triple<Float, Float, Float> by lazy {
    val az = Math.toRadians(275.0)
    val el = Math.toRadians(10.0)
    Triple(
        (cos(az) * cos(el)).toFloat(),
        (sin(az) * cos(el)).toFloat(),
        sin(el).toFloat().coerceAtLeast(0.15f)
    )
}

/**
 * Pure monochrome obsidian Liquid Optics stage matching the user's screenshot:
 * `#030305` obsidian canvas, subtle cool white optical depth glow (zero red), and faint 48dp grid.
 */
@Composable
fun LiquidGlassBackdrop(
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    val themeConfig = LocalAppThemeConfig.current
    val isLight = themeConfig.isLightSurface
    val bgBase = themeConfig.backgroundColor
    val glowColor = themeConfig.ambientGlowColor
    val tintIntensity = themeConfig.glassTintIntensity

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(bgBase)
            .drawBehind {
                val w = size.width
                val h = size.height
                if (w <= 0f || h <= 0f) return@drawBehind

                // Subtle optical depth orb driven by custom tint/accent color
                val r1 = minOf(w, h) * 0.56f
                val orbAlpha = if (isLight) {
                    0.12f + tintIntensity * 0.10f
                } else {
                    0.045f + tintIntensity * 0.11f
                }
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            glowColor.copy(alpha = orbAlpha.coerceIn(0.03f, 0.24f)),
                            Color.Transparent
                        ),
                        center = Offset(w * 0.38f, h * 0.42f),
                        radius = r1
                    ),
                    center = Offset(w * 0.38f, h * 0.42f),
                    radius = r1
                )

                // Faint 48dp optical grid lines
                val gridStep = 48.dp.toPx()
                val gridColor = if (isLight) {
                    Color(0xFF0E0E12).copy(alpha = 0.05f)
                } else {
                    Color.White.copy(alpha = 0.032f)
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
 * Applies the exact Liquid Optics optical glass shader (AGSL on Android 13+ with live screen-space
 * Snell refraction & chromatic RGB dispersion; `.no-webgl` fallback on API 24-32) to any element.
 */
fun Modifier.liquidGlassSurface(
    shape: Shape = RoundedCornerShape(24.dp),
    style: GlassSurfaceStyle = GlassSurfaceStyle.CARD,
    cornerRadiusDp: Dp = 24.dp,
    accentColor: Color? = null,
    elevation: Dp = when (style) {
        GlassSurfaceStyle.FAB -> 16.dp
        GlassSurfaceStyle.ACCENT_CARD, GlassSurfaceStyle.SHEET -> 10.dp
        GlassSurfaceStyle.CARD -> 6.dp
        GlassSurfaceStyle.ACCENT_BUTTON, GlassSurfaceStyle.BUTTON -> 4.dp
        else -> 0.dp
    }
): Modifier = composed {
    val themeConfig = LocalAppThemeConfig.current
    val isLight = themeConfig.isLightSurface
    val resolvedAccent = accentColor ?: themeConfig.accentColor
    val density = LocalDensity.current
    val config = LocalConfiguration.current
    val vwPx = with(density) { config.screenWidthDp.dp.toPx() }.coerceAtLeast(1f)
    val vhPx = with(density) { config.screenHeightDp.dp.toPx() }.coerceAtLeast(1f)
    val gridPx = with(density) { 48.dp.toPx() }
    val radiusPx = with(density) { cornerRadiusDp.toPx() }

    var winX by remember { mutableFloatStateOf(0f) }
    var winY by remember { mutableFloatStateOf(0f) }

    val shader = remember(style) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            runCatching { RuntimeShader(LIQUID_OPTICS_AGSL) }.getOrNull()
        } else {
            null
        }
    }

    val glassTint = themeConfig.glassTintColor
    val bgBase = themeConfig.backgroundColor
    val ambientGlow = themeConfig.ambientGlowColor
    val tintDensity = themeConfig.glassTintIntensity

    val veilFactor = when (style) {
        GlassSurfaceStyle.SHEET -> 0.84f
        GlassSurfaceStyle.RAIL -> 0.56f
        GlassSurfaceStyle.CARD -> 0.26f
        GlassSurfaceStyle.SUBTLE_CARD -> 0.20f
        GlassSurfaceStyle.ACCENT_CARD -> 0.26f
        GlassSurfaceStyle.INPUT -> 0.34f
        GlassSurfaceStyle.CLUSTER -> 0.24f
        GlassSurfaceStyle.BUTTON, GlassSurfaceStyle.PILL -> 0.14f
        GlassSurfaceStyle.ACCENT_BUTTON, GlassSurfaceStyle.FAB -> 0.12f
    }

    val accentMix = when (style) {
        GlassSurfaceStyle.FAB -> 0.90f
        GlassSurfaceStyle.ACCENT_BUTTON -> 0.88f
        GlassSurfaceStyle.ACCENT_CARD -> 0.08f
        else -> 0.0f
    }

    val isLensSurface = when (style) {
        GlassSurfaceStyle.FAB, GlassSurfaceStyle.ACCENT_BUTTON, GlassSurfaceStyle.BUTTON -> 1f
        else -> 0f
    }

    val minRim = when (style) {
        GlassSurfaceStyle.BUTTON, GlassSurfaceStyle.ACCENT_BUTTON, GlassSurfaceStyle.FAB, GlassSurfaceStyle.PILL -> 0.36f
        else -> 0.20f
    }

    val shadowMod = if (elevation > 0.dp) {
        this.shadow(
            elevation = elevation,
            shape = shape,
            ambientColor = Color.Black.copy(alpha = if (isLight) 0.14f else 0.56f),
            spotColor = if (accentMix > 0.5f && !isLight) {
                resolvedAccent.copy(alpha = 0.28f)
            } else {
                Color.Black.copy(alpha = if (isLight) 0.12f else 0.48f)
            }
        )
    } else {
        this
    }

    shadowMod
        .onGloballyPositioned { coords ->
            val pos = coords.positionInWindow()
            winX = pos.x
            winY = pos.y
        }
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
                shader.setFloatUniform(
                    "uRect",
                    (winX / vwPx).coerceIn(-0.5f, 1.5f),
                    (winY / vhPx).coerceIn(-0.5f, 1.5f),
                    (size.width / vwPx).coerceIn(0.01f, 2.0f),
                    (size.height / vhPx).coerceIn(0.01f, 2.0f)
                )
                shader.setFloatUniform("uViewport", vwPx, vhPx)
                shader.setFloatUniform("uGridPx", gridPx)
                shader.setFloatUniform("uRadiusPx", effectiveRadius)
                shader.setFloatUniform("uLightMode", if (isLight) 1f else 0f)
                shader.setFloatUniform("uSurfaceType", isLensSurface)
                shader.setFloatUniform("uZoom", if (isLensSurface > 0.5f) 1.18f else 1.0f)
                shader.setFloatUniform("uMinRim", minRim)
                shader.setFloatUniform("uVeil", veilFactor)
                shader.setFloatUniform("uAccentMix", accentMix)
                shader.setFloatUniform("uTint", glassTint.red, glassTint.green, glassTint.blue)
                shader.setFloatUniform("uAccent", resolvedAccent.red, resolvedAccent.green, resolvedAccent.blue)
                shader.setFloatUniform("uBgBase", bgBase.red, bgBase.green, bgBase.blue)
                shader.setFloatUniform("uAmbientGlow", ambientGlow.red, ambientGlow.green, ambientGlow.blue)
                shader.setFloatUniform("uTintDensity", tintDensity)
                shader.setFloatUniform("uLightDir", SharedLightDir.first, SharedLightDir.second, SharedLightDir.third)
                drawRect(brush = ShaderBrush(shader))
                return@drawBehind
            }

            // Fallback `.no-webgl` Liquid Optics surface for Android 7–12 (API 24–32)
            val outline = shape.createOutline(size, layoutDirection, this)
            val fallbackBase = when {
                accentMix > 0.5f -> resolvedAccent.copy(alpha = 0.94f)
                accentMix > 0f -> themeConfig.surfaceVariantColor.copy(alpha = 0.72f)
                isLight -> themeConfig.surfaceColor.copy(alpha = 0.74f)
                else -> themeConfig.surfaceColor.copy(alpha = 0.62f)
            }
            drawOutline(outline = outline, color = fallbackBase)

            if (tintDensity > 0.01f && accentMix <= 0.5f) {
                drawOutline(
                    outline = outline,
                    color = glassTint.copy(alpha = (tintDensity * 0.16f).coerceIn(0f, 0.20f))
                )
            }

            // Bottom caustic optical glow matching lightAzimuth=275°, lightElevation=10°
            val causticColor = if (tintDensity > 0.02f) glassTint else Color.White
            drawOutline(
                outline = outline,
                brush = Brush.radialGradient(
                    colors = listOf(
                        causticColor.copy(alpha = if (isLight) 0.42f else 0.20f),
                        Color.Transparent
                    ),
                    center = Offset(size.width * 0.50f, size.height * 0.94f),
                    radius = maxOf(size.width, size.height) * 0.65f
                )
            )

            // Crisp 1px glass rim
            val strokePx = 1.dp.toPx()
            val rimColor = if (tintDensity > 0.05f) glassTint else Color.White
            val rimBrush = Brush.linearGradient(
                colors = if (isLight) {
                    listOf(
                        Color.White.copy(alpha = 0.90f),
                        Color.Black.copy(alpha = 0.10f),
                        rimColor.copy(alpha = 0.72f)
                    )
                } else {
                    listOf(
                        rimColor.copy(alpha = 0.28f),
                        rimColor.copy(alpha = 0.14f),
                        rimColor.copy(alpha = 0.48f)
                    )
                },
                start = Offset(size.width * 0.5f, 0f),
                end = Offset(size.width * 0.5f, size.height)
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
 * Liquid Glass Card container matching `.lg-card` (24dp radius, optical refraction bevel).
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
 * Pill-shaped Liquid Glass Floating Action Button with crimson optical glass core.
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
            .height(52.dp)
            .defaultMinSize(minWidth = 52.dp)
            .liquidGlassSurface(
                shape = CircleShape,
                style = GlassSurfaceStyle.FAB,
                cornerRadiusDp = 26.dp,
                accentColor = colorScheme.primary,
                elevation = 16.dp
            )
            .clickable(
                interactionSource = interactionSource,
                indication = ripple(color = colorScheme.onPrimary),
                role = Role.Button,
                onClick = onClick
            )
            .padding(horizontal = 22.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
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
 * Pill-shaped Liquid Glass button matching `.lg-btn` (52dp height, 999px capsule, bold white ink).
 */
@Composable
fun LiquidGlassButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    primary: Boolean = true,
    accentColor: Color? = null,
    minHeight: Dp = 52.dp,
    contentPadding: PaddingValues = PaddingValues(horizontal = 22.dp, vertical = 12.dp),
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
            .defaultMinSize(minWidth = 48.dp, minHeight = minHeight)
            .then(if (enabled) Modifier.pressScale(interactionSource, 0.96f) else Modifier)
            .liquidGlassSurface(
                shape = CircleShape,
                style = if (primary) GlassSurfaceStyle.ACCENT_BUTTON else GlassSurfaceStyle.BUTTON,
                cornerRadiusDp = minHeight * 0.5f,
                accentColor = accentColor ?: colorScheme.primary,
                elevation = if (primary && enabled) 10.dp else 4.dp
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
 * Circular Liquid Glass icon button matching `.icon-btn` with a 48dp minimum touch target.
 */
@Composable
fun LiquidGlassIconButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    glassSize: Dp = 42.dp,
    accentColor: Color? = null,
    content: @Composable BoxScope.() -> Unit
) {
    val interactionSource = remember { MutableInteractionSource() }
    val colorScheme = MaterialTheme.colorScheme
    val contentColor = if (enabled) {
        colorScheme.onSurface
    } else {
        colorScheme.onSurfaceVariant.copy(alpha = 0.45f)
    }

    Box(
        modifier = modifier
            .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
            .then(if (enabled) Modifier.pressScale(interactionSource, 0.92f) else Modifier)
            .clip(CircleShape)
            .clickable(
                enabled = enabled,
                interactionSource = interactionSource,
                indication = ripple(bounded = false, radius = 24.dp, color = contentColor),
                role = Role.Button,
                onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(glassSize)
                .liquidGlassSurface(
                    shape = CircleShape,
                    style = GlassSurfaceStyle.BUTTON,
                    cornerRadiusDp = glassSize * 0.5f,
                    accentColor = accentColor ?: colorScheme.primary,
                    elevation = if (enabled) 4.dp else 0.dp
                ),
            contentAlignment = Alignment.Center
        ) {
            CompositionLocalProvider(LocalContentColor provides contentColor) {
                content()
            }
        }
    }
}

/**
 * Exact Jetpack Compose recreation of `.lg-toggle-box` from the user's screenshot & code:
 * pure white `#FFFFFF` `0.24` glow wash when ON, glowing `#FFFFFF` indicator dot (left ON / right OFF),
 * `rgba(255,255,255,0.28)` OFF dot, and spring-animated refractive pill knob with `0.58` rim.
 */
@Composable
fun LiquidGlassToggle(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    accentColor: Color? = null
) {
    val themeConfig = LocalAppThemeConfig.current
    val isLight = themeConfig.isLightSurface
    val onColor = accentColor ?: themeConfig.accentColor
    val offDotColor = if (isLight) Color(0xFF0E0E12).copy(alpha = 0.28f) else Color.White.copy(alpha = 0.28f)
    val haptic = LocalHapticFeedback.current

    val progress by animateFloatAsState(
        targetValue = if (checked) 1f else 0f,
        animationSpec = spring(dampingRatio = 0.64f, stiffness = 380f),
        label = "lg_toggle_progress"
    )
    val dotColor by animateColorAsState(
        targetValue = if (checked) onColor else offDotColor,
        label = "lg_toggle_dot"
    )

    val trackW = 68.dp
    val trackH = 38.dp
    val knobW = 32.dp
    val knobH = 30.dp
    val travel = trackW - knobW - 8.dp

    Box(
        modifier = modifier
            .defaultMinSize(minWidth = 68.dp, minHeight = 48.dp)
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
                    cornerRadiusDp = 19.dp,
                    accentColor = onColor
                )
        ) {
            // Exact `.lg-toggle-glow`: 0.24 opacity #C82B52 inner wash when ON
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(3.dp)
                    .clip(CircleShape)
                    .background(onColor.copy(alpha = progress * 0.24f))
            )

            // Exact `.lg-toggle-dot`: 9dp glowing crimson dot on left when ON, muted white on right when OFF
            Box(
                modifier = Modifier
                    .align(if (checked) Alignment.CenterStart else Alignment.CenterEnd)
                    .padding(horizontal = 10.dp)
                    .size(9.dp)
                    .drawBehind {
                        if (checked) {
                            drawCircle(
                                brush = Brush.radialGradient(
                                    colors = listOf(onColor.copy(alpha = 0.72f), Color.Transparent),
                                    radius = size.minDimension * 1.45f
                                ),
                                radius = size.minDimension * 1.45f
                            )
                        }
                    }
                    .clip(CircleShape)
                    .background(dotColor)
            )

            // Spring-sliding refractive glass pill knob with `rgba(255,255,255,0.58)` thumb rim
            val density = LocalDensity.current
            val travelPx = with(density) { travel.toPx() }
            Box(
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .padding(start = 4.dp)
                    .offset { IntOffset((travelPx * progress).roundToInt(), 0) }
                    .size(width = knobW, height = knobH)
                    .shadow(
                        elevation = 6.dp,
                        shape = CircleShape,
                        ambientColor = Color.Black.copy(alpha = 0.42f)
                    )
                    .liquidGlassSurface(
                        shape = CircleShape,
                        style = GlassSurfaceStyle.BUTTON,
                        cornerRadiusDp = 15.dp,
                        accentColor = onColor
                    )
                    .drawBehind {
                        drawRoundRect(
                            color = Color.White.copy(alpha = 0.58f),
                            cornerRadius = CornerRadius(size.height * 0.5f, size.height * 0.5f),
                            style = Stroke(width = 1.dp.toPx())
                        )
                    }
            )
        }
    }
}

/**
 * Exact Jetpack Compose recreation of `.lg-slider-box` from the user's screenshot & code:
 * 48dp refractive glass box, `rgba(255,255,255,0.24)` 8dp track, glowing `#FFFFFF` fill,
 * 36dp × 24dp refractive pill thumb with `0.58` white rim, and monospace value readout.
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
    val themeConfig = LocalAppThemeConfig.current
    val accent = accentColor ?: themeConfig.accentColor
    val span = (valueRange.endInclusive - valueRange.start).coerceAtLeast(0.0001f)
    val fraction = ((value - valueRange.start) / span).coerceIn(0f, 1f)
    val density = LocalDensity.current
    val thumbW = 36.dp
    val thumbH = 24.dp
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
            .padding(horizontal = 16.dp),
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

            // Exact `.lg-slider-track` (rgba(255,255,255,0.24)) + glowing `#C82B52` fill
            Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
            ) {
                val trackRadius = CornerRadius(size.height * 0.5f, size.height * 0.5f)
                drawRoundRect(
                    color = Color.White.copy(alpha = 0.24f),
                    cornerRadius = trackRadius
                )
                val fillW = thumbCenterX.coerceIn(size.height, size.width)
                drawRoundRect(
                    color = accent.copy(alpha = 0.45f),
                    topLeft = Offset(0f, -2.dp.toPx()),
                    size = Size(fillW, size.height + 4.dp.toPx()),
                    cornerRadius = CornerRadius((size.height + 4.dp.toPx()) * 0.5f, (size.height + 4.dp.toPx()) * 0.5f)
                )
                drawRoundRect(
                    color = accent,
                    size = Size(fillW, size.height),
                    cornerRadius = trackRadius
                )
            }

            // Exact `.lg-slider-thumb` (36dp × 24dp refractive pill + 0.58 rim)
            Box(
                modifier = Modifier
                    .offset { IntOffset(thumbLeftPx.roundToInt(), 0) }
                    .size(width = thumbW, height = thumbH)
                    .shadow(5.dp, CircleShape, ambientColor = Color.Black.copy(alpha = 0.42f))
                    .liquidGlassSurface(
                        shape = CircleShape,
                        style = GlassSurfaceStyle.BUTTON,
                        cornerRadiusDp = 12.dp,
                        accentColor = accent
                    )
                    .drawBehind {
                        drawRoundRect(
                            color = Color.White.copy(alpha = 0.58f),
                            cornerRadius = CornerRadius(size.height * 0.5f, size.height * 0.5f),
                            style = Stroke(width = 1.dp.toPx())
                        )
                    }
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
 * Exact glass capsule container for segmented controls / clusters (`.lg-cluster`).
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
                cornerRadiusDp = 25.dp
            )
            .padding(4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        content = content
    )
}
