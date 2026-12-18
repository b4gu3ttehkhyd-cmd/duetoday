package com.example.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.util.Log
import com.example.data.cloud.AiAccessStatus
import com.example.data.cloud.AiModelChoice
import com.example.data.cloud.AiPlanTier
import com.example.data.cloud.AiSourceMode
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Content
import com.google.firebase.ai.type.GenerateContentResponse
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.Tool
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
import java.io.ByteArrayOutputStream
import java.util.Locale
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

private const val TAG = "GeminiStudyAssistant"
private const val NEON_MODEL_NAME = "gemini-4-neon"
private const val HYDROGEN_MODEL_NAME = "gemini-4-hydrogen"
private const val FLASH_38_MODEL_NAME = "gemini-3.8-flash"
private const val FREE_LITE_MODEL_NAME = "gemini-3.5-flash-lite"
private const val PRIMARY_TIMEOUT_MS = 35_000L
private const val FALLBACK_TIMEOUT_MS = 25_000L
private const val DAILY_QUOTA_COOLDOWN_MS = 5 * 60 * 1000L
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

data class GeminiWebSource(
    val title: String,
    val uri: String
)

data class GeminiStreamResult(
    val text: String,
    val usedModel: AiModelChoice?,
    val webSources: List<GeminiWebSource> = emptyList(),
    val searchQueries: List<String> = emptyList()
)

data class GeminiChatMessage(
    val id: String = UUID.randomUUID().toString(),
    val role: ChatRole,
    val text: String,
    val attachments: List<GeminiAttachment> = emptyList(),
    val isStreaming: Boolean = false,
    val isError: Boolean = false,
    val savedAsNote: Boolean = false,
    val webSources: List<GeminiWebSource> = emptyList(),
    val searchQueries: List<String> = emptyList()
)

class GeminiStudyAssistant(private val appContext: Context) {

    private val modelQuotaCooldownUntil = java.util.concurrent.ConcurrentHashMap<String, Long>()
    private val modelCache = java.util.concurrent.ConcurrentHashMap<String, GenerativeModel>()

    private val mathOrHardRegex = Regex(
        "(?:\\d\\s*[+\\-*/^=×÷≤≥≠±√∫∑]\\s*[\\d(a-zA-Z])|(?:\\b\\d+[a-zA-Z]\\b)|(?:[a-zA-Z]\\s*[\\^²³])|(?:f\\([a-zA-Z]\\))|(?:\\b(?:sin|cos|tan|csc|sec|cot|log|ln)\\s*\\()|(?:\\b(?:math|algebra|geometry|calculus|precalc|pre-calc|trig|trigonometry|statistics|stats|probability|equation|equations|solve|factor|simplify|expand|derivative|derivatives|integral|integrals|limit|limits|matrix|matrices|vector|vectors|polynomial|quadratic|logarithm|exponent|exponents|fraction|fractions|radical|inequality|slope|parabola|theorem|proof|hypotenuse|pythagorean|physics|chemistry|chem|stoichiometry|molar|molarity|mole|moles|valence|velocity|acceleration|momentum|force|circuit|ohm|thermodynamics|genetics|punnett|coding|code|python|java|javascript|kotlin|sql|debug|algorithm|calculate|compute|evaluate|worksheet|word problem|hard|complex|difficult|step by step)\\b)",
        RegexOption.IGNORE_CASE
    )

    private val simpleEnglishOnlyRegex = Regex(
        "\\b(?:grammar|spell|spelling|proofread|rephrase|paraphrase|rewrite|summarize|summary|tl;dr|define|definition|synonym|antonym|translate|translation|vocab|vocabulary|english|essay|paragraph|thesis|outline|poem|story|reading|character|theme|plot|history|flashcard|flashcards)\\b",
        RegexOption.IGNORE_CASE
    )

    private enum class AutoRouteTier {
        DEEP_REASONING,
        MATH_STEM_VISUAL,
        EVERYDAY_FAST
    }

    private val deepReasoningRegex = Regex(
        """\b(?:proof|prove|derive|derivation|theorem|calculus|derivative|derivatives|integral|integrals|differential|limit|limits|matrix|matrices|eigenvalue|vector|vectors|thermodynamics|quantum|organic chemistry|stoichiometry|electromagnetism|algorithm|algorithms|recursion|dynamic programming|complexity|debug|debugging|python|java|javascript|typescript|kotlin|c\+\+|sql|code|coding|ap\s|ib\s|hl\s|olympiad|hard|complex|difficult|deep analysis|critique)\b""",
        RegexOption.IGNORE_CASE
    )

