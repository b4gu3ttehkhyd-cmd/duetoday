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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.MarkEmailRead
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
fun AiPaywallContent(
    accessStatus: AiAccessStatus,
    paymentRequest: CloudAiPaymentRequest?,
    isSubmitting: Boolean,
    onSubmitPaymentRequest: (option: AiPaymentOption, alipayNote: String) -> Unit,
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
    var hasEditedAlipayName by rememberSaveable { mutableStateOf(false) }
    val trimmedAlipayName = alipayNote.trim()
    val isAlipayNameValid = trimmedAlipayName.isNotEmpty()
    val showAlipayNameError = hasEditedAlipayName && !isAlipayNameValid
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

            // Plan, Model Add-On & Top-Up Picker Cards
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                AiPlanChoiceCard(
                    title = stringResource(R.string.ai_plan_bundle_title),
                    price = stringResource(R.string.ai_plan_bundle_price),
                    description = stringResource(R.string.ai_plan_bundle_desc),
                    badge = stringResource(R.string.ai_plan_recommended),
                    selected = selectedOption == AiPaymentOption.BUNDLE_ALL,
                    onClick = { selectedOptionName = AiPaymentOption.BUNDLE_ALL.cloudValue },
                    modifier = Modifier.testTag("ai_plan_card_bundle")
                )
                AiPlanChoiceCard(
                    title = stringResource(R.string.ai_plan_neon_title),
                    price = stringResource(R.string.ai_plan_neon_price),
                    description = stringResource(R.string.ai_plan_neon_desc),
                    badge = stringResource(R.string.ai_plan_neon_badge),
                    selected = selectedOption == AiPaymentOption.NEON,
                    onClick = { selectedOptionName = AiPaymentOption.NEON.cloudValue },
                    modifier = Modifier.testTag("ai_plan_card_neon")
                )
                AiPlanChoiceCard(
                    title = stringResource(R.string.ai_plan_hydrogen_title),
                    price = stringResource(R.string.ai_plan_hydrogen_price),
                    description = stringResource(R.string.ai_plan_hydrogen_desc),
                    badge = null,
                    selected = selectedOption == AiPaymentOption.HYDROGEN,
                    onClick = { selectedOptionName = AiPaymentOption.HYDROGEN.cloudValue },
                    modifier = Modifier.testTag("ai_plan_card_hydrogen")
                )
                AiPlanChoiceCard(
                    title = stringResource(R.string.ai_plan_flash_title),
                    price = stringResource(R.string.ai_plan_flash_price),
                    description = stringResource(R.string.ai_plan_flash_desc),
                    badge = null,
                    selected = selectedOption == AiPaymentOption.FLASH_38,
                    onClick = { selectedOptionName = AiPaymentOption.FLASH_38.cloudValue },
                    modifier = Modifier.testTag("ai_plan_card_flash")
                )
                if (canTopUp) {
                    AiPlanChoiceCard(
                        title = stringResource(R.string.ai_plan_topup_title),
                        price = stringResource(R.string.ai_plan_topup_price),
                        description = stringResource(R.string.ai_plan_topup_desc),
                        badge = stringResource(R.string.ai_plan_topup_badge),
                        selected = selectedOption == AiPaymentOption.TOPUP_100,
                        onClick = { selectedOptionName = AiPaymentOption.TOPUP_100.cloudValue },
                        modifier = Modifier.testTag("ai_plan_card_topup")
                    )
                }
            }

            // AlipayHK QR Code Card
            Surface(
                shape = MaterialTheme.shapes.large,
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
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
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

                    Button(
                        onClick = {
                            if (isAlipayNameValid) {
                                onSubmitPaymentRequest(selectedOption, trimmedAlipayName)
                            } else {
                                hasEditedAlipayName = true
                            }
                        },
                        enabled = !isSubmitting && isAlipayNameValid,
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
    description: String,
    badge: String?,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = MaterialTheme.shapes.large,
        color = if (selected) {
            MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)
        } else {
            MaterialTheme.colorScheme.surface
        },
        border = BorderStroke(
            width = if (selected) 2.dp else 1.dp,
            color = if (selected) {
                MaterialTheme.colorScheme.primary
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)
            }
        ),
        modifier = modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.CheckCircle,
                        contentDescription = null,
                        tint = if (selected) {
                            MaterialTheme.colorScheme.primary
                        } else {
                            MaterialTheme.colorScheme.outline
                        },
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    if (!badge.isNullOrBlank()) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.primary
                        ) {
                            Text(
                                text = badge,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
                Text(
                    text = price,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
            }
            Text(
                text = description,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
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
