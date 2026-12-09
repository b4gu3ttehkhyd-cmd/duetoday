package com.example.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.util.UUID
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

private const val TAG = "ScheduleExtractor"
private const val MAX_IMAGE_DIMENSION_PX = 1440
private const val PRIMARY_ATTEMPT_TIMEOUT_MS = 30_000L
private const val RETRY_ATTEMPT_TIMEOUT_MS = 30_000L
private const val SCAN_FLASH_MODEL = "gemini-3.8-flash"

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

class ScheduleScreenshotExtractor(private val appContext: Context) {

    private val scheduleSchema by lazy {
        Schema.obj(
            properties = mapOf(
                "sourceHint" to Schema.string(
                    description = "Name of the detected school schedule portal if visible (for example: Alma, HKAA, Weekly Timetable), or empty string"
                ),
                "notes" to Schema.string(
                    description = "Short helpful note for the student (for example if days were inferred as Mon-Fri or if part of the table was cropped), or empty string"
                ),
                "classes" to Schema.array(
                    description = "Recurring weekly class sessions visible in the schedule screenshot(s)",
                    items = Schema.obj(
                        properties = mapOf(
                            "className" to Schema.string(
                                description = "Clean class or course title (for example: AP Biology, English II, Algebra II)"
                            ),
                            "courseCode" to Schema.string(
                                description = "Course code, period, or block label if visible (for example: H, P1, P2, Block A, BIO-101), or empty string"
                            ),
                            "location" to Schema.string(
                                description = "Room number, building, or location if visible (for example: C209, LB 101, Gym, Computer Lab), or empty string"
                            ),
                            "instructor" to Schema.string(
                                description = "Teacher or instructor name if visible, or empty string"
                            ),
                            "daysOfWeek" to Schema.array(
                                items = Schema.integer(
                                    description = "ISO weekday integer: 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday, 7=Sunday"
                                ),
                                description = "All ISO weekday numbers (1..7) on which this exact class time slot meets"
                            ),
                            "startHour" to Schema.integer(
                                description = "Start hour in 24-hour clock (0..23)"
                            ),
                            "startMinute" to Schema.integer(
                                description = "Start minute (0..59)"
                            ),
                            "endHour" to Schema.integer(
                                description = "End hour in 24-hour clock (0..23)"
                            ),
                            "endMinute" to Schema.integer(
                                description = "End minute (0..59)"
                            )
                        ),
                        optionalProperties = listOf("courseCode", "location", "instructor")
                    )
                )
            ),
            optionalProperties = listOf("sourceHint", "notes")
        )
    }

    private fun createScanConfig(level: ThinkingLevel) = generationConfig {
        temperature = 0.1f
        maxOutputTokens = 8192
        responseMimeType = "application/json"
        responseSchema = scheduleSchema
        thinkingConfig = thinkingConfig {
            thinkingLevel = level
        }
    }

    private val primaryModel by lazy {
        // Gemini 3.8 Flash (not Flash-Lite) with LOW thinking first for accurate timetable JSON.
        // Never use MINIMAL on gemini-3.8-flash (throws HTTP 400).
        Firebase.ai.generativeModel(
            modelName = SCAN_FLASH_MODEL,
            generationConfig = createScanConfig(ThinkingLevel.LOW)
        )
    }

    private val retryModel by lazy {
        // Retry stays on Gemini 3.8 Flash with MEDIUM thinking for dense/tricky grids.
        Firebase.ai.generativeModel(
            modelName = SCAN_FLASH_MODEL,
            generationConfig = createScanConfig(ThinkingLevel.MEDIUM)
        )
    }

    suspend fun decodeScreenshots(uris: List<Uri>): List<Bitmap> = withContext(Dispatchers.IO) {
        uris.mapNotNull { uri -> decodeHighClarityBitmap(uri) }
    }

