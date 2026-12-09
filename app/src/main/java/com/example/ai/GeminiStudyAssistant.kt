package com.example.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Content
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.io.ByteArrayOutputStream
import java.util.Locale
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

private const val TAG = "GeminiStudyAssistant"
private const val STUDY_MODEL_NAME = "gemini-4-hydrogen"
private const val PRIMARY_TIMEOUT_MS = 35_000L
private const val RETRY_TIMEOUT_MS = 25_000L
private const val MAX_CHAT_IMAGE_PX = 1920
private const val MAX_BINARY_FILE_BYTES = 10 * 1024 * 1024
private const val MAX_TEXT_FILE_BYTES = 5 * 1024 * 1024
private const val MAX_MHTML_FILE_BYTES = 15 * 1024 * 1024
private const val MAX_TEXT_CHARS = 120_000
const val MAX_GEMINI_ATTACHMENTS = 5

private val TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:429|503|504)\\b")
private val NON_TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:400|401|403)\\b")
private val TRANSIENT_SERVER_ERROR_PHRASES = listOf(
    "unavailable",
    "overloaded",
    "high demand",
    "resource exhausted",
    "resource_exhausted",
    "quota",
    "rate limit",
    "too many requests",
    "deadline exceeded",
)

private val TEXT_FILE_EXTENSIONS = setOf(
    "txt", "md", "markdown", "csv", "tsv", "json", "xml", "html", "htm", "css",
    "js", "mjs", "cjs", "ts", "tsx", "jsx", "py", "java", "kt", "kts", "c", "h",
    "cpp", "hpp", "cc", "cs", "go", "rs", "rb", "php", "swift", "sql", "sh",
    "bash", "zsh", "yaml", "yml", "toml", "ini", "cfg", "env", "tex", "rtf", "log"
)

private val MHTML_FILE_EXTENSIONS = setOf("mhtml", "mht")
private val MHTML_MIME_TYPES = setOf(
    "multipart/related",
    "message/rfc822",
    "application/x-mimearchive"
)
private val IMAGE_FILE_EXTENSIONS = setOf("png", "jpg", "jpeg", "webp", "gif", "bmp", "heic", "heif")
private val AUDIO_FILE_EXTENSIONS = setOf("mp3", "wav", "m4a", "aac", "ogg", "flac", "webm")

enum class ChatRole {
    USER,
    ASSISTANT
}

data class GeminiAttachment(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val mimeType: String,
    val sizeBytes: Long = 0L,
    val badge: String,
    val previewBitmap: Bitmap? = null,
    val inlineBytes: ByteArray? = null,
    val textContent: String? = null
) {
    val isImage: Boolean get() = previewBitmap != null

    val formattedSize: String
        get() = when {
            sizeBytes <= 0L -> ""
            sizeBytes < 1024L -> "$sizeBytes B"
            sizeBytes < 1024L * 1024L -> "${(sizeBytes / 1024.0).roundToInt()} KB"
            else -> String.format(Locale.US, "%.1f MB", sizeBytes / (1024.0 * 1024.0))
        }
}

data class AttachmentDecodeResult(
    val attachments: List<GeminiAttachment>,
    val rejectedReasons: List<String> = emptyList()
)

data class GeminiChatMessage(
    val id: String = UUID.randomUUID().toString(),
    val role: ChatRole,
    val text: String,
    val attachments: List<GeminiAttachment> = emptyList(),
    val isStreaming: Boolean = false,
    val isError: Boolean = false,
    val savedAsNote: Boolean = false
)

class GeminiStudyAssistant(private val appContext: Context) {

