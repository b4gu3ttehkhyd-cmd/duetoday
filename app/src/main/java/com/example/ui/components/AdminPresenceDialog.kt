package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.MarkEmailRead
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.R
import com.example.data.cloud.CloudUserPresence
import com.example.data.cloud.PresencePolicy
import com.example.ui.theme.DueTodaySkeletonList
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.SkeletonHandoffHost
import com.example.ui.theme.dueTodayRubberBandOverscroll
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.originAwareDialogEntrance
import com.example.ui.theme.resolveSkeletonHandoffMode
import androidx.compose.foundation.gestures.Orientation
import kotlinx.coroutines.delay

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AdminPresenceDialog(
    presenceUsers: List<CloudUserPresence>,
    isPresenceLoading: Boolean,
    presenceErrorMessage: String? = null,
    needsEmailVerification: Boolean = false,
    verificationEmailSent: Boolean = false,
    isSendingVerificationEmail: Boolean = false,
    onSendVerificationEmail: () -> Unit = {},
    onRefresh: () -> Unit,
    onDismiss: () -> Unit
) {
    var nowMillis by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000L)
            nowMillis = System.currentTimeMillis()
        }
    }
    val partitioned = remember(presenceUsers, nowMillis) {
        PresencePolicy.partitionAndSort(presenceUsers, nowMillis = nowMillis)
    }
    val onlineUsers = partitioned.onlineUsers
    val offlineUsers = partitioned.offlineUsers
    val refreshPhase = rememberAsyncButtonPhase(
        isBusy = isPresenceLoading,
        hasError = !presenceErrorMessage.isNullOrBlank()
    )
    val verifyPhase = rememberAsyncButtonPhase(
        isBusy = isSendingVerificationEmail
    )

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 24.dp)
                .widthIn(max = 580.dp)
                .heightIn(max = 720.dp)
                .originAwareDialogEntrance("admin_presence_trigger")
                .liquidGlassSurface(
                    shape = RoundedCornerShape(26.dp),
                    style = GlassSurfaceStyle.SHEET,
                    cornerRadiusDp = 26.dp,
                    elevation = 12.dp
                )
                .testTag("admin_presence_dialog")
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
                        onClick = { if (refreshPhase.isInteractive) onRefresh() },
                        enabled = refreshPhase.isInteractive,
                        modifier = Modifier.testTag("admin_presence_refresh_button")
                    ) {
                        when (refreshPhase) {
                            AsyncButtonPhase.BUSY -> CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp
                            )
                            AsyncButtonPhase.SUCCESS -> Icon(
                                imageVector = Icons.Outlined.Check,
                                contentDescription = "Refreshed",
                                tint = MaterialTheme.colorScheme.tertiary
                            )
                            AsyncButtonPhase.IDLE -> Icon(
                                imageVector = Icons.Outlined.Refresh,
                                contentDescription = stringResource(R.string.ai_admin_refresh)
                            )
                        }
                    }
                }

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

                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                if (!presenceErrorMessage.isNullOrBlank()) {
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
                                text = presenceErrorMessage,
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
                                        onClick = { if (verifyPhase.isInteractive) onSendVerificationEmail() },
                                        enabled = verifyPhase.isInteractive,
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                        modifier = Modifier.testTag("admin_send_verify_email_button")
                                    ) {
                                        AsyncButtonContent(
                                            phase = verifyPhase,
                                            idleLabel = stringResource(R.string.ai_admin_verify_email_cta),
                                            busyLabel = "Sending…",
                                            successLabel = "Sent",
                                            idleIcon = Icons.Outlined.MarkEmailRead,
                                            iconSize = 16.dp
                                        )
                                    }
                                    OutlinedButton(
                                        onClick = onRefresh,
                                        enabled = !isPresenceLoading,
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

                val presenceHandoffMode = resolveSkeletonHandoffMode(
                    isLoading = isPresenceLoading,
                    hasData = presenceUsers.isNotEmpty(),
                    hasError = !presenceErrorMessage.isNullOrBlank()
                )
                SkeletonHandoffHost(
                    mode = presenceHandoffMode,
                    modifier = Modifier.weight(1f, fill = false),
                    skeletonContent = {
                        DueTodaySkeletonList(
                            count = 3,
                            compact = true,
                            contentDescriptionLabel = stringResource(R.string.ai_admin_refresh),
                            modifier = Modifier.padding(16.dp)
                        )
                    },
                    emptyContent = {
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
                    },
                    content = {
                        LazyColumn(
                            modifier = Modifier
                                .fillMaxWidth()
                                .dueTodayRubberBandOverscroll(Orientation.Vertical)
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
                                    AdminPresenceUserCard(user = user, nowMillis = nowMillis)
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
                                    AdminPresenceUserCard(user = user, nowMillis = nowMillis)
                                }
                            }
                        }
                    }
                )

                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(
                        onClick = onDismiss,
                        modifier = Modifier.testTag("admin_presence_close_button")
                    ) {
                        Text(stringResource(R.string.ai_admin_close))
                    }
                }
            }
        }
    }
}

@Composable
private fun AdminPresenceUserCard(
    user: CloudUserPresence,
    nowMillis: Long,
    modifier: Modifier = Modifier
) {
    val isEffectivelyOnline = remember(user.online, user.lastChangedAtMillis, nowMillis) {
        PresencePolicy.isEffectivelyOnline(user, nowMillis = nowMillis)
    }
    val platformLabel = when (user.platform.uppercase()) {
        "ANDROID" -> "Android"
        "IOS_PWA" -> "iPhone PWA"
        "WEB" -> "Web"
        else -> user.platform
    }
    val statusText = remember(user.online, user.lastChangedAtMillis, nowMillis) {
        PresencePolicy.formatStatusLabel(user, nowMillis = nowMillis)
    }
    val dotColor = if (isEffectivelyOnline) Color(0xFF10B981) else MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)
    Surface(
        shape = MaterialTheme.shapes.large,
        color = if (isEffectivelyOnline) {
            Color(0xFF10B981).copy(alpha = 0.06f)
        } else {
            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f)
        },
        border = BorderStroke(
            width = 1.dp,
            color = if (isEffectivelyOnline) {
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
                    color = if (isEffectivelyOnline) Color(0xFF059669) else MaterialTheme.colorScheme.onSurfaceVariant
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