    suspend fun extractSchedule(bitmaps: List<Bitmap>): ScheduleExtractionResult {
        if (Firebase.auth.currentUser == null) {
            throw IllegalStateException("Sign in to your DueToday account to scan schedules with Gemini.")
        }
        if (bitmaps.isEmpty()) {
            throw IllegalArgumentException("No readable screenshots were selected.")
        }

        val requestContent = content {
            text(EXTRACTION_PROMPT)
            bitmaps.forEach { bitmap ->
                image(bitmap)
            }
        }

        val attempts = listOf(
            Triple("$SCAN_FLASH_MODEL (LOW)", primaryModel, PRIMARY_ATTEMPT_TIMEOUT_MS),
            Triple("$SCAN_FLASH_MODEL (MEDIUM)", retryModel, RETRY_ATTEMPT_TIMEOUT_MS)
        )

        var lastError: Exception? = null
        var emptyResult: ScheduleExtractionResult? = null
        for ((index, triple) in attempts.withIndex()) {
            val (modelName, model, attemptTimeoutMs) = triple
            try {
                val jsonText = withTimeout(attemptTimeoutMs) {
                    val buffer = StringBuilder()
                    model.generateContentStream(requestContent).collect { chunk ->
                        val delta = chunk.text
                        if (!delta.isNullOrEmpty()) {
                            buffer.append(delta)
                        }
                    }
                    buffer.toString()
                }
                if (jsonText.isBlank()) {
                    throw IOException("Schedule scan returned an empty response. Please try again.")
                }
                val parsed = parseScheduleJson(jsonText)
                if (parsed.classes.isEmpty() && index < attempts.lastIndex) {
                    emptyResult = parsed
                    Log.w(TAG, "Model ($modelName) found 0 classes; trying MEDIUM thinking retry.")
                    continue
                }
                return parsed
            } catch (e: TimeoutCancellationException) {
                currentCoroutineContext().ensureActive()
                lastError = e
                Log.w(TAG, "Schedule scan attempt ${index + 1} ($modelName) timed out after ${attemptTimeoutMs}ms")
                if (index == attempts.lastIndex) {
                    if (emptyResult != null) return emptyResult
                    throw e
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                lastError = e
                Log.w(TAG, "Schedule scan attempt ${index + 1} ($modelName) failed: ${e.message}")
                val isRetryable = !isDailyQuotaError(e) && isRetryableScanError(e)
                if (!isRetryable || index == attempts.lastIndex) {
                    if (emptyResult != null) return emptyResult
                    throw formatFriendlyScanException(e)
                }
            }
        }

        if (emptyResult != null) return emptyResult
        throw formatFriendlyScanException(lastError ?: IOException("Could not scan the schedule screenshot. Please try again."))
    }

    private fun isQuotaError(error: Exception): Boolean {
        val msg = (error.message.orEmpty() + " " + error.cause?.message.orEmpty()).lowercase()
        return msg.contains("429") ||
            msg.contains("quota") ||
            msg.contains("rate limit") ||
            msg.contains("too many requests") ||
            msg.contains("resource exhausted") ||
            msg.contains("resource_exhausted")
    }

    private fun isDailyQuotaError(error: Exception): Boolean {
        val msg = (error.message.orEmpty() + " " + error.cause?.message.orEmpty()).lowercase()
        return isQuotaError(error) && (
            msg.contains("per day") ||
                msg.contains("requestsperday") ||
                msg.contains("free_tier_requests") ||
                Regex("retry in \\d+h").containsMatchIn(msg)
            )
    }

    private fun formatFriendlyScanException(error: Exception): Exception {
        val raw = error.message.orEmpty().trim()
        if (isDailyQuotaError(error)) {
            val hm = Regex("retry in\\s+(\\d+)h(\\d+)m", RegexOption.IGNORE_CASE).find(raw)
            val retryClause = if (hm != null) {
                " Try again in about ${hm.groupValues[1]}h ${hm.groupValues[2]}m,"
            } else {
                " Try again later,"
            }
            return IOException(
                "Gemini's free daily request limit has been reached across all available models.$retryClause or enable billing on your Firebase/Gemini project for higher daily limits.",
                error
            )
        }
        if (isQuotaError(error)) {
            return IOException(
                "Gemini is temporarily rate-limited right now. Please try again in a minute.",
                error
            )
        }
        val cleaned = raw
            .replace(Regex("\\[\\{\"@type\":\"type\\.googleapis\\.com[\\s\\S]*$", RegexOption.IGNORE_CASE), "")
            .trim()
        return if (cleaned.isNotEmpty() && cleaned != raw) IOException(cleaned, error) else error
    }

    private fun isRetryableScanError(error: Exception): Boolean {
        if (error is JSONException) return true
        val msg = (error.message.orEmpty() + " " + error.cause?.message.orEmpty()).lowercase()
        if (msg.contains("app check") || Regex("\\b(?:400|401|403)\\b").containsMatchIn(msg)) {
            return false
        }
        return msg.contains("high demand") ||
            msg.contains("overloaded") ||
            msg.contains("unavailable") ||
            msg.contains("resource exhausted") ||
            msg.contains("resource_exhausted") ||
            msg.contains("503") ||
            msg.contains("504") ||
            msg.contains("429") ||
            msg.contains("quota") ||
            msg.contains("rate limit") ||
            msg.contains("too many requests") ||
            msg.contains("try again later") ||
            msg.contains("empty response") ||
            msg.contains("timed out") ||
            msg.contains("parse") ||
            msg.contains("stream")
    }

    /**
     * Decodes PNG, JPEG, WebP, and HEIC/HEIF screenshots (including Retina iPad / iOS screenshots)
     * with exact proportional scaling up to [MAX_IMAGE_DIMENSION_PX] so dense desktop/tablet Alma
     * text stays sharp without wasting resolution to power-of-2 downsampling.
     */
    private fun decodeHighClarityBitmap(uri: Uri): Bitmap? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val decoded = runCatching {
                val source = ImageDecoder.createSource(appContext.contentResolver, uri)
                ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
                    decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                    decoder.isMutableRequired = false
                    val srcW = info.size.width
                    val srcH = info.size.height
                    val longest = max(srcW, srcH)
                    if (longest > MAX_IMAGE_DIMENSION_PX && longest > 0) {
                        val scale = MAX_IMAGE_DIMENSION_PX.toFloat() / longest.toFloat()
                        val targetW = (srcW * scale).roundToInt().coerceAtLeast(1)
                        val targetH = (srcH * scale).roundToInt().coerceAtLeast(1)
                        decoder.setTargetSize(targetW, targetH)
                    }
                }
            }.onFailure { err ->
                Log.w(TAG, "ImageDecoder failed for $uri, falling back to BitmapFactory: ${err.message}")
            }.getOrNull()

