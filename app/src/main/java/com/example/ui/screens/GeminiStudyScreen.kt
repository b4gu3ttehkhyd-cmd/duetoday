@file:OptIn(ExperimentalLayoutApi::class)

package com.example.ui.screens

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.OpenInBrowser
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.ai.GeminiChatMessage
import com.example.ai.ScreenAssistUiState
import com.example.ai.StudyContextBuilder
import com.example.data.cloud.AiModelChoice
import com.example.data.cloud.AiPaymentOption
import com.example.data.cloud.AiSourceMode
import com.example.ui.GeminiStudyUiState
import com.example.ui.MainUiState
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassBackdrop
import com.example.ui.theme.liquidGlassSurface

const val GEMINI_OFFICIAL_URL = "https://gemini.google.com/app"

/**
 * Opens https://gemini.google.com/app inside an official Chrome Custom Tab (in-app browser sheet)
 * using the standard Custom Tabs Intent protocol so students can sign in with their own Google
 * account without hitting WebView OAuth blocks, and safely falls back to the default browser.
 */
fun openGeminiInAppBrowser(
    context: Context,
    toolbarColorArgb: Int,
    url: String = GEMINI_OFFICIAL_URL
) {
    val uri = Uri.parse(url)
    val customTabIntent = Intent(Intent.ACTION_VIEW, uri).apply {
        putExtras(
            Bundle().apply {
                putBinder("android.support.customtabs.extra.SESSION", null)
            }
        )
        putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", toolbarColorArgb)
        putExtra("android.support.customtabs.extra.TITLE_VISIBILITY", 1)
        putExtra("android.support.customtabs.extra.ENABLE_URLBAR_HIDING", true)
        putExtra("android.support.customtabs.extra.SHARE_MENU_ITEM", true)
        putExtra("androidx.browser.customtabs.extra.COLOR_SCHEME", 0)
        if (context.findActivity() == null) {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    val preferredPackage = resolveCustomTabsPackage(context)
    if (preferredPackage != null) {
        customTabIntent.setPackage(preferredPackage)
    }

    runCatching {
        context.startActivity(customTabIntent)
    }.onFailure {
        // Fallback to standard browser if the preferred package failed
        val fallback = Intent(Intent.ACTION_VIEW, uri).apply {
            if (context.findActivity() == null) {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        }
        runCatching {
            context.startActivity(fallback)
        }.onFailure {
            Toast.makeText(
                context,
                "Could not open browser for gemini.google.com",
                Toast.LENGTH_SHORT
            ).show()
        }
    }
}

private fun resolveCustomTabsPackage(context: Context): String? {
    val pm = context.packageManager
    val serviceIntent = Intent("android.support.customtabs.action.CustomTabsService")
    val packages = runCatching {
        pm.queryIntentServices(serviceIntent, PackageManager.MATCH_ALL)
            .mapNotNull { it.serviceInfo?.packageName }
    }.getOrDefault(emptyList())
    if (packages.isEmpty()) return null
    val preferredOrder = listOf(
        "com.android.chrome",
        "com.chrome.beta",
        "com.chrome.dev",
        "com.sec.android.app.sbrowser",
        "com.microsoft.emmx",
        "com.brave.browser"
    )
    return preferredOrder.firstOrNull { it in packages } ?: packages.first()
}

private fun Context.findActivity(): Activity? {
    var current: Context? = this
    while (current is ContextWrapper) {
        if (current is Activity) return current
        current = current.baseContext
    }
    return null
}

@Composable
fun GeminiStudyScreen(
    mainUiState: MainUiState,
    geminiState: GeminiStudyUiState,
    screenAssistState: ScreenAssistUiState = ScreenAssistUiState(),
    onDismiss: () -> Unit,
    onDraftPromptChange: (String) -> Unit = {},
    onSendPrompt: (String) -> Unit = {},
    onPickImages: () -> Unit = {},
    onPickFiles: () -> Unit = {},
    onDropUris: (List<Uri>, () -> Unit) -> Unit = { _, _ -> },
    onRemovePendingAttachment: (Int) -> Unit = {},
    onRetryLast: () -> Unit = {},
    onClearChat: () -> Unit = {},
    onSelectSavedChat: (String) -> Unit = {},
    onRenameSavedChat: (String, String) -> Unit = { _, _ -> },
    onDeleteSavedChat: (String) -> Unit = {},
    onSaveReplyAsNote: (GeminiChatMessage) -> Unit = {},
    onRefreshSync: () -> Unit = {},
    onSyncWorkspace: () -> Unit = {},
    onOpenConnect: () -> Unit = {},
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
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val toolbarColorArgb = MaterialTheme.colorScheme.surface.toArgb()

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

    var includeCourseworkContext by rememberSaveable { mutableStateOf(false) }

    fun buildFinalPrompt(): String {
        val base = geminiState.draftPrompt.trim()
        if (!includeCourseworkContext) return base
        val snapshot = StudyContextBuilder.buildWorkspaceSnapshot(mainUiState)
        return if (base.isBlank()) {
            "Here is my current DueToday study schedule and coursework:\n\n$snapshot\n\nPlease help me prioritize what to work on next."
        } else {
            "$base\n\n--- My DueToday Coursework Context ---\n$snapshot"
        }
    }

    val digestLabels = remember(digest) {
        buildList {
            if (digest.courseCount > 0) add("${digest.courseCount} courses")
            if (digest.dueTodayCount > 0) add("${digest.dueTodayCount} due today")
            if (digest.overdueCount > 0) add("${digest.overdueCount} overdue")
            if (digest.upcomingCount > 0) add("${digest.upcomingCount} upcoming")
            if (digest.classesTodayCount > 0) add("${digest.classesTodayCount} classes today")
            if (digest.activeNotesCount > 0) add("${digest.activeNotesCount} notes")
        }
    }

    LiquidGlassBackdrop(modifier = modifier.fillMaxSize()) {
        Scaffold(
            containerColor = Color.Transparent,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            topBar = {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .windowInsetsPadding(
                            WindowInsets.safeDrawing.only(
                                WindowInsetsSides.Top + WindowInsetsSides.Horizontal
                            )
                        )
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    IconButton(onClick = onDismiss) {
                        Icon(
                            imageVector = Icons.Outlined.Close,
                            contentDescription = "Close Gemini"
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Gemini",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "In-App Browser · gemini.google.com",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    FilledTonalButton(
                        onClick = { openGeminiInAppBrowser(context, toolbarColorArgb) },
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.OpenInBrowser,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Open")
                    }
                }
            }
        ) { innerPadding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
                    .windowInsetsPadding(
                        WindowInsets.safeDrawing.only(
                            WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal
                        )
                    )
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                // Hero In-App Browser Card
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 720.dp)
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(26.dp),
                            style = GlassSurfaceStyle.ACCENT_CARD,
                            cornerRadiusDp = 26.dp
                        )
                        .padding(18.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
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
                                    imageVector = Icons.Outlined.AutoAwesome,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(22.dp)
                                )
                                Text(
                                    text = "Official Gemini Browser",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = MaterialTheme.colorScheme.tertiaryContainer
                            ) {
                                Text(
                                    text = "Free · Your Account",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onTertiaryContainer,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                            }
                        }

                        Text(
                            text = "Sign in to gemini.google.com directly inside DueToday's in-app Chrome tab with your own personal or school Google account—no packs, subscriptions, or request caps. Tap X anytime to return straight to your planner.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        if (digestLabels.isNotEmpty()) {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                digestLabels.forEach { label ->
                                    Surface(
                                        shape = RoundedCornerShape(999.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.72f),
                                        border = BorderStroke(
                                            0.5.dp,
                                            MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f)
                                        )
                                    ) {
                                        Text(
                                            text = label,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                        )
                                    }
                                }
                            }
                        }

                        Button(
                            onClick = { openGeminiInAppBrowser(context, toolbarColorArgb) },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(16.dp),
                            contentPadding = ButtonDefaults.ContentPadding
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.OpenInBrowser,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Open gemini.google.com in Browser",
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }

                // Study Prompt Prep Card
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 720.dp)
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(26.dp),
                            style = GlassSurfaceStyle.CARD,
                            cornerRadiusDp = 26.dp
                        )
                        .padding(18.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Study Prompt Prep",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "Tap \"Ask Gemini\" on any assignment, note, or announcement to auto-fill it here, then copy & paste into Gemini.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (geminiState.draftPrompt.isNotBlank() || includeCourseworkContext) {
                                TextButton(
                                    onClick = {
                                        onDraftPromptChange("")
                                        includeCourseworkContext = false
                                    }
                                ) {
                                    Text("Clear")
                                }
                            }
                        }

                        OutlinedTextField(
                            value = geminiState.draftPrompt,
                            onValueChange = onDraftPromptChange,
                            modifier = Modifier.fillMaxWidth(),
                            minLines = 4,
                            maxLines = 10,
                            shape = RoundedCornerShape(16.dp),
                            placeholder = {
                                Text("Type a question, pick a suggestion below, or tap \"Ask Gemini\" on any assignment…")
                            }
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                                Text(
                                    text = "Attach live Canvas coursework",
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Medium
                                )
                                Text(
                                    text = "Includes your deadlines, classes & notes when copying.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Switch(
                                checked = includeCourseworkContext,
                                onCheckedChange = { includeCourseworkContext = it }
                            )
                        }

                        if (suggestedPrompts.isNotEmpty()) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    text = "Quick Prompts",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    suggestedPrompts.forEach { suggestion ->
                                        SuggestionChip(
                                            onClick = { onDraftPromptChange(suggestion) },
                                            label = {
                                                Text(
                                                    text = suggestion,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        )
                                    }
                                }
                            }
                        }

                        val hasPrompt = geminiState.draftPrompt.isNotBlank() || includeCourseworkContext
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            OutlinedButton(
                                onClick = {
                                    val text = buildFinalPrompt()
                                    if (text.isNotBlank()) {
                                        clipboard.setText(AnnotatedString(text))
                                        Toast.makeText(
                                            context,
                                            "Prompt copied! Paste it into Gemini.",
                                            Toast.LENGTH_SHORT
                                        ).show()
                                    }
                                },
                                enabled = hasPrompt,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.ContentCopy,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Copy")
                            }

                            Button(
                                onClick = {
                                    val text = buildFinalPrompt()
                                    if (text.isNotBlank()) {
                                        clipboard.setText(AnnotatedString(text))
                                        Toast.makeText(
                                            context,
                                            "Prompt copied! Paste it in Gemini.",
                                            Toast.LENGTH_SHORT
                                        ).show()
                                    }
                                    openGeminiInAppBrowser(context, toolbarColorArgb)
                                },
                                modifier = Modifier.weight(1.4f),
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.OpenInBrowser,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(if (hasPrompt) "Copy & Open Gemini" else "Open Gemini")
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))
            }
        }
    }
}
