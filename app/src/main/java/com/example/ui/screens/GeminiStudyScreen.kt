@file:OptIn(ExperimentalLayoutApi::class)

package com.example.ui.screens

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.StartOffset
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.draganddrop.dragAndDropTarget
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.outlined.AddPhotoAlternate
import androidx.compose.material.icons.outlined.AttachFile
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Bolt
import androidx.compose.material.icons.outlined.BookmarkAdd
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.EventAvailable
import androidx.compose.material.icons.outlined.FileUpload
import androidx.compose.material.icons.outlined.Functions
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.Menu
import androidx.compose.material.icons.outlined.Psychology
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.RestartAlt
import androidx.compose.material.icons.outlined.ScreenShare
import androidx.compose.material.icons.outlined.StopScreenShare
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draganddrop.DragAndDropEvent
import androidx.compose.ui.draganddrop.DragAndDropTarget
import androidx.compose.ui.draganddrop.mimeTypes
import androidx.compose.ui.draganddrop.toAndroidDragEvent
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ai.ChatRole
import com.example.ai.GeminiAttachment
import com.example.ai.GeminiChatCodec
import com.example.ai.GeminiChatMessage
import com.example.ai.MAX_GEMINI_ATTACHMENTS
import com.example.ai.MathTextFormatter
import com.example.ai.ScreenAssistUiState
import com.example.ai.StudyContextBuilder
import com.example.ai.StudySyncDigest
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassBackdrop
import com.example.ui.theme.liquidGlassSurface
import com.example.ai.recommendCircleToSearchModel
import com.example.data.cloud.AiModelChoice
import com.example.data.cloud.AiPaymentOption
import com.example.data.cloud.AiSourceMode
import com.example.ui.GeminiStudyUiState
import com.example.ui.MainUiState
import com.example.ui.WorkspaceSyncStatus
import com.example.ui.components.AiAutoRoutingGuideDialog
import com.example.ui.components.AiModelSelectorRow
import com.example.ui.components.AiPaywallContent
import com.example.ui.components.AiPlanStatusRow
import com.example.ui.components.FreeGeminiLiteStatusRow
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.JetBrainsMono
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.pressScale
import com.example.ui.theme.staggeredEntrance
import com.example.ui.theme.tickerContentTransform

