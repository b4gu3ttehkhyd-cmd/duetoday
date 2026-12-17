package com.example.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.util.Log
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.util.UUID
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

private const val TAG = "ScheduleExtractor"
private const val MAX_IMAGE_DIMENSION_PX = 2048
private const val MAX_OCR_EDGE_PX = 2400
private const val MAX_OCR_PIXELS = 4_500_000L
private const val MAX_SCREENSHOT_BYTES = 15L * 1024L * 1024L // 15 MB per screenshot
private const val OCR_PER_IMAGE_TIMEOUT_MS = 30_000L

data class ExtractedClassDraft(
    val id: String = UUID.randomUUID().toString(),
    val className: String,
    val courseCode: String,
    val location: String,
    val instructor: String,
    val daysOfWeek: Set<Int>,
    val startMinuteOfDay: Int,
    val endMinuteOfDay: Int,
    val colorIndex: Int,
    val selected: Boolean = true
)

data class ScheduleExtractionResult(
    val sourceHint: String,
    val notes: String,
    val classes: List<ExtractedClassDraft>
)

private data class OcrBoxLine(
    val text: String,
    val x0: Float,
    val y0: Float,
    val x1: Float,
    val y1: Float
) {
    val cx: Float get() = (x0 + x1) / 2f
    val cy: Float get() = (y0 + y1) / 2f
    val h: Float get() = max(8f, y1 - y0)
}

private data class ParsedTimeRange(
    val startMin: Int,
    val endMin: Int,
    val matchedText: String
)

private data class SideTimeSlot(
    val cy: Float,
    val y0: Float,
    val startMin: Int,
    var endMin: Int?
)

private data class RawSessionDraft(
    val className: String,
    val courseCode: String,
    val location: String,
    val instructor: String,
    val daysOfWeek: List<Int>,
    val startMinuteOfDay: Int,
    val endMinuteOfDay: Int
)

/**
 * 100% Free, On-Device Schedule Screenshot Extractor powered by Google ML Kit Text Recognition
 * + Spatial Bounding-Box Timetable Grid Reconstructor.
 * Zero Gemini API calls. Zero cloud billing. Works completely offline.
 */
class ScheduleScreenshotExtractor(private val appContext: Context) {

    private val recognizer by lazy {
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    }

    suspend fun decodeScreenshots(uris: List<Uri>): List<Bitmap> = withContext(Dispatchers.IO) {
        val decoded = mutableListOf<Bitmap>()
        for (uri in uris.take(5)) {
            validateScreenshotUri(uri)
            val bmp = decodeHighClarityBitmap(uri)
                ?: throw IllegalArgumentException(
                    "Couldn't read one of the selected images. Choose a clear PNG, JPG, WebP, or HEIC screenshot (up to 15 MB)."
                )
            decoded.add(bmp)
        }
        decoded
    }

    private fun validateScreenshotUri(uri: Uri) {
        val mime = appContext.contentResolver.getType(uri)?.lowercase().orEmpty()
        if (mime.isNotBlank() && !mime.startsWith("image/")) {
            throw IllegalArgumentException("Unsupported file format ($mime). Please choose a PNG, JPG, WebP, or HEIC image (up to 15 MB).")
        }
        val isHeic = mime == "image/heic" || mime == "image/heif"
        if (isHeic && Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            throw IllegalArgumentException("HEIC/HEIF images aren't supported on this Android version. Please save or screenshot as PNG or JPG.")
        }
        val sizeBytes = queryUriSizeBytes(uri)
        if (sizeBytes != null) {
            if (sizeBytes <= 0L) {
                throw IllegalArgumentException("The selected image file is empty or unreadable.")
            }
            if (sizeBytes > MAX_SCREENSHOT_BYTES) {
                val mb = String.format(java.util.Locale.US, "%.1f", sizeBytes / (1024.0 * 1024.0))
                throw IllegalArgumentException("Selected screenshot is $mb MB. Images must be 15 MB or smaller.")
            }
        }
    }

    private fun queryUriSizeBytes(uri: Uri): Long? {
        runCatching {
            appContext.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { cursor ->
                val sizeCol = cursor.getColumnIndex(OpenableColumns.SIZE)
                if (sizeCol >= 0 && cursor.moveToFirst() && !cursor.isNull(sizeCol)) {
                    val v = cursor.getLong(sizeCol)
                    if (v >= 0L) return v
                }
            }
        }
        return runCatching {
            appContext.contentResolver.openAssetFileDescriptor(uri, "r")?.use { afd ->
                afd.length.takeIf { it >= 0L }
            }
        }.getOrNull()
    }

    suspend fun extractSchedule(bitmaps: List<Bitmap>): ScheduleExtractionResult = withContext(Dispatchers.Default) {
        if (bitmaps.isEmpty()) {
            throw IllegalArgumentException("No readable screenshots were selected.")
        }

        val allSessions = mutableListOf<RawSessionDraft>()
        val notes = LinkedHashSet<String>()

        for (rawBitmap in bitmaps.take(5)) {
            val enhanced = preprocessBitmapForOcr(rawBitmap)
            try {
                val visionText = withTimeout(OCR_PER_IMAGE_TIMEOUT_MS) {
                    recognizeTextOnDevice(enhanced)
                }
                val ocrLines = extractTightLinesFromMlKit(visionText)
                val reconstructed = reconstructScheduleFromOcrLines(
                    ocrLines = ocrLines,
                    imageWidth = enhanced.width.toFloat(),
                    imageHeight = enhanced.height.toFloat()
                )
                allSessions.addAll(reconstructed.first)
                if (reconstructed.second.isNotBlank()) {
                    notes.add(reconstructed.second)
                }
            } finally {
                if (enhanced !== rawBitmap && !enhanced.isRecycled) {
                    enhanced.recycle()
                }
            }
        }

        val finalized = finalizeSessions(
            sessions = allSessions,
            sourceHint = "On-Device OCR (Free)",
            notes = notes.joinToString(" ").ifBlank {
                if (allSessions.isNotEmpty()) {
                    "Scanned 100% on-device with zero AI fees. Tap any class to fine-tune before importing."
                } else {
                    "No timetable grid could be read from this screenshot. Try cropping closer to the schedule table with weekday headers visible."
                }
            }
        )
        finalized
    }

