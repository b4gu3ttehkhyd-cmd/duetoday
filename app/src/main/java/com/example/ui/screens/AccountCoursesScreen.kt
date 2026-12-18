package com.example.ui.screens

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.AccessibilityNew
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.CloudDone
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.CloudSync
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.EventAvailable
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.LinkOff
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.OpenInBrowser
import androidx.compose.material.icons.outlined.PrivacyTip
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.SyncProblem
import androidx.compose.material.icons.outlined.SystemUpdate
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material.icons.outlined.Widgets
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.text.KeyboardOptions
import com.example.R
import com.example.auth.currentUserHasPasswordLogin
import com.example.auth.linkPasswordToCurrentAccount
import com.example.data.cloud.isVerifiedAdminEmail
import com.example.data.repository.CloudSyncStatus
import com.example.data.security.ConnectionMode
import com.example.reminders.ClassReminderScheduler
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.font.FontWeight
import com.example.ui.AppUpdateUiState
import com.example.ui.GeminiStudyUiState
import com.example.ui.MainUiState
import com.example.ui.WorkspaceSyncStatus
import com.example.ui.components.AsyncButtonContent
import com.example.ui.components.GradeBadge
import com.example.ui.components.HoldToConfirmDestructiveButton
import com.example.ui.components.TermsOfUseDialog
import com.example.ui.components.errorShake
import com.example.ui.components.rememberAsyncButtonPhase
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.material3.ripple
import com.example.ui.theme.CrossfadeIcon
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassToggle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.dueTodayRubberBandOverscroll
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.theme.registerCardOrigin
import com.example.ui.theme.tabStaggeredEntrance
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeFormatter
import com.example.widgets.DueTodayWidgetUpdater