@OptIn(ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
fun GeminiStudyScreen(
    mainUiState: MainUiState,
    geminiState: GeminiStudyUiState,
    screenAssistState: ScreenAssistUiState = ScreenAssistUiState(),
    onDismiss: () -> Unit,
    onSendPrompt: (String) -> Unit,
    onPickImages: () -> Unit,
    onPickFiles: () -> Unit,
    onDropUris: (List<Uri>, () -> Unit) -> Unit,
    onRemovePendingAttachment: (Int) -> Unit,
    onRetryLast: () -> Unit,
    onClearChat: () -> Unit,
    onSelectSavedChat: (String) -> Unit = {},
    onRenameSavedChat: (String, String) -> Unit = { _, _ -> },
    onDeleteSavedChat: (String) -> Unit = {},
    onSaveReplyAsNote: (GeminiChatMessage) -> Unit,
    onRefreshSync: () -> Unit,
    onSyncWorkspace: () -> Unit,
    onOpenConnect: () -> Unit,
    onToggleLiveScreen: () -> Unit = {},
    onScanLiveScreenNow: () -> Unit = {},
    onCancelLiveScreenSolve: () -> Unit = {},
    onCircleLiveScreenArea: () -> Unit = {},
    onVerifyReceiptAndUnlock: (AiPaymentOption, String, String, Uri) -> Unit = { _, _, _, _ -> },
    onClearReceiptScanError: () -> Unit = {},
    onSubmitAiPaymentRequest: (AiPaymentOption, String, String, Uri?, Boolean) -> Unit = { _, _, _, _, _ -> },
    onClaimCircleTrial: () -> Unit = {},
    onConsumeOpenToTopUp: () -> Unit = {},
    onOpenAdminAiDialog: () -> Unit = {},
    onSelectModel: (AiModelChoice) -> Unit = {},
    onSelectSourceMode: (AiSourceMode) -> Unit = {},
    modifier: Modifier = Modifier
) {
    val hasPaidAccess = geminiState.aiAccessStatus.hasPaidOrAdminAccess
    val canChat = geminiState.aiAccessStatus.canChat
    var showTopUpPaywall by rememberSaveable { mutableStateOf(false) }
    var selectedPaywallInitialOption by remember { mutableStateOf<AiPaymentOption?>(null) }
    LaunchedEffect(geminiState.openToTopUp, geminiState.paywallPreselectOption) {
        if (geminiState.openToTopUp) {
            selectedPaywallInitialOption = geminiState.paywallPreselectOption
            showTopUpPaywall = true
            onConsumeOpenToTopUp()
        }
    }
    LaunchedEffect(canChat) {
        if (!canChat) {
            showTopUpPaywall = false
        }
    }
    val showingPaywall = !canChat || showTopUpPaywall
    val digest = remember(
        mainUiState.courses,
        mainUiState.allItems,
        mainUiState.todayClasses,
        mainUiState.activeNotesCount
    ) {
        StudyContextBuilder.buildDigest(mainUiState)
    }
    val suggestedPrompts = remember(
        mainUiState.overdueItems,
        mainUiState.dueTodayPendingItems,
        mainUiState.allItems,
        mainUiState.courses,
        mainUiState.todayClasses,
        mainUiState.activeNotesCount
    ) {
        StudyContextBuilder.buildSuggestedPrompts(mainUiState)
    }

    var inputText by rememberSaveable { mutableStateOf("") }
    var isDropTargetActive by remember { mutableStateOf(false) }
    var showChatsHistorySheet by remember { mutableStateOf(false) }
    var showAutoGuideDialog by rememberSaveable { mutableStateOf(false) }
    val composerFocusRequester = remember { FocusRequester() }
    val listState = rememberLazyListState()
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current
    val latestOnDropUris by rememberUpdatedState(onDropUris)
    val latestIsStreaming by rememberUpdatedState(geminiState.isStreaming)
    var copiedMessageId by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(showingPaywall, geminiState.messages.isEmpty()) {
        if (!showingPaywall && geminiState.messages.isEmpty()) {
            runCatching { composerFocusRequester.requestFocus() }
        }
    }

    val dragAndDropTarget = remember(context) {
        object : DragAndDropTarget {
            override fun onEntered(event: DragAndDropEvent) {
                isDropTargetActive = true
            }

            override fun onExited(event: DragAndDropEvent) {
                isDropTargetActive = false
            }

            override fun onEnded(event: DragAndDropEvent) {
                isDropTargetActive = false
            }

            override fun onDrop(event: DragAndDropEvent): Boolean {
                isDropTargetActive = false
                if (latestIsStreaming) return false
                val androidEvent = event.toAndroidDragEvent()
                val clipData = androidEvent.clipData ?: return false
                val droppedUris = mutableListOf<Uri>()
                val droppedTexts = mutableListOf<String>()
                for (i in 0 until clipData.itemCount) {
                    val item = clipData.getItemAt(i)
                    val uri = item.uri
                    if (uri != null) {
                        droppedUris += uri
                    } else {
                        val text = item.text?.toString()?.trim()
                        if (!text.isNullOrEmpty()) {
                            droppedTexts += text
                        }
                    }
                }
                if (droppedUris.isNotEmpty()) {
                    val activity = context.findHostActivity()
                    val permissions = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                        activity?.requestDragAndDropPermissions(androidEvent)
                    } else {
                        null
                    }
                    latestOnDropUris(droppedUris) {
                        runCatching { permissions?.release() }
                    }
                    return true
                }
                if (droppedTexts.isNotEmpty()) {
                    val joined = droppedTexts.joinToString("\n")
                    inputText = if (inputText.isBlank()) joined else "$inputText\n$joined"
                    return true
                }
                return false
            }
        }
    }

    LaunchedEffect(geminiState.messages.size) {
        if (geminiState.messages.isNotEmpty()) {
            listState.animateScrollToItem(geminiState.messages.lastIndex)
        }
    }

    LaunchedEffect(geminiState.isStreaming, geminiState.messages.lastOrNull()?.text?.length) {
        if (geminiState.isStreaming && geminiState.messages.isNotEmpty()) {
            listState.scrollToItem(geminiState.messages.lastIndex)
        }
    }

    val submitCurrentInput = {
        val trimmed = inputText.trim()
        if ((trimmed.isNotEmpty() || geminiState.pendingAttachments.isNotEmpty()) && !geminiState.isStreaming) {
            onSendPrompt(trimmed)
            inputText = ""
        }
    }

    LiquidGlassBackdrop(modifier = modifier.fillMaxSize()) {
    Scaffold(
        modifier = Modifier
            .fillMaxSize()
            .dragAndDropTarget(
                shouldStartDragAndDrop = { event ->
                    val mimes = event.mimeTypes()
                    if (!hasPaidAccess) {
                        mimes.isEmpty() || mimes.any { mime ->
                            mime.startsWith("image/") || mime.startsWith("text/")
                        }
                    } else {
                        mimes.isEmpty() || mimes.any { mime ->
                            mime.startsWith("image/") ||
                                mime == "application/pdf" ||
                                mime == "multipart/related" ||
                                mime == "message/rfc822" ||
                                mime == "application/x-mimearchive" ||
                                mime.startsWith("text/") ||
                                mime.startsWith("audio/") ||
                                mime == "application/json" ||
                                mime == "application/xml" ||
                                mime == "*/*" ||
                                mime == "application/octet-stream"
                        }
                    }
                },
                target = dragAndDropTarget
            ),
        containerColor = Color.Transparent,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        topBar = {
            Surface(
                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.72f),
                tonalElevation = 0.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .windowInsetsPadding(
                            WindowInsets.statusBars
                                .union(WindowInsets.displayCutout)
                                .only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal)
                        )
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 10.dp, vertical = 8.dp)
                            .staggeredEntrance(index = 0, offsetYPx = 12f),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        IconButton(
                            onClick = { showChatsHistorySheet = true },
                            modifier = Modifier.testTag("gemini_chats_history_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Menu,
                                contentDescription = stringResource(R.string.gemini_chats_history_cd),
                                tint = MaterialTheme.colorScheme.onSurface
                            )
                        }
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .padding(horizontal = 4.dp)
                        ) {
                            Text(
                                text = geminiState.activeChatTitle.ifBlank {
                                    stringResource(R.string.gemini_screen_title)
                                },
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = if (digest.hasAnyWork) {
                                    stringResource(
                                        R.string.gemini_synced_status,
                                        digest.upcomingCount,
                                        digest.courseCount,
                                        digest.activeNotesCount
                                    )
                                } else {
                                    stringResource(R.string.gemini_synced_empty)
                                },
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        if (hasPaidAccess || geminiState.aiAccessStatus.canUseCircleToSearch || screenAssistState.isRunning) {
                            val liveScreenInteraction = remember { MutableInteractionSource() }
                            val liveFg by animateColorAsState(
                                targetValue = if (screenAssistState.isRunning) {
                                    MaterialTheme.colorScheme.onErrorContainer
                                } else {
                                    MaterialTheme.colorScheme.onSurface
                                },
                                animationSpec = DueTodayMotion.fastFadeTween(200),
                                label = "live_screen_fg"
                            )
                            Box(
                                modifier = Modifier
                                    .padding(end = 2.dp)
                                    .pressScale(liveScreenInteraction, 0.94f)
                                    .liquidGlassSurface(
                                        shape = CircleShape,
                                        style = if (screenAssistState.isRunning) {
                                            GlassSurfaceStyle.ACCENT_CARD
                                        } else {
                                            GlassSurfaceStyle.PILL
                                        },
                                        cornerRadiusDp = 20.dp,
                                        accentColor = if (screenAssistState.isRunning) {
                                            MaterialTheme.colorScheme.error
                                        } else {
                                            MaterialTheme.colorScheme.primary
                                        },
                                        elevation = 4.dp
                                    )
                                    .then(
                                        if (screenAssistState.isRunning) {
                                            Modifier.background(
                                                MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.52f),
                                                CircleShape
                                            )
                                        } else {
                                            Modifier
                                        }
                                    )
                                    .clickable(
                                        interactionSource = liveScreenInteraction,
                                        indication = androidx.compose.material3.ripple(color = liveFg),
                                        onClick = onToggleLiveScreen
                                    )
                                    .testTag("gemini_live_screen_button")
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(
                                        imageVector = if (screenAssistState.isRunning) {
                                            Icons.Outlined.StopScreenShare
                                        } else {
                                            Icons.Outlined.ScreenShare
                                        },
                                        contentDescription = stringResource(R.string.gemini_live_screen_cd),
                                        tint = if (screenAssistState.isRunning) liveFg else MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Text(
                                        text = when {
                                            screenAssistState.isRunning ->
                                                stringResource(R.string.gemini_live_screen_stop)
                                            geminiState.aiAccessStatus.isUsingCircleTrial ->
                                                "${stringResource(R.string.gemini_live_screen)} (${geminiState.aiAccessStatus.circleTrialRemaining}/5 Free)"
                                            else ->
                                                stringResource(R.string.gemini_live_screen)
                                        },
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.SemiBold,
                                        color = liveFg,
                                        maxLines = 1
                                    )
                                }
                            }
                        }
                        AnimatedVisibility(
                            visible = geminiState.messages.isNotEmpty(),
                            enter = fadeIn(animationSpec = DueTodayMotion.fastFadeTween(180)) +
                                scaleIn(initialScale = 0.85f, animationSpec = DueTodayMotion.expressiveSpring()),
                            exit = fadeOut(animationSpec = DueTodayMotion.fastFadeTween(140)) +
                                scaleOut(targetScale = 0.85f)
                        ) {
                            IconButton(
                                onClick = onClearChat,
                                enabled = !geminiState.isStreaming,
                                modifier = Modifier.testTag("gemini_new_chat_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.RestartAlt,
                                    contentDescription = stringResource(R.string.gemini_new_chat),
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                        IconButton(
                            onClick = onDismiss,
                            modifier = Modifier.testTag("gemini_close_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Close,
                                contentDescription = stringResource(R.string.gemini_close),
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    if (showingPaywall) {
                        AiPlanStatusRow(
                            accessStatus = geminiState.aiAccessStatus,
                            pendingAdminCount = geminiState.pendingAdminRequestsCount,
                            onOpenAdminDialog = onOpenAdminAiDialog,
                            onOpenTopUp = {
                                selectedPaywallInitialOption = null
                                showTopUpPaywall = true
                            }
                        )
                    } else if (!hasPaidAccess) {
                        FreeGeminiLiteStatusRow(
                            accessStatus = geminiState.aiAccessStatus,
                            onOpenUpgrade = {
                                selectedPaywallInitialOption = null
                                showTopUpPaywall = true
                            }
                        )
                    } else {
                        if (!geminiState.aiAccessStatus.isAdmin && geminiState.aiAccessStatus.allowed) {
                            AiPlanStatusRow(
                                accessStatus = geminiState.aiAccessStatus,
                                pendingAdminCount = geminiState.pendingAdminRequestsCount,
                                onOpenAdminDialog = onOpenAdminAiDialog,
                                onOpenTopUp = {
                                    selectedPaywallInitialOption = null
                                    showTopUpPaywall = true
                                }
                            )
                        }
                        AiModelSelectorRow(
                            selectedModel = geminiState.selectedAiModel,
                            accessStatus = geminiState.aiAccessStatus,
                            enabled = !geminiState.isStreaming,
                            onSelectModel = onSelectModel,
                            pendingAdminCount = geminiState.pendingAdminRequestsCount,
                            onOpenAdminDialog = onOpenAdminAiDialog,
                            onOpenTopUp = {
                                selectedPaywallInitialOption = null
                                showTopUpPaywall = true
                            },
                            onOpenAutoGuide = { showAutoGuideDialog = true }
                        )
                    }

                    AnimatedVisibility(
                        visible = screenAssistState.isRunning || !screenAssistState.errorMessage.isNullOrBlank(),
                        enter = expandVertically() + fadeIn(),
                        exit = shrinkVertically() + fadeOut()
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 6.dp)
                                .liquidGlassSurface(
                                    shape = RoundedCornerShape(22.dp),
                                    style = GlassSurfaceStyle.CARD,
                                    cornerRadiusDp = 22.dp
                                )
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Gemini Circle to Search",
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = screenAssistState.errorMessage
                                            ?: screenAssistState.statusText.ifBlank { "Tap Circle or Solve Screen" },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = if (!screenAssistState.errorMessage.isNullOrBlank()) {
                                            MaterialTheme.colorScheme.error
                                        } else {
                                            MaterialTheme.colorScheme.onSurfaceVariant
                                        },
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                if (screenAssistState.isRunning) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        val circleInteraction = remember { MutableInteractionSource() }
                                        Box(
                                            modifier = Modifier
                                                .pressScale(circleInteraction, 0.94f)
                                                .liquidGlassSurface(
                                                    shape = CircleShape,
                                                    style = GlassSurfaceStyle.ACCENT_BUTTON,
                                                    cornerRadiusDp = 18.dp,
                                                    elevation = 4.dp
                                                )
                                                .clickable(
                                                    interactionSource = circleInteraction,
                                                    indication = androidx.compose.material3.ripple(color = MaterialTheme.colorScheme.onPrimary),
                                                    onClick = onCircleLiveScreenArea
                                                )
                                                .padding(horizontal = 12.dp, vertical = 7.dp)
                                                .testTag("circle_search_circle_button")
                                        ) {
                                            Text(
                                                "◯ Circle",
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                color = MaterialTheme.colorScheme.onPrimary
                                            )
                                        }
                                        val solveInteraction = remember { MutableInteractionSource() }
                                        val solveFg = if (screenAssistState.isAnalyzing) {
                                            MaterialTheme.colorScheme.onErrorContainer
                                        } else {
                                            MaterialTheme.colorScheme.onSurface
                                        }
                                        Box(
                                            modifier = Modifier
                                                .pressScale(solveInteraction, 0.94f)
                                                .liquidGlassSurface(
                                                    shape = CircleShape,
                                                    style = GlassSurfaceStyle.PILL,
                                                    cornerRadiusDp = 18.dp,
                                                    elevation = 2.dp
                                                )
                                                .then(
                                                    if (screenAssistState.isAnalyzing) {
                                                        Modifier.background(
                                                            MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.65f),
                                                            CircleShape
                                                        )
                                                    } else {
                                                        Modifier
                                                    }
                                                )
                                                .clickable(
                                                    interactionSource = solveInteraction,
                                                    indication = androidx.compose.material3.ripple(color = solveFg),
                                                    onClick = {
                                                        if (screenAssistState.isAnalyzing) {
                                                            onCancelLiveScreenSolve()
                                                        } else {
                                                            onScanLiveScreenNow()
                                                        }
                                                    }
                                                )
                                                .padding(horizontal = 12.dp, vertical = 7.dp)
                                                .testTag("circle_search_solve_button")
                                        ) {
                                            Text(
                                                if (screenAssistState.isAnalyzing) "Stop Solving" else "Solve",
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.SemiBold,
                                                color = solveFg
                                            )
                                        }
                                    }
                                }
                            }
                            if (screenAssistState.isRunning) {
                                val circleRec = remember(geminiState.selectedAiModel, geminiState.aiAccessStatus) {
                                    recommendCircleToSearchModel(
                                        selectedModel = geminiState.selectedAiModel,
                                        accessStatus = geminiState.aiAccessStatus
                                    )
                                }
                                val recTarget = when (circleRec.actionLabel) {
                                    "4 Neon" -> AiModelChoice.NEON
                                    "Use Auto" -> AiModelChoice.AUTO
                                    else -> circleRec.recommendedChoice
                                }
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .liquidGlassSurface(
                                            shape = RoundedCornerShape(14.dp),
                                            style = if (circleRec.isUpgradeTip) {
                                                GlassSurfaceStyle.ACCENT_CARD
                                            } else {
                                                GlassSurfaceStyle.SUBTLE_CARD
                                            },
                                            cornerRadiusDp = 14.dp,
                                            elevation = 0.dp
                                        )
                                        .padding(horizontal = 10.dp, vertical = 7.dp)
                                        .testTag("circle_search_model_recommendation"),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.AutoAwesome,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Text(
                                        text = circleRec.message,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (circleRec.isUpgradeTip) {
                                            MaterialTheme.colorScheme.onSurface
                                        } else {
                                            MaterialTheme.colorScheme.onSurfaceVariant
                                        },
                                        modifier = Modifier.weight(1f),
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    if (!circleRec.actionLabel.isNullOrBlank()) {
                                        val recInteraction = remember { MutableInteractionSource() }
                                        Box(
                                            modifier = Modifier
                                                .pressScale(recInteraction, 0.94f)
                                                .liquidGlassSurface(
                                                    shape = CircleShape,
                                                    style = GlassSurfaceStyle.ACCENT_BUTTON,
                                                    cornerRadiusDp = 16.dp,
                                                    elevation = 2.dp
                                                )
                                                .clickable(
                                                    interactionSource = recInteraction,
                                                    indication = androidx.compose.material3.ripple(color = MaterialTheme.colorScheme.onPrimary),
                                                    onClick = { onSelectModel(recTarget) }
                                                )
                                                .padding(horizontal = 10.dp, vertical = 4.dp)
                                                .testTag("circle_search_rec_switch_button")
                                        ) {
                                            Text(
                                                text = circleRec.actionLabel,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.Bold,
                                                color = MaterialTheme.colorScheme.onPrimary
                                            )
                                        }
                                    }
                                }
                            }
                            if (screenAssistState.latestAnswer.isNotBlank()) {
                                Text(
                                    text = MathTextFormatter.cleanPlainCopy(screenAssistState.latestAnswer),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    maxLines = 6,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }

                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.22f))
                }
            }
        },
        bottomBar = {
            if (showingPaywall) return@Scaffold
            Surface(
                color = if (isDropTargetActive) {
                    MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f)
                } else {
                    Color.Transparent
                },
                border = if (isDropTargetActive) {
                    BorderStroke(2.dp, MaterialTheme.colorScheme.primary)
                } else {
                    null
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .windowInsetsPadding(
                            WindowInsets.navigationBars
                                .union(WindowInsets.ime)
                                .only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal)
                        )
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    AnimatedVisibility(
                        visible = isDropTargetActive,
                        enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                        exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                    ) {
                        Surface(
                            shape = MaterialTheme.shapes.medium,
                            color = MaterialTheme.colorScheme.primaryContainer,
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("gemini_drop_hint_banner")
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.FileUpload,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = if (hasPaidAccess) {
                                        stringResource(R.string.gemini_drop_hint)
                                    } else {
                                        stringResource(R.string.gemini_drop_hint_photos_only)
                                    },
                                    style = MaterialTheme.typography.labelLarge,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                            }
                        }
                    }

                    AnimatedVisibility(
                        visible = geminiState.pendingAttachments.isNotEmpty(),
                        enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                        exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            geminiState.pendingAttachments.forEachIndexed { index, attachment ->
                                val bmp = attachment.previewBitmap
                                if (bmp != null) {
                                    PendingImageThumbnail(
                                        bitmap = bmp,
                                        onRemove = { onRemovePendingAttachment(index) },
                                        modifier = Modifier.staggeredEntrance(
                                            index = index,
                                            key = attachment.id,
                                            offsetYPx = 12f
                                        )
                                    )
                                } else {
                                    PendingFileChip(
                                        attachment = attachment,
                                        onRemove = { onRemovePendingAttachment(index) },
                                        modifier = Modifier.staggeredEntrance(
                                            index = index,
                                            key = attachment.id,
                                            offsetYPx = 12f
                                        )
                                    )
                                }
                            }
                        }
                    }

                    val canAttachMore = !geminiState.isStreaming &&
                        geminiState.pendingAttachments.size < MAX_GEMINI_ATTACHMENTS

                    // Knowledge source picker (works across ALL Gemini models: Free 3.5 Lite & Paid)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .testTag("gemini_source_mode_row"),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.gemini_source_label),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(end = 2.dp)
                        )
                        AiSourceMode.entries.forEach { mode ->
                            val isSelected = geminiState.selectedSourceMode == mode
                            val sourceInteraction = remember(mode) { MutableInteractionSource() }
                            val modeIcon = when (mode) {
                                AiSourceMode.STANDARD -> Icons.Outlined.AutoAwesome
                                AiSourceMode.USER_ONLY -> Icons.Outlined.Description
                                AiSourceMode.WEB_SEARCH -> Icons.Outlined.Public
                            }
                            val modeLabel = when (mode) {
                                AiSourceMode.STANDARD -> stringResource(R.string.gemini_source_standard)
                                AiSourceMode.USER_ONLY -> stringResource(R.string.gemini_source_user_only)
                                AiSourceMode.WEB_SEARCH -> stringResource(R.string.gemini_source_web)
                            }
                            val pillBg by animateColorAsState(
                                targetValue = if (isSelected) {
                                    MaterialTheme.colorScheme.primaryContainer
                                } else {
                                    MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)
                                },
                                animationSpec = DueTodayMotion.fastFadeTween(180),
                                label = "source_pill_bg_${mode.name}"
                            )
                            val pillBorder by animateColorAsState(
                                targetValue = if (isSelected) {
                                    MaterialTheme.colorScheme.primary.copy(alpha = 0.55f)
                                } else {
                                    MaterialTheme.colorScheme.outline.copy(alpha = 0.22f)
                                },
                                animationSpec = DueTodayMotion.fastFadeTween(180),
                                label = "source_pill_border_${mode.name}"
                            )
                            val pillFg by animateColorAsState(
                                targetValue = if (isSelected) {
                                    MaterialTheme.colorScheme.onPrimaryContainer
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                },
                                animationSpec = DueTodayMotion.fastFadeTween(180),
                                label = "source_pill_fg_${mode.name}"
                            )
                            Surface(
                                onClick = { onSelectSourceMode(mode) },
                                interactionSource = sourceInteraction,
                                shape = RoundedCornerShape(999.dp),
                                color = pillBg,
                                border = BorderStroke(
                                    width = if (isSelected) 1.2.dp else 1.dp,
                                    color = pillBorder
                                ),
                                modifier = Modifier
                                    .pressScale(sourceInteraction, 0.94f)
                                    .testTag("gemini_source_mode_${mode.storageValue.lowercase()}")
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(
                                        imageVector = modeIcon,
                                        contentDescription = null,
                                        tint = pillFg,
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Text(
                                        text = modeLabel,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium,
                                        color = pillFg
                                    )
                                }
                            }
                        }
                    }

                    val inputInteraction = remember { MutableInteractionSource() }
                    val isInputFocused by inputInteraction.collectIsFocusedAsState()
                    val composerBorderColor by animateColorAsState(
                        targetValue = if (isInputFocused) {
                            MaterialTheme.colorScheme.primary.copy(alpha = 0.65f)
                        } else {
                            MaterialTheme.colorScheme.outline.copy(alpha = 0.28f)
                        },
                        animationSpec = DueTodayMotion.fastFadeTween(180),
                        label = "composer_border"
                    )
                    val composerElevation by animateDpAsState(
                        targetValue = if (isInputFocused) 5.dp else 2.dp,
                        animationSpec = DueTodayMotion.fastFadeTween(180),
                        label = "composer_elevation"
                    )
                    val canSendMessage = !geminiState.isStreaming &&
                        (inputText.isNotBlank() || geminiState.pendingAttachments.isNotEmpty())
                    val sendInteraction = remember { MutableInteractionSource() }
                    val sendScale by animateFloatAsState(
                        targetValue = if (canSendMessage || geminiState.isStreaming) 1f else 0.94f,
                        animationSpec = DueTodayMotion.expressiveSpring(),
                        label = "send_btn_scale"
                    )

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .animateContentSize(animationSpec = DueTodayMotion.spatialSpring())
                            .liquidGlassSurface(
                                shape = RoundedCornerShape(26.dp),
                                style = GlassSurfaceStyle.INPUT,
                                accentColor = if (isInputFocused) MaterialTheme.colorScheme.primary else null
                            )
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(start = 4.dp, end = 6.dp, top = 4.dp, bottom = 4.dp),
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.spacedBy(0.dp)
                        ) {
                            IconButton(
                                onClick = onPickImages,
                                enabled = canAttachMore,
                                modifier = Modifier
                                    .size(44.dp)
                                    .testTag("gemini_attach_photo_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.AddPhotoAlternate,
                                    contentDescription = stringResource(R.string.gemini_attach_photo),
                                    tint = if (canAttachMore) {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.35f)
                                    },
                                    modifier = Modifier.size(21.dp)
                                )
                            }

                            if (hasPaidAccess) {
                                IconButton(
                                    onClick = onPickFiles,
                                    enabled = canAttachMore,
                                    modifier = Modifier
                                        .size(44.dp)
                                        .testTag("gemini_attach_file_button")
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.AttachFile,
                                        contentDescription = stringResource(R.string.gemini_attach_file),
                                        tint = if (canAttachMore) {
                                            MaterialTheme.colorScheme.onSurfaceVariant
                                        } else {
                                            MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.35f)
                                        },
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                            }

                            TextField(
                                value = inputText,
                                onValueChange = { inputText = it },
                                interactionSource = inputInteraction,
                                placeholder = {
                                    Text(
                                        text = when (geminiState.selectedSourceMode) {
                                            AiSourceMode.USER_ONLY -> stringResource(R.string.gemini_input_placeholder_user_only)
                                            AiSourceMode.WEB_SEARCH -> stringResource(R.string.gemini_input_placeholder_web)
                                            AiSourceMode.STANDARD -> if (hasPaidAccess) {
                                                stringResource(R.string.gemini_input_placeholder)
                                            } else {
                                                stringResource(R.string.gemini_input_placeholder_free)
                                            }
                                        },
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.72f),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                },
                                textStyle = MaterialTheme.typography.bodyMedium.copy(
                                    lineHeight = 22.sp
                                ),
                                maxLines = 4,
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                                keyboardActions = KeyboardActions(onSend = { submitCurrentInput() }),
                                colors = TextFieldDefaults.colors(
                                    focusedContainerColor = Color.Transparent,
                                    unfocusedContainerColor = Color.Transparent,
                                    disabledContainerColor = Color.Transparent,
                                    focusedIndicatorColor = Color.Transparent,
                                    unfocusedIndicatorColor = Color.Transparent,
                                    disabledIndicatorColor = Color.Transparent
                                ),
                                modifier = Modifier
                                    .weight(1f)
                                    .focusRequester(composerFocusRequester)
                                    .testTag("gemini_input_field")
                            )

                            FilledIconButton(
                                onClick = submitCurrentInput,
                                interactionSource = sendInteraction,
                                enabled = canSendMessage,
                                shape = CircleShape,
                                modifier = Modifier
                                    .padding(bottom = 2.dp)
                                    .size(42.dp)
                                    .graphicsLayer {
                                        scaleX = sendScale
                                        scaleY = sendScale
                                    }
                                    .pressScale(sendInteraction, 0.91f)
                                    .testTag("gemini_send_button")
                            ) {
                                AnimatedContent(
                                    targetState = geminiState.isStreaming,
                                    transitionSpec = { tickerContentTransform() },
                                    label = "gemini_send_icon"
                                ) { streaming ->
                                    if (streaming) {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(18.dp),
                                            strokeWidth = 2.dp,
                                            color = MaterialTheme.colorScheme.onPrimary
                                        )
                                    } else {
                                        Icon(
                                            imageVector = Icons.AutoMirrored.Rounded.Send,
                                            contentDescription = stringResource(R.string.gemini_send),
                                            modifier = Modifier.size(19.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .consumeWindowInsets(innerPadding)
                .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)),
            contentAlignment = Alignment.TopCenter
        ) {
            if (showingPaywall) {
                AiPaywallContent(
                    accessStatus = geminiState.aiAccessStatus,
                    paymentRequest = geminiState.aiPaymentRequest,
                    isSubmitting = geminiState.isSubmittingPaymentRequest,
                    isScanningReceipt = geminiState.isScanningReceipt,
                    isClaimingCircleTrial = geminiState.isClaimingCircleTrial,
                    receiptScanError = geminiState.receiptScanError,
                    onClearReceiptScanError = onClearReceiptScanError,
                    onClaimCircleTrial = onClaimCircleTrial,
                    onStartCircleTrial = {
                        showTopUpPaywall = false
                        selectedPaywallInitialOption = null
                        if (!screenAssistState.isRunning) {
                            onToggleLiveScreen()
                        }
                    },
                    onVerifyReceiptAndUnlock = onVerifyReceiptAndUnlock,
                    onSubmitPaymentRequest = onSubmitAiPaymentRequest,
                    initialOption = selectedPaywallInitialOption,
                    onBackToChat = if (canChat && showTopUpPaywall) {
                        {
                            showTopUpPaywall = false
                            selectedPaywallInitialOption = null
                        }
                    } else {
                        null
                    }
                )
            } else if (geminiState.messages.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .widthIn(max = 640.dp)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 24.dp, vertical = 28.dp)
                        .testTag("gemini_empty_chat_state"),
                    contentAlignment = Alignment.Center
                ) {
                    val emptyAnimKey = geminiState.activeChatId ?: "empty"
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.gemini_empty_title),
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.staggeredEntrance(index = 0, key = emptyAnimKey, offsetYPx = 20f)
                        )
                        Text(
                            text = stringResource(R.string.gemini_empty_subtitle),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center,
                            modifier = Modifier
                                .widthIn(max = 460.dp)
                                .staggeredEntrance(index = 1, key = emptyAnimKey, offsetYPx = 20f)
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        FlowRow(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            suggestedPrompts.take(4).forEachIndexed { idx, prompt ->
                                val chipInteraction = remember(idx, prompt) { MutableInteractionSource() }
                                Surface(
                                    onClick = { onSendPrompt(prompt) },
                                    interactionSource = chipInteraction,
                                    enabled = !geminiState.isStreaming,
                                    shape = RoundedCornerShape(999.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(
                                        1.dp,
                                        MaterialTheme.colorScheme.outline.copy(alpha = 0.28f)
                                    ),
                                    modifier = Modifier
                                        .staggeredEntrance(index = idx + 2, key = emptyAnimKey, offsetYPx = 18f)
                                        .pressScale(chipInteraction, 0.95f)
                                        .testTag("gemini_suggestion_chip_$idx")
                                ) {
                                    Text(
                                        text = prompt,
                                        style = MaterialTheme.typography.bodySmall,
                                        fontWeight = FontWeight.Medium,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            } else {
                LazyColumn(
                    state = listState,
                    modifier = Modifier
                        .fillMaxSize()
                        .widthIn(max = 740.dp),
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 20.dp),
                    verticalArrangement = Arrangement.spacedBy(18.dp)
                ) {
                    items(
                        items = geminiState.messages,
                        key = { it.id },
                        contentType = { it.role.name }
                    ) { msg ->
                        when (msg.role) {
                            ChatRole.USER -> UserChatBubble(
                                message = msg,
                                modifier = Modifier.animateItem(
                                    fadeInSpec = DueTodayMotion.entranceTween(220),
                                    placementSpec = DueTodayMotion.spatialSpring()
                                )
                            )
                            ChatRole.ASSISTANT -> AssistantChatBubble(
                                message = msg,
                                isCopied = copiedMessageId == msg.id,
                                onCopy = {
                                    clipboard.setText(
                                        AnnotatedString(MathTextFormatter.cleanPlainCopy(msg.text))
                                    )
                                    copiedMessageId = msg.id
                                },
                                onSaveAsNote = { onSaveReplyAsNote(msg) },
                                onRetry = onRetryLast,
                                modifier = Modifier.animateItem(
                                    fadeInSpec = DueTodayMotion.entranceTween(240),
                                    placementSpec = DueTodayMotion.spatialSpring()
                                )
                            )
                        }
                    }

                    if (!geminiState.isStreaming) {
                        item(key = "gemini_followup_chips", contentType = "followup_chips") {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .animateItem(
                                        fadeInSpec = DueTodayMotion.entranceTween(240),
                                        placementSpec = DueTodayMotion.spatialSpring()
                                    )
                                    .padding(top = 4.dp)
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                suggestedPrompts.take(3).forEachIndexed { idx, prompt ->
                                    val followInteraction = remember(idx, prompt) { MutableInteractionSource() }
                                    SuggestionChip(
                                        onClick = { onSendPrompt(prompt) },
                                        interactionSource = followInteraction,
                                        label = { Text(prompt) },
                                        modifier = Modifier
                                            .pressScale(followInteraction, 0.95f)
                                            .testTag("gemini_followup_chip_$idx")
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    }

    if (showChatsHistorySheet) {
        GeminiChatsHistorySheet(
            savedChats = geminiState.savedChats,
            activeChatId = geminiState.activeChatId,
            onDismiss = { showChatsHistorySheet = false },
            onNewChat = onClearChat,
            onSelectChat = onSelectSavedChat,
            onRenameChat = onRenameSavedChat,
            onDeleteChat = onDeleteSavedChat
        )
    }

    if (showAutoGuideDialog) {
        AiAutoRoutingGuideDialog(
            accessStatus = geminiState.aiAccessStatus,
            onDismiss = { showAutoGuideDialog = false }
        )
    }
}

@Composable
private fun PendingImageThumbnail(
    bitmap: Bitmap,
    onRemove: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(modifier = modifier.size(64.dp)) {
        Image(
            bitmap = bitmap.asImageBitmap(),
            contentDescription = stringResource(R.string.cd_screenshot_preview),
            contentScale = ContentScale.Crop,
            modifier = Modifier
                .fillMaxSize()
                .clip(RoundedCornerShape(10.dp))
        )
        Surface(
            shape = CircleShape,
            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(2.dp)
                .size(22.dp)
                .clip(CircleShape)
                .clickable(onClick = onRemove)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(
                    imageVector = Icons.Outlined.Close,
                    contentDescription = stringResource(R.string.cd_remove_extracted_class),
                    modifier = Modifier.size(14.dp)
                )
            }
        }
    }
}

@Composable
private fun PendingFileChip(
    attachment: GeminiAttachment,
    onRemove: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)),
        modifier = modifier.widthIn(max = 220.dp)
    ) {
        Row(
            modifier = Modifier.padding(start = 8.dp, end = 4.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(6.dp),
                color = MaterialTheme.colorScheme.primaryContainer
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Description,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onPrimaryContainer,
                        modifier = Modifier.size(13.dp)
                    )
                    Text(
                        text = attachment.badge,
                        style = MonoBadgeStyle,
                        color = MaterialTheme.colorScheme.onPrimaryContainer
                    )
                }
            }
            Column(modifier = Modifier.weight(1f, fill = false)) {
                Text(
                    text = attachment.name,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (attachment.formattedSize.isNotBlank()) {
                    Text(
                        text = attachment.formattedSize,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1
                    )
                }
            }
            Box(
                modifier = Modifier
                    .size(24.dp)
                    .clip(CircleShape)
                    .clickable(onClick = onRemove),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Outlined.Close,
                    contentDescription = stringResource(R.string.cd_remove_extracted_class),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(14.dp)
                )
            }
        }
    }
}

private tailrec fun Context.findHostActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findHostActivity()
    else -> null
}

@Composable
private fun UserChatBubble(
    message: GeminiChatMessage,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.End
    ) {
        Box(
            modifier = Modifier
                .widthIn(max = 310.dp)
                .liquidGlassSurface(
                    shape = RoundedCornerShape(22.dp, 22.dp, 6.dp, 22.dp),
                    style = GlassSurfaceStyle.ACCENT_CARD,
                    cornerRadiusDp = 22.dp,
                    accentColor = MaterialTheme.colorScheme.primary,
                    elevation = 5.dp
                )
        ) {
            Column(
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (message.attachments.isNotEmpty()) {
                    val imageAttachments = message.attachments.filter { it.previewBitmap != null }
                    val fileAttachments = message.attachments.filter { it.previewBitmap == null }
                    if (imageAttachments.isNotEmpty()) {
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            imageAttachments.forEach { att ->
                                att.previewBitmap?.let { bmp ->
                                    Image(
                                        bitmap = bmp.asImageBitmap(),
                                        contentDescription = att.name.ifBlank { stringResource(R.string.cd_screenshot_preview) },
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .size(72.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                    )
                                }
                            }
                        }
                    }
                    if (fileAttachments.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            fileAttachments.forEach { att ->
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.65f)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.Description,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Text(
                                            text = att.badge,
                                            style = MonoBadgeStyle,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                        Text(
                                            text = att.name,
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                if (message.text.isNotBlank()) {
                    Text(
                        text = message.text,
                        style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 22.sp),
                        color = MaterialTheme.colorScheme.onPrimaryContainer
                    )
                }
            }
        }
    }
}

@Composable
private fun AssistantChatBubble(
    message: GeminiChatMessage,
    isCopied: Boolean,
    onCopy: () -> Unit,
    onSaveAsNote: () -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.Start
    ) {
        if (message.isError) {
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.errorContainer,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.ErrorOutline,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onErrorContainer,
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = message.text,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onErrorContainer,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    FilledTonalButton(
                        onClick = onRetry,
                        modifier = Modifier.testTag("gemini_retry_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Refresh,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(stringResource(R.string.gemini_retry))
                    }
                }
            }
            return
        }

        Box(
            modifier = Modifier
                .fillMaxWidth(0.96f)
                .animateContentSize(animationSpec = DueTodayMotion.spatialSpring())
                .liquidGlassSurface(
                    shape = RoundedCornerShape(22.dp, 22.dp, 22.dp, 6.dp),
                    style = GlassSurfaceStyle.CARD,
                    cornerRadiusDp = 22.dp,
                    elevation = 6.dp
                )
        ) {
            Column(
                modifier = Modifier.padding(horizontal = 18.dp, vertical = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (message.isStreaming && message.text.isBlank()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        TypingDotsIndicator()
                        Text(
                            text = stringResource(R.string.gemini_thinking),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                } else {
                    FormattedGeminiText(text = message.text)

                    if (!message.isStreaming && (message.webSources.isNotEmpty() || message.searchQueries.isNotEmpty())) {
                        val uriHandler = LocalUriHandler.current
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 4.dp)
                                .testTag("gemini_web_sources_${message.id}"),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Public,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(
                                    text = stringResource(R.string.gemini_web_sources_title),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }
                            if (message.searchQueries.isNotEmpty()) {
                                Text(
                                    text = stringResource(
                                        R.string.gemini_web_searched_queries,
                                        message.searchQueries.joinToString(" · ")
                                    ),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            if (message.webSources.isNotEmpty()) {
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    message.webSources.forEachIndexed { idx, source ->
                                        val sourceChipInteraction = remember(source.uri) { MutableInteractionSource() }
                                        Surface(
                                            onClick = {
                                                runCatching { uriHandler.openUri(source.uri) }
                                            },
                                            interactionSource = sourceChipInteraction,
                                            shape = RoundedCornerShape(999.dp),
                                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f),
                                            border = BorderStroke(
                                                1.dp,
                                                MaterialTheme.colorScheme.outline.copy(alpha = 0.28f)
                                            ),
                                            modifier = Modifier
                                                .pressScale(sourceChipInteraction, 0.95f)
                                                .testTag("gemini_web_source_chip_${message.id}_$idx")
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Outlined.Link,
                                                    contentDescription = stringResource(R.string.gemini_web_source_open_cd, source.title),
                                                    tint = MaterialTheme.colorScheme.primary,
                                                    modifier = Modifier.size(13.dp)
                                                )
                                                Text(
                                                    text = source.title,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onSurface,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    AnimatedVisibility(
                        visible = !message.isStreaming && message.text.isNotBlank(),
                        enter = fadeIn(animationSpec = DueTodayMotion.fastFadeTween(220)) +
                            expandVertically(animationSpec = DueTodayMotion.spatialSpring()),
                        exit = fadeOut() + shrinkVertically()
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            HorizontalDivider(
                                color = MaterialTheme.colorScheme.outline.copy(alpha = 0.16f),
                                modifier = Modifier.padding(top = 4.dp)
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                val saveInteraction = remember { MutableInteractionSource() }
                                TextButton(
                                    onClick = onSaveAsNote,
                                    interactionSource = saveInteraction,
                                    enabled = !message.savedAsNote,
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                    modifier = Modifier
                                        .pressScale(saveInteraction, 0.94f)
                                        .testTag("gemini_save_note_button_${message.id}")
                                ) {
                                    AnimatedContent(
                                        targetState = message.savedAsNote,
                                        transitionSpec = { tickerContentTransform() },
                                        label = "save_note_state_${message.id}"
                                    ) { saved ->
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                                        ) {
                                            Icon(
                                                imageVector = if (saved) Icons.Outlined.Check else Icons.Outlined.BookmarkAdd,
                                                contentDescription = null,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Text(
                                                text = if (saved) {
                                                    stringResource(R.string.gemini_saved_note)
                                                } else {
                                                    stringResource(R.string.gemini_save_note)
                                                },
                                                style = MaterialTheme.typography.labelMedium
                                            )
                                        }
                                    }
                                }

                                val copyInteraction = remember { MutableInteractionSource() }
                                TextButton(
                                    onClick = onCopy,
                                    interactionSource = copyInteraction,
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                    modifier = Modifier
                                        .pressScale(copyInteraction, 0.94f)
                                        .testTag("gemini_copy_button_${message.id}")
                                ) {
                                    AnimatedContent(
                                        targetState = isCopied,
                                        transitionSpec = { tickerContentTransform() },
                                        label = "copy_state_${message.id}"
                                    ) { copied ->
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                                        ) {
                                            Icon(
                                                imageVector = if (copied) Icons.Outlined.Check else Icons.Outlined.ContentCopy,
                                                contentDescription = null,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Text(
                                                text = if (copied) {
                                                    stringResource(R.string.gemini_copied)
                                                } else {
                                                    stringResource(R.string.gemini_copy)
                                                },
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
        }
    }
}

@Composable
private fun TypingDotsIndicator() {
    val transition = rememberInfiniteTransition(label = "typing_dots")
    val dotColor = MaterialTheme.colorScheme.primary
    Row(
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        for (i in 0..2) {
            val anim by transition.animateFloat(
                initialValue = 0f,
                targetValue = 1f,
                animationSpec = infiniteRepeatable(
                    animation = tween(durationMillis = 480, easing = DueTodayMotion.EaseInOutStandard),
                    repeatMode = RepeatMode.Reverse,
                    initialStartOffset = StartOffset(i * 120)
                ),
                label = "typing_dot_$i"
            )
            Box(
                modifier = Modifier
                    .size(7.dp)
                    .graphicsLayer {
                        translationY = -anim * 5f
                        alpha = 0.45f + anim * 0.55f
                    }
                    .clip(CircleShape)
                    .background(dotColor)
            )
        }
    }
}

private sealed interface ParsedGeminiLine {
    data object Blank : ParsedGeminiLine
    data object Divider : ParsedGeminiLine
    data class Heading(val text: AnnotatedString) : ParsedGeminiLine
    data class Bullet(val text: AnnotatedString) : ParsedGeminiLine
    data class Numbered(val marker: String, val text: AnnotatedString) : ParsedGeminiLine
    data class Body(val text: AnnotatedString, val isNote: Boolean) : ParsedGeminiLine
}

private val GEMINI_HASH_HEADING_REGEX = Regex("""^#{1,6}\s*(.+?)\s*#*$""")
private val GEMINI_HR_REGEX = Regex("""^[-*_]{3,}$""")
private val GEMINI_BULLET_REGEX = Regex("""^[-*•]\s+(.+)$""")
private val GEMINI_NUMBERED_REGEX = Regex("""^(\d+[.)])\s+(.+)$""")

@Composable
private fun FormattedGeminiText(text: String) {
    val bodyStyle = MaterialTheme.typography.bodyMedium.copy(lineHeight = 23.sp)
    val boldColor = MaterialTheme.colorScheme.onSurface
    val mutedColor = MaterialTheme.colorScheme.onSurfaceVariant
    val primaryColor = MaterialTheme.colorScheme.primary
    val codeBgColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f)

    val parsedLines = remember(text, codeBgColor) {
        val out = mutableListOf<ParsedGeminiLine>()
        val rawLines = MathTextFormatter.cleanReadableMath(text).lines()
        for (rawLine in rawLines) {
            val trimmed = rawLine.trim()
            if (trimmed.startsWith("```")) continue
            when {
                trimmed.isEmpty() -> {
                    if (out.isNotEmpty() && out.last() != ParsedGeminiLine.Blank) {
                        out += ParsedGeminiLine.Blank
                    }
                }
                GEMINI_HR_REGEX.matches(trimmed) -> {
                    out += ParsedGeminiLine.Divider
                }
                GEMINI_HASH_HEADING_REGEX.matches(trimmed) -> {
                    val headingText = GEMINI_HASH_HEADING_REGEX.find(trimmed)?.groupValues?.getOrNull(1).orEmpty().trim()
                    if (headingText.isNotEmpty()) {
                        out += ParsedGeminiLine.Heading(parseInlineFormatting(headingText, codeBgColor))
                    }
                }
                GEMINI_BULLET_REGEX.matches(trimmed) -> {
                    val itemText = GEMINI_BULLET_REGEX.find(trimmed)?.groupValues?.getOrNull(1).orEmpty().trim()
                    out += ParsedGeminiLine.Bullet(parseInlineFormatting(itemText, codeBgColor))
                }
                GEMINI_NUMBERED_REGEX.matches(trimmed) -> {
                    val m = GEMINI_NUMBERED_REGEX.find(trimmed)
                    val marker = m?.groupValues?.getOrNull(1).orEmpty()
                    val itemText = m?.groupValues?.getOrNull(2).orEmpty().trim()
                    out += ParsedGeminiLine.Numbered(marker, parseInlineFormatting(itemText, codeBgColor))
                }
                else -> {
                    out += ParsedGeminiLine.Body(
                        text = parseInlineFormatting(trimmed, codeBgColor),
                        isNote = trimmed.startsWith("Note:", ignoreCase = true)
                    )
                }
            }
        }
        while (out.isNotEmpty() && out.last() == ParsedGeminiLine.Blank) {
            out.removeAt(out.lastIndex)
        }
        out
    }

    Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
        parsedLines.forEachIndexed { index, line ->
            when (line) {
                ParsedGeminiLine.Blank -> Spacer(modifier = Modifier.height(4.dp))
                ParsedGeminiLine.Divider -> HorizontalDivider(
                    color = MaterialTheme.colorScheme.outline.copy(alpha = 0.22f),
                    modifier = Modifier.padding(vertical = 4.dp)
                )
                is ParsedGeminiLine.Heading -> {
                    Text(
                        text = line.text,
                        style = MaterialTheme.typography.titleSmall.copy(
                            fontWeight = FontWeight.SemiBold,
                            lineHeight = 22.sp
                        ),
                        color = primaryColor,
                        modifier = Modifier.padding(top = if (index > 0) 6.dp else 0.dp)
                    )
                }
                is ParsedGeminiLine.Bullet -> {
                    Row(
                        modifier = Modifier.padding(start = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(9.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Text(
                            text = "•",
                            style = bodyStyle,
                            color = primaryColor
                        )
                        Text(
                            text = line.text,
                            style = bodyStyle,
                            color = boldColor,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
                is ParsedGeminiLine.Numbered -> {
                    Row(
                        modifier = Modifier.padding(start = 2.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Text(
                            text = line.marker,
                            style = bodyStyle.copy(fontWeight = FontWeight.SemiBold),
                            color = primaryColor
                        )
                        Text(
                            text = line.text,
                            style = bodyStyle,
                            color = boldColor,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
                is ParsedGeminiLine.Body -> {
                    Text(
                        text = line.text,
                        style = bodyStyle,
                        color = if (line.isNote) mutedColor else boldColor
                    )
                }
            }
        }
    }
}

private fun parseInlineFormatting(line: String, codeBgColor: Color): AnnotatedString {
    return buildAnnotatedString {
        var i = 0
        while (i < line.length) {
            if (i + 1 < line.length && line[i] == '*' && line[i + 1] == '*') {
                val end = line.indexOf("**", startIndex = i + 2)
                if (end != -1) {
                    pushStyle(SpanStyle(fontWeight = FontWeight.SemiBold))
                    append(line.substring(i + 2, end))
                    pop()
                    i = end + 2
                    continue
                }
            }
            if (line[i] == '*' && (i + 1 >= line.length || line[i + 1] != '*') &&
                (i + 1 < line.length && !line[i + 1].isWhitespace())
            ) {
                val end = line.indexOf('*', startIndex = i + 1)
                if (end > i + 1 && !line[end - 1].isWhitespace()) {
                    pushStyle(SpanStyle(fontStyle = FontStyle.Italic))
                    append(line.substring(i + 1, end))
                    pop()
                    i = end + 1
                    continue
                }
            }
            if (line[i] == '`') {
                val end = line.indexOf('`', startIndex = i + 1)
                if (end != -1) {
                    pushStyle(
                        SpanStyle(
                            fontFamily = JetBrainsMono,
                            fontWeight = FontWeight.Medium,
                            background = codeBgColor
                        )
                    )
                    append(" ${line.substring(i + 1, end)} ")
                    pop()
                    i = end + 1
                    continue
                }
            }
            append(line[i])
            i++
        }
    }
}