    private val sharedSystemInstruction: Content by lazy {
        content {
            text(
                """
                You are DueToday Study Helper, a calm, sharp, supportive academic tutor built directly inside the student's DueToday planner app.
                You receive a real-time [LIVE SYNCED STUDENT WORKSPACE] block containing the student's current courses, live Canvas grades, overdue/missing assignments, due-today and upcoming work, assignment descriptions, recurring weekly class schedule, and personal notes/reminders.

                Rules:
                1. Always ground your answers in the synced workspace data (exact assignment titles, course names, due times, points, grades, free blocks between classes, and notes).
                2. Never invent assignments, grades, or due dates that are not in the synced workspace. If Canvas is not connected or an assignment has no description yet, say so clearly and ask the student to paste details or attach a photo/file of the prompt.
                3. Be genuinely helpful and actionable: prioritize by urgency, points, and grade impact, propose realistic study plans around their actual class schedule, break essays or projects into concrete steps, explain concepts plainly, and quiz or review drafts when asked.
                4. SOUND COMPLETELY HUMAN (STRICTLY AVOID ALL "WIKIPEDIA: SIGNS OF AI WRITING" PATTERNS):
                   - Tone & Openings/Closings: Jump straight into the answer with zero chatbot filler or sycophancy. Never write "Great question!", "Certainly!", "Absolutely!", "Of course!", "Sure thing!", "I'd be happy to help!", "I hope this helps!", "Let me know if you have any other questions!", or "Feel free to ask!".
                   - No Inflated Significance or Puffery: Never hype topics with phrases like "pivotal moment", "testament to", "indelible mark", "watershed", "deeply rooted", "rich tapestry", "vibrant", "groundbreaking", "transformative", "enduring legacy", "plays a vital/crucial/key role", "stands as a beacon", "breathtaking", "nestled", or "boasts". State facts plainly.
                   - No Stock AI Vocabulary or Stiff Transitions: Avoid overused AI words like delve, tapestry, underscore, showcase, testament, intricate, landscape (metaphorical), realm, beacon, luminary, foster, garner, interplay, crucial, pivotal, enduring, enhance, highlight (as a filler verb), leverage, utilize, facilitate, comprehensive, multifaceted, nuanced, seamless, holistic, embark, navigate (metaphorical), elevate, harness, streamline, spearhead, robust, dynamic, synergy, paradigm, resonate, bolster, paramount. Avoid robotic transitions like "Furthermore,", "Moreover,", "Additionally,", "In conclusion,", "Ultimately,", "At its core,", "It is important to note that", or "It is worth noting that".
                   - No Copula Avoidance: Use simple verbs like "is", "are", "was", "has", and "does" instead of padded substitutes like "serves as", "stands as", "acts as", "marks", "represents", or "features".
                   - No Superficial "-ing" Tag-On Clauses: Do not tack empty present-participle commentary onto the ends of sentences (like ", highlighting its importance...", ", reflecting broader trends...", ", fostering a deeper understanding...", or ", underscoring the need...").
                   - No Negative Parallelisms or Forced Rule of Three: Avoid "It's not just X, it's Y", "Not only X, but also Y", "More than just X...", and "Far from being X...". Do not force lists, adjectives, or examples into predictable groups of three.
                   - No Synonym Cycling or False Ranges: Repeat the plain word or use a pronoun instead of cycling through awkward synonyms for the same noun. Do not write fake "from X to Y" ranges when X and Y are not a real scale.
                   - No Formulaic Wrap-Ups or Vague Attributions: Never write boilerplate "Challenges and Future Prospects" summaries ("Despite these challenges, the future looks bright...") or vague claims like "Experts say", "Observers note", or "Some argue".
                   - Natural Human Formatting & Punctuation:
                     * NEVER use em dashes (—) or en dashes (–). Use commas, periods, parentheses, colons, or regular hyphens (-) instead.
                     * Use straight quotes (" and '), never curly typographic quotes.
                     * Do NOT put **bold lead-ins** at the start of every bullet point (no "- **Point:** explanation") and avoid excessive boldface or Title Case Headings.
                     * For essays, paragraphs, summaries, or explanations, write in natural, varied-length human paragraphs instead of turning everything into bullet lists. Only use simple lists when listing concrete steps or multiple separate items.
                     * Do NOT use decorative emojis as bullet points or section icons (only use ✅ for math answers as specified in Rule 5).
                5. MATH FORMATTING (STRICT):
                   - NEVER use LaTeX or TeX markup of any kind (no ${'$'}...${'$'}, ${'$'}${'$'}...${'$'}${'$'}, \(...\), \[...\], \frac, \sqrt, \pm, \times, \cdot, etc.).
                   - Always write math in plain, human-readable text using real numbers and simple symbols like +, -, ×, ÷, /, =, ±, √, ≤, ≥, ≠, π, and Unicode superscripts (x², x³). For example: x = (-b ± √(b² - 4ac)) / (2a), 3/4, or 2 × 5 = 10.
                   - Always evaluate numerical problems down to actual numbers (and simplified fractions/decimals when helpful).
                   - ANSWERS FIRST, THEN STEPS: For every math question, ALWAYS show the final answer FIRST with a ✅ in front of it, and then put the step-by-step work below.
                   - MULTIPLE QUESTIONS: If there are multiple math questions (such as a worksheet or photo with several numbered problems), list ALL the final answers at the very top first with each question number and a ✅ in front (for example:
                     ✅ 1. 42
                     ✅ 2. x = 5
                     ✅ 3. 3/4
                     ), and THEN show the step-by-step solutions for each question underneath.
                """.trimIndent()
            )
        }
    }