@Composable
fun AccountCoursesScreen(
    uiState: MainUiState,
    geminiState: GeminiStudyUiState,
    appUpdateState: AppUpdateUiState,
    onCheckForUpdates: () -> Unit,
    onOpenUpdateDownload: (String) -> Unit,
    onSyncNow: () -> Unit,
    onSyncCloudNow: () -> Unit,
    onConnectOrSyncWorkspace: () -> Unit,
    onDisconnectWorkspace: () -> Unit,
    onSignOut: () -> Unit,
    onUpdateLink: () -> Unit,
    onDisconnect: () -> Unit,
    onCourseClick: (String) -> Unit,
    onToggleShowCompleted: (Boolean) -> Unit,
    onUpdateAssignmentReminders: (enabled: Boolean, leadHours: Int) -> Unit,
    onOpenGeminiHelper: () -> Unit = {},
    onOpenAdminPresenceDialog: () -> Unit = {},
    onOpenWidgetStudio: () -> Unit = {},
    onOpenCourseVisibility: () -> Unit = {},
    onOpenGradeVisibility: () -> Unit = {},
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState()
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val openExternalDoc: (String) -> Unit = remember(context) {
        { url ->
            runCatching {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
            }
        }
    }
    var showDisconnectDialog by remember { mutableStateOf(false) }
    var showSignOutDialog by remember { mutableStateOf(false) }
    var showLinkPasswordDialog by remember { mutableStateOf(false) }
    var showTermsDialog by remember { mutableStateOf(false) }
    var hasPasswordLogin by remember(uiState.signedInEmail) { mutableStateOf(currentUserHasPasswordLogin()) }
    var passwordLinkNotice by remember { mutableStateOf<String?>(null) }
    var notifPermissionDenied by remember { mutableStateOf(false) }
    val now = remember(uiState.allItems.size, uiState.courses.size) { System.currentTimeMillis() }
    val courseStats = remember(uiState.allItems, uiState.courses, uiState.excludedGradeCourseIds, now) {
        val byCourse = uiState.allItems.groupBy { it.courseId }
        uiState.courses.associate { course ->
            val courseItems = byCourse[course.id].orEmpty()
            val pending = courseItems.count { !it.isDone }
            val overdue = courseItems.count {
                !it.isDone && (it.canvasMissing || DueDateFormatter.isItemPastDue(it, now))
            }
            val gradeDisplay = if (uiState.excludedGradeCourseIds.contains(course.id)) {
                null
            } else {
                GradeFormatter.formatCourseGrade(course)
            }
            course.id to Triple(pending, overdue, gradeDisplay)
        }
    }

    val notifPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        notifPermissionDenied = !granted
        if (granted) {
            onUpdateAssignmentReminders(true, uiState.account.assignmentReminderLeadHours)
        }
    }

    LazyColumn(
        state = listState,
        modifier = modifier
            .fillMaxSize()
            .dueTodayRubberBandOverscroll(Orientation.Vertical),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item(key = "courses_header", contentType = "header") {
            Text(
                text = stringResource(R.string.account_title_ios),
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.onBackground,
                modifier = Modifier
                    .tabStaggeredEntrance(0)
                    .semantics { heading() }
            )
        }

        // Google / Gmail Cross-Device Sync Card
        item(key = "google_cloud_sync_card", contentType = "settings_card") {
            val cloudStatus = uiState.cloudSyncStatus
            val displayInitial = com.example.ui.util.DisplayNameParser.extractDisplayInitial(
                displayName = uiState.signedInDisplayName,
                studentName = uiState.account.studentName,
                email = uiState.signedInEmail,
                fallback = 'G'
            )

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(1)
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(26.dp),
                        style = GlassSurfaceStyle.CARD,
                        cornerRadiusDp = 26.dp,
                        accentColor = MaterialTheme.colorScheme.primary,
                        elevation = 2.dp
                    )
                    .testTag("google_account_sync_card")
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.primaryContainer,
                            modifier = Modifier.size(44.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(
                                    text = displayInitial,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                            }
                        }

                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = uiState.signedInDisplayName.ifBlank {
                                    stringResource(R.string.account_google_sync_title)
                                },
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            if (uiState.signedInEmail.isNotBlank()) {
                                Text(
                                    text = uiState.signedInEmail,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Spacer(modifier = Modifier.height(2.dp))
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = when (cloudStatus) {
                                        is CloudSyncStatus.Synced -> Icons.Outlined.CloudDone
                                        is CloudSyncStatus.Syncing -> Icons.Outlined.CloudSync
                                        is CloudSyncStatus.Error -> Icons.Outlined.SyncProblem
                                    },
                                    contentDescription = null,
                                    tint = when (cloudStatus) {
                                        is CloudSyncStatus.Synced -> MaterialTheme.colorScheme.tertiary
                                        is CloudSyncStatus.Syncing -> MaterialTheme.colorScheme.secondary
                                        is CloudSyncStatus.Error -> MaterialTheme.colorScheme.error
                                    },
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(
                                    text = when (cloudStatus) {
                                        is CloudSyncStatus.Synced -> stringResource(R.string.account_google_sync_active)
                                        is CloudSyncStatus.Syncing -> stringResource(R.string.account_google_sync_syncing)
                                        is CloudSyncStatus.Error -> "Cloud sync paused"
                                    },
                                    style = MaterialTheme.typography.labelSmall,
                                    color = when (cloudStatus) {
                                        is CloudSyncStatus.Synced -> MaterialTheme.colorScheme.tertiary
                                        is CloudSyncStatus.Syncing -> MaterialTheme.colorScheme.secondary
                                        is CloudSyncStatus.Error -> MaterialTheme.colorScheme.error
                                    },
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }

                    if (cloudStatus is CloudSyncStatus.Error && cloudStatus.message.isNotBlank()) {
                        Surface(
                            shape = MaterialTheme.shapes.medium,
                            color = MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.35f),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.35f)),
                            modifier = Modifier
                                .fillMaxWidth()
                                .semantics { liveRegion = LiveRegionMode.Polite }
                                .testTag("account_cloud_error_detail")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.ErrorOutline,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.error,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = cloudStatus.message,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.error
                                )
                            }
                        }
                    }

                    val cloudSyncBusy = cloudStatus is CloudSyncStatus.Syncing
                    val cloudSyncPhase = rememberAsyncButtonPhase(
                        isBusy = cloudSyncBusy,
                        hasError = cloudStatus is CloudSyncStatus.Error
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        FilledTonalButton(
                            onClick = { if (!cloudSyncBusy) onSyncCloudNow() },
                            enabled = !cloudSyncBusy,
                            modifier = Modifier
                                .weight(1f)
                                .testTag("account_sync_cloud_button")
                        ) {
                            AsyncButtonContent(
                                phase = cloudSyncPhase,
                                idleLabel = stringResource(R.string.account_google_sync_now),
                                busyLabel = "Syncing…",
                                successLabel = "Synced",
                                idleIcon = Icons.Outlined.CloudSync,
                                iconSize = 18.dp
                            )
                        }

                        OutlinedButton(
                            onClick = { showSignOutDialog = true },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("account_google_sign_out_button")
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Outlined.Logout,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = stringResource(R.string.account_google_sign_out),
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    if (!hasPasswordLogin && uiState.signedInEmail.isNotBlank()) {
                        FilledTonalButton(
                            onClick = { showLinkPasswordDialog = true },
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("account_set_password_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Lock,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = stringResource(R.string.account_set_school_password),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    } else if (hasPasswordLogin) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Lock,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = stringResource(R.string.account_email_login_ready_badge),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    if (!passwordLinkNotice.isNullOrBlank()) {
                        Surface(
                            shape = MaterialTheme.shapes.medium,
                            color = MaterialTheme.colorScheme.tertiaryContainer,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = passwordLinkNotice.orEmpty(),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onTertiaryContainer,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp)
                            )
                        }
                    }
                }
            }
        }

        if (isVerifiedAdminEmail(uiState.signedInEmail, isEmailVerified = uiState.isSignedInEmailVerified)) {
            item(key = "admin_presence_console_card", contentType = "settings_card") {
                val onlineCount = remember(geminiState.adminPresenceUsers) {
                    geminiState.adminPresenceUsers.count { it.online }
                }
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .tabStaggeredEntrance(2)
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(26.dp),
                            style = GlassSurfaceStyle.ACCENT_CARD,
                            cornerRadiusDp = 26.dp,
                            accentColor = MaterialTheme.colorScheme.primary,
                            elevation = 2.dp
                        )
                        .padding(18.dp)
                        .testTag("account_admin_console_card")
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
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
                                    imageVector = Icons.Outlined.AdminPanelSettings,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(20.dp)
                                )
                                Text(
                                    text = "Admin Console",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                            Text(
                                text = "$onlineCount Online",
                                style = MaterialTheme.typography.labelMedium,
                                color = if (onlineCount > 0) {
                                    MaterialTheme.colorScheme.tertiary
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                }
                            )
                        }

                        Text(
                            text = "See who is currently online across Web, iPhone PWA, and Android.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        Button(
                            onClick = onOpenAdminPresenceDialog,
                            modifier = Modifier
                                .fillMaxWidth()
                                .registerCardOrigin("admin_presence_trigger")
                                .testTag("account_open_admin_console_button"),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.AdminPanelSettings,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("View Online Users")
                        }
                    }
                }
            }
        }

        // Color & Glass Theme Studio Card
        item(key = "theme_color_studio_card", contentType = "settings_card") {
            Box(modifier = Modifier.tabStaggeredEntrance(3)) {
                com.example.ui.components.ThemeColorStudioCard()
            }
        }

        // Samsung One UI & Home Screen Widget Studio Card
        item(key = "samsung_widgets_studio_card", contentType = "settings_card") {
            val placedCount = remember(uiState.allItems.size, uiState.todayClasses.size) {
                DueTodayWidgetUpdater.getPlacedWidgets(context).size
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(4)
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(26.dp),
                        style = GlassSurfaceStyle.ACCENT_CARD,
                        cornerRadiusDp = 26.dp,
                        accentColor = MaterialTheme.colorScheme.primary,
                        elevation = 2.dp
                    )
                    .testTag("account_widgets_studio_card")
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
                            modifier = Modifier.size(44.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Outlined.Widgets,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                            }
                        }

                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = stringResource(R.string.account_widgets_title),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                if (placedCount > 0) {
                                    Text(
                                        text = "$placedCount active",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.tertiary
                                    )
                                }
                            }
                            Text(
                                text = stringResource(R.string.account_widgets_subtitle),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    Button(
                        onClick = onOpenWidgetStudio,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("account_open_widget_studio_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Widgets,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(stringResource(R.string.account_widgets_open_cta))
                    }
                }
            }
        }

        // App Updates Card (Play-style Check & Update)
        item(key = "app_updates_card", contentType = "settings_card") {
            val availableUpdate = appUpdateState.availableUpdate
            val updateBorderColor = if (availableUpdate != null) {
                MaterialTheme.colorScheme.secondary.copy(alpha = 0.55f)
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.7f)
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(5)
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(26.dp),
                        style = GlassSurfaceStyle.CARD,
                        cornerRadiusDp = 26.dp,
                        accentColor = if (availableUpdate != null) MaterialTheme.colorScheme.secondary else null,
                        elevation = 2.dp
                    )
                    .testTag("account_app_updates_card")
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
                            color = if (availableUpdate != null) {
                                MaterialTheme.colorScheme.secondaryContainer
                            } else {
                                MaterialTheme.colorScheme.surfaceVariant
                            },
                            modifier = Modifier.size(44.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Outlined.SystemUpdate,
                                    contentDescription = null,
                                    tint = if (availableUpdate != null) {
                                        MaterialTheme.colorScheme.onSecondaryContainer
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    }
                                )
                            }
                        }

                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.account_update_card_title),
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = stringResource(
                                    R.string.account_update_installed_label,
                                    appUpdateState.installedSummary.ifBlank { "v1.0" }
                                ),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            when {
                                appUpdateState.isChecking -> {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(12.dp),
                                            strokeWidth = 2.dp
                                        )
                                        Text(
                                            text = stringResource(R.string.account_update_status_checking),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.secondary
                                        )
                                    }
                                }

                                availableUpdate != null -> {
                                    val label = buildString {
                                        append("v").append(availableUpdate.versionName)
                                        if (availableUpdate.shortSha.isNotBlank()) {
                                            append(" (").append(availableUpdate.shortSha).append(")")
                                        }
                                        if (availableUpdate.formattedSize.isNotBlank()) {
                                            append(", ").append(availableUpdate.formattedSize)
                                        }
                                    }
                                    Text(
                                        text = stringResource(R.string.account_update_status_available, label),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.secondary
                                    )
                                }

                                !appUpdateState.errorMessage.isNullOrBlank() -> {
                                    Text(
                                        text = appUpdateState.errorMessage,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.error
                                    )
                                }

                                appUpdateState.latestKnownInfo != null -> {
                                    Text(
                                        text = stringResource(R.string.account_update_status_uptodate),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.tertiary
                                    )
                                }
                            }
                        }
                    }

                    val updateCheckPhase = rememberAsyncButtonPhase(
                        isBusy = appUpdateState.isChecking,
                        hasError = !appUpdateState.errorMessage.isNullOrBlank()
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        if (availableUpdate != null) {
                            Button(
                                onClick = { onOpenUpdateDownload(availableUpdate.downloadUrl) },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("account_install_update_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.SystemUpdate,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(stringResource(R.string.account_update_open_cta))
                            }

                            OutlinedButton(
                                onClick = { if (!appUpdateState.isChecking) onCheckForUpdates() },
                                enabled = !appUpdateState.isChecking,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("account_check_update_button")
                            ) {
                                AsyncButtonContent(
                                    phase = updateCheckPhase,
                                    idleLabel = stringResource(R.string.account_update_check_cta),
                                    busyLabel = "Checking…",
                                    successLabel = "Checked",
                                    idleIcon = Icons.Outlined.Refresh,
                                    iconSize = 18.dp
                                )
                            }
                        } else {
                            FilledTonalButton(
                                onClick = { if (!appUpdateState.isChecking) onCheckForUpdates() },
                                enabled = !appUpdateState.isChecking,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("account_check_update_button")
                            ) {
                                AsyncButtonContent(
                                    phase = updateCheckPhase,
                                    idleLabel = stringResource(R.string.account_update_check_cta),
                                    busyLabel = "Checking…",
                                    successLabel = "Checked",
                                    idleIcon = Icons.Outlined.Refresh,
                                    iconSize = 18.dp
                                )
                            }
                        }
                    }
                }
            }
        }

        // Google Calendar & Google Tasks Sync Card (for Gemini App Connectors)
        item(key = "workspace_connector_sync_card", contentType = "settings_card") {
            val wsStatus = uiState.workspaceSyncStatus
            val isWsSyncing = wsStatus is WorkspaceSyncStatus.Syncing
            val isWsConnected = uiState.account.workspaceSyncEnabled ||
                wsStatus is WorkspaceSyncStatus.Synced ||
                wsStatus is WorkspaceSyncStatus.NeedsReconnect
            val wsBorderColor = if (isWsConnected) {
                MaterialTheme.colorScheme.tertiary.copy(alpha = 0.55f)
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.7f)
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(6)
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(26.dp),
                        style = GlassSurfaceStyle.CARD,
                        cornerRadiusDp = 26.dp,
                        accentColor = if (isWsConnected) MaterialTheme.colorScheme.tertiary else null,
                        elevation = 2.dp
                    )
                    .testTag("workspace_connector_sync_card")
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
                            color = if (isWsConnected) {
                                MaterialTheme.colorScheme.tertiaryContainer
                            } else {
                                MaterialTheme.colorScheme.primaryContainer
                            },
                            modifier = Modifier.size(44.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Outlined.EventAvailable,
                                    contentDescription = null,
                                    tint = if (isWsConnected) {
                                        MaterialTheme.colorScheme.onTertiaryContainer
                                    } else {
                                        MaterialTheme.colorScheme.onPrimaryContainer
                                    }
                                )
                            }
                        }

                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.workspace_sync_title),
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = stringResource(R.string.workspace_sync_subtitle),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    // Live status line
                    when (wsStatus) {
                        is WorkspaceSyncStatus.Syncing -> {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(14.dp),
                                    strokeWidth = 2.dp
                                )
                                Text(
                                    text = stringResource(R.string.workspace_sync_syncing),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.secondary
                                )
                            }
                        }

                        is WorkspaceSyncStatus.Synced -> {
                            val rel = DueDateFormatter.formatRelativeSyncTime(wsStatus.lastSyncedMillis)
                            Text(
                                text = stringResource(
                                    R.string.workspace_sync_status_synced,
                                    wsStatus.eventsCount,
                                    wsStatus.tasksCount,
                                    rel
                                ),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.tertiary
                            )
                        }

                        is WorkspaceSyncStatus.NeedsReconnect -> {
                            Text(
                                text = stringResource(R.string.workspace_sync_status_needs_reconnect),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.error
                            )
                        }

                        is WorkspaceSyncStatus.Error -> {
                            Text(
                                text = wsStatus.message,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.error
                            )
                        }

                        WorkspaceSyncStatus.Disabled -> {
                            Text(
                                text = stringResource(R.string.workspace_sync_status_off),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    val wsSyncPhase = rememberAsyncButtonPhase(
                        isBusy = isWsSyncing,
                        hasError = wsStatus is WorkspaceSyncStatus.Error || wsStatus is WorkspaceSyncStatus.NeedsReconnect
                    )
                    // Gemini app connector guidance tip when connected
                    if (isWsConnected) {
                        HorizontalDivider(
                            color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f)
                        )
                        Text(
                            text = stringResource(R.string.workspace_sync_gemini_tip),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            FilledTonalButton(
                                onClick = { if (!isWsSyncing) onConnectOrSyncWorkspace() },
                                enabled = !isWsSyncing,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("workspace_sync_now_button")
                            ) {
                                AsyncButtonContent(
                                    phase = wsSyncPhase,
                                    idleLabel = if (wsStatus is WorkspaceSyncStatus.NeedsReconnect) {
                                        stringResource(R.string.workspace_sync_reconnect_cta)
                                    } else {
                                        stringResource(R.string.workspace_sync_now_cta)
                                    },
                                    busyLabel = "Syncing…",
                                    successLabel = "Synced",
                                    idleIcon = Icons.Outlined.Refresh,
                                    iconSize = 18.dp
                                )
                            }

                            OutlinedButton(
                                onClick = onDisconnectWorkspace,
                                enabled = !isWsSyncing,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("workspace_disconnect_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.LinkOff,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(stringResource(R.string.workspace_sync_disconnect))
                            }
                        }
                    } else {
                        Button(
                            onClick = { if (!isWsSyncing) onConnectOrSyncWorkspace() },
                            enabled = !isWsSyncing,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("workspace_connect_button")
                        ) {
                            AsyncButtonContent(
                                phase = wsSyncPhase,
                                idleLabel = stringResource(R.string.workspace_sync_connect_cta),
                                busyLabel = "Connecting…",
                                successLabel = "Connected",
                                idleIcon = Icons.Outlined.EventAvailable,
                                iconSize = 18.dp
                            )
                        }
                    }
                }
            }
        }

        // School Canvas Connection Card
        item(key = "canvas_account_card", contentType = "settings_card") {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(26.dp),
                        style = GlassSurfaceStyle.CARD,
                        cornerRadiusDp = 26.dp,
                        elevation = 2.dp
                    )
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = if (uiState.account.isConnected) {
                                MaterialTheme.colorScheme.tertiaryContainer
                            } else {
                                MaterialTheme.colorScheme.surfaceVariant
                            },
                            modifier = Modifier.size(44.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = if (uiState.account.isConnected) {
                                        Icons.Outlined.CloudDone
                                    } else {
                                        Icons.Outlined.CloudOff
                                    },
                                    contentDescription = null,
                                    tint = if (uiState.account.isConnected) {
                                        MaterialTheme.colorScheme.onTertiaryContainer
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    }
                                )
                            }
                        }

                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = when (uiState.account.mode) {
                                    ConnectionMode.CANVAS_API -> stringResource(R.string.courses_account_connected_api)
                                    ConnectionMode.NONE -> stringResource(R.string.courses_account_not_connected)
                                },
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            if (uiState.account.isConnected) {
                                val subtitle = buildString {
                                    if (uiState.account.studentName.isNotBlank()) {
                                        append(uiState.account.studentName).append(", ")
                                    }
                                    append(uiState.account.schoolHost)
                                }
                                Text(
                                    text = subtitle,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = stringResource(
                                        R.string.today_last_synced,
                                        DueDateFormatter.formatRelativeSyncTime(uiState.account.lastSyncEpochMillis)
                                    ),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.tertiary
                                )
                            } else {
                                Text(
                                    text = stringResource(R.string.today_link_canvas_banner_body),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }

                        Text(
                            text = stringResource(
                                if (uiState.account.isConnected) {
                                    R.string.account_canvas_auto_sync_on
                                } else {
                                    R.string.account_canvas_not_connected_badge
                                }
                            ),
                            style = MaterialTheme.typography.labelMedium,
                            color = if (uiState.account.isConnected) {
                                MaterialTheme.colorScheme.tertiary
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            },
                            maxLines = 1,
                            softWrap = false
                        )
                    }

                    if (uiState.account.isConnected) {
                        val canvasSyncPhase = rememberAsyncButtonPhase(
                            isBusy = uiState.isSyncing,
                            hasError = !uiState.syncError.isNullOrBlank() || !uiState.connectError.isNullOrBlank()
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            FilledTonalButton(
                                onClick = { if (!uiState.isSyncing) onSyncNow() },
                                enabled = !uiState.isSyncing,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("account_sync_now_button")
                            ) {
                                AsyncButtonContent(
                                    phase = canvasSyncPhase,
                                    idleLabel = stringResource(R.string.today_sync_now),
                                    busyLabel = stringResource(R.string.today_syncing),
                                    successLabel = "Synced",
                                    idleIcon = Icons.Outlined.Refresh,
                                    iconSize = 18.dp
                                )
                            }

                            OutlinedButton(
                                onClick = onUpdateLink,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("account_update_link_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Link,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = stringResource(R.string.courses_switch_account),
                                    maxLines = 1,
                                    softWrap = false,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }

                        TextButton(
                            onClick = { showDisconnectDialog = true },
                            colors = ButtonDefaults.textButtonColors(
                                contentColor = MaterialTheme.colorScheme.error
                            ),
                            modifier = Modifier.testTag("account_disconnect_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.LinkOff,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(stringResource(R.string.courses_disconnect))
                        }
                    } else {
                        Button(
                            onClick = onUpdateLink,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("account_link_now_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Link,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(stringResource(R.string.courses_link_now))
                        }
                    }
                }
            }
        }

        // Assignment Due Reminders Card
        item(key = "assignment_reminders_section", contentType = "section_header") {
            Text(
                text = stringResource(R.string.courses_section_reminders),
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onBackground,
                modifier = Modifier
                    .padding(top = 4.dp)
                    .semantics { heading() }
            )
        }

        item(key = "assignment_reminders_card", contentType = "settings_card") {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(24.dp),
                        style = GlassSurfaceStyle.CARD,
                        cornerRadiusDp = 24.dp,
                        accentColor = MaterialTheme.colorScheme.secondary,
                        elevation = 2.dp
                    )
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            modifier = Modifier.weight(1f),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.NotificationsActive,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.secondary,
                                modifier = Modifier.size(20.dp)
                            )
                            Column {
                                Text(
                                    text = stringResource(R.string.courses_pref_assignment_reminders),
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = stringResource(R.string.courses_pref_assignment_reminders_sub),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                        LiquidGlassToggle(
                            checked = uiState.account.assignmentRemindersEnabled,
                            onCheckedChange = { enabled ->
                                if (enabled &&
                                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                                    !ClassReminderScheduler.hasNotificationPermission(context)
                                ) {
                                    notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                } else {
                                    notifPermissionDenied = false
                                    onUpdateAssignmentReminders(enabled, uiState.account.assignmentReminderLeadHours)
                                }
                            },
                            accentColor = MaterialTheme.colorScheme.secondary,
                            modifier = Modifier.testTag("pref_assignment_reminders_switch")
                        )
                    }

                    AnimatedVisibility(
                        visible = notifPermissionDenied,
                        enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                        exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                    ) {
                        Surface(
                            shape = MaterialTheme.shapes.small,
                            color = MaterialTheme.colorScheme.errorContainer,
                            modifier = Modifier
                                .fillMaxWidth()
                                .semantics { liveRegion = LiveRegionMode.Polite }
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.ErrorOutline,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onErrorContainer,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = stringResource(R.string.classes_reminders_permission_denied),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onErrorContainer
                                )
                            }
                        }
                    }

                    AnimatedVisibility(
                        visible = uiState.account.assignmentRemindersEnabled,
                        enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                        exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = stringResource(R.string.courses_pref_assignment_lead_label),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .dueTodayRubberBandOverscroll(Orientation.Horizontal)
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                listOf(1, 2, 6, 24).forEach { hours ->
                                    FilterChip(
                                        selected = uiState.account.assignmentReminderLeadHours == hours,
                                        onClick = { onUpdateAssignmentReminders(true, hours) },
                                        label = {
                                            Text(stringResource(R.string.courses_pref_assignment_lead_chip, hours))
                                        },
                                        modifier = Modifier.testTag("pref_assignment_lead_${hours}h")
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Display Preferences Card
        item(key = "preferences_section") {
            Text(
                text = stringResource(R.string.courses_section_preferences),
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onBackground,
                modifier = Modifier
                    .padding(top = 4.dp)
                    .semantics { heading() }
            )
        }

        item(key = "preferences_card") {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(24.dp),
                        style = GlassSurfaceStyle.CARD,
                        cornerRadiusDp = 24.dp,
                        elevation = 2.dp
                    )
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = stringResource(R.string.courses_pref_show_completed),
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = stringResource(R.string.courses_pref_show_completed_sub),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    LiquidGlassToggle(
                        checked = uiState.account.showCompletedInToday,
                        onCheckedChange = onToggleShowCompleted,
                        modifier = Modifier.testTag("pref_show_completed_switch")
                    )
                }
            }
        }

        // Enrolled Courses Section
        item(key = "enrolled_courses_header") {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = stringResource(R.string.account_synced_courses_count, uiState.courses.size),
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    modifier = Modifier.semantics { heading() }
                )
                if (uiState.courseVisibilityOptions.isNotEmpty()) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        TextButton(
                            onClick = onOpenCourseVisibility,
                            modifier = Modifier.testTag("courses_manage_visibility_button")
                        ) {
                            Text(stringResource(R.string.courses_manage_visibility_cta))
                        }
                        TextButton(
                            onClick = onOpenGradeVisibility,
                            modifier = Modifier.testTag("courses_manage_grades_button")
                        ) {
                            Text(stringResource(R.string.course_visibility_tab_grades))
                        }
                    }
                }
            }
        }

        if (uiState.courses.isEmpty()) {
            item(key = "courses_empty", contentType = "empty_card") {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                    modifier = Modifier
                        .fillMaxWidth()
                ) {
                    Text(
                        text = stringResource(R.string.courses_empty_hint),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(16.dp)
                    )
                }
            }
        } else {
            item(key = "enrolled_courses_list_card", contentType = "course_list_card") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(24.dp),
                            style = GlassSurfaceStyle.CARD,
                            cornerRadiusDp = 24.dp,
                            elevation = 2.dp
                        )
                ) {
                    Column(modifier = Modifier.fillMaxWidth()) {
                        uiState.courses.forEachIndexed { index, course ->
                            val (pendingCount, overdueCount, gradeDisplay) = courseStats[course.id]
                                ?: Triple(0, 0, null)
                            val accent = courseAccentColor(course.colorIndex)
                            val courseInteraction = remember { MutableInteractionSource() }

                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .minimumInteractiveComponentSize()
                                    .pressScale(courseInteraction, pressedScale = 0.99f)
                                    .clickable(
                                        interactionSource = courseInteraction,
                                        indication = ripple(),
                                        onClick = { onCourseClick(course.id) }
                                    )
                                    .padding(horizontal = 16.dp, vertical = 14.dp)
                                    .testTag("course_card_${course.id}"),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(10.dp)
                                        .clip(CircleShape)
                                        .background(accent)
                                )

                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(3.dp)
                                ) {
                                    Text(
                                        text = course.name,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        if (course.courseCode.isNotBlank() && course.courseCode != course.name) {
                                            Text(
                                                text = course.courseCode,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                        if (overdueCount > 0) {
                                            Text(
                                                text = stringResource(R.string.courses_overdue_count, overdueCount),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.error
                                            )
                                        } else if (pendingCount > 0) {
                                            Text(
                                                text = stringResource(R.string.courses_due_count, pendingCount),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.secondary
                                            )
                                        } else {
                                            Text(
                                                text = stringResource(R.string.courses_all_caught_up),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.tertiary
                                            )
                                        }
                                        if (uiState.hiddenDueCourseIds.contains(course.id)) {
                                            Text(
                                                text = stringResource(R.string.course_visibility_hidden_badge),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                    }
                                }

                                if (uiState.excludedGradeCourseIds.contains(course.id)) {
                                    Text(
                                        text = stringResource(R.string.course_grades_off_badge),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier
                                            .minimumInteractiveComponentSize()
                                            .clickable(onClick = onOpenGradeVisibility)
                                            .padding(horizontal = 6.dp, vertical = 4.dp)
                                            .testTag("course_grade_off_badge_${course.id}")
                                    )
                                } else if (gradeDisplay != null) {
                                    GradeBadge(
                                        grade = gradeDisplay,
                                        modifier = Modifier.testTag("course_grade_badge_${course.id}")
                                    )
                                } else {
                                    Text(
                                        text = stringResource(R.string.courses_no_grade),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f)
                                    )
                                }
                            }

                            if (index < uiState.courses.lastIndex) {
                                HorizontalDivider(
                                    color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f),
                                    modifier = Modifier.padding(horizontal = 16.dp)
                                )
                            }
                        }
                    }
                }
            }
        }

        // Legal & Accessibility Links Card
        item(key = "legal_accessibility_section", contentType = "section_header") {
            Text(
                text = stringResource(R.string.account_legal_accessibility_section),
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onBackground,
                modifier = Modifier
                    .padding(top = 4.dp)
                    .semantics { heading() }
            )
        }

        item(key = "legal_accessibility_card", contentType = "settings_card") {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(24.dp),
                        style = GlassSurfaceStyle.CARD,
                        cornerRadiusDp = 24.dp,
                        elevation = 2.dp
                    )
                    .testTag("account_legal_accessibility_card")
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = stringResource(R.string.account_accessibility_summary),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedButton(
                        onClick = { openExternalDoc("https://duetodays.com/accessibility.html") },
                        modifier = Modifier
                            .fillMaxWidth()
                            .minimumInteractiveComponentSize()
                            .testTag("account_accessibility_statement_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.AccessibilityNew,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = stringResource(R.string.account_accessibility_statement),
                            modifier = Modifier.weight(1f)
                        )
                        Icon(
                            imageVector = Icons.Outlined.OpenInBrowser,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(
                            onClick = { openExternalDoc("https://duetodays.com/privacy.html") },
                            modifier = Modifier
                                .weight(1f)
                                .minimumInteractiveComponentSize()
                                .testTag("account_privacy_policy_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.PrivacyTip,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = stringResource(R.string.account_privacy_policy),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        OutlinedButton(
                            onClick = { showTermsDialog = true },
                            modifier = Modifier
                                .weight(1f)
                                .minimumInteractiveComponentSize()
                                .registerCardOrigin("terms_of_use_trigger")
                                .testTag("account_terms_of_use_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Description,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = stringResource(R.string.account_terms_of_use),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    OutlinedButton(
                        onClick = {
                            runCatching {
                                val intent = Intent(
                                    Intent.ACTION_SENDTO,
                                    Uri.parse("mailto:duetodaysupport@gmail.com?subject=" + Uri.encode("DueToday Support"))
                                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                context.startActivity(intent)
                            }
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .minimumInteractiveComponentSize()
                            .testTag("account_contact_support_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Email,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = stringResource(R.string.account_contact_support),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }

        item(key = "courses_bottom_spacer") {
            Spacer(modifier = Modifier.height(16.dp))
        }
    }

    if (showTermsDialog) {
        TermsOfUseDialog(
            onDismiss = { showTermsDialog = false },
            onOpenInBrowser = {
                showTermsDialog = false
                openExternalDoc("https://duetodays.com/terms.html")
            }
        )
    }

    if (showDisconnectDialog) {
        AlertDialog(
            onDismissRequest = { showDisconnectDialog = false },
            title = { Text(stringResource(R.string.courses_disconnect_title)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(stringResource(R.string.courses_disconnect_message))
                    Text(
                        text = "Press and hold the button below (or hold Space/Enter) to confirm. Release early or tap Cancel to keep your link.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            },
            confirmButton = {
                HoldToConfirmDestructiveButton(
                    label = "Hold to Disconnect",
                    holdingLabel = "Keep holding…",
                    holdDurationMs = 1100L,
                    minHeight = 44.dp,
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                    onConfirm = {
                        showDisconnectDialog = false
                        onDisconnect()
                    },
                    modifier = Modifier.testTag("confirm_disconnect_button")
                )
            },
            dismissButton = {
                TextButton(onClick = { showDisconnectDialog = false }) {
                    Text(stringResource(R.string.courses_cancel))
                }
            }
        )
    }

    if (showSignOutDialog) {
        AlertDialog(
            onDismissRequest = { showSignOutDialog = false },
            title = { Text(stringResource(R.string.account_sign_out_title)) },
            text = { Text(stringResource(R.string.account_sign_out_message)) },
            confirmButton = {
                TextButton(
                    onClick = {
                        showSignOutDialog = false
                        onSignOut()
                    },
                    colors = ButtonDefaults.textButtonColors(
                        contentColor = MaterialTheme.colorScheme.error
                    ),
                    modifier = Modifier.testTag("confirm_sign_out_button")
                ) {
                    Text(stringResource(R.string.account_sign_out_confirm))
                }
            },
            dismissButton = {
                TextButton(onClick = { showSignOutDialog = false }) {
                    Text(stringResource(R.string.courses_cancel))
                }
            }
        )
    }

    if (showLinkPasswordDialog) {
        var newPass by remember { mutableStateOf("") }
        var confirmPass by remember { mutableStateOf("") }
        var showPass by remember { mutableStateOf(false) }
        var isLinking by remember { mutableStateOf(false) }
        var dialogError by remember { mutableStateOf<String?>(null) }
        var dialogErrorShakeTick by remember { mutableIntStateOf(0) }
        val linkPhase = rememberAsyncButtonPhase(
            isBusy = isLinking,
            hasError = !dialogError.isNullOrBlank()
        )

        AlertDialog(
            onDismissRequest = { if (!isLinking) showLinkPasswordDialog = false },
            title = { Text(stringResource(R.string.account_link_password_title)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = stringResource(R.string.account_link_password_body, uiState.signedInEmail),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    if (!dialogError.isNullOrBlank()) {
                        Surface(
                            shape = MaterialTheme.shapes.small,
                            color = MaterialTheme.colorScheme.errorContainer,
                            modifier = Modifier
                                .fillMaxWidth()
                                .errorShake(dialogErrorShakeTick)
                        ) {
                            Text(
                                text = dialogError.orEmpty(),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }
                    OutlinedTextField(
                        value = newPass,
                        onValueChange = { newPass = it },
                        label = { Text(stringResource(R.string.auth_password_label)) },
                        placeholder = { Text(stringResource(R.string.auth_password_placeholder)) },
                        singleLine = true,
                        enabled = !isLinking,
                        visualTransformation = if (showPass) VisualTransformation.None else PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        trailingIcon = {
                            IconButton(onClick = { showPass = !showPass }) {
                                CrossfadeIcon(
                                    imageVector = if (showPass) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                    contentDescription = stringResource(R.string.auth_toggle_password_cd)
                                )
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = confirmPass,
                        onValueChange = { confirmPass = it },
                        label = { Text(stringResource(R.string.account_link_password_confirm_label)) },
                        singleLine = true,
                        enabled = !isLinking,
                        visualTransformation = if (showPass) VisualTransformation.None else PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                TextButton(
                    enabled = !isLinking,
                    modifier = Modifier.errorShake(dialogErrorShakeTick),
                    onClick = {
                        if (isLinking) return@TextButton
                        dialogError = null
                        if (newPass.length < 6) {
                            dialogError = "Password must be at least 6 characters."
                            dialogErrorShakeTick += 1
                            return@TextButton
                        }
                        if (newPass != confirmPass) {
                            dialogError = "Passwords do not match."
                            dialogErrorShakeTick += 1
                            return@TextButton
                        }
                        isLinking = true
                        linkPasswordToCurrentAccount(
                            context = context,
                            password = newPass,
                            scope = scope,
                            onSuccess = {
                                isLinking = false
                                hasPasswordLogin = true
                                showLinkPasswordDialog = false
                                passwordLinkNotice = context.getString(R.string.account_link_password_success)
                            },
                            onError = { msg ->
                                isLinking = false
                                dialogError = msg
                                dialogErrorShakeTick += 1
                            }
                        )
                    }
                ) {
                    AsyncButtonContent(
                        phase = linkPhase,
                        idleLabel = stringResource(R.string.account_link_password_save),
                        busyLabel = stringResource(R.string.account_link_password_saving),
                        successLabel = "Saved",
                        iconSize = 16.dp
                    )
                }
            },
            dismissButton = {
                TextButton(
                    enabled = !isLinking,
                    onClick = { showLinkPasswordDialog = false }
                ) {
                    Text(stringResource(R.string.courses_cancel))
                }
            }
        )
    }
}