    private suspend fun recognizeTextOnDevice(bitmap: Bitmap): Text =
        suspendCancellableCoroutine { cont ->
            val inputImage = InputImage.fromBitmap(bitmap, 0)
            recognizer.process(inputImage)
                .addOnSuccessListener { visionText ->
                    if (cont.isActive) cont.resume(visionText)
                }
                .addOnFailureListener { err ->
                    if (cont.isActive) cont.resumeWithException(err)
                }
        }

    /**
     * Enhances contrast and automatically inverts dark-mode screenshots to crisp dark-on-light
     * grayscale so ML Kit reads tiny timetable room codes and time ranges with maximum accuracy.
     */
    private fun preprocessBitmapForOcr(src: Bitmap): Bitmap {
        return try {
            val srcW = src.width
            val srcH = src.height
            val (targetW, targetH) = computeBoundedOcrDimensions(srcW, srcH)
            val working = if (targetW != srcW || targetH != srcH) {
                Bitmap.createScaledBitmap(src, targetW, targetH, true)
            } else {
                src.copy(Bitmap.Config.ARGB_8888, true) ?: return src
            }

            val w = working.width
            val h = working.height
            val pixels = IntArray(w * h)
            working.getPixels(pixels, 0, w, 0, 0, w, h)

            var lumSum = 0L
            var sampleCount = 0L
            var idx = 0
            while (idx < pixels.size) {
                val p = pixels[idx]
                val r = (p shr 16) and 0xFF
                val g = (p shr 8) and 0xFF
                val b = p and 0xFF
                lumSum += (299L * r + 587L * g + 114L * b) / 1000L
                sampleCount += 1L
                idx += 16
            }
            val isDark = sampleCount > 0 && (lumSum / sampleCount) < 118L

            for (i in pixels.indices) {
                val p = pixels[i]
                val r = (p shr 16) and 0xFF
                val g = (p shr 8) and 0xFF
                val b = p and 0xFF
                var lum = (0.299f * r + 0.587f * g + 0.114f * b)
                if (isDark) lum = 255f - lum
                val stretched = ((lum - 128f) * 1.4f + 134f).roundToInt().coerceIn(0, 255)
                pixels[i] = (0xFF shl 24) or (stretched shl 16) or (stretched shl 8) or stretched
            }
            working.setPixels(pixels, 0, w, 0, 0, w, h)
            working
        } catch (e: Exception) {
            Log.w(TAG, "Bitmap preprocessing fallback to original: ${e.message}")
            src
        }
    }

    /**
     * Groups ML Kit word-level Elements into tight horizontal runs (gap <= 1.85 * lineHeight)
     * so adjacent weekday columns on the same horizontal row never merge into one wide box.
     */
    private fun extractTightLinesFromMlKit(visionText: Text): List<OcrBoxLine> {
        val elements = mutableListOf<OcrBoxLine>()
        for (block in visionText.textBlocks) {
            for (line in block.lines) {
                if (line.elements.isNotEmpty()) {
                    for (el in line.elements) {
                        val rect = el.boundingBox ?: continue
                        val txt = el.text.trim()
                        if (txt.isEmpty() || rect.width() <= 0 || rect.height() <= 0) continue
                        elements.add(
                            OcrBoxLine(
                                text = txt,
                                x0 = rect.left.toFloat(),
                                y0 = rect.top.toFloat(),
                                x1 = rect.right.toFloat(),
                                y1 = rect.bottom.toFloat()
                            )
                        )
                    }
                } else {
                    val rect = line.boundingBox ?: continue
                    val txt = line.text.trim()
                    if (txt.isEmpty() || rect.width() <= 0 || rect.height() <= 0) continue
                    elements.add(
                        OcrBoxLine(
                            text = txt,
                            x0 = rect.left.toFloat(),
                            y0 = rect.top.toFloat(),
                            x1 = rect.right.toFloat(),
                            y1 = rect.bottom.toFloat()
                        )
                    )
                }
            }
        }
        if (elements.isEmpty()) return emptyList()

        elements.sortWith(compareBy<OcrBoxLine>({ it.y0 }, { it.x0 }))

        data class WordRow(var cy: Float, var h: Float, val words: MutableList<OcrBoxLine>)
        val rows = mutableListOf<WordRow>()
        for (w in elements) {
            var placed = false
            val startIdx = max(0, rows.size - 12)
            for (r in rows.lastIndex downTo startIdx) {
                val row = rows[r]
                if (abs(w.cy - row.cy) <= max(w.h, row.h) * 0.65f) {
                    row.words.add(w)
                    row.cy = (row.cy * (row.words.size - 1) + w.cy) / row.words.size
                    row.h = max(row.h, w.h)
                    placed = true
                    break
                }
            }
            if (!placed) {
                rows.add(WordRow(w.cy, w.h, mutableListOf(w)))
            }
        }

        val out = mutableListOf<OcrBoxLine>()
        for (row in rows) {
            row.words.sortBy { it.x0 }
            var run = mutableListOf(row.words.first())
            for (i in 1 until row.words.size) {
                val prev = run.last()
                val curr = row.words[i]
                val gap = curr.x0 - prev.x1
                val maxGap = max(20f, max(prev.h, curr.h) * 1.85f)
                if (gap > maxGap) {
                    out.add(mergeWordRun(run))
                    run = mutableListOf(curr)
                } else {
                    run.add(curr)
                }
            }
            out.add(mergeWordRun(run))
        }
        return out
    }

    private fun mergeWordRun(run: List<OcrBoxLine>): OcrBoxLine {
        return OcrBoxLine(
            text = run.joinToString(" ") { it.text },
            x0 = run.minOf { it.x0 },
            y0 = run.minOf { it.y0 },
            x1 = run.maxOf { it.x1 },
            y1 = run.maxOf { it.y1 }
        )
    }

