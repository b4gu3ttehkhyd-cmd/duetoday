package com.example.ui.components

import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Bolt
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Functions
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.KeyboardArrowUp
import androidx.compose.material.icons.outlined.LocalOffer
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.MarkEmailRead
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.outlined.Psychology
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.UploadFile
import androidx.compose.material.icons.outlined.Verified
import androidx.compose.material.icons.outlined.ZoomIn
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import com.example.R
import com.example.data.cloud.AdminAiRequestItem
import com.example.data.cloud.AiAccessReason
import com.example.data.cloud.AiAccessStatus
import com.example.data.cloud.AiModelChoice
import com.example.data.cloud.AiPaymentOption
import com.example.data.cloud.AiPlanTier
import com.example.data.cloud.CloudAiPaymentRequest
import com.example.data.cloud.CloudUserPresence
import com.example.data.cloud.evaluateAiAccess
import com.example.data.cloud.formatShortExpiryDate
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.JetBrainsMono
import com.example.ui.theme.LocalAppThemeConfig
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.theme.staggeredEntrance

@Composable
fun AiPlanStatusRow(
    accessStatus: AiAccessStatus,
    pendingAdminCount: Int,
    onOpenAdminDialog: () -> Unit,
    onOpenTopUp: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        val activeBuckets = accessStatus.activeModelBuckets
        if (!accessStatus.isAdmin && activeBuckets.isNotEmpty()) {
            val exp = formatShortExpiryDate(accessStatus.expiresAtMillis)
            Row(
                modifier = Modifier
                    .weight(1f)
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                val badgeInteraction = remember { MutableInteractionSource() }
                Surface(
                    onClick = onOpenTopUp,
                    interactionSource = badgeInteraction,
                    shape = RoundedCornerShape(999.dp),
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.82f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)),
                    modifier = Modifier
                        .pressScale(badgeInteraction, 0.96f)
                        .testTag("ai_active_plan_badge")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Verified,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = buildString {
                                append("Plan: ${accessStatus.planLabel} · ${accessStatus.requestsRemaining}/${accessStatus.monthlyLimit} left")
                                if (exp.isNotBlank()) append(" · Exp $exp")
                            },
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            maxLines = 1
                        )
                    }
                }
            }
        } else {
            val statusLabel = when {
                accessStatus.isAdmin -> stringResource(R.string.ai_badge_admin)
                accessStatus.allowed -> {
                    val exp = formatShortExpiryDate(accessStatus.expiresAtMillis)
                    if (exp.isNotBlank()) {
                        stringResource(
                            R.string.ai_badge_active_exp,
                            accessStatus.planLabel,
                            accessStatus.requestsRemaining,
                            accessStatus.monthlyLimit,
                            exp
                        )
                    } else {
                        stringResource(
                            R.string.ai_badge_active_quota,
                            accessStatus.planLabel,
                            accessStatus.requestsRemaining,
                            accessStatus.monthlyLimit
                        )
                    }
                }
                accessStatus.reason == AiAccessReason.QUOTA_REACHED ->
                    "${accessStatus.planLabel} · 0/${accessStatus.monthlyLimit} left"
                accessStatus.reason == AiAccessReason.EXPIRED ->
                    "${accessStatus.planLabel} · Expired"
                accessStatus.freeLiteRemaining > 0 ->
                    "Gemini 3.5 Lite · ${accessStatus.freeLiteRemaining}/${accessStatus.freeLiteLimit} free left"
                else -> "Free Limit Reached · 0/${accessStatus.freeLiteLimit} left"
            }

            Surface(
                shape = RoundedCornerShape(999.dp),
                color = when {
                    accessStatus.isAdmin || accessStatus.allowed ->
                        MaterialTheme.colorScheme.secondaryContainer
                    else -> MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.7f)
                },
                modifier = Modifier.weight(1f, fill = false)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Icon(
                        imageVector = if (accessStatus.allowed) Icons.Outlined.AutoAwesome else Icons.Outlined.Lock,
                        contentDescription = null,
                        tint = if (accessStatus.allowed) {
                            MaterialTheme.colorScheme.onSecondaryContainer
                        } else {
                            MaterialTheme.colorScheme.onErrorContainer
                        },
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = statusLabel,
                        style = MaterialTheme.typography.labelSmall,
                        color = if (accessStatus.allowed) {
                            MaterialTheme.colorScheme.onSecondaryContainer
                        } else {
                            MaterialTheme.colorScheme.onErrorContainer
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }

        if (accessStatus.isAdmin) {
            Spacer(modifier = Modifier.width(8.dp))
            Surface(
                onClick = onOpenAdminDialog,
                shape = RoundedCornerShape(999.dp),
                color = MaterialTheme.colorScheme.primaryContainer,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.45f)),
                modifier = Modifier.testTag("gemini_admin_ai_button")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.AdminPanelSettings,
                        contentDescription = stringResource(R.string.ai_admin_dialog_title),
                        tint = MaterialTheme.colorScheme.onPrimaryContainer,
                        modifier = Modifier.size(15.dp)
                    )
                    Text(
                        text = if (pendingAdminCount > 0) {
                            stringResource(R.string.ai_admin_button_count, pendingAdminCount)
                        } else {
                            stringResource(R.string.ai_admin_button)
                        },
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        maxLines = 1
                    )
                }
            }
        } else if (accessStatus.allowed) {
            Spacer(modifier = Modifier.width(8.dp))
            val manageInteraction = remember { MutableInteractionSource() }
            Surface(
                onClick = onOpenTopUp,
                interactionSource = manageInteraction,
                shape = RoundedCornerShape(999.dp),
                color = MaterialTheme.colorScheme.primaryContainer,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.45f)),
                modifier = Modifier
                    .pressScale(manageInteraction, 0.95f)
                    .testTag("gemini_add_model_pill_button")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Add,
                        contentDescription = stringResource(R.string.ai_add_model_pill_cta),
                        tint = MaterialTheme.colorScheme.onPrimaryContainer,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = if (accessStatus.canAddModels) {
                            stringResource(R.string.ai_add_model_pill_cta)
                        } else {
                            "My Plan"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        maxLines = 1
                    )
                }
            }
        }
    }
}

@Composable
fun FreeGeminiLiteStatusRow(
    accessStatus: AiAccessStatus,
    onOpenUpgrade: () -> Unit,
    modifier: Modifier = Modifier
) {
    val upgradeTransition = rememberInfiniteTransition(label = "gemini_upgrade_cta")
    val shimmerProgress by upgradeTransition.animateFloat(
        initialValue = -0.6f,
        targetValue = 1.8f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 3200, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "upgrade_shimmer"
    )
    val sparklePulse by upgradeTransition.animateFloat(
        initialValue = 0.94f,
        targetValue = 1.14f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1500, easing = DueTodayMotion.EaseInOutStandard),
            repeatMode = RepeatMode.Reverse
        ),
        label = "upgrade_sparkle_pulse"
    )
    val upgradeInteraction = remember { MutableInteractionSource() }
    val upgradeGradient = remember {
        Brush.linearGradient(
            colors = listOf(
                Color(0xFF2A2A34),
                Color(0xFF3E3E4C),
                Color(0xFF23232C)
            )
        )
    }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 6.dp)
            .staggeredEntrance(index = 0, offsetYPx = 14f),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Surface(
            shape = RoundedCornerShape(999.dp),
            color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.72f),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.22f)),
            modifier = Modifier
                .weight(1f, fill = false)
                .testTag("gemini_free_lite_status_pill")
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Icon(
                    imageVector = Icons.Outlined.Bolt,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(14.dp)
                )
                Text(
                    text = "Gemini 3.5 Lite · ${accessStatus.freeLiteRemaining}/${accessStatus.freeLiteLimit} free",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSecondaryContainer,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        Spacer(modifier = Modifier.width(8.dp))
        Surface(
            onClick = onOpenUpgrade,
            interactionSource = upgradeInteraction,
            shape = RoundedCornerShape(999.dp),
            color = Color.Transparent,
            shadowElevation = 6.dp,
            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.28f)),
            modifier = Modifier
                .pressScale(upgradeInteraction, pressedScale = 0.94f)
                .testTag("gemini_free_upgrade_button")
        ) {
            Box(
                modifier = Modifier
                    .background(upgradeGradient)
                    .drawWithContent {
                        drawContent()
                        if (shimmerProgress in 0f..1.4f) {
                            val startX = size.width * shimmerProgress - size.width * 0.35f
                            val endX = startX + size.width * 0.45f
                            drawRect(
                                brush = Brush.linearGradient(
                                    colors = listOf(
                                        Color.Transparent,
                                        Color.White.copy(alpha = 0.28f),
                                        Color.Transparent
                                    ),
                                    start = Offset(startX, 0f),
                                    end = Offset(endX, size.height)
                                )
                            )
                        }
                    }
                    .padding(horizontal = 13.dp, vertical = 7.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.AutoAwesome,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier
                            .size(15.dp)
                            .graphicsLayer {
                                scaleX = sparklePulse
                                scaleY = sparklePulse
                            }
                    )
                    Text(
                        text = "Upgrade",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(Color.White.copy(alpha = 0.22f))
                            .padding(horizontal = 6.dp, vertical = 2.dp)
                    ) {
                        Text(
                            text = "HK\$8+",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun AiModelSelectorRow(
    selectedModel: AiModelChoice,
    accessStatus: AiAccessStatus,
    enabled: Boolean,
    onSelectModel: (AiModelChoice) -> Unit,
    pendingAdminCount: Int = 0,
    onOpenAdminDialog: (() -> Unit)? = null,
    onOpenTopUp: (() -> Unit)? = null,
    onOpenAutoGuide: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val choices = AiModelChoice.entries
    val effectiveSelected = selectedModel.effectiveFor(accessStatus)
    val selectedIndex = choices.indexOf(effectiveSelected).coerceAtLeast(0)
    val themeConfig = LocalAppThemeConfig.current
    val hasOwnedBuckets = !accessStatus.isAdmin && choices.any { choice ->
        val b = accessStatus.quotaFor(choice)
        b != null && b.isOwned
    }
    val hasUtilityActions = onOpenAutoGuide != null ||
        (accessStatus.isAdmin && onOpenAdminDialog != null) ||
        (!accessStatus.isAdmin && accessStatus.allowed && onOpenTopUp != null)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 16.dp, top = 2.dp, bottom = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        LiquidGlassSegmentedSlider(
            items = choices,
            selectedIndex = selectedIndex,
            onSelectIndex = { idx ->
                if (enabled) {
                    onSelectModel(choices[idx])
                }
            },
            enabled = enabled,
            canSelectIndex = { idx -> choices[idx].isAllowedFor(accessStatus) },
            height = if (hasOwnedBuckets) 50.dp else 46.dp,
            itemTestTag = { _, choice -> "ai_model_chip_${choice.storageValue.lowercase()}" },
            modifier = Modifier.testTag("ai_model_slider")
        ) { choice, _, isHighlighted ->
            val allowed = choice.isAllowedFor(accessStatus)
            val bucket = if (!accessStatus.isAdmin) accessStatus.quotaFor(choice) else null
            val isDepleted = bucket != null && bucket.isOwned && bucket.remaining <= 0
            val labelColor = when {
                isHighlighted -> themeConfig.readableAccentOnSurface
                isDepleted -> MaterialTheme.colorScheme.error
                !allowed -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.56f)
                else -> MaterialTheme.colorScheme.onSurfaceVariant
            }
            Column(
                modifier = Modifier.padding(horizontal = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                ) {
                    if (!allowed) {
                        Icon(
                            imageVector = Icons.Outlined.Lock,
                            contentDescription = null,
                            tint = labelColor,
                            modifier = Modifier.size(10.dp)
                        )
                    } else if (choice == AiModelChoice.AUTO && isHighlighted) {
                        Icon(
                            imageVector = Icons.Outlined.AutoAwesome,
                            contentDescription = null,
                            tint = labelColor,
                            modifier = Modifier.size(11.dp)
                        )
                    }
                    Text(
                        text = choice.shortLabel,
                        style = MaterialTheme.typography.labelMedium.copy(fontSize = 11.5.sp),
                        fontWeight = if (isHighlighted) FontWeight.Bold else FontWeight.Medium,
                        color = labelColor,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (bucket != null && bucket.isOwned) {
                    Text(
                        text = "${bucket.remaining}/${bucket.limit}",
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontFamily = JetBrainsMono,
                            fontSize = 9.5.sp,
                            lineHeight = 11.sp
                        ),
                        fontWeight = if (isHighlighted) FontWeight.Bold else FontWeight.Medium,
                        color = when {
                            isDepleted -> MaterialTheme.colorScheme.error
                            isHighlighted -> themeConfig.readableAccentOnSurface.copy(alpha = 0.85f)
                            else -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.72f)
                        },
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }

        if (hasUtilityActions) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (onOpenAutoGuide != null) {
                    val guideInteraction = remember { MutableInteractionSource() }
                    Box(
                        modifier = Modifier
                            .heightIn(min = 32.dp)
                            .liquidGlassSurface(
                                shape = CircleShape,
                                style = GlassSurfaceStyle.PILL,
                                cornerRadiusDp = 999.dp
                            )
                            .clip(CircleShape)
                            .clickable(
                                interactionSource = guideInteraction,
                                indication = null,
                                enabled = enabled,
                                onClick = onOpenAutoGuide
                            )
                            .pressScale(guideInteraction, 0.94f)
                            .padding(horizontal = 11.dp, vertical = 6.dp)
                            .testTag("ai_how_it_works_pill"),
                        contentAlignment = Alignment.Center
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.AutoAwesome,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(12.dp)
                            )
                            Text(
                                text = stringResource(R.string.ai_how_it_works_pill),
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Medium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1
                            )
                        }
                    }
                } else {
                    Spacer(modifier = Modifier.width(1.dp))
                }

                if (accessStatus.isAdmin && onOpenAdminDialog != null) {
                    val adminInteraction = remember { MutableInteractionSource() }
                    Box(
                        modifier = Modifier
                            .heightIn(min = 32.dp)
                            .liquidGlassSurface(
                                shape = CircleShape,
                                style = GlassSurfaceStyle.PILL,
                                cornerRadiusDp = 999.dp
                            )
                            .clip(CircleShape)
                            .clickable(
                                interactionSource = adminInteraction,
                                indication = null,
                                onClick = onOpenAdminDialog
                            )
                            .pressScale(adminInteraction, 0.94f)
                            .padding(horizontal = 11.dp, vertical = 6.dp)
                            .testTag("gemini_admin_ai_button"),
                        contentAlignment = Alignment.Center
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.AdminPanelSettings,
                                contentDescription = stringResource(R.string.ai_admin_dialog_title),
                                tint = themeConfig.readableAccentOnSurface,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = if (pendingAdminCount > 0) {
                                    stringResource(R.string.ai_admin_button_count, pendingAdminCount)
                                } else {
                                    stringResource(R.string.ai_admin_button)
                                },
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = themeConfig.readableAccentOnSurface,
                                maxLines = 1
                            )
                        }
                    }
                } else if (!accessStatus.isAdmin && accessStatus.allowed && onOpenTopUp != null) {
                    val addInteraction = remember { MutableInteractionSource() }
                    Box(
                        modifier = Modifier
                            .heightIn(min = 32.dp)
                            .liquidGlassSurface(
                                shape = CircleShape,
                                style = GlassSurfaceStyle.ACCENT_BUTTON,
                                cornerRadiusDp = 999.dp
                            )
                            .clip(CircleShape)
                            .clickable(
                                interactionSource = addInteraction,
                                indication = null,
                                onClick = onOpenTopUp
                            )
                            .pressScale(addInteraction, 0.94f)
                            .padding(horizontal = 12.dp, vertical = 6.dp)
                            .testTag("gemini_add_model_pill_button"),
                        contentAlignment = Alignment.Center
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Add,
                                contentDescription = stringResource(R.string.ai_add_model_pill_cta),
                                tint = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = if (accessStatus.canAddModels) {
                                    stringResource(R.string.ai_add_model_pill_cta)
                                } else {
                                    "Top Up"
                                },
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onPrimary,
                                maxLines = 1
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AiAutoRoutingGuideDialog(
    accessStatus: AiAccessStatus,
    onDismiss: () -> Unit
) {
    val hydrogenAllowed = AiModelChoice.HYDROGEN.isAllowedFor(accessStatus)
    val neonAllowed = AiModelChoice.NEON.isAllowedFor(accessStatus)
    val flashAllowed = AiModelChoice.FLASH_38.isAllowedFor(accessStatus)

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth(0.92f)
                .widthIn(max = 540.dp)
                .liquidGlassSurface(
                    shape = RoundedCornerShape(28.dp),
                    style = GlassSurfaceStyle.SHEET
                )
                .testTag("ai_auto_routing_guide_dialog")
        ) {
            Column(
                modifier = Modifier
                    .verticalScroll(rememberScrollState())
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier.size(32.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Outlined.AutoAwesome,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(17.dp)
                            )
                        }
                    }
                    Text(
                        text = stringResource(R.string.ai_auto_guide_title),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = onDismiss) {
                        Icon(
                            imageVector = Icons.Outlined.Close,
                            contentDescription = stringResource(R.string.ai_admin_close)
                        )
                    }
                }
                Text(
                    text = stringResource(R.string.ai_auto_guide_subtitle),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                AutoRoutingRuleRow(
                    icon = Icons.Outlined.Functions,
                    badge = "4 Hydrogen",
                    title = stringResource(R.string.ai_auto_rule_hydrogen_title),
                    desc = stringResource(R.string.ai_auto_rule_hydrogen_desc),
                    containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.72f),
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                    unlocked = hydrogenAllowed,
                    modifier = Modifier.staggeredEntrance(index = 0, offsetYPx = 18f)
                )
                AutoRoutingRuleRow(
                    icon = Icons.Outlined.Psychology,
                    badge = "4 Neon",
                    title = stringResource(R.string.ai_auto_rule_neon_title),
                    desc = stringResource(R.string.ai_auto_rule_neon_desc),
                    containerColor = MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.72f),
                    contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
                    unlocked = neonAllowed,
                    modifier = Modifier.staggeredEntrance(index = 1, offsetYPx = 18f)
                )
                AutoRoutingRuleRow(
                    icon = Icons.Outlined.Bolt,
                    badge = "3.8 Flash",
                    title = stringResource(R.string.ai_auto_rule_flash_title),
                    desc = stringResource(R.string.ai_auto_rule_flash_desc),
                    containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f),
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                    unlocked = flashAllowed,
                    modifier = Modifier.staggeredEntrance(index = 2, offsetYPx = 18f)
                )
                Text(
                    text = stringResource(R.string.ai_auto_guide_fallback_note),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.85f)
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    FilledTonalButton(onClick = onDismiss) {
                        Text(text = "Got it")
                    }
                }
            }
        }
    }
}

