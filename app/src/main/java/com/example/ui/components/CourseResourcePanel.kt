package com.example.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.AttachFile
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Cloud
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.InsertDriveFile
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.PlayCircleOutline
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.remote.CanvasFileItem
import com.example.data.remote.CanvasPreviewKind
import com.example.data.remote.ExternalLinkCard
import com.example.data.remote.ExternalLinkKind
import com.example.data.repository.CoursePageDetail
import com.example.data.repository.CoursePageSummary
import com.example.data.security.UrlSecurityValidator
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassButton
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.util.DueDateFormatter

enum class CourseResourceMode {
    PAGES,
    FILES
}

@Immutable
data class CanvasFileTransferState(
    val isDownloading: Boolean = false,
    val isPreviewLoading: Boolean = false,
    val progressPercent: Int? = null,
    val error: String = ""
)

@Immutable
data class CourseResourcePanelUiState(
    val isOpen: Boolean = false,
    val mode: CourseResourceMode = CourseResourceMode.PAGES,
    val courseId: String = "",
    val pagesLoaded: Boolean = false,
    val pagesLoading: Boolean = false,
    val pagesDisabled: Boolean = false,
    val pagesError: String = "",
    val pages: List<CoursePageSummary> = emptyList(),
    val pagesQuery: String = "",
    val activePageSlug: String? = null,
    val activePageTitle: String = "",
    val activePageLoading: Boolean = false,
    val activePageError: String = "",
    val activePageDetail: CoursePageDetail? = null,
    val filesLoaded: Boolean = false,
    val filesLoading: Boolean = false,
    val filesDisabled: Boolean = false,
    val filesError: String = "",
    val files: List<CanvasFileItem> = emptyList(),
    val filesQuery: String = ""
)

/**
 * Reusable Liquid Glass file row with one-tap instant download, inline download progress on the
 * button, separate PDF/Image Preview button, source tag, and Open in Canvas fallback on error.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CanvasFileRowCard(
    file: CanvasFileItem,
    hasLocalCanvasToken: Boolean,
    transferState: CanvasFileTransferState?,
    fallbackCanvasUrl: String?,
    onDownloadFile: (CanvasFileItem) -> Unit,
    onPreviewFile: (CanvasFileItem, CanvasPreviewKind) -> Unit,
    onOpenUrl: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val isDownloading = transferState?.isDownloading == true
    val isPreviewLoading = transferState?.isPreviewLoading == true
    val progressPct = transferState?.progressPercent
    val errorText = transferState?.error?.takeIf { it.isNotBlank() } ?: file.fetchError
    val canFetch = hasLocalCanvasToken && file.fetchable && errorText.isBlank()
    val previewKind = file.previewKind
    val sizeLabel = DueDateFormatter.formatFileSize(file.sizeBytes)
    val typeLabel = when (previewKind) {
        CanvasPreviewKind.PDF -> "PDF"
        CanvasPreviewKind.IMAGE -> "Image"
        null -> "File"
    }
    val metaLine = listOf(typeLabel, sizeLabel).filter { it.isNotBlank() }.joinToString(" · ")
    val safeFallback = fallbackCanvasUrl?.takeIf { UrlSecurityValidator.isSafeExternalWebUrl(it) }
    val rowInteraction = remember { MutableInteractionSource() }

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.56f),
        modifier = modifier
            .fillMaxWidth()
            .then(
                if (canFetch) {
                    Modifier
                        .pressScale(rowInteraction, pressedScale = 0.988f)
                        .clip(RoundedCornerShape(18.dp))
                        .clickable(
                            interactionSource = rowInteraction,
                            indication = ripple(),
                            onClick = { if (!isDownloading) onDownloadFile(file) }
                        )
                } else {
                    Modifier.clip(RoundedCornerShape(18.dp))
                }
            )
            .testTag("canvas_file_row_${file.fileId}")
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.78f),
                    modifier = Modifier.size(38.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = if (previewKind == CanvasPreviewKind.IMAGE) {
                                Icons.Outlined.Image
                            } else {
                                Icons.Outlined.InsertDriveFile
                            },
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onPrimaryContainer,
                            modifier = Modifier.size(19.dp)
                        )
                    }
                }
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(3.dp)
                ) {
                    Text(
                        text = file.displayName.ifBlank { file.filename.ifBlank { "Attached file" } },
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        if (metaLine.isNotBlank()) {
                            Text(
                                text = metaLine,
                                style = MonoBadgeStyle,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.align(Alignment.CenterVertically)
                            )
                        }
                        if (file.sourceLabel.isNotBlank()) {
                            Surface(
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.74f)
                            ) {
                                Text(
                                    text = file.sourceLabel,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                )
                            }
                        }
                    }
                }
            }

            if (canFetch) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (previewKind != null) {
                        LiquidGlassButton(
                            onClick = { onPreviewFile(file, previewKind) },
                            enabled = !isPreviewLoading,
                            primary = false,
                            minHeight = 44.dp,
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                            modifier = Modifier.testTag("canvas_file_preview_${file.fileId}")
                        ) {
                            if (isPreviewLoading) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(15.dp),
                                    strokeWidth = 2.dp
                                )
                                Text(stringResource(R.string.canvas_file_opening))
                            } else {
                                Icon(
                                    imageVector = Icons.Outlined.Visibility,
                                    contentDescription = null,
                                    modifier = Modifier.size(15.dp)
                                )
                                Text(stringResource(R.string.canvas_file_preview))
                            }
                        }
                    }

                    LiquidGlassButton(
                        onClick = { onDownloadFile(file) },
                        enabled = !isDownloading,
                        primary = true,
                        minHeight = 44.dp,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                        modifier = Modifier
                            .weight(1f)
                            .testTag("canvas_file_download_${file.fileId}")
                    ) {
                        if (isDownloading) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(15.dp),
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.onPrimary
                            )
                            Text(
                                text = if (progressPct != null && progressPct in 1..99) {
                                    "Downloading $progressPct%"
                                } else {
                                    "Downloading…"
                                },
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Outlined.Download,
                                contentDescription = null,
                                modifier = Modifier.size(15.dp)
                            )
                            Text(stringResource(R.string.canvas_file_download))
                        }
                    }
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = errorText.ifBlank {
                            if (!hasLocalCanvasToken) {
                                "Connect Canvas on this device to download files directly, or open in Canvas instead."
                            } else {
                                "Could not load this file inside DueToday. Open in Canvas instead."
                            }
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    if (safeFallback != null) {
                        LiquidGlassButton(
                            onClick = { onOpenUrl(safeFallback) },
                            primary = false,
                            minHeight = 44.dp,
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                            modifier = Modifier.testTag("canvas_file_fallback_${file.fileId}")
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                                contentDescription = null,
                                modifier = Modifier.size(15.dp)
                            )
                            Text(stringResource(R.string.detail_open_in_canvas))
                        }
                    }
                }
            }
        }
    }
}

/**
 * Reusable link cards for Google Slides/Docs/Drive and external websites inside assignments & Pages.
 * Never attaches or sends any Canvas token.
 */