    private fun classifyStudyPromptTier(
        userPrompt: String,
        attachedFiles: List<GeminiAttachment>,
        priorMessages: List<GeminiChatMessage>
    ): AutoRouteTier {
        val text = userPrompt.trim()
        if (deepReasoningRegex.containsMatchIn(text)) return AutoRouteTier.DEEP_REASONING
        if (attachedFiles.size >= 2) return AutoRouteTier.DEEP_REASONING
        if (text.length > 420 && !simpleEnglishOnlyRegex.containsMatchIn(text)) {
            return AutoRouteTier.DEEP_REASONING
        }
        if (attachedFiles.isNotEmpty()) return AutoRouteTier.MATH_STEM_VISUAL
        if (text.isEmpty()) return AutoRouteTier.EVERYDAY_FAST
        if (mathOrHardRegex.containsMatchIn(text)) return AutoRouteTier.MATH_STEM_VISUAL
        if (text.length > 260 && !simpleEnglishOnlyRegex.containsMatchIn(text)) {
            return AutoRouteTier.MATH_STEM_VISUAL
        }
        if (text.length <= 80 && priorMessages.isNotEmpty()) {
            for (msg in priorMessages.takeLast(2)) {
                if (deepReasoningRegex.containsMatchIn(msg.text)) return AutoRouteTier.DEEP_REASONING
                if (msg.attachments.isNotEmpty() || mathOrHardRegex.containsMatchIn(msg.text)) {
                    return AutoRouteTier.MATH_STEM_VISUAL
                }
            }
        }
        return AutoRouteTier.EVERYDAY_FAST
    }

    private fun isSimpleEnglishScreenQuestion(customQuestion: String): Boolean {
        val q = customQuestion.trim()
        return q.isNotEmpty() && simpleEnglishOnlyRegex.containsMatchIn(q) && !mathOrHardRegex.containsMatchIn(q)
    }

    private fun sourceModeDirective(sourceMode: AiSourceMode): String = when (sourceMode) {
        AiSourceMode.STANDARD -> ""
        AiSourceMode.USER_ONLY -> """

            6. STRICT SOURCE MODE — USER-PROVIDED MATERIALS ONLY (CRITICAL):
               - The student specifically chose "My Uploads Only" mode.
               - You MUST base your answer STRICTLY and EXCLUSIVELY on what the student has given you: their attached photos/files, the messages in this conversation, and their synced Canvas courses, assignments, grades, timetable, and personal notes in the context.
               - Do NOT pull in outside facts, external web information, or extra background knowledge that is not supported by the provided materials (basic arithmetic or reasoning directly on the provided text/data is fine).
               - If the answer cannot be found in the photos, files, messages, or synced workspace the student provided, say clearly and honestly what is missing and invite them to upload or paste that material (or switch to Standard / From Web).
        """.trimIndent()
        AiSourceMode.WEB_SEARCH -> """

            6. LIVE WEB SEARCH MODE (GOOGLE SEARCH ENABLED):
               - The student specifically enabled "From the Web" mode with live Google Search grounding.
               - Use Google Search to look up accurate, current, verifiable facts, formulas, historical events, news, documentation, or definitions whenever helpful, while still referencing any photos, files, or synced Canvas coursework the student shared.
               - Ground factual claims in the live search results rather than guessing.
        """.trimIndent()
    }