    private fun reconstructScheduleFromOcrLines(
        ocrLines: List<OcrBoxLine>,
        imageWidth: Float,
        imageHeight: Float
    ): Pair<List<RawSessionDraft>, String> {
        if (ocrLines.isEmpty()) return Pair(emptyList(), "")

        val dayCandidates = ocrLines.mapNotNull { line ->
            val day = detectWeekdayExact(line.text) ?: return@mapNotNull null
            day to line
        }

        // Find horizontal header row with the most distinct weekdays
        var headerRow = emptyList<Pair<Int, OcrBoxLine>>()
        for ((_, anchor) in dayCandidates) {
            val tol = max(28f, anchor.h * 2.2f)
            val band = dayCandidates.filter { abs(it.second.cy - anchor.cy) <= tol }
            val unique = LinkedHashMap<Int, OcrBoxLine>()
            for ((day, box) in band) {
                val existing = unique[day]
                if (existing == null || box.x0 < existing.x0) {
                    unique[day] = box
                }
            }
            if (unique.size > headerRow.size) {
                headerRow = unique.entries.map { it.key to it.value }
            }
        }
        headerRow = headerRow.sortedBy { it.second.cx }

        val headerBottomY = if (headerRow.size >= 2) headerRow.maxOf { it.second.y1 } else 0f
        val colSpacing = if (headerRow.size >= 2) {
            (headerRow.last().second.cx - headerRow.first().second.cx) / max(1, headerRow.size - 1).toFloat()
        } else {
            imageWidth / 5f
        }
        val leftAxisCutoffX = if (headerRow.size >= 2) {
            max(0f, headerRow.first().second.cx - colSpacing * 0.55f)
        } else {
            imageWidth * 0.14f
        }

        // Optional left-side time-axis ticks
        val sideTimeSlots = mutableListOf<SideTimeSlot>()
        for (line in ocrLines) {
            if (line.y0 < headerBottomY - 10f) continue
            if (line.cx <= leftAxisCutoffX) {
                val range = parseTimeRangeFromText(line.text)
                if (range != null) {
                    sideTimeSlots.add(SideTimeSlot(line.cy, line.y0, range.startMin, range.endMin))
                } else {
                    val single = parseSingleTimeMinutes(line.text)
                    if (single != null) {
                        sideTimeSlots.add(SideTimeSlot(line.cy, line.y0, single, null))
                    }
                }
            }
        }
        sideTimeSlots.sortBy { it.cy }
        for (i in sideTimeSlots.indices) {
            if (sideTimeSlots[i].endMin == null) {
                val next = sideTimeSlots.getOrNull(i + 1)
                sideTimeSlots[i].endMin = if (
                    next != null &&
                    next.startMin > sideTimeSlots[i].startMin &&
                    next.startMin - sideTimeSlots[i].startMin <= 120
                ) {
                    next.startMin
                } else {
                    min(1439, sideTimeSlots[i].startMin + 45)
                }
            }
        }

        val sessions = mutableListOf<RawSessionDraft>()

        if (headerRow.size >= 2) {
            data class DayColumn(val day: Int, val left: Float, val right: Float, val lines: MutableList<OcrBoxLine>)
            val columns = headerRow.mapIndexed { idx, (day, hdr) ->
                val left = if (idx == 0) {
                    max(leftAxisCutoffX, hdr.cx - colSpacing * 0.52f)
                } else {
                    (headerRow[idx - 1].second.cx + hdr.cx) / 2f
                }
                val right = if (idx == headerRow.lastIndex) {
                    min(imageWidth, hdr.cx + colSpacing * 0.58f)
                } else {
                    (hdr.cx + headerRow[idx + 1].second.cx) / 2f
                }
                DayColumn(day, left, right, mutableListOf())
            }

            for (line in ocrLines) {
                if (line.cy <= headerBottomY + 4f) continue
                if (line.cx <= leftAxisCutoffX) continue
                if ((line.x1 - line.x0) > colSpacing * 1.45f) continue
                val col = columns.firstOrNull { line.cx >= it.left && line.cx <= it.right }
                col?.lines?.add(line)
            }

            for (col in columns) {
                if (col.lines.isEmpty()) continue
                col.lines.sortWith(compareBy<OcrBoxLine>({ it.y0 }, { it.x0 }))
                val sortedHeights = col.lines.map { it.h }.sorted()
                val medianH = sortedHeights[sortedHeights.size / 2]
                val cardGapThreshold = max(medianH * 1.35f, imageHeight * 0.018f)

                val cards = mutableListOf<List<OcrBoxLine>>()
                var current = mutableListOf<OcrBoxLine>()
                var currentHasTime = false

                for (line in col.lines) {
                    val hasTime = parseTimeRangeFromText(line.text) != null
                    val prev = current.lastOrNull()
                    val gap = if (prev != null) line.y0 - prev.y1 else 0f
                    if (current.isNotEmpty() && (gap > cardGapThreshold || (hasTime && currentHasTime))) {
                        cards.add(current)
                        current = mutableListOf()
                        currentHasTime = false
                    }
                    current.add(line)
                    if (hasTime) currentHasTime = true
                }
                if (current.isNotEmpty()) cards.add(current)

                val splitCards = mutableListOf<List<OcrBoxLine>>()
                for (card in cards) {
                    val timeIndices = card.mapIndexedNotNull { idx, l ->
                        if (parseTimeRangeFromText(l.text) != null) idx else null
                    }
                    if (timeIndices.size <= 1) {
                        splitCards.add(card)
                    } else {
                        var startIdx = 0
                        for (t in 0 until timeIndices.lastIndex) {
                            var endIdx = timeIndices[t]
                            while (
                                endIdx + 1 < timeIndices[t + 1] &&
                                (ROOM_EXACT_RE.matches(card[endIdx + 1].text) || TEACHER_LINE_RE.containsMatchIn(card[endIdx + 1].text))
                            ) {
                                endIdx += 1
                            }
                            splitCards.add(card.subList(startIdx, endIdx + 1))
                            startIdx = endIdx + 1
                        }
                        if (startIdx < card.size) splitCards.add(card.subList(startIdx, card.size))
                    }
                }

                for (card in splitCards) {
                    val texts = card.map { it.text }
                    var foundTime = texts.firstNotNullOfOrNull { parseTimeRangeFromText(it) }
                    if (foundTime == null && sideTimeSlots.isNotEmpty()) {
                        val cardTop = card.first().y0
                        val cardCenter = (card.first().y0 + card.last().y1) / 2f
                        val best = sideTimeSlots.minByOrNull { slot ->
                            min(abs(slot.cy - cardCenter), abs(slot.y0 - cardTop))
                        }
                        if (best != null) {
                            val dist = min(abs(best.cy - cardCenter), abs(best.y0 - cardTop))
                            if (dist <= max(90f, imageHeight * 0.08f)) {
                                foundTime = ParsedTimeRange(best.startMin, best.endMin ?: (best.startMin + 45), "")
                            }
                        }
                    }
                    if (foundTime == null) continue

                    val meta = extractCardMetadata(texts, foundTime.matchedText)
                    if (meta.className.isBlank()) continue

                    sessions.add(
                        RawSessionDraft(
                            className = meta.className,
                            courseCode = meta.courseCode,
                            location = meta.location,
                            instructor = meta.instructor,
                            daysOfWeek = listOf(col.day),
                            startMinuteOfDay = foundTime.startMin,
                            endMinuteOfDay = foundTime.endMin
                        )
                    )
                }
            }

            return Pair(sessions, "")
        }

        // Single-day / list fallback when no multi-column weekday header row was visible
        val orderedLines = ocrLines
            .sortedWith(compareBy<OcrBoxLine>({ it.y0 }, { it.x0 }))
            .map { it.text }
        return parseSequentialLines(orderedLines)
    }