            if (decoded != null) return decoded
        }

        return try {
            val boundsOptions = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            appContext.contentResolver.openInputStream(uri)?.use { input ->
                BitmapFactory.decodeStream(input, null, boundsOptions)
            }
            val srcWidth = boundsOptions.outWidth
            val srcHeight = boundsOptions.outHeight
            if (srcWidth <= 0 || srcHeight <= 0) return null

            // Only apply power-of-2 sampleSize when the image is more than 2x larger than target
            var sampleSize = 1
            while ((srcWidth / (sampleSize * 2)) >= MAX_IMAGE_DIMENSION_PX ||
                (srcHeight / (sampleSize * 2)) >= MAX_IMAGE_DIMENSION_PX
            ) {
                sampleSize *= 2
            }

            val decodeOptions = BitmapFactory.Options().apply {
                inSampleSize = sampleSize
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
            val raw = appContext.contentResolver.openInputStream(uri)?.use { input ->
                BitmapFactory.decodeStream(input, null, decodeOptions)
            } ?: return null

            val longest = max(raw.width, raw.height)
            if (longest > MAX_IMAGE_DIMENSION_PX) {
                val scale = MAX_IMAGE_DIMENSION_PX.toFloat() / longest.toFloat()
                val targetW = (raw.width * scale).roundToInt().coerceAtLeast(1)
                val targetH = (raw.height * scale).roundToInt().coerceAtLeast(1)
                val scaled = Bitmap.createScaledBitmap(raw, targetW, targetH, true)
                if (scaled !== raw) {
                    raw.recycle()
                }
                scaled
            } else {
                raw
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to decode screenshot URI: $uri", e)
            null
        }
    }

    companion object {
        private const val EXTRACTION_PROMPT = """
You are extracting a student's recurring school class schedule from screenshot(s) taken on a phone, iPad, tablet, or computer — commonly from Alma (getalma.com / HKAA / Hong Kong Adventist Academy) or another school student portal.

IMPORTANT — HANDLING IPAD, TABLET, DESKTOP & PHONE SCREENSHOTS:
- iPad/tablet and desktop screenshots often include browser tabs, URL bars, Alma left navigation sidebars, top headers, date pickers, or "Print / Today / Week" buttons. IGNORE all browser chrome and navigation UI and focus strictly on the schedule grid or period table.
- Read EVERY column from left to right (Monday, Tuesday, Wednesday, Thursday, Friday — even if column headers include dates like "Mon 11/30" or are in a wide landscape grid) and EVERY row from top to bottom (Homeroom / H through P10 or the last visible period). Do not skip afternoon periods or the Friday column!
- Alma weekly grids have period badges in the top-right corner of each card (e.g. H, P1, P2, P3, P4, P5, P6, P7, P8, P9, P10).
  - SKIP empty/blank grey boxes that only show a period badge (like an empty P3, P5, P6, P7, or P10 box) with no class title or time.
  - INCLUDE every populated class card (including Homeroom, Study Hall, Chapel, PE, Yearbook, STEM Lab, etc.).
- If the screenshot shows a list/table view instead of a grid (common on narrow views or print views), still extract every row's class title, days, start/end times, room, and teacher.

FIELD EXTRACTION RULES:
1. className: The main bold class title (e.g. "Homeroom Access G10 Sky", "Biology B", "AP Chinese I", "English II", "Study Hall T05B", "PE Volleyball Boys", "Algebra II", "Religion G10 B", "US History A", "HS STEM Lab A", "Yearbook HS"). Ignore trailing semester tags like "S1, S2" or "Q1-Q4".
2. courseCode: The period badge or block/course code if visible (e.g. "H", "P1", "P2", "P4", "Block A").
3. location: The room/building next to the location pin icon (e.g. "C209", "LB 101", "C204", "Gym", "Church", "Computer Lab").
4. instructor: The teacher/instructor name (e.g. "Joy Kuttappan (Joy)", "Sasikala Narayan (Shashi)", "Diane Whitley (Whitley)").
5. daysOfWeek: ISO weekday integers (1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday, 7=Sunday).
   - Group identical className + start time + end time + location + instructor across multiple weekday columns into one entry with all matching daysOfWeek.
   - If the SAME class meets at a DIFFERENT time or room on another day (for example, English II at 10:55-11:40am Mon-Thu AND 8:15-9:00am Fri; or Yearbook HS at 4:00-4:45pm Thu AND 10:05-10:50am Fri), emit SEPARATE entries for each distinct time/room slot!
   - If the screenshot shows a single daily period list without any weekday header, default to [1, 2, 3, 4, 5] and note that briefly in notes.
   - If multiple screenshots overlap (for example top half + bottom half of an iPad page), merge and deduplicate identical class/day/time entries.
6. Times in 24-hour integers (startHour 0..23, startMinute 0..59, endHour 0..23, endMinute 0..59):
   - Convert shorthand Alma ranges accurately:
     - "8 - 8:10am" -> 8:00 to 8:10
     - "8:15 - 9am" -> 8:15 to 9:00
     - "9:05 - 9:50am" -> 9:05 to 9:50
     - "11:45am - 12:35pm" -> 11:45 to 12:35
     - "1:30 - 2:15pm" -> 13:30 to 14:15
     - "2:20 - 3:05pm" -> 14:20 to 15:05
     - "3:10 - 3:55pm" -> 15:10 to 15:55
     - "4 - 4:45pm" -> 16:00 to 16:45
   - For school classes where AM/PM is omitted, infer school-day hours (7:00-11:59 = AM, 12:00-17:59 = PM, so 1:30 - 2:15 = 13:30 - 14:15).
   - Ensure end time is strictly after start time.
7. Only include classes actually visible in the screenshot(s). If the image does not show a readable class schedule, return an empty classes list and explain briefly in notes.
"""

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

                    // Fix occasional 12-hour PM omissions on afternoon school classes (e.g. 1:30-2:15 -> 13:30-14:15)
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