@Composable
fun AiAutoRoutingGuideCard(
    accessStatus: AiAccessStatus,
    compact: Boolean = false,
    initiallyExpanded: Boolean = true,
    modifier: Modifier = Modifier
) {
    var expanded by rememberSaveable(compact) { mutableStateOf(initiallyExpanded) }
    val hydrogenAllowed = AiModelChoice.HYDROGEN.isAllowedFor(accessStatus)
    val neonAllowed = AiModelChoice.NEON.isAllowedFor(accessStatus)
    val flashAllowed = AiModelChoice.FLASH_38.isAllowedFor(accessStatus)

    Box(
        modifier = modifier
            .fillMaxWidth()
            .liquidGlassSurface(
                shape = RoundedCornerShape(22.dp),
                style = GlassSurfaceStyle.SUBTLE_CARD,
                accentColor = MaterialTheme.colorScheme.primary
            )
            .testTag("ai_auto_routing_guide_card")
    ) {
        Column(
            modifier = Modifier.padding(
                horizontal = if (compact) 14.dp else 16.dp,
                vertical = if (compact) 10.dp else 14.dp
            ),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .clickable { expanded = !expanded }
                    .testTag("ai_auto_routing_guide_toggle"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.size(32.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Outlined.AutoAwesome,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(17.dp)
                        )
                    }
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = stringResource(R.string.ai_auto_guide_title),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    if (!expanded) {
                        Text(
                            text = "Math → 4 Hydrogen · Proofs & Code → 4 Neon · Quick Q&A → 3.8 Flash",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                Icon(
                    imageVector = if (expanded) Icons.Outlined.KeyboardArrowUp else Icons.Outlined.KeyboardArrowDown,
                    contentDescription = if (expanded) "Collapse Auto routing guide" else "Expand Auto routing guide",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(20.dp)
                )
            }

            AnimatedVisibility(
                visible = expanded,
                enter = expandVertically() + fadeIn(),
                exit = shrinkVertically() + fadeOut()
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = stringResource(R.string.ai_auto_guide_subtitle),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    AutoRoutingRuleRow(
                        icon = Icons.Outlined.Functions,
                        badge = "4 Hydrogen",
                        title = stringResource(R.string.ai_auto_rule_hydrogen_title),
                        desc = stringResource(R.string.ai_auto_rule_hydrogen_desc),
                        containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.72f),
                        contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                        unlocked = hydrogenAllowed
                    )
                    AutoRoutingRuleRow(
                        icon = Icons.Outlined.Psychology,
                        badge = "4 Neon",
                        title = stringResource(R.string.ai_auto_rule_neon_title),
                        desc = stringResource(R.string.ai_auto_rule_neon_desc),
                        containerColor = MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.72f),
                        contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
                        unlocked = neonAllowed
                    )
                    AutoRoutingRuleRow(
                        icon = Icons.Outlined.Bolt,
                        badge = "3.8 Flash",
                        title = stringResource(R.string.ai_auto_rule_flash_title),
                        desc = stringResource(R.string.ai_auto_rule_flash_desc),
                        containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f),
                        contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                        unlocked = flashAllowed
                    )
                    Text(
                        text = stringResource(R.string.ai_auto_guide_fallback_note),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.85f)
                    )
                }
            }
        }
    }
}

