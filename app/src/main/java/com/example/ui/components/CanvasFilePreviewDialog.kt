package com.example.ui.components

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color as AndroidColor
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.R
import com.example.data.remote.CanvasPreviewKind
import com.example.data.repository.DownloadedCanvasFile
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassButton
import com.example.ui.theme.LiquidGlassIconButton
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.liquidGlassSurface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

private const val MAX_PREVIEW_PDF_PAGES = 24
private const val MAX_PREVIEW_BITMAP_EDGE_PX = 1800

/**
 * Native in-app preview dialog for Canvas PDF and image files.
 * Renders PDFs natively via Android's PdfRenderer and images via bounded BitmapFactory
 * without WebView/CSP issues or leaking any Canvas tokens.
 */
@Composable
fun CanvasFilePreviewDialog(
    downloadedFile: DownloadedCanvasFile,
    previewKind: CanvasPreviewKind,
    onDismiss: () -> Unit,
    onDownloadOrSave: () -> Unit,
    onOpenExternally: () -> Unit
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            dismissOnBackPress = true,
            dismissOnClickOutside = false
        )
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color.Black.copy(alpha = 0.88f))
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(12.dp)
                .testTag("canvas_file_preview_dialog")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(24.dp),
                        style = GlassSurfaceStyle.SHEET,
                        cornerRadiusDp = 24.dp,
                        elevation = 6.dp
                    )
            ) {
                // Fixed Top Header
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = downloadedFile.displayName,
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = if (previewKind == CanvasPreviewKind.PDF) "PDF Preview" else "Image Preview",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    LiquidGlassButton(
                        onClick = onDownloadOrSave,
                        primary = true,
                        minHeight = 44.dp,
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                        modifier = Modifier.testTag("preview_download_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Download,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(stringResource(R.string.canvas_file_download))
                    }

                    LiquidGlassIconButton(
                        onClick = onDismiss,
                        modifier = Modifier.testTag("preview_close_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Close,
                            contentDescription = stringResource(R.string.canvas_preview_close_cd),
                            tint = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }

                // Body Viewer
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    contentAlignment = Alignment.Center
                ) {
                    when (previewKind) {
                        CanvasPreviewKind.PDF -> NativePdfPreviewBody(
                            file = downloadedFile.localFile,
                            onOpenExternally = onOpenExternally
                        )
                        CanvasPreviewKind.IMAGE -> NativeImagePreviewBody(
                            file = downloadedFile.localFile,
                            displayName = downloadedFile.displayName,
                            onOpenExternally = onOpenExternally
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun NativePdfPreviewBody(
    file: File,
    onOpenExternally: () -> Unit
) {
    var pages by remember(file.absolutePath) { mutableStateOf<List<Bitmap>>(emptyList()) }
    var totalPages by remember(file.absolutePath) { mutableStateOf(0) }
    var isLoading by remember(file.absolutePath) { mutableStateOf(true) }
    var loadError by remember(file.absolutePath) { mutableStateOf<String?>(null) }
    val listState = rememberLazyListState()

    LaunchedEffect(file.absolutePath) {
        isLoading = true
        loadError = null
        val result = withContext(Dispatchers.IO) {
            renderPdfPagesSafe(file)
        }
        result.fold(
            onSuccess = { (rendered, count) ->
                pages = rendered
                totalPages = count
                isLoading = false
            },
            onFailure = { err ->
                loadError = err.localizedMessage ?: "Could not render this PDF inside DueToday."
                isLoading = false
            }
        )
    }

    DisposableEffect(file.absolutePath) {
        onDispose {
            pages.forEach { bmp ->
                if (!bmp.isRecycled) bmp.recycle()
            }
        }
    }

    when {
        isLoading -> Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            CircularProgressIndicator()
            Text(
                text = "Rendering PDF…",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        loadError != null || pages.isEmpty() -> HelpfulEmptyStateCard(
            icon = Icons.AutoMirrored.Outlined.OpenInNew,
            title = "Preview unavailable",
            body = loadError ?: "Could not preview this PDF inside DueToday.",
            primaryActionLabel = "Open externally",
            primaryActionIcon = Icons.AutoMirrored.Outlined.OpenInNew,
            onPrimaryAction = onOpenExternally
        )

        else -> LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            contentPadding = PaddingValues(bottom = 12.dp)
        ) {
            item(key = "pdf_page_count") {
                Text(
                    text = if (totalPages > pages.size) {
                        "Showing first ${pages.size} of $totalPages pages · Tap Download for full PDF"
                    } else {
                        "$totalPages ${if (totalPages == 1) "page" else "pages"}"
                    },
                    style = MonoBadgeStyle,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 4.dp)
                )
            }
            itemsIndexed(
                items = pages,
                key = { idx, _ -> "pdf_page_$idx" }
            ) { idx, bitmap ->
                val aspect = (bitmap.width.toFloat() / bitmap.height.coerceAtLeast(1).toFloat()).coerceIn(0.4f, 2.5f)
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color.White,
                    shadowElevation = 2.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Box {
                        Image(
                            bitmap = bitmap.asImageBitmap(),
                            contentDescription = "Page ${idx + 1}",
                            contentScale = ContentScale.FillWidth,
                            modifier = Modifier
                                .fillMaxWidth()
                                .aspectRatio(aspect)
                        )
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = Color.Black.copy(alpha = 0.58f),
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(8.dp)
                        ) {
                            Text(
                                text = "${idx + 1} / $totalPages",
                                style = MonoBadgeStyle,
                                color = Color.White,
                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp)
                            )
                        }
                    }
                }
            }
            item(key = "pdf_bottom_spacer") {
                Spacer(modifier = Modifier.height(6.dp))
            }
        }
    }
}

@Composable
private fun NativeImagePreviewBody(
    file: File,
    displayName: String,
    onOpenExternally: () -> Unit
) {
    var bitmap by remember(file.absolutePath) { mutableStateOf<Bitmap?>(null) }
    var isLoading by remember(file.absolutePath) { mutableStateOf(true) }
    var scale by remember(file.absolutePath) { mutableFloatStateOf(1f) }
    val transformState = rememberTransformableState { zoomChange, _, _ ->
        scale = (scale * zoomChange).coerceIn(1f, 4f)
    }

    LaunchedEffect(file.absolutePath) {
        isLoading = true
        bitmap = withContext(Dispatchers.IO) { decodeBoundedBitmap(file) }
        isLoading = false
    }

    DisposableEffect(file.absolutePath) {
        onDispose {
            bitmap?.let { if (!it.isRecycled) it.recycle() }
        }
    }

    when {
        isLoading -> CircularProgressIndicator()
        bitmap == null -> HelpfulEmptyStateCard(
            icon = Icons.AutoMirrored.Outlined.OpenInNew,
            title = "Image preview unavailable",
            body = "Could not decode this image inside DueToday.",
            primaryActionLabel = "Open externally",
            primaryActionIcon = Icons.AutoMirrored.Outlined.OpenInNew,
            onPrimaryAction = onOpenExternally
        )
        else -> Box(
            modifier = Modifier
                .fillMaxSize()
                .clip(RoundedCornerShape(16.dp))
                .transformable(state = transformState),
            contentAlignment = Alignment.Center
        ) {
            Image(
                bitmap = bitmap!!.asImageBitmap(),
                contentDescription = displayName,
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .fillMaxSize()
                    .graphicsLayer {
                        scaleX = scale
                        scaleY = scale
                    }
            )
        }
    }
}

internal fun renderPdfPagesSafe(file: File): Result<Pair<List<Bitmap>, Int>> = runCatching {
    val pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    pfd.use { descriptor ->
        PdfRenderer(descriptor).use { renderer ->
            val total = renderer.pageCount
            val renderCount = total.coerceAtMost(MAX_PREVIEW_PDF_PAGES)
            val result = ArrayList<Bitmap>(renderCount)
            for (i in 0 until renderCount) {
                renderer.openPage(i).use { page ->
                    val maxEdge = maxOf(page.width, page.height).coerceAtLeast(1)
                    val targetScale = (1280f / maxEdge.toFloat()).coerceIn(1f, 2.2f)
                    val w = (page.width * targetScale).toInt().coerceIn(200, MAX_PREVIEW_BITMAP_EDGE_PX)
                    val h = (page.height * targetScale).toInt().coerceIn(200, MAX_PREVIEW_BITMAP_EDGE_PX)
                    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                    bmp.eraseColor(AndroidColor.WHITE)
                    page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    result.add(bmp)
                }
            }
            result to total
        }
    }
}

internal fun decodeBoundedBitmap(file: File): Bitmap? = runCatching {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    var sample = 1
    while (bounds.outWidth / sample > MAX_PREVIEW_BITMAP_EDGE_PX ||
        bounds.outHeight / sample > MAX_PREVIEW_BITMAP_EDGE_PX
    ) {
        sample *= 2
    }
    val opts = BitmapFactory.Options().apply { inSampleSize = sample }
    BitmapFactory.decodeFile(file.absolutePath, opts)
}.getOrNull()