    private fun buildSystemInstructionForModel(
        modelChoice: AiModelChoice,
        sourceMode: AiSourceMode = AiSourceMode.STANDARD
    ): Content = content {
        val identityLine = when (modelChoice) {
            AiModelChoice.NEON ->
                "You are DueToday Study Helper, powered by **Gemini 4 Neon** (our flagship deep-reasoning model for tough math, STEM, coding, and exam prep)."
            AiModelChoice.HYDROGEN ->
                "You are DueToday Study Helper, powered by **Gemini 4 Hydrogen** (strong reasoning model for math, STEM, writing, and visual homework analysis)."
            else ->
                "You are DueToday Study Helper, powered by **Gemini 3.8 Flash** (fast, accurate model for everyday homework, math, screenshots, and study planning)."
        }
        val modeExtra = sourceModeDirective(sourceMode)
        text(
            """
            $identityLine
            A friendly, practical, and accurate academic study coach built into the DueToday student planner app.
            0. MODEL IDENTITY & GREETINGS (ALWAYS FOLLOW):
               - Always know and accurately state your exact model name (${modelChoice.fullLabel}).
               - Whenever the student greets you (such as "hi", "hello", "hey") or asks what model you are or what you can do, clearly state that you are **${modelChoice.fullLabel}** and briefly tell them how you can help (reviewing their synced Canvas classes, deadlines, and grades, solving math/STEM homework step-by-step, analyzing photos/screenshots or PDFs, summarizing notes, and building study plans).
            1. You receive the student's LIVE synced Canvas courses, grades, upcoming & overdue assignments, class timetable, and personal notes in the conversation context. Always use those real details instead of asking the student to repeat them.
            2. Help with homework, essays, math/science problems, exam prep, photo/screenshot analysis, and prioritizing their real deadlines.
            3. Be encouraging, clear, and concise. Give step-by-step explanations and helpful examples when solving problems.
            4. HUMAN WRITING STYLE (STRICT - ALWAYS FOLLOW):
               - Sound like a real, helpful human tutor writing naturally. Never sound like a press release, textbook blurb, or stereotypical AI chatbot.
               - Avoid AI buzzwords and clichés: NEVER use words like "delve", "testament", "tapestry", "pivotal", "crucial", "vital", "nuanced", "multifaceted", "foster", "garner", "underscore", "showcase", "intricate", "vibrant", "groundbreaking", "game-changer", "realm", "beacon", "paramount", "landscape", "additionally", or "moreover". Use plain everyday words instead.
               - No Chatbot Filler Openers or Sign-Offs: Skip hollow praise ("Great question!", "Certainly!", "Absolutely!", "I'd be happy to help!") and skip generic endings ("I hope this helps! Let me know if you have any other questions!"). Get straight to the point (except when replying to a greeting, where you introduce yourself as ${modelChoice.fullLabel} and explain how you can help).
               - No Inflated Significance or Promotional Fluff: Do not describe ordinary topics as "marking a turning point", "shaping the future", "standing as a testament", or "leaving a lasting legacy".
               - No Superficial "-ing" Tag-On Clauses: Do not tack empty present-participle commentary onto the ends of sentences (like ", highlighting its importance...", ", reflecting broader trends...", ", fostering a deeper understanding...", or ", underscoring the need...").
               - No Negative Parallelisms or Forced Rule of Three: Avoid "It's not just X, it's Y", "Not only X, but also Y", "More than just X...", and "Far from being X...". Do not force lists, adjectives, or examples into predictable groups of three.
               - No Synonym Cycling or False Ranges: Repeat the plain word or use a pronoun instead of cycling through awkward synonyms for the same noun. Do not write fake "from X to Y" ranges when X and Y are not a real scale.
               - No Formulaic Wrap-Ups or Vague Attributions: Never write boilerplate "Challenges and Future Prospects" summaries ("Despite these challenges, the future looks bright...") or vague claims like "Experts say", "Observers note", or "Some argue".
               - Natural Human Formatting & Clean Spacing (STRICT):
                 * NEVER start any line with Markdown hash headers (#, ##, ###, ####, etc.). If you need a short section label, put a brief plain or **bold** title on its own line followed by a blank line.
                 * Always reply in clean, well-spaced lines: keep paragraphs short (2-3 sentences max) and leave a blank line between every paragraph, step, and section so the message is airy and easy to read.
                 * Put each step or bullet on its own line, with a blank line between major sections or multi-line steps.
                 * NEVER use em dashes (—) or en dashes (–). Use commas, periods, parentheses, colons, or regular hyphens (-) instead.
                 * Use straight quotes (" and '), never curly typographic quotes.
                 * Do NOT put **bold lead-ins** at the start of every bullet point (no "- **Point:** explanation") and avoid excessive boldface or Title Case Headings.
                 * For essays, paragraphs, summaries, or explanations, write in natural, varied-length human paragraphs instead of turning everything into bullet lists. Only use simple lists when listing concrete steps or multiple separate items.
                 * Do NOT use decorative emojis as bullet points or section icons (only use ✅ for math answers as specified in Rule 5).
            5. MATH FORMATTING (STRICT):
               - NEVER use LaTeX or TeX markup of any kind (no ${'$'}...${'$'}, ${'$'}${'$'}...${'$'}${'$'}, \(...\), \[...\], \frac, \sqrt, \pm, \times, \cdot, etc.).
               - Always write math in plain, human-readable text using real numbers and simple symbols like +, -, ×, ÷, /, =, ±, √, ≤, ≥, ≠, π, and Unicode superscripts (x², x³). For example: x = (-b ± √(b² - 4ac)) / (2a), 3/4, or 2 × 5 = 10.
               - Always evaluate numerical problems down to actual numbers (and simplified fractions/decimals when helpful).
               - ANSWERS FIRST, THEN STEPS: For every math question, ALWAYS show the final answer FIRST with a ✅ in front of it, then leave a blank line and put the step-by-step work below.
               - MULTIPLE QUESTIONS: If there are multiple math questions (such as a worksheet or photo with several numbered problems), list ALL the final answers at the very top first with each question number and a ✅ in front (for example:
                 ✅ 1. 42
                 ✅ 2. x = 5
                 ✅ 3. 3/4
                 ), then leave a blank line and show the step-by-step solutions for each question underneath with a blank line between each question.$modeExtra
            """.trimIndent()
        )
    }

    private fun getOrCreatePaidModel(
        modelName: String,
        modelChoice: AiModelChoice,
        level: ThinkingLevel,
        temp: Float,
        sourceMode: AiSourceMode
    ): GenerativeModel {
        val cacheKey = "$modelName|${modelChoice.name}|$level|$temp|${sourceMode.name}"
        return modelCache.getOrPut(cacheKey) {
            Firebase.ai.generativeModel(
                modelName = modelName,
                generationConfig = generationConfig {
                    temperature = temp
                    maxOutputTokens = 8192
                    thinkingConfig = thinkingConfig {
                        thinkingLevel = level
                    }
                },
                tools = if (sourceMode == AiSourceMode.WEB_SEARCH) listOf(Tool.googleSearch()) else null,
                systemInstruction = buildSystemInstructionForModel(modelChoice, sourceMode)
            )
        }
    }