@Composable
private fun AutoRoutingRuleRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    badge: String,
    title: String,
    desc: String,
    containerColor: Color,
    contentColor: Color,
    unlocked: Boolean,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(13.dp),
        color = MaterialTheme.colorScheme.surface.copy(alpha = if (unlocked) 0.94f else 0.58f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.16f)),
        modifier = modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 11.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = if (unlocked) containerColor else MaterialTheme.colorScheme.surfaceVariant,
                modifier = Modifier.size(34.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = if (unlocked) icon else Icons.Outlined.Lock,
                        contentDescription = null,
                        tint = if (unlocked) contentColor else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(17.dp)
                    )
                }
            }
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(1.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    if (!unlocked) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant
                        ) {
                            Text(
                                text = "Locked",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                            )
                        }
                    } else {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = containerColor
                        ) {
                            Text(
                                text = badge,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = contentColor,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                            )
                        }
                    }
                }
                Text(
                    text = desc,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
private fun rememberBase64ImageBitmap(dataUrl: String): ImageBitmap? {
    return remember(dataUrl) {
        if (dataUrl.isBlank()) return@remember null
        runCatching {
            val base64Part = dataUrl.substringAfter("base64,", dataUrl)
            val bytes = Base64.decode(base64Part, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
        }.getOrNull()
    }
}

@Composable
private fun rememberUriPreviewBitmap(uri: Uri?): ImageBitmap? {
    val context = LocalContext.current
    val state by produceState<ImageBitmap?>(initialValue = null, key1 = uri) {
        value = if (uri == null) {
            null
        } else {
            withContext(Dispatchers.IO) {
                runCatching {
                    val opts = BitmapFactory.Options().apply { inSampleSize = 2 }
                    context.contentResolver.openInputStream(uri)?.use { stream ->
                        BitmapFactory.decodeStream(stream, null, opts)?.asImageBitmap()
                    }
                }.getOrNull()
            }
        }
    }
    return state
}

private enum class AiShopTab {
    SHOP,
    COMPARE,
    STORY
}

private data class AiShopPlanSpec(
    val option: AiPaymentOption,
    val title: String,
    val shortTitle: String,
    val quotaTag: String,
    val price: String,
    val originalPrice: String?,
    val savingsTag: String?,
    val badge: String?,
    val description: String,
    val highlights: List<String>,
    val icon: ImageVector,
    val accentContainer: Color,
    val accentContent: Color,
    val featured: Boolean,
    val activeStatusLabel: String?,
    val activeStatusDepleted: Boolean,
    val testTag: String
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AiPaywallContent(
    accessStatus: AiAccessStatus,
    paymentRequest: CloudAiPaymentRequest?,
    isSubmitting: Boolean,
    isScanningReceipt: Boolean = false,
    isClaimingCircleTrial: Boolean = false,
    receiptScanError: String? = null,
    onClearReceiptScanError: () -> Unit = {},
    onClaimCircleTrial: () -> Unit = {},
    onStartCircleTrial: () -> Unit = {},
    onVerifyReceiptAndUnlock: (option: AiPaymentOption, alipayNote: String, alipayPhone: String, receiptUri: Uri) -> Unit = { _, _, _, _ -> },
    onSubmitPaymentRequest: (option: AiPaymentOption, alipayNote: String, alipayPhone: String, receiptUri: Uri?, paidWithCash: Boolean) -> Unit,
    initialOption: AiPaymentOption? = null,
    onBackToChat: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val canTopUp = accessStatus.canRequestTopUp
    val defaultOption = when {
        initialOption != null && (initialOption != AiPaymentOption.TOPUP_100 || canTopUp) -> initialOption
        paymentRequest?.requestedPlan == AiPaymentOption.BUNDLE_ALL.cloudValue -> AiPaymentOption.BUNDLE_ALL
        paymentRequest?.requestedPlan == AiPaymentOption.NEON.cloudValue -> AiPaymentOption.NEON
        paymentRequest?.requestedPlan == AiPaymentOption.FLASH_38.cloudValue -> AiPaymentOption.FLASH_38
        canTopUp && accessStatus.reason == AiAccessReason.QUOTA_REACHED -> AiPaymentOption.TOPUP_100
        accessStatus.allowed && !accessStatus.neonQuota.isOwned -> AiPaymentOption.NEON
        accessStatus.allowed && !accessStatus.hydrogenQuota.isOwned -> AiPaymentOption.HYDROGEN
        else -> AiPaymentOption.BUNDLE_ALL
    }
    var activeShopTabName by rememberSaveable { mutableStateOf(AiShopTab.SHOP.name) }
    val activeShopTab = runCatching { AiShopTab.valueOf(activeShopTabName) }.getOrDefault(AiShopTab.SHOP)
    var showQrZoomDialog by rememberSaveable { mutableStateOf(false) }

    var selectedOptionName by rememberSaveable(paymentRequest?.requestedPlan, initialOption, canTopUp) {
        mutableStateOf(defaultOption.cloudValue)
    }
    var alipayNote by rememberSaveable(paymentRequest?.alipayNote) {
        mutableStateOf(paymentRequest?.alipayNote.orEmpty())
    }
    var alipayPhone by rememberSaveable(paymentRequest?.alipayPhone) {
        mutableStateOf(paymentRequest?.alipayPhone.orEmpty())
    }
    var selectedReceiptUriString by rememberSaveable { mutableStateOf("") }
    val selectedReceiptUri = remember(selectedReceiptUriString) {
        selectedReceiptUriString.takeIf { it.isNotBlank() }?.let { Uri.parse(it) }
    }
    val receiptPreviewBitmap = rememberUriPreviewBitmap(selectedReceiptUri)
    val receiptPhotoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            selectedReceiptUriString = uri.toString()
            onClearReceiptScanError()
        }
    }
    var hasEditedAlipayName by rememberSaveable { mutableStateOf(false) }
    var hasEditedAlipayPhone by rememberSaveable { mutableStateOf(false) }
    val trimmedAlipayName = alipayNote.trim()
    val trimmedAlipayPhone = alipayPhone.trim()
    val isAlipayNameValid = trimmedAlipayName.isNotEmpty()
    val isAlipayPhoneValid = trimmedAlipayPhone.count { it.isDigit() } >= 6
    val showAlipayNameError = hasEditedAlipayName && !isAlipayNameValid
    val showAlipayPhoneError = hasEditedAlipayPhone && !isAlipayPhoneValid
    val selectedOption = AiPaymentOption.fromCloudValue(selectedOptionName).let { opt ->
        if (opt == AiPaymentOption.TOPUP_100 && !canTopUp) AiPaymentOption.BUNDLE_ALL else opt
    }

    val ownsAllThree = !accessStatus.isAdmin &&
        accessStatus.neonQuota.isOwned &&
        accessStatus.hydrogenQuota.isOwned &&
        accessStatus.flashQuota.isOwned
    val bundleActiveStatus = if (ownsAllThree) {
        val exp = formatShortExpiryDate(accessStatus.expiresAtMillis)
        "Active · ${accessStatus.requestsRemaining}/${accessStatus.monthlyLimit} left" +
            if (exp.isNotBlank()) " · Exp $exp" else ""
    } else null
    val neonActiveStatus = if (!accessStatus.isAdmin && accessStatus.neonQuota.isOwned) {
        val q = accessStatus.neonQuota
        val exp = formatShortExpiryDate(q.expiresAtMillis)
        "Active · ${q.remaining}/${q.limit} left" +
            if (exp.isNotBlank()) " · Exp $exp" else ""
    } else null
    val hydrogenActiveStatus = if (!accessStatus.isAdmin && accessStatus.hydrogenQuota.isOwned) {
        val q = accessStatus.hydrogenQuota
        val exp = formatShortExpiryDate(q.expiresAtMillis)
        "Active · ${q.remaining}/${q.limit} left" +
            if (exp.isNotBlank()) " · Exp $exp" else ""
    } else null
    val flashActiveStatus = if (!accessStatus.isAdmin && accessStatus.flashQuota.isOwned) {
        val q = accessStatus.flashQuota
        val exp = formatShortExpiryDate(q.expiresAtMillis)
        "Active · ${q.remaining}/${q.limit} left" +
            if (exp.isNotBlank()) " · Exp $exp" else ""
    } else null

    val bundleSpec = AiShopPlanSpec(
        option = AiPaymentOption.BUNDLE_ALL,
        title = stringResource(R.string.ai_plan_bundle_title),
        shortTitle = "Bundle (All 3)",
        quotaTag = "280 req · 3 models",
        price = "HK$50",
        originalPrice = stringResource(R.string.ai_shop_normal_price),
        savingsTag = stringResource(R.string.ai_plan_bundle_savings),
        badge = if (bundleActiveStatus != null) "Owned" else stringResource(R.string.ai_plan_recommended),
        description = "Unlock all 3 next-gen models, Circle to Search & PDF uploads for a fraction of HK$158/mo.",
        highlights = listOf(
            "80 Neon 4 + 100 Hydrogen 4 + 100 Flash 3.8 (280 total)",
            "3 separate request counters + full 3-tier Auto Smart Routing",
            "Unlocks Circle to Search + PDF, doc, code & audio uploads"
        ),
        icon = Icons.Outlined.AutoAwesome,
        accentContainer = MaterialTheme.colorScheme.primaryContainer,
        accentContent = MaterialTheme.colorScheme.onPrimaryContainer,
        featured = true,
        activeStatusLabel = bundleActiveStatus,
        activeStatusDepleted = ownsAllThree && accessStatus.requestsRemaining <= 0,
        testTag = "ai_plan_card_bundle"
    )
    val neonSpec = AiShopPlanSpec(
        option = AiPaymentOption.NEON,
        title = stringResource(R.string.ai_plan_neon_title),
        shortTitle = "Neon 4",
        quotaTag = "50 req · Flagship",
        price = "HK$20",
        originalPrice = stringResource(R.string.ai_shop_normal_price),
        savingsTag = stringResource(R.string.ai_plan_neon_savings),
        badge = if (neonActiveStatus != null) "Owned" else stringResource(R.string.ai_plan_neon_badge),
        description = "Normally HK$158/mo — flagship Neon 4 solves tough proofs, calculus & coding cleanly.",
        highlights = listOf(
            "50 Gemini 4 Neon requests (Medium thinking · HK$0.40/req)",
            "Built for AP/IB/DSE exams, tough proofs, calculus & debugging",
            "Includes Circle to Search + PDF/file uploads (not in 3.5 Lite)"
        ),
        icon = Icons.Outlined.Psychology,
        accentContainer = MaterialTheme.colorScheme.tertiaryContainer,
        accentContent = MaterialTheme.colorScheme.onTertiaryContainer,
        featured = false,
        activeStatusLabel = neonActiveStatus,
        activeStatusDepleted = accessStatus.neonQuota.isOwned && accessStatus.neonQuota.remaining <= 0,
        testTag = "ai_plan_card_neon"
    )
    val hydrogenSpec = AiShopPlanSpec(
        option = AiPaymentOption.HYDROGEN,
        title = stringResource(R.string.ai_plan_hydrogen_title),
        shortTitle = "Hydrogen 4",
        quotaTag = "100 req · STEM",
        price = "HK$15",
        originalPrice = null,
        savingsTag = stringResource(R.string.ai_plan_hydrogen_savings),
        badge = if (hydrogenActiveStatus != null) "Owned" else stringResource(R.string.ai_plan_hydrogen_badge),
        description = "Razor-sharp upgrade over 3.5 Lite for math homework, science diagrams, essays & Circle to Search.",
        highlights = listOf(
            "100 Gemini 4 Hydrogen requests for 30 days",
            "Far more accurate than 3.5 Lite on algebra, geometry, STEM & essays",
            "Unlocks Circle to Search, PDF/file uploads + HK$5 top-up eligible"
        ),
        icon = Icons.Outlined.Functions,
        accentContainer = MaterialTheme.colorScheme.secondaryContainer,
        accentContent = MaterialTheme.colorScheme.onSecondaryContainer,
        featured = false,
        activeStatusLabel = hydrogenActiveStatus,
        activeStatusDepleted = accessStatus.hydrogenQuota.isOwned && accessStatus.hydrogenQuota.remaining <= 0,
        testTag = "ai_plan_card_hydrogen"
    )
    val flashSpec = AiShopPlanSpec(
        option = AiPaymentOption.FLASH_38,
        title = stringResource(R.string.ai_plan_flash_title),
        shortTitle = "Flash 3.8",
        quotaTag = "100 req · Everyday",
        price = "HK$8",
        originalPrice = null,
        savingsTag = stringResource(R.string.ai_plan_flash_savings),
        badge = if (flashActiveStatus != null) "Owned" else stringResource(R.string.ai_plan_flash_badge),
        description = "Budget-friendly everyday upgrade over 3.5 Lite with Circle to Search and full PDF/file uploads.",
        highlights = listOf(
            "100 Gemini 3.8 Flash requests for 30 days",
            "Noticeably smarter than 3.5 Lite on homework steps & summaries",
            "Unlocks Circle to Search, PDF/file uploads + HK$5 top-ups"
        ),
        icon = Icons.Outlined.Bolt,
        accentContainer = MaterialTheme.colorScheme.surfaceVariant,
        accentContent = MaterialTheme.colorScheme.onSurfaceVariant,
        featured = false,
        activeStatusLabel = flashActiveStatus,
        activeStatusDepleted = accessStatus.flashQuota.isOwned && accessStatus.flashQuota.remaining <= 0,
        testTag = "ai_plan_card_flash"
    )
    val topUpSpec = AiShopPlanSpec(
        option = AiPaymentOption.TOPUP_100,
        title = stringResource(R.string.ai_plan_topup_title),
        shortTitle = "+100 Top-Up",
        quotaTag = "+100 req · Flash/Hydrogen",
        price = "HK$5",
        originalPrice = null,
        savingsTag = stringResource(R.string.ai_plan_topup_savings),
        badge = stringResource(R.string.ai_plan_topup_badge),
        description = stringResource(R.string.ai_plan_topup_desc),
        highlights = listOf(
            "Adds +100 extra requests to active Flash 3.8 or Hydrogen 4",
            "Just HK$0.05 per request (does not add to Neon 4)",
            "Resets in 30 days right after AlipayHK confirmation"
        ),
        icon = Icons.Outlined.Add,
        accentContainer = MaterialTheme.colorScheme.secondaryContainer,
        accentContent = MaterialTheme.colorScheme.onSecondaryContainer,
        featured = false,
        activeStatusLabel = null,
        activeStatusDepleted = false,
        testTag = "ai_plan_card_topup"
    )
    val selectedPlanSpec = listOfNotNull(
        bundleSpec,
        neonSpec,
        hydrogenSpec,
        flashSpec,
        if (canTopUp) topUpSpec else null
    ).firstOrNull { it.option == selectedOption } ?: bundleSpec

    val qrPainter = rememberAlipayHkQrPainter()
    val scrollState = rememberScrollState()

    if (showQrZoomDialog && qrPainter != null) {
        Dialog(
            onDismissRequest = { showQrZoomDialog = false },
            properties = DialogProperties(usePlatformDefaultWidth = true)
        ) {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.4f))
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = stringResource(R.string.ai_qr_zoom_title, selectedOption.priceHkd),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = Color.White,
                        shadowElevation = 2.dp,
                        modifier = Modifier.size(250.dp)
                    ) {
                        Image(
                            painter = qrPainter,
                            contentDescription = stringResource(R.string.ai_qr_cd),
                            contentScale = ContentScale.Fit,
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(10.dp)
                        )
                    }
                    Text(
                        text = stringResource(R.string.ai_receipt_upload_hint),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center
                    )
                    Button(
                        onClick = { showQrZoomDialog = false },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(stringResource(R.string.ai_qr_zoom_close))
                    }
                }
            }
        }
    }

    BoxWithConstraints(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter
    ) {
        val isWideShop = maxWidth >= 680.dp
        val isTwoColumnInputs = maxWidth >= 340.dp

        Column(
            modifier = Modifier
                .widthIn(max = if (isWideShop) 980.dp else 600.dp)
                .fillMaxWidth()
                .verticalScroll(scrollState)
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Compact Top Header Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (onBackToChat != null) {
                    TextButton(
                        onClick = onBackToChat,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        modifier = Modifier.testTag("ai_paywall_back_to_chat_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(stringResource(R.string.ai_paywall_back_to_chat))
                    }
                } else {
                    Spacer(modifier = Modifier.width(1.dp))
                }
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.staggeredEntrance(index = 0, offsetYPx = 12f)
                ) {
                    Text(
                        text = stringResource(R.string.ai_paywall_eyebrow),
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }

            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = when {
                        accessStatus.allowed -> stringResource(R.string.ai_paywall_title_topup)
                        accessStatus.reason == AiAccessReason.EXPIRED -> stringResource(R.string.ai_paywall_title_expired)
                        accessStatus.reason == AiAccessReason.QUOTA_REACHED -> stringResource(R.string.ai_paywall_title_quota)
                        accessStatus.freeLiteRemaining <= 0 -> stringResource(R.string.ai_paywall_title_free_used)
                        else -> stringResource(R.string.ai_paywall_title)
                    },
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onBackground,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.staggeredEntrance(index = 1, offsetYPx = 14f)
                )
                Text(
                    text = when {
                        accessStatus.allowed -> stringResource(R.string.ai_paywall_subtitle_topup)
                        accessStatus.reason == AiAccessReason.EXPIRED -> stringResource(R.string.ai_paywall_subtitle_expired)
                        accessStatus.reason == AiAccessReason.QUOTA_REACHED -> stringResource(
                            R.string.ai_paywall_subtitle_quota,
                            accessStatus.requestsUsed,
                            accessStatus.monthlyLimit
                        )
                        accessStatus.freeLiteRemaining <= 0 -> stringResource(
                            R.string.ai_paywall_subtitle_free_used,
                            accessStatus.freeLiteLimit
                        )
                        else -> stringResource(R.string.ai_paywall_subtitle)
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier
                        .widthIn(max = 560.dp)
                        .staggeredEntrance(index = 2, offsetYPx = 14f)
                )
            }

            if (!accessStatus.isAdmin && (accessStatus.activeModelBuckets.isNotEmpty() || accessStatus.allowed)) {
                val activePlanExp = formatShortExpiryDate(accessStatus.expiresAtMillis)
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.52f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.32f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("ai_shop_active_plan_summary")
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 13.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "YOUR ACTIVE PLAN",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                Text(
                                    text = accessStatus.planLabel,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = if (accessStatus.requestsRemaining > 0) {
                                    MaterialTheme.colorScheme.primary
                                } else {
                                    MaterialTheme.colorScheme.error
                                }
                            ) {
                                Text(
                                    text = "${accessStatus.requestsRemaining}/${accessStatus.monthlyLimit} left",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = if (accessStatus.requestsRemaining > 0) {
                                        MaterialTheme.colorScheme.onPrimary
                                    } else {
                                        MaterialTheme.colorScheme.onError
                                    },
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                            }
                        }
                        if (accessStatus.activeModelBuckets.isNotEmpty()) {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                accessStatus.activeModelBuckets.forEach { bucket ->
                                    val bucketExp = formatShortExpiryDate(bucket.expiresAtMillis)
                                    Surface(
                                        shape = RoundedCornerShape(999.dp),
                                        color = if (bucket.remaining > 0) {
                                            MaterialTheme.colorScheme.surface.copy(alpha = 0.88f)
                                        } else {
                                            MaterialTheme.colorScheme.errorContainer
                                        }
                                    ) {
                                        Text(
                                            text = buildString {
                                                append("${bucket.shortLabel}: ${bucket.remaining}/${bucket.limit} left")
                                                if (bucketExp.isNotBlank()) append(" · Exp $bucketExp")
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.SemiBold,
                                            color = if (bucket.remaining > 0) {
                                                MaterialTheme.colorScheme.onSurface
                                            } else {
                                                MaterialTheme.colorScheme.onErrorContainer
                                            },
                                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                                        )
                                    }
                                }
                            }
                        } else if (activePlanExp.isNotBlank()) {
                            Text(
                                text = "Valid until $activePlanExp",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            // Live Pending / Rejected Request Banner
            if (paymentRequest != null && paymentRequest.status.equals("PENDING", ignoreCase = true)) {
                val reqOption = AiPaymentOption.fromCloudValue(paymentRequest.requestedPlan)
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.6f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.tertiary.copy(alpha = 0.5f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("ai_payment_pending_banner")
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.HourglassTop,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.tertiary,
                            modifier = Modifier.size(20.dp)
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = stringResource(R.string.ai_status_pending_title),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onTertiaryContainer
                            )
                            Text(
                                text = stringResource(
                                    R.string.ai_status_pending_body,
                                    reqOption.displayName,
                                    paymentRequest.amountHkd
                                ),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onTertiaryContainer
                            )
                            val payerMeta = listOfNotNull(
                                paymentRequest.alipayNote.takeIf { it.isNotBlank() }?.let { "AlipayHK Name: $it" },
                                paymentRequest.alipayPhone.takeIf { it.isNotBlank() }?.let { "Phone: $it" }
                            ).joinToString(" · ")
                            if (payerMeta.isNotBlank()) {
                                Text(
                                    text = payerMeta,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onTertiaryContainer.copy(alpha = 0.85f)
                                )
                            }
                        }
                    }
                }
            } else if (paymentRequest != null && paymentRequest.status.equals("REJECTED", ignoreCase = true)) {
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.7f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.45f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.ErrorOutline,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.error,
                            modifier = Modifier.size(20.dp)
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = stringResource(R.string.ai_status_rejected_title),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onErrorContainer
                            )
                            Text(
                                text = paymentRequest.adminNote.ifBlank {
                                    stringResource(R.string.ai_status_rejected_body)
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onErrorContainer
                            )
                        }
                    }
                }
            }

            // Segmented Shop Tabs so users don't have to scroll down past everything
            AiShopSegmentedTabs(
                activeTab = activeShopTab,
                onSelectTab = { activeShopTabName = it.name },
                modifier = Modifier.fillMaxWidth()
            )

            Crossfade(
                targetState = activeShopTab,
                label = "ai_shop_tab_transition",
                modifier = Modifier.fillMaxWidth()
            ) { tab ->
                when (tab) {
                    AiShopTab.SHOP -> {
                        val planSelectionPane: @Composable (Modifier) -> Unit = { paneModifier ->
                            Column(
                                modifier = paneModifier,
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                // 2x2 Compact Plan Grid (all 4 packs visible without scrolling!)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(IntrinsicSize.Max),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    AiCompactPlanTile(
                                        spec = bundleSpec,
                                        selected = selectedOption == AiPaymentOption.BUNDLE_ALL,
                                        onClick = { selectedOptionName = AiPaymentOption.BUNDLE_ALL.cloudValue },
                                        modifier = Modifier
                                            .weight(1f)
                                            .fillMaxHeight()
                                            .testTag(bundleSpec.testTag)
                                    )
                                    AiCompactPlanTile(
                                        spec = neonSpec,
                                        selected = selectedOption == AiPaymentOption.NEON,
                                        onClick = { selectedOptionName = AiPaymentOption.NEON.cloudValue },
                                        modifier = Modifier
                                            .weight(1f)
                                            .fillMaxHeight()
                                            .testTag(neonSpec.testTag)
                                    )
                                }
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(IntrinsicSize.Max),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    AiCompactPlanTile(
                                        spec = hydrogenSpec,
                                        selected = selectedOption == AiPaymentOption.HYDROGEN,
                                        onClick = { selectedOptionName = AiPaymentOption.HYDROGEN.cloudValue },
                                        modifier = Modifier
                                            .weight(1f)
                                            .fillMaxHeight()
                                            .testTag(hydrogenSpec.testTag)
                                    )
                                    AiCompactPlanTile(
                                        spec = flashSpec,
                                        selected = selectedOption == AiPaymentOption.FLASH_38,
                                        onClick = { selectedOptionName = AiPaymentOption.FLASH_38.cloudValue },
                                        modifier = Modifier
                                            .weight(1f)
                                            .fillMaxHeight()
                                            .testTag(flashSpec.testTag)
                                    )
                                }
                                if (canTopUp) {
                                    AiCompactTopUpStrip(
                                        spec = topUpSpec,
                                        selected = selectedOption == AiPaymentOption.TOPUP_100,
                                        onClick = { selectedOptionName = AiPaymentOption.TOPUP_100.cloudValue },
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag(topUpSpec.testTag)
                                    )
                                }

                                // Single Selected Pack Perks Card (no 5x duplicated bullets!)
                                AiSelectedPackDetailCard(
                                    spec = selectedPlanSpec,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }

                        val checkoutPane: @Composable (Modifier) -> Unit = { paneModifier ->
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.42f)),
                                modifier = paneModifier
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(13.dp),
                                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f),
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.28f)),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(horizontal = 12.dp, vertical = 8.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = "SELECTED PACK",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.78f)
                                                )
                                                Text(
                                                    text = selectedOption.displayName,
                                                    style = MaterialTheme.typography.titleSmall,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = MaterialTheme.colorScheme.onPrimaryContainer
                                                )
                                            }
                                            Surface(
                                                shape = RoundedCornerShape(999.dp),
                                                color = MaterialTheme.colorScheme.primary
                                            ) {
                                                Text(
                                                    text = "Pay HK$${selectedOption.priceHkd}",
                                                    style = MaterialTheme.typography.labelLarge,
                                                    fontWeight = FontWeight.Bold,
                                                    color = MaterialTheme.colorScheme.onPrimary,
                                                    modifier = Modifier.padding(horizontal = 11.dp, vertical = 4.dp)
                                                )
                                            }
                                        }
                                    }

                                    // Compact QR + Steps side-by-side (saves ~180dp of vertical scroll!)
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(
                                            horizontalAlignment = Alignment.CenterHorizontally,
                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Surface(
                                                shape = RoundedCornerShape(14.dp),
                                                color = Color.White,
                                                shadowElevation = 2.dp,
                                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.25f)),
                                                modifier = Modifier
                                                    .size(96.dp)
                                                    .clip(RoundedCornerShape(14.dp))
                                                    .clickable(enabled = qrPainter != null) { showQrZoomDialog = true }
                                                    .testTag("ai_qr_zoom_trigger")
                                            ) {
                                                if (qrPainter != null) {
                                                    Image(
                                                        painter = qrPainter,
                                                        contentDescription = stringResource(R.string.ai_qr_cd),
                                                        contentScale = ContentScale.Fit,
                                                        modifier = Modifier
                                                            .fillMaxSize()
                                                            .padding(5.dp)
                                                    )
                                                }
                                            }
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(3.dp),
                                                modifier = Modifier.clickable(enabled = qrPainter != null) {
                                                    showQrZoomDialog = true
                                                }
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Outlined.ZoomIn,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.primary,
                                                    modifier = Modifier.size(12.dp)
                                                )
                                                Text(
                                                    text = stringResource(R.string.ai_qr_tap_zoom),
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.primary,
                                                    fontWeight = FontWeight.SemiBold
                                                )
                                            }
                                        }
                                        Column(
                                            modifier = Modifier.weight(1f),
                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Text(
                                                text = stringResource(R.string.ai_qr_title),
                                                style = MaterialTheme.typography.titleSmall,
                                                fontWeight = FontWeight.Bold,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                            Text(
                                                text = stringResource(R.string.ai_qr_steps),
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                    }

                                    // Side-by-side Name & Phone inputs on standard phones
                                    if (isTwoColumnInputs) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                                            verticalAlignment = Alignment.Top
                                        ) {
                                            OutlinedTextField(
                                                value = alipayNote,
                                                onValueChange = {
                                                    if (it.length <= 160) {
                                                        alipayNote = it
                                                        hasEditedAlipayName = true
                                                    }
                                                },
                                                label = { Text(stringResource(R.string.ai_alipay_note_label)) },
                                                placeholder = { Text(stringResource(R.string.ai_alipay_note_placeholder)) },
                                                isError = showAlipayNameError,
                                                supportingText = if (showAlipayNameError) {
                                                    { Text(stringResource(R.string.ai_alipay_name_required_error)) }
                                                } else null,
                                                singleLine = true,
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .testTag("ai_alipay_note_input")
                                            )
                                            OutlinedTextField(
                                                value = alipayPhone,
                                                onValueChange = {
                                                    if (it.length <= 40) {
                                                        alipayPhone = it
                                                        hasEditedAlipayPhone = true
                                                    }
                                                },
                                                label = { Text(stringResource(R.string.ai_alipay_phone_label)) },
                                                placeholder = { Text(stringResource(R.string.ai_alipay_phone_placeholder)) },
                                                leadingIcon = {
                                                    Icon(
                                                        imageVector = Icons.Outlined.Phone,
                                                        contentDescription = null,
                                                        modifier = Modifier.size(16.dp)
                                                    )
                                                },
                                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                                                isError = showAlipayPhoneError,
                                                supportingText = if (showAlipayPhoneError) {
                                                    { Text(stringResource(R.string.ai_alipay_phone_required_error)) }
                                                } else null,
                                                singleLine = true,
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .testTag("ai_alipay_phone_input")
                                            )
                                        }
                                    } else {
                                        OutlinedTextField(
                                            value = alipayNote,
                                            onValueChange = {
                                                if (it.length <= 160) {
                                                    alipayNote = it
                                                    hasEditedAlipayName = true
                                                }
                                            },
                                            label = { Text(stringResource(R.string.ai_alipay_note_label)) },
                                            placeholder = { Text(stringResource(R.string.ai_alipay_note_placeholder)) },
                                            isError = showAlipayNameError,
                                            supportingText = {
                                                Text(
                                                    text = stringResource(
                                                        if (showAlipayNameError) R.string.ai_alipay_name_required_error
                                                        else R.string.ai_alipay_name_helper
                                                    )
                                                )
                                            },
                                            singleLine = true,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .testTag("ai_alipay_note_input")
                                        )
                                        OutlinedTextField(
                                            value = alipayPhone,
                                            onValueChange = {
                                                if (it.length <= 40) {
                                                    alipayPhone = it
                                                    hasEditedAlipayPhone = true
                                                }
                                            },
                                            label = { Text(stringResource(R.string.ai_alipay_phone_label)) },
                                            placeholder = { Text(stringResource(R.string.ai_alipay_phone_placeholder)) },
                                            leadingIcon = {
                                                Icon(
                                                    imageVector = Icons.Outlined.Phone,
                                                    contentDescription = null,
                                                    modifier = Modifier.size(18.dp)
                                                )
                                            },
                                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                                            isError = showAlipayPhoneError,
                                            supportingText = {
                                                Text(
                                                    text = stringResource(
                                                        if (showAlipayPhoneError) R.string.ai_alipay_phone_required_error
                                                        else R.string.ai_alipay_phone_helper
                                                    )
                                                )
                                            },
                                            singleLine = true,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .testTag("ai_alipay_phone_input")
                                        )
                                    }

                                    // AlipayHK Receipt Screenshot Upload Card
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                        border = BorderStroke(
                                            1.dp,
                                            if (selectedReceiptUri != null) {
                                                MaterialTheme.colorScheme.primary.copy(alpha = 0.6f)
                                            } else {
                                                MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)
                                            }
                                        ),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("ai_receipt_upload_card")
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(12.dp),
                                            verticalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                                            ) {
                                                Icon(
                                                    imageVector = if (selectedReceiptUri != null) Icons.Outlined.Verified else Icons.Outlined.ReceiptLong,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.primary,
                                                    modifier = Modifier.size(18.dp)
                                                )
                                                Text(
                                                    text = stringResource(R.string.ai_receipt_upload_title),
                                                    style = MaterialTheme.typography.titleSmall,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = MaterialTheme.colorScheme.onSurface
                                                )
                                            }
                                            Text(
                                                text = stringResource(R.string.ai_receipt_upload_hint),
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )

                                            if (receiptPreviewBitmap != null) {
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Image(
                                                        bitmap = receiptPreviewBitmap,
                                                        contentDescription = stringResource(R.string.ai_receipt_preview_cd),
                                                        contentScale = ContentScale.Crop,
                                                        modifier = Modifier
                                                            .size(width = 60.dp, height = 84.dp)
                                                            .clip(RoundedCornerShape(10.dp))
                                                    )
                                                    Column(
                                                        modifier = Modifier.weight(1f),
                                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                                    ) {
                                                        Text(
                                                            text = "Screenshot attached — ready for instant Gemini check",
                                                            style = MaterialTheme.typography.labelMedium,
                                                            color = MaterialTheme.colorScheme.primary,
                                                            fontWeight = FontWeight.SemiBold
                                                        )
                                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                            OutlinedButton(
                                                                onClick = {
                                                                    receiptPhotoPicker.launch(
                                                                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                                                    )
                                                                },
                                                                enabled = !isSubmitting && !isScanningReceipt,
                                                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                                                modifier = Modifier.testTag("ai_receipt_change_button")
                                                            ) {
                                                                Text(
                                                                    stringResource(R.string.ai_receipt_change_cta),
                                                                    style = MaterialTheme.typography.labelSmall
                                                                )
                                                            }
                                                            TextButton(
                                                                onClick = {
                                                                    selectedReceiptUriString = ""
                                                                    onClearReceiptScanError()
                                                                },
                                                                enabled = !isSubmitting && !isScanningReceipt,
                                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                                                            ) {
                                                                Text(
                                                                    stringResource(R.string.ai_receipt_remove_cta),
                                                                    style = MaterialTheme.typography.labelSmall
                                                                )
                                                            }
                                                        }
                                                    }
                                                }
                                            } else {
                                                FilledTonalButton(
                                                    onClick = {
                                                        receiptPhotoPicker.launch(
                                                            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                                        )
                                                    },
                                                    enabled = !isSubmitting && !isScanningReceipt,
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .heightIn(min = 48.dp)
                                                        .testTag("ai_receipt_pick_button")
                                                ) {
                                                    Icon(
                                                        imageVector = Icons.Outlined.UploadFile,
                                                        contentDescription = null,
                                                        modifier = Modifier.size(18.dp)
                                                    )
                                                    Spacer(modifier = Modifier.width(8.dp))
                                                    Text(stringResource(R.string.ai_receipt_pick_cta))
                                                }
                                            }

                                            if (!receiptScanError.isNullOrBlank()) {
                                                Surface(
                                                    shape = RoundedCornerShape(12.dp),
                                                    color = MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.8f),
                                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.45f)),
                                                    modifier = Modifier.fillMaxWidth()
                                                ) {
                                                    Column(
                                                        modifier = Modifier.padding(10.dp),
                                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                                    ) {
                                                        Row(
                                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                            verticalAlignment = Alignment.Top
                                                        ) {
                                                            Icon(
                                                                imageVector = Icons.Outlined.ErrorOutline,
                                                                contentDescription = null,
                                                                tint = MaterialTheme.colorScheme.error,
                                                                modifier = Modifier.size(18.dp)
                                                            )
                                                            Text(
                                                                text = receiptScanError,
                                                                style = MaterialTheme.typography.bodySmall,
                                                                color = MaterialTheme.colorScheme.onErrorContainer
                                                            )
                                                        }
                                                        OutlinedButton(
                                                            onClick = {
                                                                if (isAlipayNameValid && isAlipayPhoneValid) {
                                                                    onSubmitPaymentRequest(
                                                                        selectedOption,
                                                                        trimmedAlipayName,
                                                                        trimmedAlipayPhone,
                                                                        selectedReceiptUri,
                                                                        false
                                                                    )
                                                                } else {
                                                                    hasEditedAlipayName = true
                                                                    hasEditedAlipayPhone = true
                                                                }
                                                            },
                                                            enabled = !isSubmitting && !isScanningReceipt,
                                                            modifier = Modifier
                                                                .fillMaxWidth()
                                                                .testTag("ai_manual_fallback_button")
                                                        ) {
                                                            Text(
                                                                text = stringResource(R.string.ai_receipt_manual_fallback_cta),
                                                                style = MaterialTheme.typography.labelMedium
                                                            )
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }

                                    Button(
                                        onClick = {
                                            if (!isAlipayNameValid || !isAlipayPhoneValid) {
                                                hasEditedAlipayName = true
                                                hasEditedAlipayPhone = true
                                                return@Button
                                            }
                                            if (selectedReceiptUri != null) {
                                                onVerifyReceiptAndUnlock(
                                                    selectedOption,
                                                    trimmedAlipayName,
                                                    trimmedAlipayPhone,
                                                    selectedReceiptUri
                                                )
                                            } else {
                                                receiptPhotoPicker.launch(
                                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                                )
                                            }
                                        },
                                        enabled = !isSubmitting && !isScanningReceipt && (selectedReceiptUri == null || (isAlipayNameValid && isAlipayPhoneValid)),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .heightIn(min = 50.dp)
                                            .testTag("ai_submit_payment_button")
                                    ) {
                                        if (isScanningReceipt || isSubmitting) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(18.dp),
                                                strokeWidth = 2.dp,
                                                color = MaterialTheme.colorScheme.onPrimary
                                            )
                                            Spacer(modifier = Modifier.width(8.dp))
                                            Text(
                                                stringResource(
                                                    if (isScanningReceipt) R.string.ai_receipt_scanning
                                                    else if (selectedReceiptUri != null) R.string.ai_receipt_unlocking
                                                    else R.string.ai_submit_payment_working
                                                )
                                            )
                                        } else if (selectedReceiptUri != null) {
                                            Icon(
                                                imageVector = Icons.Outlined.AutoAwesome,
                                                contentDescription = null,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Spacer(modifier = Modifier.width(8.dp))
                                            Text(
                                                text = stringResource(R.string.ai_receipt_verify_cta, selectedOption.priceHkd),
                                                textAlign = TextAlign.Center
                                            )
                                        } else {
                                            Icon(
                                                imageVector = Icons.Outlined.UploadFile,
                                                contentDescription = null,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Spacer(modifier = Modifier.width(8.dp))
                                            Text(
                                                text = stringResource(R.string.ai_receipt_pick_cta),
                                                textAlign = TextAlign.Center
                                            )
                                        }
                                    }

                                    if (selectedReceiptUri == null && !isSubmitting && !isScanningReceipt) {
                                        TextButton(
                                            onClick = {
                                                if (isAlipayNameValid && isAlipayPhoneValid) {
                                                    onSubmitPaymentRequest(selectedOption, trimmedAlipayName, trimmedAlipayPhone, null, false)
                                                } else {
                                                    hasEditedAlipayName = true
                                                    hasEditedAlipayPhone = true
                                                }
                                            },
                                            modifier = Modifier
                                                .align(Alignment.CenterHorizontally)
                                                .testTag("ai_manual_request_text_button")
                                        ) {
                                            Text(
                                                text = stringResource(R.string.ai_receipt_manual_link),
                                                style = MaterialTheme.typography.labelMedium
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            // Compact Self-Funded & Savings Strip (keeps the heartfelt notice visible without blocking the shop!)
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.42f),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.secondary.copy(alpha = 0.3f)),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(14.dp))
                                    .clickable { activeShopTabName = AiShopTab.STORY.name }
                                    .testTag("ai_shop_self_funded_teaser")
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.FavoriteBorder,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.secondary,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = stringResource(R.string.ai_shop_teaser_self_funded),
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.SemiBold,
                                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Surface(
                                        shape = RoundedCornerShape(999.dp),
                                        color = MaterialTheme.colorScheme.secondary.copy(alpha = 0.14f)
                                    ) {
                                        Text(
                                            text = stringResource(R.string.ai_shop_teaser_read_why),
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.secondary,
                                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
                                        )
                                    }
                                }
                            }

                            if (isWideShop) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                                    verticalAlignment = Alignment.Top
                                ) {
                                    planSelectionPane(Modifier.weight(1.04f))
                                    checkoutPane(Modifier.weight(0.96f))
                                }
                            } else {
                                planSelectionPane(Modifier.fillMaxWidth())
                                checkoutPane(Modifier.fillMaxWidth())
                            }
                        }
                    }

                    AiShopTab.COMPARE -> {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            // Price Comparison Hero Banner (Normal HK$158/month vs DueToday Student Shop)
                            Surface(
                                shape = RoundedCornerShape(22.dp),
                                color = Color.Transparent,
                                border = BorderStroke(1.2.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("ai_shop_price_compare_banner")
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(
                                            Brush.linearGradient(
                                                colors = listOf(
                                                    MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.9f),
                                                    MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.78f)
                                                )
                                            )
                                        )
                                        .padding(16.dp)
                                ) {
                                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(7.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Outlined.LocalOffer,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Text(
                                                text = stringResource(R.string.ai_shop_compare_eyebrow),
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        Text(
                                            text = stringResource(R.string.ai_shop_compare_title),
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer
                                        )
                                        Text(
                                            text = stringResource(R.string.ai_shop_compare_body),
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.88f)
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.78f),
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                                    horizontalAlignment = Alignment.CenterHorizontally
                                                ) {
                                                    Text(
                                                        text = "Normal Neon",
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                    Text(
                                                        text = stringResource(R.string.ai_shop_normal_price),
                                                        style = MaterialTheme.typography.titleSmall,
                                                        fontWeight = FontWeight.Bold,
                                                        textDecoration = TextDecoration.LineThrough,
                                                        color = MaterialTheme.colorScheme.error
                                                    )
                                                }
                                            }
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f),
                                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.4f)),
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                                    horizontalAlignment = Alignment.CenterHorizontally
                                                ) {
                                                    Text(
                                                        text = "Here · Neon 4",
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                    Text(
                                                        text = "HK$20 · -87%",
                                                        style = MaterialTheme.typography.titleSmall,
                                                        fontWeight = FontWeight.Bold,
                                                        color = MaterialTheme.colorScheme.primary
                                                    )
                                                }
                                            }
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f),
                                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.tertiary.copy(alpha = 0.45f)),
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                                    horizontalAlignment = Alignment.CenterHorizontally
                                                ) {
                                                    Text(
                                                        text = "All 3 Models",
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                    Text(
                                                        text = "HK$50 · -68%",
                                                        style = MaterialTheme.typography.titleSmall,
                                                        fontWeight = FontWeight.Bold,
                                                        color = MaterialTheme.colorScheme.tertiary
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            // Free 3.5 Lite vs Paid Gemini Comparison Card
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("ai_shop_vs_free_card")
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text(
                                            text = "FREE 3.5 LITE VS PAID GEMINI",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                        Text(
                                            text = "Why students upgrade past free Gemini 3.5 Lite",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                    }
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.36f),
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.25f)),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                            verticalArrangement = Arrangement.spacedBy(5.dp)
                                        ) {
                                            Text(
                                                text = "Free · Gemini 3.5 Lite (Limited)",
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.Bold,
                                                color = MaterialTheme.colorScheme.error
                                            )
                                            listOf(
                                                "Basic lightweight model — struggles with hard algebra, calculus, proofs & multi-step STEM",
                                                "Cannot use Circle to Search or Live Screen solving",
                                                "No PDF, slide, doc, MHTML, code, or audio uploads (photos only)",
                                                "Minimal thinking depth & hard-capped at 100 total requests"
                                            ).forEach { con ->
                                                Row(
                                                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                                                    verticalAlignment = Alignment.Top
                                                ) {
                                                    Icon(
                                                        imageVector = Icons.Outlined.Close,
                                                        contentDescription = null,
                                                        tint = MaterialTheme.colorScheme.error,
                                                        modifier = Modifier
                                                            .padding(top = 2.dp)
                                                            .size(14.dp)
                                                    )
                                                    Text(
                                                        text = con,
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                            }
                                        }
                                    }
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.42f),
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.3f)),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                            verticalArrangement = Arrangement.spacedBy(5.dp)
                                        ) {
                                            Text(
                                                text = "Paid · 3.8 Flash · 4 Hydrogen · 4 Neon",
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.Bold,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                            listOf(
                                                "Next-gen deep reasoning — 4 Neon & 4 Hydrogen crush AP/IB/DSE exams, calculus, proofs & coding",
                                                "Full Circle to Search & Live Screen — circle any question on screen for instant steps",
                                                "Upload full PDFs, worksheets, notes, code, MHTML & audio — not just photos",
                                                "Smart Auto Routing picks the strongest model per question automatically"
                                            ).forEach { pro ->
                                                Row(
                                                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                                                    verticalAlignment = Alignment.Top
                                                ) {
                                                    Icon(
                                                        imageVector = Icons.Outlined.Check,
                                                        contentDescription = null,
                                                        tint = MaterialTheme.colorScheme.primary,
                                                        modifier = Modifier
                                                            .padding(top = 2.dp)
                                                            .size(14.dp)
                                                    )
                                                    Text(
                                                        text = pro,
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = MaterialTheme.colorScheme.onSurface
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            Button(
                                onClick = { activeShopTabName = AiShopTab.SHOP.name },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp)
                            ) {
                                Text(stringResource(R.string.ai_shop_pick_pack_cta))
                                Spacer(modifier = Modifier.width(6.dp))
                                Icon(
                                    imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }

                    AiShopTab.STORY -> {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            // Full Self-Funded API Key Explanation Card
                            Surface(
                                shape = RoundedCornerShape(18.dp),
                                color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.45f),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.secondary.copy(alpha = 0.34f)),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("ai_shop_self_funded_card")
                            ) {
                                Column(
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(7.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.FavoriteBorder,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.secondary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Text(
                                            text = stringResource(R.string.ai_shop_self_funded_eyebrow),
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.secondary
                                        )
                                    }
                                    Text(
                                        text = stringResource(R.string.ai_shop_self_funded_title),
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSecondaryContainer
                                    )
                                    Text(
                                        text = stringResource(R.string.ai_shop_self_funded_body),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.92f)
                                    )
                                }
                            }

                            Surface(
                                shape = RoundedCornerShape(18.dp),
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        text = "TRANSPARENT PER-REQUEST API PRICING",
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        listOf(
                                            "Planner & Canvas" to "HK$0 Forever Free",
                                            "Flash 3.8" to "HK$0.08 / req",
                                            "Hydrogen 4" to "HK$0.15 / req",
                                            "Neon 4" to "HK$0.40 / req",
                                            "Top-Up" to "HK$0.05 / req"
                                        ).forEach { (label, rate) ->
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                                    verticalArrangement = Arrangement.spacedBy(1.dp)
                                                ) {
                                                    Text(
                                                        text = label,
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                    Text(
                                                        text = rate,
                                                        style = MaterialTheme.typography.labelMedium,
                                                        fontWeight = FontWeight.Bold,
                                                        color = MaterialTheme.colorScheme.primary
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            Button(
                                onClick = { activeShopTabName = AiShopTab.SHOP.name },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp)
                            ) {
                                Text(stringResource(R.string.ai_shop_support_pick_cta))
                                Spacer(modifier = Modifier.width(6.dp))
                                Icon(
                                    imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
        }
    }
}

@Composable
private fun AiShopSegmentedTabs(
    activeTab: AiShopTab,
    onSelectTab: (AiShopTab) -> Unit,
    modifier: Modifier = Modifier
) {
    val tabs = listOf(
        AiShopTab.SHOP to stringResource(R.string.ai_shop_tab_shop) to "ai_shop_tab_shop",
        AiShopTab.COMPARE to stringResource(R.string.ai_shop_tab_compare) to "ai_shop_tab_compare",
        AiShopTab.STORY to stringResource(R.string.ai_shop_tab_story) to "ai_shop_tab_story"
    )
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.62f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.25f)),
        modifier = modifier
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            tabs.forEach { (tabAndLabel, tag) ->
                val (tab, label) = tabAndLabel
                val selected = activeTab == tab
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (selected) MaterialTheme.colorScheme.primary else Color.Transparent,
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 42.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { onSelectTab(tab) }
                        .testTag(tag)
                ) {
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 8.dp)
                    ) {
                        Text(
                            text = label,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.SemiBold,
                            color = if (selected) {
                                MaterialTheme.colorScheme.onPrimary
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            },
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AiCompactPlanTile(
    spec: AiShopPlanSpec,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = when {
            selected -> MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.48f)
            spec.featured -> MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.48f)
            else -> MaterialTheme.colorScheme.surface
        },
        border = BorderStroke(
            width = if (selected) 2.dp else if (spec.activeStatusLabel != null || spec.featured) 1.3.dp else 1.dp,
            color = when {
                selected -> MaterialTheme.colorScheme.primary
                spec.activeStatusLabel != null -> MaterialTheme.colorScheme.tertiary.copy(alpha = 0.6f)
                spec.featured -> MaterialTheme.colorScheme.primary.copy(alpha = 0.42f)
                else -> MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)
            }
        ),
        modifier = modifier
            .clip(RoundedCornerShape(18.dp))
            .clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = if (selected) MaterialTheme.colorScheme.primary else spec.accentContainer,
                    modifier = Modifier.size(30.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = if (selected) Icons.Outlined.CheckCircle else spec.icon,
                            contentDescription = null,
                            tint = if (selected) MaterialTheme.colorScheme.onPrimary else spec.accentContent,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }
                if (!spec.badge.isNullOrBlank()) {
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = when {
                            spec.activeStatusLabel != null && spec.activeStatusDepleted -> MaterialTheme.colorScheme.errorContainer
                            spec.activeStatusLabel != null -> MaterialTheme.colorScheme.tertiaryContainer
                            spec.featured -> MaterialTheme.colorScheme.primary
                            else -> spec.accentContainer
                        }
                    ) {
                        Text(
                            text = spec.badge,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = when {
                                spec.activeStatusLabel != null && spec.activeStatusDepleted -> MaterialTheme.colorScheme.onErrorContainer
                                spec.activeStatusLabel != null -> MaterialTheme.colorScheme.onTertiaryContainer
                                spec.featured -> MaterialTheme.colorScheme.onPrimary
                                else -> spec.accentContent
                            },
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(
                    text = spec.shortTitle,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = spec.quotaTag,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Spacer(modifier = Modifier.weight(1f, fill = false))

            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(
                    verticalAlignment = Alignment.Bottom,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Text(
                        text = spec.price,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaterialTheme.colorScheme.primary
                    )
                    if (!spec.originalPrice.isNullOrBlank()) {
                        Text(
                            text = spec.originalPrice,
                            style = MaterialTheme.typography.labelSmall,
                            textDecoration = TextDecoration.LineThrough,
                            color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.72f)
                        )
                    }
                }
                if (!spec.savingsTag.isNullOrBlank()) {
                    Text(
                        text = spec.savingsTag,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (!spec.activeStatusLabel.isNullOrBlank()) {
                    Text(
                        text = spec.activeStatusLabel,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = if (spec.activeStatusDepleted) {
                            MaterialTheme.colorScheme.error
                        } else {
                            MaterialTheme.colorScheme.tertiary
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
private fun AiCompactTopUpStrip(
    spec: AiShopPlanSpec,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (selected) {
            MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.48f)
        } else {
            MaterialTheme.colorScheme.surface
        },
        border = BorderStroke(
            width = if (selected) 2.dp else 1.dp,
            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)
        ),
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = if (selected) MaterialTheme.colorScheme.primary else spec.accentContainer,
                modifier = Modifier.size(32.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = if (selected) Icons.Outlined.CheckCircle else spec.icon,
                        contentDescription = null,
                        tint = if (selected) MaterialTheme.colorScheme.onPrimary else spec.accentContent,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = spec.title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "${spec.quotaTag} · ${spec.savingsTag.orEmpty()}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Text(
                text = spec.price,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.ExtraBold,
                color = MaterialTheme.colorScheme.primary
            )
        }
    }
}

@Composable
private fun AiSelectedPackDetailCard(
    spec: AiShopPlanSpec,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.42f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.28f)),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = stringResource(R.string.ai_shop_selected_perks_title, spec.title),
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
                if (!spec.activeStatusLabel.isNullOrBlank()) {
                    Text(
                        text = spec.activeStatusLabel,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = if (spec.activeStatusDepleted) {
                            MaterialTheme.colorScheme.error
                        } else {
                            MaterialTheme.colorScheme.tertiary
                        }
                    )
                }
            }
            Text(
                text = spec.description,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                spec.highlights.forEach { item ->
                    Row(
                        verticalAlignment = Alignment.Top,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Check,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier
                                .padding(top = 2.dp)
                                .size(13.dp)
                        )
                        Text(
                            text = item,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AccountAiSubscriptionCard(
    accessStatus: AiAccessStatus,
    paymentRequest: CloudAiPaymentRequest?,
    pendingAdminCount: Int,
    onlineUsersCount: Int = 0,
    onOpenGeminiHelper: () -> Unit,
    onOpenTopUp: () -> Unit = {},
    onOpenAdminDialog: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .liquidGlassSurface(
                shape = RoundedCornerShape(26.dp),
                style = if (accessStatus.isAdmin || accessStatus.allowed) {
                    GlassSurfaceStyle.ACCENT_CARD
                } else {
                    GlassSurfaceStyle.CARD
                },
                accentColor = if (accessStatus.isAdmin || accessStatus.allowed) {
                    MaterialTheme.colorScheme.primary
                } else {
                    null
                }
            )
            .testTag("account_ai_subscription_card")
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.size(40.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = if (accessStatus.isAdmin) {
                                Icons.Outlined.AdminPanelSettings
                            } else {
                                Icons.Outlined.AutoAwesome
                            },
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onPrimaryContainer,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (accessStatus.isAdmin) {
                            stringResource(R.string.account_ai_admin_title)
                        } else {
                            stringResource(R.string.account_ai_card_title)
                        },
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    val subtitle = when {
                        accessStatus.isAdmin -> stringResource(R.string.account_ai_admin_desc)
                        accessStatus.allowed -> {
                            val exp = formatShortExpiryDate(accessStatus.expiresAtMillis)
                            val expSuffix = if (exp.isNotBlank()) " · Exp $exp" else ""
                            "${accessStatus.compactSummary()}$expSuffix"
                        }
                        paymentRequest?.status.equals("PENDING", ignoreCase = true) -> {
                            val reqOpt = AiPaymentOption.fromCloudValue(paymentRequest?.requestedPlan)
                            "AlipayHK request pending (${reqOpt.displayName} · HK$${paymentRequest?.amountHkd ?: reqOpt.priceHkd})."
                        }
                        accessStatus.isUsingFreeLite ->
                            "Gemini 3.5 Lite Free · ${accessStatus.freeLiteRemaining}/${accessStatus.freeLiteLimit} requests left (photos only). Upgrade anytime for Circle to Search, PDF uploads & stronger models."
                        accessStatus.reason == AiAccessReason.QUOTA_REACHED ->
                            "Used ${accessStatus.requestsUsed}/${accessStatus.monthlyLimit} requests. Add a model pack or top up below."
                        accessStatus.reason == AiAccessReason.EXPIRED ->
                            "Your 30-day pack expired. Renew or add models via AlipayHK anytime."
                        else -> "Used all ${accessStatus.freeLiteLimit} free Gemini 3.5 Lite requests. Unlock paid packs from HK$8 via AlipayHK."
                    }
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            if (!accessStatus.isAdmin && accessStatus.activeModelBuckets.isNotEmpty()) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    accessStatus.activeModelBuckets.forEach { bucket ->
                        val exp = formatShortExpiryDate(bucket.expiresAtMillis)
                        val expPart = if (exp.isNotBlank()) " · Exp $exp" else ""
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.7f)
                        ) {
                            Text(
                                text = "${bucket.shortLabel}: ${bucket.remaining}/${bucket.limit} left$expPart",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSecondaryContainer,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (accessStatus.isAdmin) {
                    Button(
                        onClick = onOpenAdminDialog,
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .testTag("account_open_admin_ai_button")
                    ) {
                        val badgeParts = buildList {
                            if (onlineUsersCount > 0) add("$onlineUsersCount online")
                            if (pendingAdminCount > 0) add("$pendingAdminCount pending")
                        }
                        Text(
                            if (badgeParts.isNotEmpty()) {
                                "${stringResource(R.string.account_ai_open_admin)} (${badgeParts.joinToString(" · ")})"
                            } else {
                                stringResource(R.string.account_ai_open_admin)
                            }
                        )
                    }
                } else {
                    FilledTonalButton(
                        onClick = onOpenGeminiHelper,
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .testTag("account_open_ai_helper_button")
                    ) {
                        Text(
                            if (accessStatus.canChat) {
                                stringResource(R.string.account_ai_open_helper)
                            } else {
                                stringResource(R.string.account_ai_unlock_cta)
                            }
                        )
                    }
                    if (accessStatus.canChat && accessStatus.canAddModels) {
                        OutlinedButton(
                            onClick = onOpenTopUp,
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("account_ai_add_model_button")
                        ) {
                            Text(
                                if (accessStatus.allowed) {
                                    stringResource(R.string.account_ai_add_model_cta)
                                } else {
                                    "Upgrade"
                                }
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AdminAiAccessDialog(
    requests: List<AdminAiRequestItem>,
    presenceUsers: List<CloudUserPresence> = emptyList(),
    isLoading: Boolean,
    isPresenceLoading: Boolean = false,
    busyStudentUid: String?,
    errorMessage: String?,
    presenceErrorMessage: String? = null,
    needsEmailVerification: Boolean = false,
    verificationEmailSent: Boolean = false,
    isSendingVerificationEmail: Boolean = false,
    onSendVerificationEmail: () -> Unit = {},
    onRefresh: () -> Unit,
    onMarkReviewed: (AdminAiRequestItem) -> Unit = {},
    onApprovePlan: (AdminAiRequestItem, AiPlanTier) -> Unit,
    onApproveTopUp: (AdminAiRequestItem) -> Unit = {},
    onResetUsage: (AdminAiRequestItem) -> Unit,
    onRevokeAccess: (AdminAiRequestItem) -> Unit,
    onDeleteRequest: (AdminAiRequestItem) -> Unit = {},
    onClearRejectedRequests: () -> Unit = {},
    onDismiss: () -> Unit
) {
    var inspectedReceiptBase64 by remember { mutableStateOf<String?>(null) }
    var inspectedReceiptCaption by remember { mutableStateOf("") }
    var selectedSection by remember { mutableStateOf(0) } // 0 = Active Users, 1 = AI Requests
    val onlineUsers = remember(presenceUsers) { presenceUsers.filter { it.online } }
    val offlineUsers = remember(presenceUsers) { presenceUsers.filter { !it.online } }
    val anyLoading = isLoading || isPresenceLoading
    val activeError = if (selectedSection == 0) {
        presenceErrorMessage ?: errorMessage
    } else {
        errorMessage
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 6.dp,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 24.dp)
                .widthIn(max = 580.dp)
                .heightIn(max = 720.dp)
                .testTag("admin_ai_access_dialog")
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 20.dp, end = 12.dp, top = 16.dp, bottom = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = stringResource(R.string.ai_admin_dialog_title),
                            style = MaterialTheme.typography.titleLarge,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = stringResource(R.string.ai_admin_dialog_subtitle),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(
                        onClick = onRefresh,
                        enabled = !anyLoading,
                        modifier = Modifier.testTag("admin_ai_refresh_button")
                    ) {
                        if (anyLoading) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Outlined.Refresh,
                                contentDescription = stringResource(R.string.ai_admin_refresh)
                            )
                        }
                    }
                }

                // Segmented section switcher: Active Users vs AI Requests
                val attentionCount = requests.count { it.request.needsAdminAttention() }
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.25f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 4.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(3.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        val presenceSelected = selectedSection == 0
                        Surface(
                            shape = RoundedCornerShape(11.dp),
                            color = if (presenceSelected) MaterialTheme.colorScheme.surface else Color.Transparent,
                            shadowElevation = if (presenceSelected) 1.dp else 0.dp,
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 42.dp)
                                .clip(RoundedCornerShape(11.dp))
                                .clickable { selectedSection = 0 }
                                .testTag("admin_tab_presence")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(
                                            if (onlineUsers.isNotEmpty()) {
                                                Color(0xFF10B981)
                                            } else {
                                                MaterialTheme.colorScheme.outline
                                            }
                                        )
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = "${stringResource(R.string.ai_admin_tab_presence)} (${onlineUsers.size})",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = if (presenceSelected) FontWeight.Bold else FontWeight.Medium,
                                    color = if (presenceSelected) {
                                        MaterialTheme.colorScheme.onSurface
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    },
                                    maxLines = 1
                                )
                            }
                        }

                        val requestsSelected = selectedSection == 1
                        Surface(
                            shape = RoundedCornerShape(11.dp),
                            color = if (requestsSelected) MaterialTheme.colorScheme.surface else Color.Transparent,
                            shadowElevation = if (requestsSelected) 1.dp else 0.dp,
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 42.dp)
                                .clip(RoundedCornerShape(11.dp))
                                .clickable { selectedSection = 1 }
                                .testTag("admin_tab_requests")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = if (attentionCount > 0) {
                                        "${stringResource(R.string.ai_admin_tab_requests)} ($attentionCount)"
                                    } else {
                                        "${stringResource(R.string.ai_admin_tab_requests)} (${requests.size})"
                                    },
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = if (requestsSelected) FontWeight.Bold else FontWeight.Medium,
                                    color = if (requestsSelected) {
                                        MaterialTheme.colorScheme.onSurface
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    },
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }

                val autoNeedsCheckCount = requests.count { it.request.isAutoApproved() && it.request.needsAdminReview }
                val pendingOnlyCount = requests.count { it.request.isPending() }
                val rejectedCount = requests.count { it.request.status.equals("REJECTED", ignoreCase = true) }
                if (selectedSection == 1 && requests.isNotEmpty()) {
                    FlowRow(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        if (autoNeedsCheckCount > 0) {
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = MaterialTheme.colorScheme.primaryContainer
                            ) {
                                Text(
                                    text = "$autoNeedsCheckCount Auto · Needs Check",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                            }
                        }
                        if (pendingOnlyCount > 0) {
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = MaterialTheme.colorScheme.tertiaryContainer
                            ) {
                                Text(
                                    text = "$pendingOnlyCount Pending",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onTertiaryContainer,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                            }
                        }
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant
                        ) {
                            Text(
                                text = "${requests.size} Total",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                        if (rejectedCount > 0) {
                            OutlinedButton(
                                onClick = onClearRejectedRequests,
                                enabled = busyStudentUid.isNullOrBlank() && !anyLoading,
                                colors = ButtonDefaults.outlinedButtonColors(
                                    contentColor = MaterialTheme.colorScheme.error
                                ),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.5f)),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                modifier = Modifier.testTag("admin_clear_rejected_requests_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.DeleteOutline,
                                    contentDescription = null,
                                    modifier = Modifier.size(14.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = stringResource(R.string.ai_admin_clear_rejected, rejectedCount),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                } else if (selectedSection == 0) {
                    FlowRow(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = Color(0xFF10B981).copy(alpha = 0.14f)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(7.dp)
                                        .clip(CircleShape)
                                        .background(Color(0xFF10B981))
                                )
                                Text(
                                    text = "${onlineUsers.size} Online",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF059669)
                                )
                            }
                        }
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant
                        ) {
                            Text(
                                text = "${offlineUsers.size} Offline",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                if (!activeError.isNullOrBlank()) {
                    Surface(
                        color = MaterialTheme.colorScheme.errorContainer,
                        shape = MaterialTheme.shapes.medium,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 10.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = activeError,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onErrorContainer
                            )
                            if (needsEmailVerification) {
                                if (verificationEmailSent) {
                                    Text(
                                        text = stringResource(R.string.ai_admin_verify_email_sent),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onErrorContainer
                                    )
                                }
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Button(
                                        onClick = onSendVerificationEmail,
                                        enabled = !isSendingVerificationEmail,
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                        modifier = Modifier.testTag("admin_send_verify_email_button")
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.MarkEmailRead,
                                            contentDescription = null,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = if (isSendingVerificationEmail) "Sending…" else stringResource(R.string.ai_admin_verify_email_cta),
                                            style = MaterialTheme.typography.labelMedium
                                        )
                                    }
                                    OutlinedButton(
                                        onClick = onRefresh,
                                        enabled = !anyLoading,
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                        modifier = Modifier.testTag("admin_verify_refresh_button")
                                    ) {
                                        Text(
                                            text = stringResource(R.string.ai_admin_verify_refresh_cta),
                                            style = MaterialTheme.typography.labelMedium
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                if (selectedSection == 0) {
                    if (isPresenceLoading && presenceUsers.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(180.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator()
                        }
                    } else if (presenceUsers.isEmpty()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 24.dp, vertical = 32.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = stringResource(R.string.ai_admin_presence_empty),
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                textAlign = TextAlign.Center
                            )
                            Text(
                                text = stringResource(R.string.ai_admin_presence_note),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.8f),
                                textAlign = TextAlign.Center
                            )
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier
                                .weight(1f, fill = false)
                                .fillMaxWidth()
                                .testTag("admin_presence_list"),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            item(key = "presence_note") {
                                Text(
                                    text = stringResource(R.string.ai_admin_presence_note),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(bottom = 2.dp)
                                )
                            }
                            if (onlineUsers.isNotEmpty()) {
                                item(key = "header_online") {
                                    Text(
                                        text = "${stringResource(R.string.ai_admin_presence_online_section)} (${onlineUsers.size})",
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF059669),
                                        modifier = Modifier.padding(top = 2.dp)
                                    )
                                }
                                items(
                                    items = onlineUsers,
                                    key = { "on_${it.userId.ifBlank { it.id }}" }
                                ) { user ->
                                    AdminPresenceUserCard(user = user)
                                }
                            }
                            if (offlineUsers.isNotEmpty()) {
                                item(key = "header_offline") {
                                    Text(
                                        text = "${stringResource(R.string.ai_admin_presence_offline_section)} (${offlineUsers.size})",
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.SemiBold,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.padding(top = if (onlineUsers.isNotEmpty()) 8.dp else 2.dp)
                                    )
                                }
                                items(
                                    items = offlineUsers,
                                    key = { "off_${it.userId.ifBlank { it.id }}" }
                                ) { user ->
                                    AdminPresenceUserCard(user = user)
                                }
                            }
                        }
                    }
                } else if (isLoading && requests.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(180.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator()
                    }
                } else if (requests.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(160.dp)
                            .padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = stringResource(R.string.ai_admin_empty),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center
                        )
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .weight(1f, fill = false)
                            .fillMaxWidth(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        items(
                            items = requests,
                            key = { it.request.userId.ifBlank { it.request.id } }
                        ) { item ->
                            val req = item.request
                            val studentUid = req.userId.ifBlank { req.id }
                            val isBusy = busyStudentUid == studentUid
                            val subEval = evaluateAiAccess(req.email, item.subscription)
                            val reqOption = AiPaymentOption.fromCloudValue(req.requestedPlan)
                            val isTopUpReq = reqOption == AiPaymentOption.TOPUP_100
                            val hasPlan = item.subscription != null && subEval.plan != AiPlanTier.NONE
                            val statusUpper = req.status.uppercase()
                            val isAutoNeedsCheck = req.isAutoApproved() && req.needsAdminReview
                            val badgeLabel = when {
                                isAutoNeedsCheck -> "AUTO · NEEDS CHECK"
                                req.isAutoApproved() -> "AUTO · CHECKED"
                                else -> statusUpper
                            }
                            val receiptBitmap = rememberBase64ImageBitmap(req.receiptImageBase64)

                            Surface(
                                shape = MaterialTheme.shapes.large,
                                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                border = BorderStroke(
                                    width = if (statusUpper == "PENDING" || isAutoNeedsCheck) 1.5.dp else 1.dp,
                                    color = when {
                                        isAutoNeedsCheck -> MaterialTheme.colorScheme.primary
                                        statusUpper == "PENDING" -> MaterialTheme.colorScheme.tertiary.copy(alpha = 0.7f)
                                        else -> MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)
                                    }
                                ),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = req.displayName.ifBlank { req.email.ifBlank { studentUid } },
                                                style = MaterialTheme.typography.titleSmall,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            if (req.email.isNotBlank()) {
                                                Text(
                                                    text = req.email,
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                        Surface(
                                            shape = RoundedCornerShape(999.dp),
                                            color = when {
                                                isAutoNeedsCheck -> MaterialTheme.colorScheme.primary
                                                statusUpper == "PENDING" -> MaterialTheme.colorScheme.primaryContainer
                                                statusUpper == "APPROVED" || req.isAutoApproved() -> MaterialTheme.colorScheme.tertiaryContainer
                                                else -> MaterialTheme.colorScheme.errorContainer
                                            }
                                        ) {
                                            Text(
                                                text = badgeLabel,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                color = when {
                                                    isAutoNeedsCheck -> MaterialTheme.colorScheme.onPrimary
                                                    statusUpper == "PENDING" -> MaterialTheme.colorScheme.onPrimaryContainer
                                                    statusUpper == "APPROVED" || req.isAutoApproved() -> MaterialTheme.colorScheme.onTertiaryContainer
                                                    else -> MaterialTheme.colorScheme.onErrorContainer
                                                },
                                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                                            )
                                        }
                                    }

                                    Text(
                                        text = "Requested: ${reqOption.displayName} (HK$${req.amountHkd})" +
                                            if (req.alipayNote.isNotBlank()) " · AlipayHK: ${req.alipayNote}" else "",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    if (req.alipayPhone.isNotBlank()) {
                                        Surface(
                                            shape = RoundedCornerShape(999.dp),
                                            color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.7f)
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Outlined.Phone,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.onSecondaryContainer,
                                                    modifier = Modifier.size(13.dp)
                                                )
                                                Text(
                                                    text = "AlipayHK Phone: ${req.alipayPhone}",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = MaterialTheme.colorScheme.onSecondaryContainer
                                                )
                                            }
                                        }
                                    }

                                    if (req.aiSummary.isNotBlank()) {
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = if (req.aiVerified) {
                                                MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.6f)
                                            } else {
                                                MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.55f)
                                            },
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                verticalAlignment = Alignment.Top
                                            ) {
                                                Icon(
                                                    imageVector = if (req.aiVerified) Icons.Outlined.Verified else Icons.Outlined.ErrorOutline,
                                                    contentDescription = null,
                                                    tint = if (req.aiVerified) {
                                                        MaterialTheme.colorScheme.onTertiaryContainer
                                                    } else {
                                                        MaterialTheme.colorScheme.onErrorContainer
                                                    },
                                                    modifier = Modifier
                                                        .padding(top = 1.dp)
                                                        .size(15.dp)
                                                )
                                                Text(
                                                    text = req.aiSummary,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = if (req.aiVerified) {
                                                        MaterialTheme.colorScheme.onTertiaryContainer
                                                    } else {
                                                        MaterialTheme.colorScheme.onErrorContainer
                                                    }
                                                )
                                            }
                                        }
                                    }

                                    if (receiptBitmap != null) {
                                        Surface(
                                            shape = RoundedCornerShape(12.dp),
                                            color = MaterialTheme.colorScheme.surface,
                                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)),
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(12.dp))
                                                .clickable {
                                                    inspectedReceiptBase64 = req.receiptImageBase64
                                                    inspectedReceiptCaption = "${req.displayName.ifBlank { req.email }} · ${reqOption.displayName} (HK$${req.amountHkd})"
                                                }
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(8.dp),
                                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Image(
                                                    bitmap = receiptBitmap,
                                                    contentDescription = stringResource(R.string.ai_admin_receipt_cd),
                                                    contentScale = ContentScale.Crop,
                                                    modifier = Modifier
                                                        .size(width = 56.dp, height = 78.dp)
                                                        .clip(RoundedCornerShape(8.dp))
                                                )
                                                Column(
                                                    modifier = Modifier.weight(1f),
                                                    verticalArrangement = Arrangement.spacedBy(3.dp)
                                                ) {
                                                    Text(
                                                        text = "AlipayHK Receipt Attached",
                                                        style = MaterialTheme.typography.labelMedium,
                                                        fontWeight = FontWeight.SemiBold,
                                                        color = MaterialTheme.colorScheme.onSurface
                                                    )
                                                    Text(
                                                        text = stringResource(R.string.ai_admin_view_receipt_hint),
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = MaterialTheme.colorScheme.primary
                                                    )
                                                }
                                            }
                                        }
                                    }

                                    val subSummary = if (subEval.activeModelBuckets.isNotEmpty()) {
                                        val bucketText = subEval.activeModelBuckets.joinToString(" · ") { b ->
                                            val bExp = formatShortExpiryDate(b.expiresAtMillis)
                                            val expTag = if (bExp.isNotBlank()) " ($bExp)" else ""
                                            "${b.shortLabel} ${b.used}/${b.limit}$expTag"
                                        }
                                        "Active Packs: $bucketText"
                                    } else if (hasPlan) {
                                        val exp = formatShortExpiryDate(subEval.expiresAtMillis)
                                        "Active Plan: ${subEval.planLabel} · Used ${subEval.requestsUsed}/${subEval.monthlyLimit}" +
                                            if (exp.isNotBlank()) " · Exp $exp" else ""
                                    } else {
                                        "Active Packs: None"
                                    }
                                    Text(
                                        text = subSummary,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )

                                    val canTopUpStudent = subEval.canRequestTopUp
                                    FlowRow(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        if (isAutoNeedsCheck) {
                                            Button(
                                                onClick = { onMarkReviewed(item) },
                                                enabled = !isBusy,
                                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                                modifier = Modifier.testTag("admin_mark_checked_button")
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Outlined.CheckCircle,
                                                    contentDescription = null,
                                                    modifier = Modifier.size(16.dp)
                                                )
                                                Spacer(modifier = Modifier.width(6.dp))
                                                Text(
                                                    stringResource(R.string.ai_admin_mark_checked),
                                                    style = MaterialTheme.typography.labelMedium
                                                )
                                            }
                                        }
                                        // Highlight the exact requested pack as the primary filled button
                                        val approveOptions = listOf(
                                            AiPaymentOption.BUNDLE_ALL to Pair(AiPlanTier.BUNDLE_ALL, R.string.ai_admin_approve_bundle),
                                            AiPaymentOption.NEON to Pair(AiPlanTier.NEON, R.string.ai_admin_approve_neon),
                                            AiPaymentOption.HYDROGEN to Pair(AiPlanTier.HYDROGEN, R.string.ai_admin_approve_hydrogen),
                                            AiPaymentOption.FLASH_38 to Pair(AiPlanTier.FLASH_38, R.string.ai_admin_approve_flash)
                                        )
                                        if (canTopUpStudent && isTopUpReq) {
                                            Button(
                                                onClick = { onApproveTopUp(item) },
                                                enabled = !isBusy,
                                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                            ) {
                                                Text(
                                                    stringResource(R.string.ai_admin_approve_topup),
                                                    style = MaterialTheme.typography.labelMedium
                                                )
                                            }
                                        }
                                        approveOptions.forEach { (opt, tierAndRes) ->
                                            val (tier, labelRes) = tierAndRes
                                            val isPrimary = !isAutoNeedsCheck && reqOption == opt && !(canTopUpStudent && isTopUpReq)
                                            if (isPrimary) {
                                                Button(
                                                    onClick = { onApprovePlan(item, tier) },
                                                    enabled = !isBusy,
                                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                                ) {
                                                    Text(
                                                        stringResource(labelRes),
                                                        style = MaterialTheme.typography.labelMedium
                                                    )
                                                }
                                            } else {
                                                FilledTonalButton(
                                                    onClick = { onApprovePlan(item, tier) },
                                                    enabled = !isBusy,
                                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                                ) {
                                                    Text(
                                                        stringResource(labelRes),
                                                        style = MaterialTheme.typography.labelMedium
                                                    )
                                                }
                                            }
                                        }
                                        if (canTopUpStudent && !isTopUpReq) {
                                            FilledTonalButton(
                                                onClick = { onApproveTopUp(item) },
                                                enabled = !isBusy,
                                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                            ) {
                                                Text(
                                                    stringResource(R.string.ai_admin_approve_topup),
                                                    style = MaterialTheme.typography.labelMedium
                                                )
                                            }
                                        }
                                        if (hasPlan || subEval.activeModelBuckets.isNotEmpty()) {
                                            OutlinedButton(
                                                onClick = { onResetUsage(item) },
                                                enabled = !isBusy,
                                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                            ) {
                                                Text(
                                                    stringResource(R.string.ai_admin_reset_usage),
                                                    style = MaterialTheme.typography.labelMedium
                                                )
                                            }
                                        }
                                        val isRejected = statusUpper == "REJECTED"
                                        val isBulkBusy = busyStudentUid == "__bulk_rejected__"
                                        val cardBusy = isBusy || isBulkBusy
                                        if (hasPlan || subEval.activeModelBuckets.isNotEmpty() || !isRejected) {
                                            OutlinedButton(
                                                onClick = { onRevokeAccess(item) },
                                                enabled = !cardBusy,
                                                colors = ButtonDefaults.outlinedButtonColors(
                                                    contentColor = MaterialTheme.colorScheme.error
                                                ),
                                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                            ) {
                                                Text(
                                                    stringResource(R.string.ai_admin_revoke),
                                                    style = MaterialTheme.typography.labelMedium
                                                )
                                            }
                                        }
                                        if (isRejected) {
                                            OutlinedButton(
                                                onClick = { onDeleteRequest(item) },
                                                enabled = !cardBusy,
                                                colors = ButtonDefaults.outlinedButtonColors(
                                                    contentColor = MaterialTheme.colorScheme.error
                                                ),
                                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.55f)),
                                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                                modifier = Modifier.testTag("admin_delete_request_button_$studentUid")
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Outlined.DeleteOutline,
                                                    contentDescription = null,
                                                    modifier = Modifier.size(16.dp)
                                                )
                                                Spacer(modifier = Modifier.width(6.dp))
                                                Text(
                                                    stringResource(R.string.ai_admin_delete_request),
                                                    style = MaterialTheme.typography.labelMedium
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(
                        onClick = onDismiss,
                        modifier = Modifier.testTag("admin_ai_close_button")
                    ) {
                        Text(stringResource(R.string.ai_admin_close))
                    }
                }
            }
        }
    }

    if (!inspectedReceiptBase64.isNullOrBlank()) {
        val fullBitmap = rememberBase64ImageBitmap(inspectedReceiptBase64.orEmpty())
        Dialog(
            onDismissRequest = { inspectedReceiptBase64 = null },
            properties = DialogProperties(usePlatformDefaultWidth = false)
        ) {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = MaterialTheme.colorScheme.surface,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp)
                    .widthIn(max = 520.dp)
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = inspectedReceiptCaption.ifBlank { "AlipayHK Receipt" },
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.weight(1f),
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                        IconButton(onClick = { inspectedReceiptBase64 = null }) {
                            Icon(
                                imageVector = Icons.Outlined.Close,
                                contentDescription = "Close receipt preview"
                            )
                        }
                    }
                    if (fullBitmap != null) {
                        Image(
                            bitmap = fullBitmap,
                            contentDescription = stringResource(R.string.ai_admin_receipt_cd),
                            contentScale = ContentScale.Fit,
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(max = 540.dp)
                                .clip(RoundedCornerShape(12.dp))
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AdminPresenceUserCard(
    user: CloudUserPresence,
    modifier: Modifier = Modifier
) {
    val platformLabel = when (user.platform.uppercase()) {
        "ANDROID" -> "Android"
        "IOS_PWA" -> "iPhone PWA"
        "WEB" -> "Web"
        else -> user.platform
    }
    val statusText = remember(user.online, user.lastChangedAtMillis) {
        formatPresenceStatus(user.online, user.lastChangedAtMillis)
    }
    val dotColor = if (user.online) Color(0xFF10B981) else MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)
    Surface(
        shape = MaterialTheme.shapes.large,
        color = if (user.online) {
            Color(0xFF10B981).copy(alpha = 0.06f)
        } else {
            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f)
        },
        border = BorderStroke(
            width = 1.dp,
            color = if (user.online) {
                Color(0xFF10B981).copy(alpha = 0.32f)
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.25f)
            }
        ),
        modifier = modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(10.dp)
                    .clip(CircleShape)
                    .background(dotColor)
            )
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = user.displayName.ifBlank { user.email.ifBlank { user.userId } },
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (user.email.isNotBlank()) {
                    Text(
                        text = user.email,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Text(
                    text = statusText,
                    style = MaterialTheme.typography.labelSmall,
                    color = if (user.online) Color(0xFF059669) else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.7f)
            ) {
                Text(
                    text = platformLabel,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSecondaryContainer,
                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                )
            }
        }
    }
}

private fun formatPresenceStatus(online: Boolean, lastChangedAtMillis: Long): String {
    if (lastChangedAtMillis <= 0L) {
        return if (online) "Online now" else "Offline"
    }
    val diffSec = ((System.currentTimeMillis() - lastChangedAtMillis) / 1000L).coerceAtLeast(0L)
    val rel = when {
        diffSec < 60L -> "just now"
        diffSec < 3600L -> "${diffSec / 60L}m ago"
        diffSec < 86400L -> "${diffSec / 3600L}h ago"
        else -> "${diffSec / 86400L}d ago"
    }
    return if (online) "Online · active $rel" else "Offline · left $rel"
}