    private fun parseSequentialLines(lines: List<String>): Pair<List<RawSessionDraft>, String> {
        val sessions = mutableListOf<RawSessionDraft>()
        var activeDay: Int? = null
        var inferredMonFri = false
        val pending = mutableListOf<String>()

        var i = 0
        while (i < lines.size) {
            val line = lines[i].trim()
            if (line.isEmpty()) {
                i += 1
                continue
            }
            val exactDay = detectWeekdayExact(line)
            if (exactDay != null) {
                activeDay = exactDay
                pending.clear()
                i += 1
                continue
            }
            val timeMatch = parseTimeRangeFromText(line)
            if (timeMatch != null) {
                val inlineDays = extractDaysMentionedInLine(line)
                var days = when {
                    inlineDays.isNotEmpty() -> inlineDays
                    activeDay != null -> listOf(activeDay)
                    else -> emptyList()
                }
                if (days.isEmpty()) {
                    for (p in pending) {
                        val pd = extractDaysMentionedInLine(p)
                        if (pd.isNotEmpty()) {
                            days = pd
                            break
                        }
                    }
                }
                if (days.isEmpty()) {
                    days = listOf(1, 2, 3, 4, 5)
                    inferredMonFri = true
                }

                val sameLineClean = line
                    .replace(timeMatch.matchedText, " ")
                    .replace(Regex("\\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|weds?|thurs?|thu|fri|sat|sun)\\b\\.?,?", RegexOption.IGNORE_CASE), " ")
                    .trim()

                val blockLines = mutableListOf<String>()
                if (sameLineClean.isNotEmpty() && !NOISE_LINE_RE.matches(sameLineClean)) {
                    blockLines.add(sameLineClean)
                }
                if (blockLines.isEmpty() && pending.isNotEmpty()) {
                    blockLines.addAll(pending.takeLast(2))
                } else if (pending.isNotEmpty() && (ROOM_EXACT_RE.matches(sameLineClean) || TEACHER_LINE_RE.containsMatchIn(sameLineClean))) {
                    blockLines.addAll(0, pending.takeLast(2))
                }

                var consumedAhead = 0
                for (k in 1..3) {
                    if (i + k >= lines.size) break
                    val next = lines[i + k].trim()
                    if (detectWeekdayExact(next) != null || parseTimeRangeFromText(next) != null) break
                    if (NOISE_LINE_RE.matches(next)) continue
                    if (blockLines.isNotEmpty() && i + k + 1 < lines.size && parseTimeRangeFromText(lines[i + k + 1]) != null) {
                        if (!ROOM_EXACT_RE.matches(next) && !TEACHER_LINE_RE.containsMatchIn(next)) break
                    }
                    blockLines.add(next)
                    consumedAhead = k
                }

                val meta = extractCardMetadata(blockLines, timeMatch.matchedText)
                if (meta.className.isNotBlank()) {
                    sessions.add(
                        RawSessionDraft(
                            className = meta.className,
                            courseCode = meta.courseCode,
                            location = meta.location,
                            instructor = meta.instructor,
                            daysOfWeek = days,
                            startMinuteOfDay = timeMatch.startMin,
                            endMinuteOfDay = timeMatch.endMin
                        )
                    )
                }
                pending.clear()
                i += 1 + consumedAhead
                continue
            }

            if (!NOISE_LINE_RE.matches(line)) {
                pending.add(line)
                if (pending.size > 3) pending.removeAt(0)
            }
            i += 1
        }

        val note = if (inferredMonFri) {
            "No weekday headers were visible, so classes defaulted to Mon–Fri. Tap any class to adjust days."
        } else {
            ""
        }
        return Pair(sessions, note)
    }