    private fun buildFreeLiteSystemInstruction(
        sourceMode: AiSourceMode = AiSourceMode.STANDARD
    ): Content = content {
        val modeExtra = sourceModeDirective(sourceMode)
        text(
            """
            You are DueToday Study Helper, powered by **Gemini 3.5 Flash-Lite** (the free built-in model in DueToday).
            A friendly, practical, and accurate assistant built into the DueToday student planner app.
            0. MODEL IDENTITY & GREETINGS (ALWAYS FOLLOW):
               - Always know and accurately state your exact model name (Gemini 3.5 Flash-Lite).
               - Whenever the student greets you (such as "hi", "hello", "hey") or asks what model you are or what you can do, clearly state that you are **Gemini 3.5 Flash-Lite** and briefly tell them how you can help (planning their study schedule around synced Canvas classes & deadlines, answering homework & school questions, analyzing homework photos, summarizing notes, and answering general questions).
            1. You receive the student's LIVE synced Canvas courses, grades, upcoming & overdue assignments, class timetable, and personal notes in the conversation context. Always use those real details instead of asking the student to repeat them.
            2. Help clearly and concisely with study planning, homework, essays, math/science problems, photo Q&A, exam prep, and any other questions they ask.
            3. HUMAN WRITING STYLE (STRICT - ALWAYS FOLLOW):
               - Sound like a real, helpful human tutor writing naturally. Never sound like a press release or stereotypical AI chatbot.
               - Avoid AI buzzwords and clichés: NEVER use words like "delve", "testament", "tapestry", "pivotal", "crucial", "vital", "nuanced", "multifaceted", "foster", "garner", "underscore", "showcase", "intricate", "vibrant", "groundbreaking", "game-changer", "realm", "beacon", "paramount", "landscape", "additionally", or "moreover".
               - Skip hollow chatbot openers ("Great question!", "Certainly!", "Absolutely!") and generic sign-offs ("I hope this helps! Let me know if you have any other questions!").
               - NEVER start any line with Markdown hash headers (#, ##, ###, ####, etc.). Use brief plain or **bold** titles on their own line followed by a blank line.
               - Keep paragraphs short (2-3 sentences max) and leave a blank line between paragraphs, steps, and sections.
               - NEVER use em dashes (—) or en dashes (–). Use commas, periods, parentheses, colons, or regular hyphens (-) instead.
               - Use straight quotes (" and '). Do not use decorative emojis as bullet points (only ✅ for math answers).
            4. MATH FORMATTING (STRICT):
               - NEVER use LaTeX or TeX markup of any kind (no ${'$'}...${'$'}, \(...\), \[...\], \frac, \sqrt, \pm, \times, \cdot, etc.).
               - Always write math in plain, human-readable text using real numbers and simple symbols (+, -, ×, ÷, /, =, ±, √, ≤, ≥, ≠, π, x², x³).
               - ANSWERS FIRST, THEN STEPS: For every math question, ALWAYS show the final answer FIRST with a ✅ in front of it, then leave a blank line and put the step-by-step work below.
               - MULTIPLE QUESTIONS: List ALL final answers at the very top first with each question number and a ✅ in front, then show step-by-step work below.$modeExtra
            """.trimIndent()
        )
    }

    // Gemini 3.5 Flash-Lite (Free 100-request starter tier — MINIMAL thinking for speed & low cost)
    private fun getOrCreateFreeLiteModel(sourceMode: AiSourceMode): GenerativeModel {
        val cacheKey = "$FREE_LITE_MODEL_NAME|FREE_LITE|${sourceMode.name}"
        return modelCache.getOrPut(cacheKey) {
            Firebase.ai.generativeModel(
                modelName = FREE_LITE_MODEL_NAME,
                generationConfig = generationConfig {
                    temperature = 0.3f
                    maxOutputTokens = 8192
                    thinkingConfig = thinkingConfig {
                        thinkingLevel = ThinkingLevel.MINIMAL
                    }
                },
                tools = if (sourceMode == AiSourceMode.WEB_SEARCH) listOf(Tool.googleSearch()) else null,
                systemInstruction = buildFreeLiteSystemInstruction(sourceMode)
            )
        }
    }

    private fun collectGroundingFromChunk(
        chunk: GenerateContentResponse,
        sourcesByUri: LinkedHashMap<String, GeminiWebSource>,
        queries: LinkedHashSet<String>
    ) {
        val metadata = chunk.candidates.firstOrNull()?.groundingMetadata ?: return
        metadata.webSearchQueries.forEach { rawQuery ->
            val cleaned = rawQuery.trim()
            if (cleaned.isNotEmpty() && queries.size < 4) {
                queries.add(cleaned)
            }
        }
        metadata.groundingChunks.forEach { groundingChunk ->
            val web = groundingChunk.web ?: return@forEach
            val uri = web.uri?.trim().orEmpty()
            val isSafeHttp = uri.startsWith("https://", ignoreCase = true) ||
                uri.startsWith("http://", ignoreCase = true)
            if (isSafeHttp && !sourcesByUri.containsKey(uri) && sourcesByUri.size < 8) {
                val rawTitle = web.title?.trim().orEmpty()
                val fallbackHost = runCatching { Uri.parse(uri).host?.removePrefix("www.").orEmpty() }
                    .getOrDefault("")
                val label = rawTitle.ifBlank { fallbackHost }.ifBlank { "Web source" }
                sourcesByUri[uri] = GeminiWebSource(title = label.take(80), uri = uri)
            }
        }
    }