@Composable
fun ExternalLinkCardsColumn(
    links: List<ExternalLinkCard>,
    onOpenUrl: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        links.forEach { link ->
            val iconVec = when (link.kind) {
                ExternalLinkKind.SLIDES, ExternalLinkKind.DOCS, ExternalLinkKind.SHEETS, ExternalLinkKind.FORMS ->
                    Icons.Outlined.Description
                ExternalLinkKind.DRIVE -> Icons.Outlined.Cloud
                ExternalLinkKind.VIDEO -> Icons.Outlined.PlayCircleOutline
                ExternalLinkKind.WEB -> Icons.Outlined.Link
            }
            val interaction = remember { MutableInteractionSource() }
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.56f),
                modifier = Modifier
                    .fillMaxWidth()
                    .pressScale(interaction, pressedScale = 0.985f)
                    .clip(RoundedCornerShape(16.dp))
                    .clickable(
                        interactionSource = interaction,
                        indication = ripple(),
                        onClick = { onOpenUrl(link.url) }
                    )
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(
                        imageVector = iconVec,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp)
                    )
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            text = link.title.ifBlank { link.siteName },
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = link.siteName,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Icon(
                        imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
        }
    }
}

/**
 * In-assignment Course Pages & Files Browser panel.
 * Scroll states are hoisted by caller so scrolling never flashes and scroll position is preserved
 * across View/Download/search re-renders. Friendly 404 empty states guide students to the other tab.
 */