    private fun finalizeSessions(
        sessions: List<RawSessionDraft>,
        sourceHint: String,
        notes: String
    ): ScheduleExtractionResult {
        data class GroupedClass(
            val className: String,
            var courseCode: String,
            val location: String,
            var instructor: String,
            val daysSet: LinkedHashSet<Int>,
            val startMin: Int,
            val endMin: Int
        )

        val grouped = LinkedHashMap<String, GroupedClass>()
        for (s in sessions) {
            val cleanName = cleanCardTitle(s.className)
            if (cleanName.length < 2) continue
            val start = s.startMinuteOfDay.coerceIn(0, 1438)
            val end = s.endMinuteOfDay.coerceIn(start + 5, 1439)
            val validDays = s.daysOfWeek.filter { it in 1..7 }
            if (validDays.isEmpty()) continue
            val loc = s.location.trim()
            val key = "${cleanName.lowercase()}|$start|$end|${loc.lowercase()}"
            val existing = grouped[key]
            if (existing != null) {
                existing.daysSet.addAll(validDays)
                if (existing.courseCode.isBlank() && s.courseCode.isNotBlank()) existing.courseCode = s.courseCode
                if (existing.instructor.isBlank() && s.instructor.isNotBlank()) existing.instructor = s.instructor
            } else {
                grouped[key] = GroupedClass(
                    className = cleanName,
                    courseCode = s.courseCode.trim(),
                    location = loc,
                    instructor = s.instructor.trim(),
                    daysSet = LinkedHashSet(validDays),
                    startMin = start,
                    endMin = end
                )
            }
        }

        val colorByName = LinkedHashMap<String, Int>()
        val drafts = grouped.values.map { entry ->
            val norm = entry.className.lowercase()
            val colorIndex = colorByName.getOrPut(norm) {
                abs(norm.hashCode() + colorByName.size) % 8
            }
            ExtractedClassDraft(
                className = entry.className,
                courseCode = entry.courseCode,
                location = entry.location,
                instructor = entry.instructor,
                daysOfWeek = entry.daysSet.sorted().toSet(),
                startMinuteOfDay = entry.startMin,
                endMinuteOfDay = entry.endMin,
                colorIndex = colorIndex,
                selected = true
            )
        }.sortedWith(
            compareBy<ExtractedClassDraft>(
                { it.daysOfWeek.minOrNull() ?: 8 },
                { it.startMinuteOfDay },
                { it.className.lowercase() }
            )
        )

        return ScheduleExtractionResult(
            sourceHint = sourceHint,
            notes = notes,
            classes = drafts
        )
    }

    /**
     * Reads the screenshot URI stream ONCE into a bounded byte array (<= [MAX_SCREENSHOT_BYTES])
     * and decodes bounds + sampled pixels from that exact same byte buffer, preventing TOCTOU
     * stream-swap attacks that could bypass [BitmapFactory.Options.inSampleSize].
     */
    private fun readBoundedStreamBytes(uri: Uri, maxBytes: Long = MAX_SCREENSHOT_BYTES): ByteArray? {
        return try {
            appContext.contentResolver.openInputStream(uri)?.use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(16 * 1024)
                var total = 0L
                while (true) {
                    val read = input.read(buf)
                    if (read <= 0) break
                    total += read
                    if (total > maxBytes) {
                        Log.w(TAG, "Screenshot stream exceeded $maxBytes bytes; aborting decode.")
                        return null
                    }
                    out.write(buf, 0, read)
                }
                out.toByteArray().takeIf { it.isNotEmpty() }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed reading bounded screenshot stream: $uri", e)
            null
        }
    }

    /**
     * Decodes PNG, JPEG, WebP, and HEIC/HEIF screenshots (including Retina iPad / iOS screenshots)
     * from a single bounded in-memory byte buffer with exact proportional scaling up to
     * [MAX_IMAGE_DIMENSION_PX] and total pixel budget [MAX_OCR_PIXELS].
     */
    private fun decodeHighClarityBitmap(uri: Uri): Bitmap? {
        val bytes = readBoundedStreamBytes(uri, MAX_SCREENSHOT_BYTES) ?: return null
        return decodeBoundedBitmapFromBytes(bytes)
    }

    companion object {
        internal fun computeBoundedOcrDimensions(srcW: Int, srcH: Int): Pair<Int, Int> {
            if (srcW <= 0 || srcH <= 0) return 1 to 1
            var scale = if (srcW in 1..1599) {
                min(2048f / srcW.toFloat(), 2.0f)
            } else {
                1.0f
            }
            var targetW = (srcW * scale).roundToInt().coerceAtLeast(1)
            var targetH = (srcH * scale).roundToInt().coerceAtLeast(1)

            val longest = max(targetW, targetH)
            if (longest > MAX_OCR_EDGE_PX) {
                val edgeScale = MAX_OCR_EDGE_PX.toFloat() / longest.toFloat()
                targetW = (targetW * edgeScale).roundToInt().coerceAtLeast(1)
                targetH = (targetH * edgeScale).roundToInt().coerceAtLeast(1)
            }

            val totalPixels = targetW.toLong() * targetH.toLong()
            if (totalPixels > MAX_OCR_PIXELS) {
                val pixelScale = sqrt(MAX_OCR_PIXELS.toDouble() / totalPixels.toDouble())
                targetW = (targetW * pixelScale).roundToInt().coerceAtLeast(1)
                targetH = (targetH * pixelScale).roundToInt().coerceAtLeast(1)
            }
            return targetW to targetH
        }

        internal fun decodeBoundedBitmapFromBytes(bytes: ByteArray): Bitmap? {
            if (bytes.isEmpty() || bytes.size.toLong() > MAX_SCREENSHOT_BYTES) return null

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val decoded = runCatching {
                    val source = ImageDecoder.createSource(ByteBuffer.wrap(bytes))
                    ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
                        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                        decoder.isMutableRequired = false
                        val srcW = info.size.width
                        val srcH = info.size.height
                        var targetW = srcW
                        var targetH = srcH
                        val longest = max(targetW, targetH)
                        if (longest > MAX_IMAGE_DIMENSION_PX && longest > 0) {
                            val scale = MAX_IMAGE_DIMENSION_PX.toFloat() / longest.toFloat()
                            targetW = (targetW * scale).roundToInt().coerceAtLeast(1)
                            targetH = (targetH * scale).roundToInt().coerceAtLeast(1)
                        }
                        val totalPixels = targetW.toLong() * targetH.toLong()
                        if (totalPixels > MAX_OCR_PIXELS) {
                            val pixelScale = sqrt(MAX_OCR_PIXELS.toDouble() / totalPixels.toDouble())
                            targetW = (targetW * pixelScale).roundToInt().coerceAtLeast(1)
                            targetH = (targetH * pixelScale).roundToInt().coerceAtLeast(1)
                        }
                        if (targetW != srcW || targetH != srcH) {
                            decoder.setTargetSize(targetW, targetH)
                        }
                    }
                }.onFailure { err ->
                    Log.w(TAG, "ImageDecoder failed for memory buffer, falling back to BitmapFactory: ${err.message}")
                }.getOrNull()

                if (decoded != null) return decoded
            }

