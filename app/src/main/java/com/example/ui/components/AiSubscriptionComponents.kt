package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Bolt
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Functions
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.KeyboardArrowUp
import androidx.compose.material.icons.outlined.LocalOffer
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.MarkEmailRead
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.outlined.Psychology
import androidx.compose.material.icons.outlined.Refresh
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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.R
import com.example.data.cloud.AdminAiRequestItem
import com.example.data.cloud.AiAccessReason
import com.example.data.cloud.AiAccessStatus
import com.example.data.cloud.AiModelChoice
import com.example.data.cloud.AiPaymentOption
import com.example.data.cloud.AiPlanTier
import com.example.data.cloud.CloudAiPaymentRequest
import com.example.data.cloud.evaluateAiAccess
import com.example.data.cloud.formatShortExpiryDate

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
            Row(
                modifier = Modifier
                    .weight(1f)
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                activeBuckets.forEach { bucket ->
                    val exp = formatShortExpiryDate(bucket.expiresAtMillis)
                    val countLabel = if (activeBuckets.size == 1 && exp.isNotBlank()) {
                        "${bucket.shortLabel} ${bucket.remaining}/${bucket.limit} · Exp $exp"
                    } else {
                        "${bucket.shortLabel} ${bucket.remaining}/${bucket.limit}"
                    }
                    val hasRemaining = bucket.remaining > 0
                    val chipContainer = when {
                        !hasRemaining -> MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.72f)
                        bucket.model == AiModelChoice.NEON -> MaterialTheme.colorScheme.tertiaryContainer
                        bucket.model == AiModelChoice.HYDROGEN -> MaterialTheme.colorScheme.secondaryContainer
                        else -> MaterialTheme.colorScheme.surfaceVariant
                    }
                    val chipContent = when {
                        !hasRemaining -> MaterialTheme.colorScheme.onErrorContainer
                        bucket.model == AiModelChoice.NEON -> MaterialTheme.colorScheme.onTertiaryContainer
                        bucket.model == AiModelChoice.HYDROGEN -> MaterialTheme.colorScheme.onSecondaryContainer
                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                    }
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = chipContainer,
                        modifier = Modifier.testTag("ai_bucket_badge_${bucket.model.storageValue.lowercase()}")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = if (hasRemaining) Icons.Outlined.AutoAwesome else Icons.Outlined.Lock,
                                contentDescription = null,
                                tint = chipContent,
                                modifier = Modifier.size(13.dp)
                            )
                            Text(
                                text = countLabel,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = chipContent,
                                maxLines = 1
                            )
                        }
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
                else -> "AlipayHK Plan Required"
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
        } else if (accessStatus.canAddModels && accessStatus.allowed) {
            Spacer(modifier = Modifier.width(8.dp))
            Surface(
                onClick = onOpenTopUp,
                shape = RoundedCornerShape(999.dp),
                color = MaterialTheme.colorScheme.primaryContainer,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.45f)),
                modifier = Modifier.testTag("gemini_add_model_pill_button")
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
                        text = stringResource(R.string.ai_add_model_pill_cta),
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
fun AiModelSelectorRow(
    selectedModel: AiModelChoice,
    accessStatus: AiAccessStatus,
    enabled: Boolean,
    onSelectModel: (AiModelChoice) -> Unit,
    pendingAdminCount: Int = 0,
    onOpenAdminDialog: (() -> Unit)? = null,
    onOpenTopUp: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val effectiveSelected = selectedModel.effectiveFor(accessStatus)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 12.dp, top = 2.dp, bottom = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            modifier = Modifier
                .weight(1f)
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            AiModelChoice.entries.forEach { choice ->
                val allowed = choice.isAllowedFor(accessStatus)
                val isSelected = effectiveSelected == choice
                val bucket = if (!accessStatus.isAdmin) accessStatus.quotaFor(choice) else null
                val chipLabel = if (bucket != null && bucket.isOwned) {
                    "${choice.shortLabel} · ${bucket.remaining}/${bucket.limit}"
                } else {
                    choice.shortLabel
                }
                val isDepleted = bucket != null && bucket.isOwned && bucket.remaining <= 0
                Surface(
                    onClick = { if (enabled) onSelectModel(choice) },
                    enabled = enabled,
                    shape = RoundedCornerShape(999.dp),
                    color = when {
                        isSelected -> MaterialTheme.colorScheme.primaryContainer
                        isDepleted -> MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.5f)
                        !allowed -> MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.38f)
                        else -> MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)
                    },
                    border = BorderStroke(
                        width = if (isSelected) 1.25.dp else 1.dp,
                        color = when {
                            isSelected -> MaterialTheme.colorScheme.primary.copy(alpha = 0.7f)
                            isDepleted -> MaterialTheme.colorScheme.error.copy(alpha = 0.35f)
                            else -> MaterialTheme.colorScheme.outline.copy(alpha = 0.22f)
                        }
                    ),
                    modifier = Modifier
                        .heightIn(min = 34.dp)
                        .testTag("ai_model_chip_${choice.storageValue.lowercase()}")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        if (!allowed) {
                            Icon(
                                imageVector = Icons.Outlined.Lock,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.65f),
                                modifier = Modifier.size(12.dp)
                            )
                        } else if (choice == AiModelChoice.AUTO && isSelected) {
                            Icon(
                                imageVector = Icons.Outlined.AutoAwesome,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.size(12.dp)
                            )
                        }
                        Text(
                            text = chipLabel,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium,
                            color = when {
                                isSelected -> MaterialTheme.colorScheme.onPrimaryContainer
                                isDepleted -> MaterialTheme.colorScheme.onErrorContainer
                                !allowed -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.72f)
                                else -> MaterialTheme.colorScheme.onSurfaceVariant
                            },
                            maxLines = 1
                        )
                    }
                }
            }
        }

        if (accessStatus.isAdmin && onOpenAdminDialog != null) {
            Surface(
                onClick = onOpenAdminDialog,
                shape = RoundedCornerShape(999.dp),
                color = MaterialTheme.colorScheme.secondaryContainer,
                modifier = Modifier
                    .heightIn(min = 34.dp)
                    .testTag("gemini_admin_ai_button")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.AdminPanelSettings,
                        contentDescription = stringResource(R.string.ai_admin_dialog_title),
                        tint = MaterialTheme.colorScheme.onSecondaryContainer,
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
                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                        maxLines = 1
                    )
                }
            }
        } else if (!accessStatus.isAdmin && accessStatus.canAddModels && accessStatus.allowed && onOpenTopUp != null) {
            Surface(
                onClick = onOpenTopUp,
                shape = RoundedCornerShape(999.dp),
                color = MaterialTheme.colorScheme.secondaryContainer,
                modifier = Modifier
                    .heightIn(min = 34.dp)
                    .testTag("gemini_add_model_pill_button")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Add,
                        contentDescription = stringResource(R.string.ai_add_model_pill_cta),
                        tint = MaterialTheme.colorScheme.onSecondaryContainer,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = stringResource(R.string.ai_add_model_pill_cta),
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                        maxLines = 1
                    )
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

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.42f),
        border = BorderStroke(
            1.dp,
            MaterialTheme.colorScheme.primary.copy(alpha = 0.24f)
        ),
        modifier = modifier
            .fillMaxWidth()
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
    unlocked: Boolean
) {
    Surface(
        shape = RoundedCornerShape(13.dp),
        color = MaterialTheme.colorScheme.surface.copy(alpha = if (unlocked) 0.94f else 0.58f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.16f)),
        modifier = Modifier.fillMaxWidth()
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
fun AiPaywallContent(
    accessStatus: AiAccessStatus,
    paymentRequest: CloudAiPaymentRequest?,
    isSubmitting: Boolean,
    onSubmitPaymentRequest: (option: AiPaymentOption, alipayNote: String, alipayPhone: String) -> Unit,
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
    var selectedOptionName by rememberSaveable(paymentRequest?.requestedPlan, initialOption, canTopUp) {
        mutableStateOf(defaultOption.cloudValue)
    }
    var alipayNote by rememberSaveable(paymentRequest?.alipayNote) {
        mutableStateOf(paymentRequest?.alipayNote.orEmpty())
    }
    var alipayPhone by rememberSaveable(paymentRequest?.alipayPhone) {
        mutableStateOf(paymentRequest?.alipayPhone.orEmpty())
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

    val scrollState = rememberScrollState()
    Box(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 600.dp)
                .fillMaxWidth()
                .verticalScroll(scrollState)
                .padding(horizontal = 20.dp, vertical = 18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            if (onBackToChat != null) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.Start
                ) {
                    TextButton(
                        onClick = onBackToChat,
                        modifier = Modifier.testTag("ai_paywall_back_to_chat_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(stringResource(R.string.ai_paywall_back_to_chat))
                    }
                }
            }

            Surface(
                shape = RoundedCornerShape(999.dp),
                color = MaterialTheme.colorScheme.primaryContainer
            ) {
                Text(
                    text = stringResource(R.string.ai_paywall_eyebrow),
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp)
                )
            }

            Text(
                text = when {
                    accessStatus.allowed -> stringResource(R.string.ai_paywall_title_topup)
                    accessStatus.reason == AiAccessReason.EXPIRED -> stringResource(R.string.ai_paywall_title_expired)
                    accessStatus.reason == AiAccessReason.QUOTA_REACHED -> stringResource(R.string.ai_paywall_title_quota)
                    else -> stringResource(R.string.ai_paywall_title)
                },
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onBackground,
                textAlign = TextAlign.Center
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
                    else -> stringResource(R.string.ai_paywall_subtitle)
                },
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )

            if (accessStatus.activeModelBuckets.isNotEmpty()) {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.65f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "Active packs: ${accessStatus.compactSummary()}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                    )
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
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.HourglassTop,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.tertiary,
                            modifier = Modifier.size(22.dp)
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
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
                            if (paymentRequest.alipayNote.isNotBlank()) {
                                Text(
                                    text = "AlipayHK Name: ${paymentRequest.alipayNote}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onTertiaryContainer.copy(alpha = 0.85f)
                                )
                            }
                            if (paymentRequest.alipayPhone.isNotBlank()) {
                                Text(
                                    text = "AlipayHK Phone: ${paymentRequest.alipayPhone}",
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
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.ErrorOutline,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.error,
                            modifier = Modifier.size(22.dp)
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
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

            // Plan, Model Add-On & Top-Up Picker Cards
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                AiPlanChoiceCard(
                    title = stringResource(R.string.ai_plan_bundle_title),
                    price = stringResource(R.string.ai_plan_bundle_price),
                    originalPrice = stringResource(R.string.ai_shop_normal_price),
                    savingsTag = stringResource(R.string.ai_plan_bundle_savings),
                    description = stringResource(R.string.ai_plan_bundle_desc),
                    badge = stringResource(R.string.ai_plan_recommended),
                    icon = Icons.Outlined.AutoAwesome,
                    highlights = listOf(
                        "80 Neon 4 + 100 Hydrogen 4 + 100 Flash 3.8 (280 total)",
                        "3 separate request counters + full 3-tier Auto Smart Routing",
                        "Circle to Search + Canvas & schedule tutoring for 30 days"
                    ),
                    accentContainer = MaterialTheme.colorScheme.primaryContainer,
                    accentContent = MaterialTheme.colorScheme.onPrimaryContainer,
                    featured = true,
                    selected = selectedOption == AiPaymentOption.BUNDLE_ALL,
                    onClick = { selectedOptionName = AiPaymentOption.BUNDLE_ALL.cloudValue },
                    modifier = Modifier.testTag("ai_plan_card_bundle")
                )
                AiPlanChoiceCard(
                    title = stringResource(R.string.ai_plan_neon_title),
                    price = stringResource(R.string.ai_plan_neon_price),
                    originalPrice = stringResource(R.string.ai_shop_normal_price),
                    savingsTag = stringResource(R.string.ai_plan_neon_savings),
                    description = stringResource(R.string.ai_plan_neon_desc),
                    badge = stringResource(R.string.ai_plan_neon_badge),
                    icon = Icons.Outlined.Psychology,
                    highlights = listOf(
                        "50 Gemini 4 Neon requests (Medium thinking · HK$0.40/req)",
                        "Built for AP/IB/DSE exams, hard proofs, calculus & coding",
                        "Stacks separately alongside Hydrogen 4 or Flash 3.8"
                    ),
                    accentContainer = MaterialTheme.colorScheme.tertiaryContainer,
                    accentContent = MaterialTheme.colorScheme.onTertiaryContainer,
                    featured = false,
                    selected = selectedOption == AiPaymentOption.NEON,
                    onClick = { selectedOptionName = AiPaymentOption.NEON.cloudValue },
                    modifier = Modifier.testTag("ai_plan_card_neon")
                )
                AiPlanChoiceCard(
                    title = stringResource(R.string.ai_plan_hydrogen_title),
                    price = stringResource(R.string.ai_plan_hydrogen_price),
                    originalPrice = null,
                    savingsTag = stringResource(R.string.ai_plan_hydrogen_savings),
                    description = stringResource(R.string.ai_plan_hydrogen_desc),
                    badge = stringResource(R.string.ai_plan_hydrogen_badge),
                    icon = Icons.Outlined.Functions,
                    highlights = listOf(
                        "100 Gemini 4 Hydrogen requests for 30 days",
                        "Sharp accuracy for math, science worksheets, photos & essays",
                        "Auto-picked for math & Circle to Search + HK$5 top-up eligible"
                    ),
                    accentContainer = MaterialTheme.colorScheme.secondaryContainer,
                    accentContent = MaterialTheme.colorScheme.onSecondaryContainer,
                    featured = false,
                    selected = selectedOption == AiPaymentOption.HYDROGEN,
                    onClick = { selectedOptionName = AiPaymentOption.HYDROGEN.cloudValue },
                    modifier = Modifier.testTag("ai_plan_card_hydrogen")
                )
                AiPlanChoiceCard(
                    title = stringResource(R.string.ai_plan_flash_title),
                    price = stringResource(R.string.ai_plan_flash_price),
                    originalPrice = null,
                    savingsTag = stringResource(R.string.ai_plan_flash_savings),
                    description = stringResource(R.string.ai_plan_flash_desc),
                    badge = stringResource(R.string.ai_plan_flash_badge),
                    icon = Icons.Outlined.Bolt,
                    highlights = listOf(
                        "100 Gemini 3.8 Flash requests for 30 days",
                        "Fastest replies for Canvas deadlines, vocab, grammar & Q&A",
                        "Stacks separately + eligible for HK$5 (+100 req) top-ups"
                    ),
                    accentContainer = MaterialTheme.colorScheme.surfaceVariant,
                    accentContent = MaterialTheme.colorScheme.onSurfaceVariant,
                    featured = false,
                    selected = selectedOption == AiPaymentOption.FLASH_38,
                    onClick = { selectedOptionName = AiPaymentOption.FLASH_38.cloudValue },
                    modifier = Modifier.testTag("ai_plan_card_flash")
                )
                if (canTopUp) {
                    AiPlanChoiceCard(
                        title = stringResource(R.string.ai_plan_topup_title),
                        price = stringResource(R.string.ai_plan_topup_price),
                        originalPrice = null,
                        savingsTag = stringResource(R.string.ai_plan_topup_savings),
                        description = stringResource(R.string.ai_plan_topup_desc),
                        badge = stringResource(R.string.ai_plan_topup_badge),
                        icon = Icons.Outlined.Add,
                        highlights = listOf(
                            "Adds +100 extra requests to active Flash 3.8 or Hydrogen 4",
                            "Just HK$0.05 per request (does not add to Neon 4)",
                            "Resets in 30 days right after AlipayHK confirmation"
                        ),
                        accentContainer = MaterialTheme.colorScheme.secondaryContainer,
                        accentContent = MaterialTheme.colorScheme.onSecondaryContainer,
                        featured = false,
                        selected = selectedOption == AiPaymentOption.TOPUP_100,
                        onClick = { selectedOptionName = AiPaymentOption.TOPUP_100.cloudValue },
                        modifier = Modifier.testTag("ai_plan_card_topup")
                    )
                }
            }

            // AlipayHK QR Code & Verification Checkout Card
            Surface(
                shape = RoundedCornerShape(22.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = stringResource(R.string.ai_qr_title),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.3f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 10.dp),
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
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp)
                                )
                            }
                        }
                    }
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = Color.White,
                        shadowElevation = 2.dp,
                        modifier = Modifier.widthIn(max = 260.dp)
                    ) {
                        val qrPainter = rememberAlipayHkQrPainter()
                        if (qrPainter != null) {
                            Image(
                                painter = qrPainter,
                                contentDescription = stringResource(R.string.ai_qr_cd),
                                contentScale = ContentScale.FillWidth,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(18.dp))
                            )
                        }
                    }
                    Text(
                        text = stringResource(R.string.ai_qr_steps),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.fillMaxWidth()
                    )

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
                                    if (showAlipayNameError) {
                                        R.string.ai_alipay_name_required_error
                                    } else {
                                        R.string.ai_alipay_name_helper
                                    }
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
                                    if (showAlipayPhoneError) {
                                        R.string.ai_alipay_phone_required_error
                                    } else {
                                        R.string.ai_alipay_phone_helper
                                    }
                                )
                            )
                        },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("ai_alipay_phone_input")
                    )

                    Button(
                        onClick = {
                            if (isAlipayNameValid && isAlipayPhoneValid) {
                                onSubmitPaymentRequest(selectedOption, trimmedAlipayName, trimmedAlipayPhone)
                            } else {
                                hasEditedAlipayName = true
                                hasEditedAlipayPhone = true
                            }
                        },
                        enabled = !isSubmitting && isAlipayNameValid && isAlipayPhoneValid,
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 50.dp)
                            .testTag("ai_submit_payment_button")
                    ) {
                        if (isSubmitting) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.onPrimary
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(stringResource(R.string.ai_submit_payment_working))
                        } else {
                            Text(
                                text = stringResource(
                                    if (selectedOption == AiPaymentOption.TOPUP_100) {
                                        R.string.ai_submit_topup_cta
                                    } else {
                                        R.string.ai_submit_payment_cta
                                    },
                                    selectedOption.priceHkd
                                ),
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun AiPlanChoiceCard(
    title: String,
    price: String,
    originalPrice: String?,
    savingsTag: String?,
    description: String,
    badge: String?,
    icon: ImageVector,
    highlights: List<String>,
    accentContainer: Color,
    accentContent: Color,
    featured: Boolean,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = when {
            selected -> MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.42f)
            featured -> MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)
            else -> MaterialTheme.colorScheme.surface
        },
        border = BorderStroke(
            width = if (selected) 2.dp else if (featured) 1.35.dp else 1.dp,
            color = when {
                selected -> MaterialTheme.colorScheme.primary
                featured -> MaterialTheme.colorScheme.primary.copy(alpha = 0.45f)
                else -> MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)
            }
        ),
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = if (selected) MaterialTheme.colorScheme.primary else accentContainer,
                        modifier = Modifier.size(38.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = if (selected) Icons.Outlined.CheckCircle else icon,
                                contentDescription = null,
                                tint = if (selected) MaterialTheme.colorScheme.onPrimary else accentContent,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = title,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            if (!badge.isNullOrBlank()) {
                                Surface(
                                    shape = RoundedCornerShape(999.dp),
                                    color = if (featured) {
                                        MaterialTheme.colorScheme.primary
                                    } else {
                                        accentContainer
                                    }
                                ) {
                                    Text(
                                        text = badge,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.SemiBold,
                                        color = if (featured) {
                                            MaterialTheme.colorScheme.onPrimary
                                        } else {
                                            accentContent
                                        },
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                    )
                                }
                            }
                        }
                        if (!savingsTag.isNullOrBlank()) {
                            Text(
                                text = savingsTag,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                }
                Column(horizontalAlignment = Alignment.End) {
                    if (!originalPrice.isNullOrBlank()) {
                        Text(
                            text = originalPrice,
                            style = MaterialTheme.typography.labelSmall,
                            textDecoration = TextDecoration.LineThrough,
                            color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.78f)
                        )
                    }
                    Text(
                        text = price,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }

            Text(
                text = description,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                highlights.forEach { item ->
                    Row(
                        verticalAlignment = Alignment.Top,
                        horizontalArrangement = Arrangement.spacedBy(7.dp)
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
    onOpenGeminiHelper: () -> Unit,
    onOpenTopUp: () -> Unit = {},
    onOpenAdminDialog: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            1.dp,
            if (accessStatus.isAdmin || accessStatus.allowed) {
                MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)
            }
        ),
        modifier = modifier
            .fillMaxWidth()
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
                        accessStatus.reason == AiAccessReason.QUOTA_REACHED ->
                            "Used ${accessStatus.requestsUsed}/${accessStatus.monthlyLimit} requests. Add a model pack or top up below."
                        accessStatus.reason == AiAccessReason.EXPIRED ->
                            "Your 30-day pack expired. Renew or add models via AlipayHK anytime."
                        else -> "Flash 3.8 (HK$8), Hydrogen (HK$15), Neon (HK$20 · 50 req), or All-in-One Bundle (HK$50)."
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
                        Text(
                            if (pendingAdminCount > 0) {
                                "${stringResource(R.string.account_ai_open_admin)} ($pendingAdminCount)"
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
                            if (accessStatus.allowed) {
                                stringResource(R.string.account_ai_open_helper)
                            } else {
                                stringResource(R.string.account_ai_unlock_cta)
                            }
                        )
                    }
                    if (accessStatus.allowed && accessStatus.canAddModels) {
                        OutlinedButton(
                            onClick = onOpenTopUp,
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("account_ai_add_model_button")
                        ) {
                            Text(stringResource(R.string.account_ai_add_model_cta))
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
    isLoading: Boolean,
    busyStudentUid: String?,
    errorMessage: String?,
    needsEmailVerification: Boolean = false,
    verificationEmailSent: Boolean = false,
    isSendingVerificationEmail: Boolean = false,
    onSendVerificationEmail: () -> Unit = {},
    onRefresh: () -> Unit,
    onApprovePlan: (AdminAiRequestItem, AiPlanTier) -> Unit,
    onApproveTopUp: (AdminAiRequestItem) -> Unit = {},
    onResetUsage: (AdminAiRequestItem) -> Unit,
    onRevokeAccess: (AdminAiRequestItem) -> Unit,
    onDismiss: () -> Unit
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 6.dp,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 24.dp)
                .widthIn(max = 580.dp)
                .heightIn(max = 680.dp)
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
                        enabled = !isLoading,
                        modifier = Modifier.testTag("admin_ai_refresh_button")
                    ) {
                        if (isLoading) {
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

                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                if (!errorMessage.isNullOrBlank()) {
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
                                text = errorMessage,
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
                                        enabled = !isLoading,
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

                if (isLoading && requests.isEmpty()) {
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

                            Surface(
                                shape = MaterialTheme.shapes.large,
                                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                border = BorderStroke(
                                    1.dp,
                                    if (statusUpper == "PENDING") {
                                        MaterialTheme.colorScheme.primary.copy(alpha = 0.55f)
                                    } else {
                                        MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)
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
                                            color = when (statusUpper) {
                                                "PENDING" -> MaterialTheme.colorScheme.primaryContainer
                                                "APPROVED" -> MaterialTheme.colorScheme.tertiaryContainer
                                                else -> MaterialTheme.colorScheme.errorContainer
                                            }
                                        ) {
                                            Text(
                                                text = statusUpper,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                color = when (statusUpper) {
                                                    "PENDING" -> MaterialTheme.colorScheme.onPrimaryContainer
                                                    "APPROVED" -> MaterialTheme.colorScheme.onTertiaryContainer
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
                                            val isPrimary = reqOption == opt && !(canTopUpStudent && isTopUpReq)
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
                                        OutlinedButton(
                                            onClick = { onRevokeAccess(item) },
                                            enabled = !isBusy,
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
}