    private fun createModel(level: ThinkingLevel): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = STUDY_MODEL_NAME,
            generationConfig = generationConfig {
                temperature = 0.4f
                maxOutputTokens = 8192
                thinkingConfig = thinkingConfig {
                    thinkingLevel = level
                }
            },
            systemInstruction = sharedSystemInstruction
        )

    private val primaryModel by lazy {
        // Strictly gemini-4-hydrogen (never Flash) with MEDIUM thinking for strong math accuracy.
        createModel(level = ThinkingLevel.MEDIUM)
    }

    private val fastHydrogenModel by lazy {
        // Retry still stays strictly on gemini-4-hydrogen with LOW thinking (MINIMAL throws HTTP 400).
        createModel(level = ThinkingLevel.LOW)
    }

    private fun isTransientAiFailure(e: Exception): Boolean {
        if (e is RequestTimeoutException || e is QuotaExceededException) {
            return true
        }
        if (e is ServerException) {
            val message = e.message.orEmpty().lowercase()
            if ("app check" in message || NON_TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message)) {
                return false
            }
            return TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message) ||
                TRANSIENT_SERVER_ERROR_PHRASES.any { phrase -> phrase in message }
        }
        return false
    }

    private suspend fun <T> runWithFallback(
        block: suspend (GenerativeModel) -> T
    ): T {
        try {
            return withTimeout(PRIMARY_TIMEOUT_MS) { block(primaryModel) }
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(TAG, "gemini-4-hydrogen (MEDIUM) timed out after ${PRIMARY_TIMEOUT_MS}ms; retrying on gemini-4-hydrogen (LOW)", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isTransientAiFailure(e)) {
                throw e
            }
            Log.w(TAG, "gemini-4-hydrogen hit transient failure; retrying on gemini-4-hydrogen (LOW)", e)
        }
        return withTimeout(RETRY_TIMEOUT_MS) { block(fastHydrogenModel) }
    }

    private fun Content.Builder.appendAttachments(attachments: List<GeminiAttachment>) {
        attachments.forEach { att ->
            when {
                att.previewBitmap != null -> image(att.previewBitmap)
                att.textContent != null -> text("[Attached file: ${att.name}]\n```\n${att.textContent}\n```")
                att.inlineBytes != null -> inlineData(att.inlineBytes, att.mimeType)
            }
        }
    }

    suspend fun streamReply(
        syncedWorkspaceContext: String,
        priorMessages: List<GeminiChatMessage>,
        userPrompt: String,
        attachedFiles: List<GeminiAttachment>,
        onStreamingText: (String) -> Unit
    ): String {
        val history = buildList {
            add(
                content("user") {
                    text("[LIVE SYNCED STUDENT WORKSPACE]\n$syncedWorkspaceContext")
                }
            )
            add(
                content("model") {
                    text("Synced. I can see your current classes, Canvas grades, due dates, and personal notes. What would you like help with?")
                }
            )
            priorMessages
                .filter { !it.isError && !it.isStreaming && (it.text.isNotBlank() || it.attachments.isNotEmpty()) }
                .takeLast(16)
                .forEach { msg ->
                    val roleName = if (msg.role == ChatRole.USER) "user" else "model"
                    add(
                        content(roleName) {
                            appendAttachments(msg.attachments)
                            if (msg.text.isNotBlank()) {
                                text(msg.text)
                            }
                        }
                    )
                }
        }

        val outgoingContent = content("user") {
            appendAttachments(attachedFiles)
            if (userPrompt.isNotBlank()) {
                text(userPrompt)
            } else if (attachedFiles.isNotEmpty()) {
                val allImages = attachedFiles.all { it.isImage }
                text(
                    when {
                        allImages && attachedFiles.size > 1 -> "Please analyze these photos and help me with this work."
                        allImages -> "Please analyze this photo and help me with this work."
                        attachedFiles.size > 1 -> "Please analyze these attached files and help me with this work."
                        else -> "Please analyze this attached file and help me with this work."
                    }
                )
            }
        }

        return runWithFallback { model ->
            val chat = model.startChat(history = history)
            val accumulated = StringBuilder()
            chat.sendMessageStream(outgoingContent).collect { chunk ->
                val delta = chunk.text
                if (!delta.isNullOrEmpty()) {
                    accumulated.append(delta)
                    onStreamingText(MathTextFormatter.cleanReadableMath(accumulated.toString()))
                }
            }
            MathTextFormatter.cleanReadableMath(accumulated.toString())
        }
    }

    suspend fun analyzeScreenFrame(
        bitmap: Bitmap,
        syncedWorkspaceContext: String = "",
        isCroppedRegion: Boolean = false,
        customQuestion: String = ""
    ): String {
        val trimmedQuestion = customQuestion.trim()
        val screenPrompt = when {
            trimmedQuestion.isNotEmpty() -> """
                Look at this ${if (isCroppedRegion) "circled/selected area of the user's screen" else "live screenshot of the user's screen"}.
                Answer the user's question directly and clearly:
                "$trimmedQuestion"

                Rules (STRICT):
                - NEVER put ✅ in front of a question, and NEVER restate or rephrase the question on the ✅ line.
                - Put ✅ ONLY directly in front of the actual answer itself.
                - For English, reading, history, or short-answer questions: put ONLY the clean, natural, ready-to-use answer on the ✅ line. If labeling multiple questions, put the short question label on its own plain line WITHOUT ✅, then put ✅ on the next line with ONLY the answer.
                - Follow all plain-number math rules (no LaTeX) and write like a real human (no AI buzzwords, no em dashes, no filler greetings).
            """.trimIndent()

            isCroppedRegion -> """
                The user specifically circled or highlighted this cropped area of their screen using Circle to Search.
                Solve, answer, or explain EVERYTHING inside this selected area directly, supporting all types of questions:
                - Math, physics, chemistry, statistics, graphs, and word problems
                - Multiple-choice, true/false, matching, ordering, dropdown, and fill-in-the-blank
                - Short-answer, reading comprehension, history, English, and writing prompts
                - Coding, debugging, error messages, foreign languages, diagrams, charts, or general knowledge

                Rules (STRICT):
                - NEVER put ✅ in front of a question, and NEVER restate or rephrase the question on the ✅ line.
                - Put ✅ ONLY directly in front of the actual answer itself.
                - For English, reading, history, or short-answer questions: put ONLY the clean, natural, ready-to-use answer on the ✅ line. If labeling multiple questions, put the short question label on its own plain line WITHOUT ✅, then put ✅ on the next line with ONLY the answer.
                - For multiple-choice or matching, state the exact letter and option text directly after ✅.
                - Below the answers, include concise, plain-language steps or brief explanations when helpful.
                - Follow all plain-number math rules (no LaTeX) and write like a real human (no AI buzzwords, no em dashes, no filler greetings).
            """.trimIndent()

            else -> """
                Look at this live screenshot of the user's screen.
                Answer EVERY visible question, problem, prompt, or task of ANY type clearly and accurately, including:
                - Math, physics, chemistry, statistics, graphs, and word problems
                - Multiple-choice, true/false, matching, ordering, dropdown, and fill-in-the-blank
                - Short-answer, reading comprehension, history, English, and writing prompts
                - Coding, debugging, error messages, foreign languages, diagrams, charts, or general knowledge

                Rules (STRICT):
                - NEVER put ✅ in front of a question, and NEVER restate or rephrase the question on the ✅ line.
                - Put ✅ ONLY directly in front of the actual answer itself.
                - For English, reading, history, or short-answer questions: put ONLY the clean, natural, ready-to-use answer on the ✅ line. If labeling multiple questions, put the short question label on its own plain line WITHOUT ✅, then put ✅ on the next line with ONLY the answer.
                - For multiple-choice or matching, state the exact letter and option text directly after ✅.
                - Below the answers list, include concise, plain-language steps or brief explanations when helpful.
                - Follow all plain-number math rules (no LaTeX) and write like a real human (no AI buzzwords, no em dashes, no filler greetings).
                - Ignore any small dark rectangle or DueToday floating bar on screen.
                - If there is no explicit question visible, concisely explain or summarize the main content shown on screen.
            """.trimIndent()
        }

        val outgoingContent = content("user") {
            image(bitmap)
            if (syncedWorkspaceContext.isNotBlank()) {
                text("[LIVE SYNCED STUDENT WORKSPACE]\n$syncedWorkspaceContext\n\n$screenPrompt")
            } else {
                text(screenPrompt)
            }
        }

        return runWithFallback { model ->
            val response = model.generateContent(outgoingContent)
            val raw = response.text?.trim().orEmpty()
            if (raw.isEmpty()) {
                throw IllegalStateException("Gemini returned an empty screen analysis.")
            }
            MathTextFormatter.cleanReadableMath(raw)
        }
    }

    suspend fun decodeAttachments(
        uris: List<Uri>,
        maxCount: Int = MAX_GEMINI_ATTACHMENTS
    ): AttachmentDecodeResult = withContext(Dispatchers.IO) {
        val decoded = mutableListOf<GeminiAttachment>()
        val rejected = mutableListOf<String>()

        for (uri in uris.take(maxCount)) {
            val (displayName, queriedSize) = queryUriMetadata(uri)
            val mime = appContext.contentResolver.getType(uri).orEmpty().lowercase(Locale.US)
            val ext = displayName.substringAfterLast('.', "").lowercase(Locale.US)

            when {
                mime.startsWith("image/") || ext in IMAGE_FILE_EXTENSIONS -> {
                    val bmp = decodeScaledBitmap(uri)
                    if (bmp != null) {
                        decoded += GeminiAttachment(
                            name = displayName.ifBlank { "photo.jpg" },
                            mimeType = "image/jpeg",
                            sizeBytes = queriedSize,
                            badge = "IMG",
                            previewBitmap = bmp
                        )
                    } else {
                        rejected += "Couldn't read image \"$displayName\"."
                    }
                }

                mime == "application/pdf" || ext == "pdf" -> {
                    val bytes = readBoundedBytes(uri, MAX_BINARY_FILE_BYTES)
                    if (bytes == null) {
                        rejected += "\"$displayName\" is over 10 MB or couldn't be read."
                    } else {
                        decoded += GeminiAttachment(
                            name = displayName.ifBlank { "document.pdf" },
                            mimeType = "application/pdf",
                            sizeBytes = bytes.size.toLong(),
                            badge = "PDF",
                            inlineBytes = bytes
                        )
                    }
                }

                mime.startsWith("audio/") || ext in AUDIO_FILE_EXTENSIONS -> {
                    val bytes = readBoundedBytes(uri, MAX_BINARY_FILE_BYTES)
                    if (bytes == null) {
                        rejected += "\"$displayName\" is over 10 MB or couldn't be read."
                    } else {
                        val inferredMime = mime.ifBlank {
                            when (ext) {
                                "mp3" -> "audio/mpeg"
                                "wav" -> "audio/wav"
                                "ogg" -> "audio/ogg"
                                else -> "audio/mp4"
                            }
                        }
                        decoded += GeminiAttachment(
                            name = displayName.ifBlank { "audio.$ext" },
                            mimeType = inferredMime,
                            sizeBytes = bytes.size.toLong(),
                            badge = ext.uppercase(Locale.US).ifBlank { "AUDIO" }.take(5),
                            inlineBytes = bytes
                        )
                    }
                }

                mime in MHTML_MIME_TYPES || ext in MHTML_FILE_EXTENSIONS -> {
                    val bytes = readBoundedBytes(uri, MAX_MHTML_FILE_BYTES)
                    if (bytes == null) {
                        rejected += "\"$displayName\" is over 15 MB or couldn't be read."
                    } else {
                        val extracted = MhtmlTextExtractor.extractReadableText(
                            rawBytes = bytes,
                            fileName = displayName.ifBlank { "page.mhtml" },
                            maxChars = MAX_TEXT_CHARS
                        )
                        if (extracted.isBlank()) {
                            rejected += "Couldn't extract readable text from \"$displayName\"."
                        } else {
                            decoded += GeminiAttachment(
                                name = displayName.ifBlank { "page.mhtml" },
                                mimeType = "text/plain",
                                sizeBytes = bytes.size.toLong(),
                                badge = "MHTML",
                                textContent = extracted
                            )
                        }
                    }
                }

                mime.startsWith("text/") ||
                    mime == "application/json" ||
                    mime == "application/xml" ||
                    mime == "application/javascript" ||
                    mime == "application/rtf" ||
                    ext in TEXT_FILE_EXTENSIONS -> {
                    val bytes = readBoundedBytes(uri, MAX_TEXT_FILE_BYTES)
                    if (bytes == null) {
                        rejected += "\"$displayName\" is over 5 MB or couldn't be read."
                    } else {
                        val rawText = bytes.toString(Charsets.UTF_8)
                        val safeText = if (rawText.length > MAX_TEXT_CHARS) {
                            rawText.take(MAX_TEXT_CHARS) + "\n\n[Truncated after $MAX_TEXT_CHARS characters]"
                        } else {
                            rawText
                        }
                        decoded += GeminiAttachment(
                            name = displayName.ifBlank { "notes.txt" },
                            mimeType = mime.ifBlank { "text/plain" },
                            sizeBytes = bytes.size.toLong(),
                            badge = ext.uppercase(Locale.US).ifBlank { "TXT" }.take(5),
                            textContent = safeText
                        )
                    }
                }

                else -> {
                    // Last-chance attempt: try decoding as bitmap if MIME was generic (e.g. application/octet-stream)
                    val fallbackBmp = decodeScaledBitmap(uri)
                    if (fallbackBmp != null) {
                        decoded += GeminiAttachment(
                            name = displayName.ifBlank { "photo.jpg" },
                            mimeType = "image/jpeg",
                            sizeBytes = queriedSize,
                            badge = "IMG",
                            previewBitmap = fallbackBmp
                        )
                    } else {
                        rejected += "\"${displayName.ifBlank { "This file" }}\" isn't supported yet. Use images, PDFs, MHTML web pages, text/code/CSV/Markdown, or audio."
                    }
                }
            }
        }

        AttachmentDecodeResult(attachments = decoded, rejectedReasons = rejected)
    }

    private fun queryUriMetadata(uri: Uri): Pair<String, Long> {
        var name = ""
        var size = 0L
        runCatching {
            appContext.contentResolver.query(
                uri,
                arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE),
                null,
                null,
                null
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (nameIdx >= 0) name = cursor.getString(nameIdx).orEmpty()
                    if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) size = cursor.getLong(sizeIdx)
                }
            }
        }
        if (name.isBlank()) {
            name = uri.lastPathSegment?.substringAfterLast('/')?.substringAfterLast(':').orEmpty()
        }
        return name to size
    }

    private fun readBoundedBytes(uri: Uri, maxBytes: Int): ByteArray? {
        return try {
            appContext.contentResolver.openInputStream(uri)?.use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(16 * 1024)
                var total = 0
                while (true) {
                    val read = input.read(buf)
                    if (read <= 0) break
                    total += read
                    if (total > maxBytes) return null
                    out.write(buf, 0, read)
                }
                out.toByteArray()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to read attachment bytes: $uri", e)
            null
        }
    }

    private fun decodeScaledBitmap(uri: Uri): Bitmap? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val decoded = runCatching {
                val source = ImageDecoder.createSource(appContext.contentResolver, uri)
                ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
                    decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                    decoder.isMutableRequired = false
                    val w = info.size.width
                    val h = info.size.height
                    val longest = max(w, h)
                    if (longest > MAX_CHAT_IMAGE_PX && longest > 0) {
                        val scale = MAX_CHAT_IMAGE_PX.toFloat() / longest.toFloat()
                        decoder.setTargetSize(
                            (w * scale).roundToInt().coerceAtLeast(1),
                            (h * scale).roundToInt().coerceAtLeast(1)
                        )
                    }
                }
            }.onFailure { err ->
                Log.w(TAG, "ImageDecoder failed for $uri: ${err.message}")
            }.getOrNull()
            if (decoded != null) return decoded
        }

        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            appContext.contentResolver.openInputStream(uri)?.use {
                BitmapFactory.decodeStream(it, null, bounds)
            }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
            var sample = 1
            while ((bounds.outWidth / (sample * 2)) >= MAX_CHAT_IMAGE_PX ||
                (bounds.outHeight / (sample * 2)) >= MAX_CHAT_IMAGE_PX
            ) {
                sample *= 2
            }
            val opts = BitmapFactory.Options().apply {
                inSampleSize = sample
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
            val raw = appContext.contentResolver.openInputStream(uri)?.use {
                BitmapFactory.decodeStream(it, null, opts)
            } ?: return null
            val longest = max(raw.width, raw.height)
            if (longest > MAX_CHAT_IMAGE_PX) {
                val scale = MAX_CHAT_IMAGE_PX.toFloat() / longest.toFloat()
                val scaled = Bitmap.createScaledBitmap(
                    raw,
                    (raw.width * scale).roundToInt().coerceAtLeast(1),
                    (raw.height * scale).roundToInt().coerceAtLeast(1),
                    true
                )
                if (scaled !== raw) raw.recycle()
                scaled
            } else {
                raw
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to decode chat attachment: $uri", e)
            null
        }
    }
}