@Composable
fun CourseResourcePanelContent(
    courseTitle: String,
    courseId: String,
    schoolHost: String,
    fallbackExternalUrl: String?,
    hasLocalCanvasToken: Boolean,
    panelState: CourseResourcePanelUiState,
    fileTransfers: Map<String, CanvasFileTransferState>,
    pagesListState: LazyListState,
    filesListState: LazyListState,
    onClosePanel: () -> Unit,
    onSwitchMode: (CourseResourceMode) -> Unit,
    onPagesQueryChange: (String) -> Unit,
    onFilesQueryChange: (String) -> Unit,
    onOpenPage: (CoursePageSummary) -> Unit,
    onBackToPagesList: () -> Unit,
    onDownloadFile: (CanvasFileItem) -> Unit,
    onPreviewFile: (CanvasFileItem, CanvasPreviewKind) -> Unit,
    onOpenUrl: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val cleanHost = schoolHost.trim().removePrefix("https://").removePrefix("http://").substringBefore("/")
    val pagesCanvasUrl = remember(cleanHost, courseId, fallbackExternalUrl) {
        if (cleanHost.isNotBlank() && courseId.toLongOrNull() != null) {
            "https://$cleanHost/courses/$courseId/pages"
        } else {
            fallbackExternalUrl
        }
    }
    val filesCanvasUrl = remember(cleanHost, courseId, fallbackExternalUrl) {
        if (cleanHost.isNotBlank() && courseId.toLongOrNull() != null) {
            "https://$cleanHost/courses/$courseId/files"
        } else {
            fallbackExternalUrl
        }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .navigationBarsPadding()
            .testTag("course_resource_panel")
    ) {
        // Fixed Header with Back to Assignment + Pages / Files switcher
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            LiquidGlassButton(
                onClick = onClosePanel,
                primary = false,
                minHeight = 44.dp,
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                modifier = Modifier.testTag("course_panel_back_to_assignment")
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp)
                )
                Text(stringResource(R.string.course_panel_back_to_assignment))
            }

            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                LiquidGlassButton(
                    onClick = { onSwitchMode(CourseResourceMode.PAGES) },
                    primary = panelState.mode == CourseResourceMode.PAGES,
                    minHeight = 44.dp,
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    modifier = Modifier.testTag("course_panel_tab_pages")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Description,
                        contentDescription = null,
                        modifier = Modifier.size(15.dp)
                    )
                    Text(stringResource(R.string.course_panel_pages))
                }
                LiquidGlassButton(
                    onClick = { onSwitchMode(CourseResourceMode.FILES) },
                    primary = panelState.mode == CourseResourceMode.FILES,
                    minHeight = 44.dp,
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    modifier = Modifier.testTag("course_panel_tab_files")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.AttachFile,
                        contentDescription = null,
                        modifier = Modifier.size(15.dp)
                    )
                    Text(stringResource(R.string.course_panel_files))
                }
            }
        }

        when (panelState.mode) {
            CourseResourceMode.PAGES -> {
                if (!panelState.activePageSlug.isNullOrBlank()) {
                    // Single Course Page Reader inside the panel
                    val pageScrollState = rememberScrollState()
                    val detail = panelState.activePageDetail
                    val pageUrl = detail?.htmlUrl?.takeIf { it.isNotBlank() } ?: pagesCanvasUrl

                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth()
                            .verticalScroll(pageScrollState)
                            .padding(horizontal = 20.dp, vertical = 8.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            LiquidGlassButton(
                                onClick = onBackToPagesList,
                                primary = false,
                                minHeight = 44.dp,
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                                modifier = Modifier.testTag("course_panel_all_pages")
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                                    contentDescription = null,
                                    modifier = Modifier.size(15.dp)
                                )
                                Text(stringResource(R.string.course_panel_all_pages))
                            }
                            if (!pageUrl.isNullOrBlank() && UrlSecurityValidator.isSafeExternalWebUrl(pageUrl)) {
                                LiquidGlassButton(
                                    onClick = { onOpenUrl(pageUrl) },
                                    primary = false,
                                    minHeight = 44.dp,
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                                        contentDescription = null,
                                        modifier = Modifier.size(15.dp)
                                    )
                                    Text(stringResource(R.string.detail_open_in_canvas))
                                }
                            }
                        }

                        if (panelState.activePageLoading) {
                            SkeletonTaskCard()
                            SkeletonTaskCard()
                        } else if (panelState.activePageError.isNotBlank()) {
                            HelpfulEmptyStateCard(
                                icon = Icons.Outlined.Description,
                                title = panelState.activePageTitle.ifBlank { "Course Page" },
                                body = panelState.activePageError,
                                primaryActionLabel = if (!pageUrl.isNullOrBlank()) stringResource(R.string.detail_open_in_canvas) else null,
                                primaryActionIcon = Icons.AutoMirrored.Outlined.OpenInNew,
                                onPrimaryAction = if (!pageUrl.isNullOrBlank()) ({ onOpenUrl(pageUrl) }) else null
                            )
                        } else if (detail != null) {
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
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(18.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Text(
                                        text = "COURSE PAGE · $courseTitle",
                                        style = MonoBadgeStyle,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                    Text(
                                        text = detail.title,
                                        style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    detail.updatedAtMillis?.let { updated ->
                                        Text(
                                            text = "Updated ${DueDateFormatter.formatShortDateTime(updated)}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    if (detail.bodyPlain.isNotBlank()) {
                                        SelectionContainer {
                                            Text(
                                                text = detail.bodyPlain,
                                                style = MaterialTheme.typography.bodyLarge,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                        }
                                    } else {
                                        Text(
                                            text = "This page has no text content yet.",
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }

                            if (detail.files.isNotEmpty()) {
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
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(16.dp),
                                        verticalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Text(
                                            text = "Files on this Page (${detail.files.size})",
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        detail.files.forEach { file ->
                                            CanvasFileRowCard(
                                                file = file,
                                                hasLocalCanvasToken = hasLocalCanvasToken,
                                                transferState = fileTransfers[file.fileId],
                                                fallbackCanvasUrl = pageUrl,
                                                onDownloadFile = onDownloadFile,
                                                onPreviewFile = onPreviewFile,
                                                onOpenUrl = onOpenUrl
                                            )
                                        }
                                    }
                                }
                            }

                            if (detail.links.isNotEmpty()) {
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
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(16.dp),
                                        verticalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Text(
                                            text = "Links on this Page (${detail.links.size})",
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        ExternalLinkCardsColumn(
                                            links = detail.links,
                                            onOpenUrl = onOpenUrl
                                        )
                                    }
                                }
                            }
                        }
                        Spacer(modifier = Modifier.height(16.dp))
                    }
                } else {
                    // Course Pages List
                    val filteredPages = remember(panelState.pages, panelState.pagesQuery) {
                        val q = panelState.pagesQuery.trim()
                        if (q.isEmpty()) panelState.pages
                        else panelState.pages.filter {
                            it.title.contains(q, ignoreCase = true) || it.slug.contains(q, ignoreCase = true)
                        }
                    }

                    LazyColumn(
                        state = pagesListState,
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 8.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        item(key = "pages_header") {
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = "$courseTitle · Pages",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onBackground
                                )
                                Text(
                                    text = stringResource(R.string.course_panel_pages_subtitle),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }

                        if (!panelState.pagesDisabled && panelState.pages.size > 3) {
                            item(key = "pages_search") {
                                OutlinedTextField(
                                    value = panelState.pagesQuery,
                                    onValueChange = onPagesQueryChange,
                                    placeholder = { Text(stringResource(R.string.course_panel_search_pages)) },
                                    leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                                    trailingIcon = {
                                        if (panelState.pagesQuery.isNotEmpty()) {
                                            IconButton(
                                                onClick = { onPagesQueryChange("") },
                                                modifier = Modifier.minimumInteractiveComponentSize()
                                            ) {
                                                Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.cd_clear_search))
                                            }
                                        }
                                    },
                                    singleLine = true,
                                    shape = RoundedCornerShape(16.dp),
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }

                        when {
                            panelState.pagesLoading -> {
                                items(count = 4, key = { "pages_skel_$it" }) { SkeletonTaskCard() }
                            }

                            panelState.pagesDisabled -> {
                                item(key = "pages_disabled_404") {
                                    HelpfulEmptyStateCard(
                                        icon = Icons.Outlined.Description,
                                        title = stringResource(R.string.course_panel_pages_disabled_title),
                                        body = stringResource(R.string.course_panel_pages_disabled_body),
                                        primaryActionLabel = stringResource(R.string.course_panel_switch_to_files),
                                        primaryActionIcon = Icons.Outlined.FolderOpen,
                                        onPrimaryAction = { onSwitchMode(CourseResourceMode.FILES) },
                                        primaryActionTestTag = "pages_404_switch_to_files",
                                        secondaryActionLabel = if (!pagesCanvasUrl.isNullOrBlank()) {
                                            stringResource(R.string.detail_open_in_canvas)
                                        } else null,
                                        secondaryActionIcon = Icons.AutoMirrored.Outlined.OpenInNew,
                                        onSecondaryAction = if (!pagesCanvasUrl.isNullOrBlank()) {
                                            { onOpenUrl(pagesCanvasUrl) }
                                        } else null
                                    )
                                }
                            }

                            panelState.pagesError.isNotBlank() -> {
                                item(key = "pages_error") {
                                    HelpfulEmptyStateCard(
                                        icon = Icons.Outlined.Description,
                                        title = stringResource(R.string.course_panel_pages_error_title),
                                        body = panelState.pagesError,
                                        primaryActionLabel = if (!pagesCanvasUrl.isNullOrBlank()) {
                                            stringResource(R.string.detail_open_in_canvas)
                                        } else null,
                                        primaryActionIcon = Icons.AutoMirrored.Outlined.OpenInNew,
                                        onPrimaryAction = if (!pagesCanvasUrl.isNullOrBlank()) {
                                            { onOpenUrl(pagesCanvasUrl) }
                                        } else null
                                    )
                                }
                            }

                            filteredPages.isEmpty() -> {
                                item(key = "pages_empty") {
                                    HelpfulEmptyStateCard(
                                        icon = Icons.Outlined.Description,
                                        title = if (panelState.pagesQuery.isNotBlank()) {
                                            "No Pages match \"${panelState.pagesQuery.trim()}\""
                                        } else {
                                            stringResource(R.string.course_panel_pages_empty_title)
                                        },
                                        body = if (panelState.pagesQuery.isNotBlank()) {
                                            "Try another keyword or clear your search."
                                        } else {
                                            stringResource(R.string.course_panel_pages_empty_body)
                                        },
                                        primaryActionLabel = if (panelState.pagesQuery.isNotBlank()) {
                                            stringResource(R.string.workspace_search_clear_cta)
                                        } else {
                                            stringResource(R.string.course_panel_switch_to_files)
                                        },
                                        onPrimaryAction = {
                                            if (panelState.pagesQuery.isNotBlank()) onPagesQueryChange("")
                                            else onSwitchMode(CourseResourceMode.FILES)
                                        }
                                    )
                                }
                            }

                            else -> {
                                items(items = filteredPages, key = { "course_page_${it.slug}" }) { page ->
                                    val interaction = remember { MutableInteractionSource() }
                                    Surface(
                                        shape = RoundedCornerShape(18.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.56f),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .pressScale(interaction, pressedScale = 0.988f)
                                            .clip(RoundedCornerShape(18.dp))
                                            .clickable(
                                                interactionSource = interaction,
                                                indication = ripple(),
                                                onClick = { onOpenPage(page) }
                                            )
                                            .testTag("course_page_row_${page.slug}")
                                    ) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(horizontal = 14.dp, vertical = 14.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Outlined.Description,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(20.dp)
                                            )
                                            Column(
                                                modifier = Modifier.weight(1f),
                                                verticalArrangement = Arrangement.spacedBy(2.dp)
                                            ) {
                                                Text(
                                                    text = page.title,
                                                    style = MaterialTheme.typography.titleSmall,
                                                    color = MaterialTheme.colorScheme.onSurface,
                                                    maxLines = 2,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                val meta = buildString {
                                                    if (page.frontPage) append("Front Page")
                                                    page.updatedAtMillis?.let { ms ->
                                                        if (isNotEmpty()) append(" · ")
                                                        append("Updated ${DueDateFormatter.formatShortDateTime(ms)}")
                                                    }
                                                }
                                                if (meta.isNotEmpty()) {
                                                    Text(
                                                        text = meta,
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        item(key = "pages_bottom_spacer") { Spacer(modifier = Modifier.height(16.dp)) }
                    }
                }
            }

            CourseResourceMode.FILES -> {
                val filteredFiles = remember(panelState.files, panelState.filesQuery) {
                    val q = panelState.filesQuery.trim()
                    if (q.isEmpty()) panelState.files
                    else panelState.files.filter {
                        it.displayName.contains(q, ignoreCase = true) ||
                            it.filename.contains(q, ignoreCase = true)
                    }
                }

                LazyColumn(
                    state = filesListState,
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth(),
                    contentPadding = PaddingValues(horizontal = 20.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    item(key = "files_header") {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "$courseTitle · Files",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onBackground
                            )
                            Text(
                                text = stringResource(R.string.course_panel_files_subtitle),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    if (!panelState.filesDisabled && (panelState.files.isNotEmpty() || panelState.filesQuery.isNotEmpty())) {
                        item(key = "files_search") {
                            OutlinedTextField(
                                value = panelState.filesQuery,
                                onValueChange = onFilesQueryChange,
                                placeholder = { Text(stringResource(R.string.course_panel_search_files)) },
                                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                                trailingIcon = {
                                    if (panelState.filesQuery.isNotEmpty()) {
                                        IconButton(
                                            onClick = { onFilesQueryChange("") },
                                            modifier = Modifier.minimumInteractiveComponentSize()
                                        ) {
                                            Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.cd_clear_search))
                                        }
                                    }
                                },
                                singleLine = true,
                                shape = RoundedCornerShape(16.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("course_files_search_input")
                            )
                        }
                    }

                    when {
                        panelState.filesLoading -> {
                            items(count = 4, key = { "files_skel_$it" }) { SkeletonTaskCard() }
                        }

                        panelState.filesDisabled -> {
                            item(key = "files_disabled_404") {
                                HelpfulEmptyStateCard(
                                    icon = Icons.Outlined.FolderOpen,
                                    title = stringResource(R.string.course_panel_files_disabled_title),
                                    body = stringResource(R.string.course_panel_files_disabled_body),
                                    primaryActionLabel = stringResource(R.string.course_panel_switch_to_pages),
                                    primaryActionIcon = Icons.Outlined.Description,
                                    onPrimaryAction = { onSwitchMode(CourseResourceMode.PAGES) },
                                    primaryActionTestTag = "files_404_switch_to_pages",
                                    secondaryActionLabel = if (!filesCanvasUrl.isNullOrBlank()) {
                                        stringResource(R.string.detail_open_in_canvas)
                                    } else null,
                                    secondaryActionIcon = Icons.AutoMirrored.Outlined.OpenInNew,
                                    onSecondaryAction = if (!filesCanvasUrl.isNullOrBlank()) {
                                        { onOpenUrl(filesCanvasUrl) }
                                    } else null
                                )
                            }
                        }

                        panelState.filesError.isNotBlank() -> {
                            item(key = "files_error") {
                                HelpfulEmptyStateCard(
                                    icon = Icons.Outlined.FolderOpen,
                                    title = stringResource(R.string.course_panel_files_error_title),
                                    body = panelState.filesError,
                                    primaryActionLabel = if (!filesCanvasUrl.isNullOrBlank()) {
                                        stringResource(R.string.detail_open_in_canvas)
                                    } else null,
                                    primaryActionIcon = Icons.AutoMirrored.Outlined.OpenInNew,
                                    onPrimaryAction = if (!filesCanvasUrl.isNullOrBlank()) {
                                        { onOpenUrl(filesCanvasUrl) }
                                    } else null
                                )
                            }
                        }

                        filteredFiles.isEmpty() -> {
                            item(key = "files_empty") {
                                HelpfulEmptyStateCard(
                                    icon = Icons.Outlined.FolderOpen,
                                    title = if (panelState.filesQuery.isNotBlank()) {
                                        "No files match \"${panelState.filesQuery.trim()}\""
                                    } else {
                                        stringResource(R.string.course_panel_files_empty_title)
                                    },
                                    body = if (panelState.filesQuery.isNotBlank()) {
                                        "Try another file name or clear your search."
                                    } else {
                                        stringResource(R.string.course_panel_files_empty_body)
                                    },
                                    primaryActionLabel = if (panelState.filesQuery.isNotBlank()) {
                                        stringResource(R.string.workspace_search_clear_cta)
                                    } else {
                                        stringResource(R.string.course_panel_switch_to_pages)
                                    },
                                    onPrimaryAction = {
                                        if (panelState.filesQuery.isNotBlank()) onFilesQueryChange("")
                                        else onSwitchMode(CourseResourceMode.PAGES)
                                    }
                                )
                            }
                        }

                        else -> {
                            items(items = filteredFiles, key = { "course_file_${it.fileId}" }) { file ->
                                CanvasFileRowCard(
                                    file = file,
                                    hasLocalCanvasToken = hasLocalCanvasToken,
                                    transferState = fileTransfers[file.fileId],
                                    fallbackCanvasUrl = filesCanvasUrl,
                                    onDownloadFile = onDownloadFile,
                                    onPreviewFile = onPreviewFile,
                                    onOpenUrl = onOpenUrl
                                )
                            }
                        }
                    }

                    item(key = "files_bottom_spacer") { Spacer(modifier = Modifier.height(16.dp)) }
                }
            }
        }
    }
}