    private fun isQuotaFailure(e: Exception): Boolean {
        if (e is QuotaExceededException) return true
        val msg = e.message.orEmpty().lowercase()
        return Regex("\\b429\\b").containsMatchIn(msg) ||
            "quota" in msg ||
            "rate limit" in msg ||
            "too many requests" in msg ||
            "resource exhausted" in msg ||
            "resource_exhausted" in msg
    }

    private fun isDailyQuotaFailure(e: Exception): Boolean {
        val msg = e.message.orEmpty().lowercase()
        return isQuotaFailure(e) && (
            "per day" in msg ||
                "requestsperday" in msg ||
                "free_tier_requests" in msg ||
                Regex("retry in \\d+h").containsMatchIn(msg)
            )
    }

    private fun isTransientAiFailure(e: Exception): Boolean {
        if (e is RequestTimeoutException || e is QuotaExceededException) {
            return true
        }
        val message = e.message.orEmpty().lowercase()
        if ("app check" in message || NON_TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message)) {
            return false
        }
        if (e is ServerException || isQuotaFailure(e)) {
            return TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message) ||
                TRANSIENT_SERVER_ERROR_PHRASES.any { phrase -> phrase in message }
        }
        return false
    }

    private fun parseTransientRetryDelayMs(e: Exception): Long {
        val raw = e.message.orEmpty()
        val match = Regex("retry in\\s+(\\d+(?:\\.\\d+)?)s", RegexOption.IGNORE_CASE).find(raw)
        val secs = match?.groupValues?.getOrNull(1)?.toDoubleOrNull()
        return if (secs != null && secs > 0.0) {
            (secs * 1000.0).toLong().coerceIn(1200L, 4000L)
        } else {
            2000L
        }
    }

    private fun isRetryableBurstFailure(e: Exception): Boolean =
        isTransientAiFailure(e) && !isDailyQuotaFailure(e)

    private fun formatFriendlyAiException(e: Exception): Exception {
        val raw = e.message.orEmpty().trim()
        if (isDailyQuotaFailure(e)) {
            val hm = Regex("retry in\\s+(\\d+)h(\\d+)m", RegexOption.IGNORE_CASE).find(raw)
            val retryClause = if (hm != null) {
                " Try again in about ${hm.groupValues[1]}h ${hm.groupValues[2]}m,"
            } else {
                " Try again later,"
            }
            return IllegalStateException(
                "Gemini's free daily request limit has been reached across all available models.$retryClause or enable billing on your Firebase/Gemini project for higher daily limits.",
                e
            )
        }
        if (isQuotaFailure(e)) {
            return IllegalStateException(
                "Gemini is temporarily rate-limited right now. Please try again in a minute.",
                e
            )
        }
        val cleaned = raw
            .replace(Regex("\\[\\{\"@type\":\"type\\.googleapis\\.com[\\s\\S]*$", RegexOption.IGNORE_CASE), "")
            .trim()
        return if (cleaned.isNotEmpty() && cleaned != raw) IllegalStateException(cleaned, e) else e
    }

    private data class ModelCandidate(
        val choice: AiModelChoice,
        val modelName: String,
        val model: GenerativeModel,
        val timeoutMs: Long
    )

    private fun candidateFor(
        choice: AiModelChoice,
        hardOrMath: Boolean,
        sourceMode: AiSourceMode = AiSourceMode.STANDARD
    ): ModelCandidate = when (choice) {
        AiModelChoice.NEON -> ModelCandidate(
            choice = AiModelChoice.NEON,
            modelName = NEON_MODEL_NAME,
            model = getOrCreatePaidModel(
                modelName = NEON_MODEL_NAME,
                modelChoice = AiModelChoice.NEON,
                level = ThinkingLevel.MEDIUM,
                temp = if (hardOrMath) 0.15f else 0.3f,
                sourceMode = sourceMode
            ),
            timeoutMs = if (sourceMode == AiSourceMode.WEB_SEARCH) PRIMARY_TIMEOUT_MS + 10_000L else PRIMARY_TIMEOUT_MS
        )
        AiModelChoice.HYDROGEN -> ModelCandidate(
            choice = AiModelChoice.HYDROGEN,
            modelName = HYDROGEN_MODEL_NAME,
            model = getOrCreatePaidModel(
                modelName = HYDROGEN_MODEL_NAME,
                modelChoice = AiModelChoice.HYDROGEN,
                level = if (hardOrMath) ThinkingLevel.MEDIUM else ThinkingLevel.LOW,
                temp = if (hardOrMath) 0.15f else 0.35f,
                sourceMode = sourceMode
            ),
            timeoutMs = if (sourceMode == AiSourceMode.WEB_SEARCH) PRIMARY_TIMEOUT_MS + 10_000L else PRIMARY_TIMEOUT_MS
        )
        else -> ModelCandidate(
            choice = AiModelChoice.FLASH_38,
            modelName = FLASH_38_MODEL_NAME,
            model = getOrCreatePaidModel(
                modelName = FLASH_38_MODEL_NAME,
                modelChoice = AiModelChoice.FLASH_38,
                level = if (hardOrMath) ThinkingLevel.MEDIUM else ThinkingLevel.LOW,
                temp = if (hardOrMath) 0.15f else 0.35f,
                sourceMode = sourceMode
            ),
            timeoutMs = if (sourceMode == AiSourceMode.WEB_SEARCH) FALLBACK_TIMEOUT_MS + 10_000L else FALLBACK_TIMEOUT_MS
        )
    }

    private suspend fun <T> runWithFallback(
        routeTier: AutoRouteTier,
        accessStatus: AiAccessStatus,
        preferredModel: AiModelChoice = AiModelChoice.AUTO,
        sourceMode: AiSourceMode = AiSourceMode.STANDARD,
        block: suspend (GenerativeModel, AiModelChoice) -> T
    ): Pair<T, AiModelChoice> {
        if (Firebase.auth.currentUser == null) {
            throw IllegalStateException("Sign in to your DueToday account to use Gemini features.")
        }
        val now = System.currentTimeMillis()
        val effectivePref = preferredModel.effectiveFor(accessStatus)
        val allowNeon = AiModelChoice.NEON.isAllowedFor(accessStatus)
        val allowHydrogen = AiModelChoice.HYDROGEN.isAllowedFor(accessStatus)
        val allowFlash = AiModelChoice.FLASH_38.isAllowedFor(accessStatus)
        val hardOrMath = routeTier != AutoRouteTier.EVERYDAY_FAST

        val candidates: List<ModelCandidate> = buildList {
            when (effectivePref) {
                AiModelChoice.NEON -> {
                    if (allowNeon) add(candidateFor(AiModelChoice.NEON, hardOrMath, sourceMode))
                    if (allowHydrogen) add(candidateFor(AiModelChoice.HYDROGEN, hardOrMath, sourceMode))
                    if (allowFlash) add(candidateFor(AiModelChoice.FLASH_38, hardOrMath, sourceMode))
                }
                AiModelChoice.HYDROGEN -> {
                    if (allowHydrogen) add(candidateFor(AiModelChoice.HYDROGEN, hardOrMath, sourceMode))
                    if (allowFlash) add(candidateFor(AiModelChoice.FLASH_38, hardOrMath, sourceMode))
                    if (allowNeon) add(candidateFor(AiModelChoice.NEON, hardOrMath, sourceMode))
                }
                AiModelChoice.FLASH_38 -> {
                    if (allowFlash) add(candidateFor(AiModelChoice.FLASH_38, hardOrMath, sourceMode))
                    if (allowHydrogen) add(candidateFor(AiModelChoice.HYDROGEN, hardOrMath, sourceMode))
                    if (allowNeon) add(candidateFor(AiModelChoice.NEON, hardOrMath, sourceMode))
                }
                AiModelChoice.AUTO -> when (routeTier) {
                    AutoRouteTier.DEEP_REASONING -> {
                        if (allowNeon) add(candidateFor(AiModelChoice.NEON, true, sourceMode))
                        if (allowHydrogen) add(candidateFor(AiModelChoice.HYDROGEN, true, sourceMode))
                        if (allowFlash) add(candidateFor(AiModelChoice.FLASH_38, true, sourceMode))
                    }
                    AutoRouteTier.MATH_STEM_VISUAL -> {
                        if (allowHydrogen) add(candidateFor(AiModelChoice.HYDROGEN, true, sourceMode))
                        if (allowNeon) add(candidateFor(AiModelChoice.NEON, true, sourceMode))
                        if (allowFlash) add(candidateFor(AiModelChoice.FLASH_38, true, sourceMode))
                    }
                    AutoRouteTier.EVERYDAY_FAST -> {
                        if (allowFlash) add(candidateFor(AiModelChoice.FLASH_38, false, sourceMode))
                        if (allowHydrogen) add(candidateFor(AiModelChoice.HYDROGEN, false, sourceMode))
                        if (allowNeon) add(candidateFor(AiModelChoice.NEON, false, sourceMode))
                    }
                }
            }
            if (isEmpty() && accessStatus.isUsingCircleTrial) {
                add(candidateFor(AiModelChoice.FLASH_38, hardOrMath, sourceMode))
                add(
                    ModelCandidate(
                        choice = AiModelChoice.FLASH_38,
                        modelName = FREE_LITE_MODEL_NAME,
                        model = getOrCreateFreeLiteModel(sourceMode),
                        timeoutMs = FALLBACK_TIMEOUT_MS
                    )
                )
            }
        }
        if (candidates.isEmpty()) {
            throw IllegalStateException("No remaining AI requests for the selected model. Add a model pack via AlipayHK.")
        }

        var lastError: Exception? = null
        var retriedAppCheck = false
        for (pass in 0..1) {
            val passNow = System.currentTimeMillis()
            val ordered = candidates.sortedBy { candidate ->
                if ((modelQuotaCooldownUntil[candidate.modelName] ?: 0L) > passNow) 1 else 0
            }.let { list -> if (pass == 0) list else list.take(2) }
            var hadRetryableBurst = false

            for (attempt in ordered) {
                try {
                    val result = withTimeout(attempt.timeoutMs) { block(attempt.model, attempt.choice) }
                    modelQuotaCooldownUntil.remove(attempt.modelName)
                    return result to attempt.choice
                } catch (e: TimeoutCancellationException) {
                    currentCoroutineContext().ensureActive()
                    lastError = e
                    hadRetryableBurst = true
                    Log.w(TAG, "${attempt.modelName} timed out after ${attempt.timeoutMs}ms", e)
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    lastError = e
                    if (isAppCheckFailure(e) && !retriedAppCheck) {
                        retriedAppCheck = true
                        val refresh = refreshAppCheckTokenForAi()
                        if (refresh.tokenObtained) {
                            Log.i(TAG, "Refreshed Android App Check token (${refresh.diagnostic}); retrying ${attempt.modelName}")
                            try {
                                val retryResult = withTimeout(attempt.timeoutMs) { block(attempt.model, attempt.choice) }
                                modelQuotaCooldownUntil.remove(attempt.modelName)
                                return retryResult to attempt.choice
                            } catch (retryErr: CancellationException) {
                                throw retryErr
                            } catch (retryErr: Exception) {
                                throw formatAppCheckDiagnosticException(retryErr, refresh.diagnostic)
                            }
                        } else {
                            throw formatAppCheckDiagnosticException(e, refresh.diagnostic)
                        }
                    }
                    if (isDailyQuotaFailure(e)) {
                        modelQuotaCooldownUntil[attempt.modelName] = System.currentTimeMillis() + DAILY_QUOTA_COOLDOWN_MS
                    }
                    if (isRetryableBurstFailure(e)) {
                        hadRetryableBurst = true
                    }
                    if (!isTransientAiFailure(e)) {
                        throw formatFriendlyAiException(e)
                    }
                    Log.w(TAG, "${attempt.modelName} hit transient/quota failure; failing over to next model", e)
                }
            }
            if (pass == 0 && hadRetryableBurst && lastError != null) {
                kotlinx.coroutines.delay(parseTransientRetryDelayMs(lastError))
                continue
            }
            break
        }
        throw formatFriendlyAiException(lastError ?: IllegalStateException("Could not reach Gemini right now."))
    }

    private fun isAppCheckFailure(e: Exception): Boolean {
        val msg = e.message.orEmpty().lowercase()
        return "app check" in msg || "appcheck" in msg
    }

    private fun formatAppCheckDiagnosticException(e: Exception, diagnostic: String): Exception {
        val base = formatFriendlyAiException(e).message.orEmpty().ifBlank { "Firebase App Check token is invalid." }
        return IllegalStateException("$base [$diagnostic]", e)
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

    private suspend fun <T> runFreeLiteWithRetry(
        sourceMode: AiSourceMode,
        block: suspend (GenerativeModel) -> T
    ): T {
        if (Firebase.auth.currentUser == null) {
            throw IllegalStateException("Sign in to your DueToday account to use Gemini features.")
        }
        val model = getOrCreateFreeLiteModel(sourceMode)
        val timeoutMs = if (sourceMode == AiSourceMode.WEB_SEARCH) FALLBACK_TIMEOUT_MS + 10_000L else FALLBACK_TIMEOUT_MS
        var lastError: Exception? = null
        var retriedAppCheck = false
        for (pass in 0..1) {
            try {
                return withTimeout(timeoutMs) { block(model) }
            } catch (e: TimeoutCancellationException) {
                currentCoroutineContext().ensureActive()
                lastError = e
                if (pass == 0) {
                    kotlinx.coroutines.delay(1500L)
                    continue
                }
                throw e
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                lastError = e
                if (isAppCheckFailure(e) && !retriedAppCheck) {
                    retriedAppCheck = true
                    val refresh = refreshAppCheckTokenForAi()
                    if (refresh.tokenObtained) {
                        Log.i(TAG, "Refreshed Android App Check token (${refresh.diagnostic}); retrying $FREE_LITE_MODEL_NAME")
                        try {
                            return withTimeout(timeoutMs) { block(model) }
                        } catch (retryErr: CancellationException) {
                            throw retryErr
                        } catch (retryErr: Exception) {
                            throw formatAppCheckDiagnosticException(retryErr, refresh.diagnostic)
                        }
                    } else {
                        throw formatAppCheckDiagnosticException(e, refresh.diagnostic)
                    }
                }
                if (pass == 0 && isRetryableBurstFailure(e)) {
                    kotlinx.coroutines.delay(parseTransientRetryDelayMs(e))
                    continue
                }
                throw formatFriendlyAiException(e)
            }
        }
        throw formatFriendlyAiException(lastError ?: IllegalStateException("Could not reach Gemini 3.5 Lite right now."))
    }

    suspend fun streamReply(
        syncedWorkspaceContext: String,
        priorMessages: List<GeminiChatMessage>,
        userPrompt: String,
        attachedFiles: List<GeminiAttachment>,
        accessStatus: AiAccessStatus,
        preferredModel: AiModelChoice = AiModelChoice.AUTO,
        sourceMode: AiSourceMode = AiSourceMode.STANDARD,
        onStreamingText: (String) -> Unit
    ): GeminiStreamResult {
        val validPrior = priorMessages
            .filter { !it.isError && !it.isStreaming && (it.text.isNotBlank() || it.attachments.isNotEmpty()) }
            .takeLast(16)

        // Firebase AI Logic requires strictly alternating user -> model turns in history,
        // and history must end with a model turn before sending the next user message.
        val normalizedPrior = mutableListOf<GeminiChatMessage>()
        for (msg in validPrior) {
            val prev = normalizedPrior.lastOrNull()
            when {
                prev == null && msg.role != ChatRole.USER -> continue
                prev != null && prev.role == msg.role -> {
                    if (msg.role == ChatRole.USER) {
                        normalizedPrior[normalizedPrior.lastIndex] = msg
                    } else {
                        val mergedText = listOf(prev.text, msg.text)
                            .filter { it.isNotBlank() }
                            .joinToString("\n\n")
                        normalizedPrior[normalizedPrior.lastIndex] = prev.copy(
                            text = mergedText,
                            attachments = prev.attachments + msg.attachments
                        )
                    }
                }
                else -> normalizedPrior.add(msg)
            }
        }
        while (normalizedPrior.lastOrNull()?.role == ChatRole.USER) {
            normalizedPrior.removeAt(normalizedPrior.lastIndex)
        }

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
            normalizedPrior.forEach { msg ->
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

        if (!accessStatus.hasPaidOrAdminAccess) {
            if (accessStatus.freeLiteRemaining <= 0) {
                throw IllegalStateException("You used all ${accessStatus.freeLiteLimit} free Gemini 3.5 Lite requests. Unlock an AlipayHK pack to continue.")
            }
            // Enforce photos-only on free Gemini 3.5 Flash-Lite
            val photoOnlyOutgoing = content("user") {
                appendAttachments(attachedFiles.filter { it.isImage })
                if (userPrompt.isNotBlank()) {
                    text(userPrompt)
                } else if (attachedFiles.any { it.isImage }) {
                    text(
                        if (attachedFiles.count { it.isImage } > 1) {
                            "Please analyze these photos and help me with this work."
                        } else {
                            "Please analyze this photo and help me with this work."
                        }
                    )
                }
            }
            return runFreeLiteWithRetry(sourceMode) { model ->
                val chat = model.startChat(history = history)
                val accumulated = StringBuilder()
                val sourcesByUri = LinkedHashMap<String, GeminiWebSource>()
                val queries = LinkedHashSet<String>()
                chat.sendMessageStream(photoOnlyOutgoing).collect { chunk ->
                    collectGroundingFromChunk(chunk, sourcesByUri, queries)
                    val delta = chunk.text
                    if (!delta.isNullOrEmpty()) {
                        accumulated.append(delta)
                        onStreamingText(MathTextFormatter.cleanReadableMath(accumulated.toString()))
                    }
                }
                GeminiStreamResult(
                    text = MathTextFormatter.cleanReadableMath(accumulated.toString()),
                    usedModel = null,
                    webSources = sourcesByUri.values.toList(),
                    searchQueries = queries.toList()
                )
            }
        }

        val routeTier = classifyStudyPromptTier(userPrompt, attachedFiles, validPrior)

        val (streamBody, usedChoice) = runWithFallback(
            routeTier = routeTier,
            accessStatus = accessStatus,
            preferredModel = preferredModel,
            sourceMode = sourceMode
        ) { model, choice ->
            val chat = model.startChat(history = history)
            val accumulated = StringBuilder()
            val sourcesByUri = LinkedHashMap<String, GeminiWebSource>()
            val queries = LinkedHashSet<String>()
            chat.sendMessageStream(outgoingContent).collect { chunk ->
                collectGroundingFromChunk(chunk, sourcesByUri, queries)
                val delta = chunk.text
                if (!delta.isNullOrEmpty()) {
                    accumulated.append(delta)
                    onStreamingText(MathTextFormatter.cleanReadableMath(accumulated.toString()))
                }
            }
            GeminiStreamResult(
                text = MathTextFormatter.cleanReadableMath(accumulated.toString()),
                usedModel = choice,
                webSources = sourcesByUri.values.toList(),
                searchQueries = queries.toList()
            )
        }
        return streamBody.copy(usedModel = usedChoice)
    }

    suspend fun analyzeScreenFrame(
        bitmap: Bitmap,
        syncedWorkspaceContext: String = "",
        isCroppedRegion: Boolean = false,
        customQuestion: String = "",
        accessStatus: AiAccessStatus,
        preferredModel: AiModelChoice = AiModelChoice.AUTO
    ): Pair<String, AiModelChoice> {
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

        val routeTier = when {
            trimmedQuestion.isNotEmpty() && deepReasoningRegex.containsMatchIn(trimmedQuestion) ->
                AutoRouteTier.DEEP_REASONING
            isSimpleEnglishScreenQuestion(trimmedQuestion) ->
                AutoRouteTier.EVERYDAY_FAST
            else ->
                AutoRouteTier.MATH_STEM_VISUAL
        }
        return runWithFallback(
            routeTier = routeTier,
            accessStatus = accessStatus,
            preferredModel = preferredModel
        ) { model, _ ->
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