            return try {
                val boundsOptions = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size, boundsOptions)
                val srcWidth = boundsOptions.outWidth
                val srcHeight = boundsOptions.outHeight
                if (srcWidth <= 0 || srcHeight <= 0) return null

                var sampleSize = 1
                while ((srcWidth / (sampleSize * 2)) >= MAX_IMAGE_DIMENSION_PX ||
                    (srcHeight / (sampleSize * 2)) >= MAX_IMAGE_DIMENSION_PX ||
                    ((srcWidth.toLong() / (sampleSize * 2)) * (srcHeight.toLong() / (sampleSize * 2))) > MAX_OCR_PIXELS
                ) {
                    sampleSize *= 2
                }

                val decodeOptions = BitmapFactory.Options().apply {
                    inSampleSize = sampleSize
                    inPreferredConfig = Bitmap.Config.ARGB_8888
                }
                val raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOptions) ?: return null

                var targetW = raw.width
                var targetH = raw.height
                val longest = max(targetW, targetH)
                if (longest > MAX_IMAGE_DIMENSION_PX) {
                    val scale = MAX_IMAGE_DIMENSION_PX.toFloat() / longest.toFloat()
                    targetW = (targetW * scale).roundToInt().coerceAtLeast(1)
                    targetH = (targetH * scale).roundToInt().coerceAtLeast(1)
                }
                val totalPixels = targetW.toLong() * targetH.toLong()
                if (totalPixels > MAX_OCR_PIXELS) {
                    val pixelScale = sqrt(MAX_OCR_PIXELS.toDouble() / totalPixels.toDouble())
                    targetW = (targetW * pixelScale).roundToInt().coerceAtLeast(1)
                    targetH = (targetH * pixelScale).roundToInt().coerceAtLeast(1)
                }

                if (targetW != raw.width || targetH != raw.height) {
                    val scaled = Bitmap.createScaledBitmap(raw, targetW, targetH, true)
                    if (scaled !== raw) {
                        raw.recycle()
                    }
                    scaled
                } else {
                    raw
                }
            } catch (e: Exception) {
                Log.e(TAG, "Failed to decode screenshot byte buffer", e)
                null
            }
        }
        private val DAY_PATTERNS = listOf(
            1 to Regex("\\b(?:monday|mon\\.?)\\b", RegexOption.IGNORE_CASE),
            2 to Regex("\\b(?:tuesday|tues?\\.?)\\b", RegexOption.IGNORE_CASE),
            3 to Regex("\\b(?:wednesday|weds?\\.?)\\b", RegexOption.IGNORE_CASE),
            4 to Regex("\\b(?:thursday|thurs?\\.?|thu\\.?)\\b", RegexOption.IGNORE_CASE),
            5 to Regex("\\b(?:friday|fri\\.?)\\b", RegexOption.IGNORE_CASE),
            6 to Regex("\\b(?:saturday|sat\\.?)\\b", RegexOption.IGNORE_CASE),
            7 to Regex("\\b(?:sunday|sun\\.?)\\b", RegexOption.IGNORE_CASE)
        )

        private val TIME_RANGE_RE = Regex(
            "(?:^|[^\\d:])(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)?\\s*(?:-|–|—|~|\\bto\\b)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)?(?=$|[^\\d:])",
            RegexOption.IGNORE_CASE
        )

        private val SINGLE_TIME_RE = Regex(
            "(?:^|[^\\d:])(\\d{1,2}):(\\d{2})\\s*(a\\.?m\\.?|p\\.?m\\.?)?(?=$|[^\\d:])",
            RegexOption.IGNORE_CASE
        )

        private val PERIOD_ONLY_RE = Regex(
            "^(?:p(?:eriod)?\\s*\\d{1,2}|block\\s*[a-z0-9]{1,2}|hr|h|homeroom\\s*#?\\d*|\\d{1,2})$",
            RegexOption.IGNORE_CASE
        )

        private val PERIOD_PREFIX_RE = Regex(
            "^(?:(?:period|per\\.?|p)\\s*(\\d{1,2})|(?:block|blk\\.?)\\s*([a-z0-9]{1,2}))\\b[\\s:.\\-|]*",
            RegexOption.IGNORE_CASE
        )

        private val TEACHER_LINE_RE = Regex(
            "^(?:mr\\.?|mrs\\.?|ms\\.?|miss|dr\\.?|prof\\.?|coach|pastor|teacher)\\s+[a-z]",
            RegexOption.IGNORE_CASE
        )

        private val ROOM_EXACT_RE = Regex(
            "^(?:(?:rm\\.?|room|bldg\\.?|building|lab|hall|studio|court|field|gym|library|auditorium|chapel|cafeteria|commons|theatre|theater)\\b.*|(?:[A-Z]{1,3}[\\s-]?\\d{2,4}[A-Z]?)|(?:\\d{3,4}[A-Z]?))$",
            RegexOption.IGNORE_CASE
        )

        private val TRAILING_ROOM_RE = Regex(
            "(?:\\s*[-–|•,]\\s*|\\s+)(?:(?:rm\\.?|room)\\s+)?([A-Z]{1,3}[\\s-]?\\d{2,4}[A-Z]?|Gym|Library|Lab\\s*\\d*|Chapel|Auditorium)$",
            RegexOption.IGNORE_CASE
        )

        private val NOISE_LINE_RE = Regex(
            "^(?:alma|getalma|canvas|schedule|timetable|weekly schedule|my schedule|week of|today|prev|next|print|export|calendar|classes|courses|dashboard|settings|help|logout|sign out|menu|home|all day|no classes|free period|unscheduled|break|recess|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\s+\\d{1,2}(?:\\s*[-–]\\s*\\d{1,2})?)$",
            RegexOption.IGNORE_CASE
        )

        private data class CardMeta(
            val className: String,
            val courseCode: String,
            val location: String,
            val instructor: String
        )

        private fun normalizeMeridiem(raw: String?): String {
            if (raw.isNullOrBlank()) return ""
            return when (raw.lowercase().replace(".", "")) {
                "am" -> "am"
                "pm" -> "pm"
                else -> ""
            }
        }

        private fun to24Hour(hour: Int, meridiem: String): Int? {
            if (hour !in 0..23) return null
            return when (meridiem) {
                "am" -> if (hour == 12) 0 else if (hour <= 12) hour else null
                "pm" -> if (hour == 12) 12 else if (hour in 1..11) hour + 12 else if (hour <= 23) hour else null
                else -> hour
            }
        }

        private fun parseTimeRangeFromText(text: String): ParsedTimeRange? {
            if (text.isBlank()) return null
            val cleaned = text
                .replace(Regex("(\\d);(\\d{2})"), "$1:$2")
                .replace(Regex("(\\d{1,2})\\.(\\d{2})\\s*(am|pm)", RegexOption.IGNORE_CASE), "$1:$2$3")
                .replace('|', ' ')
            val m = TIME_RANGE_RE.find(cleaned) ?: return null
            val rawH1 = m.groupValues[1].toIntOrNull() ?: return null
            val min1Str = m.groupValues[2]
            val min1 = if (min1Str.isEmpty()) 0 else min1Str.toIntOrNull() ?: return null
            var mer1 = normalizeMeridiem(m.groupValues[3])
            val rawH2 = m.groupValues[4].toIntOrNull() ?: return null
            val min2Str = m.groupValues[5]
            val min2 = if (min2Str.isEmpty()) 0 else min2Str.toIntOrNull() ?: return null
            var mer2 = normalizeMeridiem(m.groupValues[6])

            if (min1 > 59 || min2 > 59 || rawH1 > 23 || rawH2 > 23) return null
            if (min1Str.isEmpty() && min2Str.isEmpty() && mer1.isEmpty() && mer2.isEmpty()) return null

            if (mer1.isEmpty() && mer2.isNotEmpty()) {
                mer1 = if (mer2 == "pm" && rawH1 in 7..11 && rawH2 == 12) "am" else mer2
            } else if (mer1.isNotEmpty() && mer2.isEmpty()) {
                mer2 = if (mer1 == "am" && rawH1 >= 10 && rawH2 <= 5) "pm" else mer1
            }

            var h1 = to24Hour(rawH1, mer1) ?: return null
            var h2 = to24Hour(rawH2, mer2) ?: return null

            if (mer1.isEmpty() && mer2.isEmpty()) {
                if (h1 in 1..6 && h2 in 1..7) {
                    h1 += 12
                    h2 += 12
                } else if (h1 in 11..13 && h2 in 1..6) {
                    h2 += 12
                }
            }

            val startMin = h1 * 60 + min1
            var endMin = h2 * 60 + min2
            if (endMin <= startMin && h2 < 12 && h2 + 12 <= 23) {
                endMin = (h2 + 12) * 60 + min2
            }
            if (endMin <= startMin || endMin - startMin > 360) return null
            return ParsedTimeRange(startMin, endMin, m.value.trim())
        }

        private fun parseSingleTimeMinutes(text: String): Int? {
            val m = SINGLE_TIME_RE.find(text) ?: return null
            val rawH = m.groupValues[1].toIntOrNull() ?: return null
            val min = m.groupValues[2].toIntOrNull() ?: return null
            val mer = normalizeMeridiem(m.groupValues[3])
            if (min > 59 || rawH > 23) return null
            var h = to24Hour(rawH, mer) ?: return null
            if (mer.isEmpty() && h in 1..6) h += 12
            return h * 60 + min
        }

        private fun detectWeekdayExact(text: String): Int? {
            val cleaned = text.trim()
                .replace(Regex("[^a-zA-Z\\s.,/0-9-]"), " ")
                .replace(Regex("\\s+"), " ")
            if (cleaned.isEmpty() || cleaned.length > 28) return null
            for ((day, re) in DAY_PATTERNS) {
                if (re.containsMatchIn(cleaned)) {
                    val stripped = cleaned
                        .replace(re, "")
                        .replace(Regex("\\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\b", RegexOption.IGNORE_CASE), "")
                        .replace(Regex("[\\d/.,\\-\\s]"), "")
                    if (stripped.length <= 2) return day
                }
            }
            return null
        }

        private fun extractDaysMentionedInLine(text: String): List<Int> {
            val found = linkedSetOf<Int>()
            if (Regex("\\b(?:mon\\s*[-–to]+\\s*fri|m\\s*[-–]\\s*f|weekdays?|daily|every\\s*day)\\b", RegexOption.IGNORE_CASE).containsMatchIn(text)) {
                found.addAll(listOf(1, 2, 3, 4, 5))
            }
            if (Regex("\\b(?:mon\\s*[-–to]+\\s*thu)\\b", RegexOption.IGNORE_CASE).containsMatchIn(text)) {
                found.addAll(listOf(1, 2, 3, 4))
            }
            for ((day, re) in DAY_PATTERNS) {
                if (re.containsMatchIn(text)) found.add(day)
            }
            if (Regex("\\bMWF\\b").containsMatchIn(text)) found.addAll(listOf(1, 3, 5))
            if (Regex("\\b(?:TTh|TuTh|TR)\\b").containsMatchIn(text)) found.addAll(listOf(2, 4))
            return found.sorted()
        }

        private fun cleanCardTitle(raw: String): String {
            return raw
                .replace(TIME_RANGE_RE, " ")
                .replace(Regex("^[\\s•·\\-–—|:;,]+"), "")
                .replace(Regex("[\\s•·\\-–—|:;,]+$"), "")
                .replace(Regex("\\s{2,}"), " ")
                .trim()
        }

        private fun extractCardMetadata(lines: List<String>, timeMatchText: String): CardMeta {
            var className = ""
            var courseCode = ""
            var location = ""
            var instructor = ""
            val candidates = mutableListOf<String>()

            for (rawLine in lines) {
                var line = rawLine.trim()
                if (line.isEmpty()) continue
                if (timeMatchText.isNotEmpty()) {
                    line = line.replace(timeMatchText, " ").trim()
                }
                line = line.replace(TIME_RANGE_RE, " ").replace(Regex("\\s{2,}"), " ").trim()
                if (line.isEmpty() || NOISE_LINE_RE.matches(line)) continue

                if (PERIOD_ONLY_RE.matches(line)) {
                    if (courseCode.isEmpty()) courseCode = line.uppercase()
                    continue
                }

                val prefix = PERIOD_PREFIX_RE.find(line)
                if (prefix != null) {
                    if (courseCode.isEmpty()) {
                        val pNum = prefix.groupValues[1]
                        val blk = prefix.groupValues[2]
                        courseCode = if (pNum.isNotEmpty()) "P$pNum" else "Block ${blk.uppercase()}"
                    }
                    line = line.substring(prefix.range.last + 1).trim()
                    if (line.isEmpty()) continue
                }

                if (TEACHER_LINE_RE.containsMatchIn(line)) {
                    if (instructor.isEmpty()) instructor = line
                    continue
                }

                if (ROOM_EXACT_RE.matches(line) && line.length <= 28) {
                    if (location.isEmpty()) location = line
                    continue
                }

                val trailingRoom = TRAILING_ROOM_RE.find(line)
                if (trailingRoom != null && line.length > trailingRoom.value.length + 2) {
                    if (location.isEmpty()) location = trailingRoom.groupValues[1].trim()
                    line = line.substring(0, trailingRoom.range.first).trim()
                }

                val cleaned = cleanCardTitle(line)
                if (cleaned.length >= 2 && cleaned.any { it.isLetter() }) {
                    candidates.add(cleaned)
                }
            }

            if (candidates.isNotEmpty()) {
                className = candidates.first()
                for (i in 1 until candidates.size) {
                    val extra = candidates[i]
                    if (location.isEmpty() &&
                        (extra.any { it.isDigit() } || Regex("\\b(?:room|lab|hall|gym|wing|floor|building)\\b", RegexOption.IGNORE_CASE).containsMatchIn(extra)) &&
                        extra.length <= 32
                    ) {
                        location = extra
                    } else if (instructor.isEmpty() &&
                        Regex("^[A-Z][a-z]+(?:\\s+[A-Z][a-z.'-]+){1,2}$").matches(extra) &&
                        extra.length <= 32
                    ) {
                        instructor = extra
                    } else if (className.length < 18 && extra.length <= 24 && !Regex("\\b(?:am|pm)\\b", RegexOption.IGNORE_CASE).containsMatchIn(extra)) {
                        className = "$className $extra"
                    }
                }
            }

            return CardMeta(className, courseCode, location, instructor)
        }

        fun parseScheduleJson(jsonString: String): ScheduleExtractionResult {
            val root = JSONObject(jsonString)
            val sourceHint = root.optString("sourceHint", "").trim()
            val notes = root.optString("notes", "").trim()
            val classesArray = root.optJSONArray("classes")

            val colorByClassName = LinkedHashMap<String, Int>()
            val seenKeys = LinkedHashSet<String>()
            val drafts = mutableListOf<ExtractedClassDraft>()

            if (classesArray != null) {
                for (i in 0 until classesArray.length()) {
                    val obj = classesArray.optJSONObject(i) ?: continue
                    val rawName = obj.optString("className", "").trim()
                    if (rawName.isEmpty()) continue

                    val courseCode = obj.optString("courseCode", "").trim()
                    val location = obj.optString("location", "").trim()
                    val instructor = obj.optString("instructor", "").trim()

                    var startHour = obj.optInt("startHour", -1)
                    val startMinute = obj.optInt("startMinute", 0).coerceIn(0, 59)
                    var endHour = obj.optInt("endHour", -1)
                    val endMinute = obj.optInt("endMinute", 0).coerceIn(0, 59)

                    if (startHour !in 0..23 || endHour !in 0..23) continue

                    if (startHour in 1..6 && endHour in 1..7) {
                        startHour += 12
                        endHour += 12
                    } else if (startHour in 11..13 && endHour in 1..6) {
                        endHour += 12
                    }

                    val startTotal = (startHour * 60 + startMinute).coerceIn(0, 1438)
                    val rawEndTotal = (endHour * 60 + endMinute).coerceIn(0, 1439)
                    val endTotal = if (rawEndTotal > startTotal) {
                        rawEndTotal
                    } else {
                        (startTotal + 45).coerceAtMost(1439)
                    }

                    val daysJson = obj.optJSONArray("daysOfWeek")
                    val daysSet = linkedSetOf<Int>()
                    if (daysJson != null) {
                        for (d in 0 until daysJson.length()) {
                            val dayVal = daysJson.optInt(d, -1)
                            if (dayVal in 1..7) {
                                daysSet.add(dayVal)
                            }
                        }
                    }
                    if (daysSet.isEmpty()) continue

                    val dedupeKey = "${rawName.lowercase()}|$startTotal|$endTotal|${daysSet.sorted().joinToString(",")}"
                    if (!seenKeys.add(dedupeKey)) continue

                    val normalizedName = rawName.lowercase()
                    val colorIndex = colorByClassName.getOrPut(normalizedName) {
                        abs(normalizedName.hashCode() + colorByClassName.size) % 8
                    }

                    drafts.add(
                        ExtractedClassDraft(
                            className = rawName,
                            courseCode = courseCode,
                            location = location,
                            instructor = instructor,
                            daysOfWeek = daysSet.sorted().toSet(),
                            startMinuteOfDay = startTotal,
                            endMinuteOfDay = endTotal,
                            colorIndex = colorIndex,
                            selected = true
                        )
                    )
                }
            }

            val sortedDrafts = drafts.sortedWith(
                compareBy<ExtractedClassDraft>(
                    { it.daysOfWeek.minOrNull() ?: 8 },
                    { it.startMinuteOfDay },
                    { it.className.lowercase() }
                )
            )

            return ScheduleExtractionResult(
                sourceHint = sourceHint,
                notes = notes,
                classes = sortedDrafts
            )
        }
    }
}
