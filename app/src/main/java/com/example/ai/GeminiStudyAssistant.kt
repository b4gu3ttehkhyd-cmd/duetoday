package com.example.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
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
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

private const val TAG = "GeminiStudyAssistant"
private const val PRIMARY_MODEL_NAME = "gemini-4-hydrogen"
private const val FALLBACK_MODEL_NAME = "gemini-3.5-flash-lite"
private const val PRIMARY_TIMEOUT_MS = 25_000L
private const val FALLBACK_TIMEOUT_MS = 35_000L
private const val MAX_CHAT_IMAGE_PX = 1920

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

enum class ChatRole {
    USER,
    ASSISTANT
}

data class GeminiChatMessage(
    val id: String = UUID.randomUUID().toString(),
    val role: ChatRole,
    val text: String,
    val images: List<Bitmap> = emptyList(),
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
                2. Never invent assignments, grades, or due dates that are not in the synced workspace. If Canvas is not connected or an assignment has no description yet, say so clearly and ask the student to paste details or attach a photo/screenshot of the prompt.
                3. Be genuinely helpful and actionable: prioritize by urgency/points/grade impact, propose realistic time-blocked study plans fitting around their actual class schedule, break essays/projects into concrete steps, explain concepts clearly, and quiz or review drafts when asked.
                4. Keep responses crisp, well-structured, and easy to scan on a phone screen using short headings or bullet lists.
                5. Support academic integrity: teach, outline, scaffold, and give feedback rather than encouraging dishonesty.
                """.trimIndent()
            )
        }
    }

    private fun createModel(modelName: String, level: ThinkingLevel): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            generationConfig = generationConfig {
                temperature = 0.4f
                maxOutputTokens = 4096
                thinkingConfig = thinkingConfig {
                    thinkingLevel = level
                }
            },
            systemInstruction = sharedSystemInstruction
        )

    private val primaryModel by lazy {
        // gemini-4-hydrogen defaults to HIGH and rejects MINIMAL with HTTP 400; LOW keeps latency responsive.
        createModel(modelName = PRIMARY_MODEL_NAME, level = ThinkingLevel.LOW)
    }

    private val fallbackModel by lazy {
        createModel(modelName = FALLBACK_MODEL_NAME, level = ThinkingLevel.MINIMAL)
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
            Log.w(TAG, "Primary model timed out after ${PRIMARY_TIMEOUT_MS}ms; falling back", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isTransientAiFailure(e)) {
                throw e
            }
            Log.w(TAG, "Primary model hit transient failure; falling back", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallbackModel) }
    }

    suspend fun streamReply(
        syncedWorkspaceContext: String,
        priorMessages: List<GeminiChatMessage>,
        userPrompt: String,
        attachedImages: List<Bitmap>,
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
                .filter { !it.isError && !it.isStreaming && (it.text.isNotBlank() || it.images.isNotEmpty()) }
                .takeLast(16)
                .forEach { msg ->
                    val roleName = if (msg.role == ChatRole.USER) "user" else "model"
                    add(
                        content(roleName) {
                            msg.images.forEach { bmp -> image(bmp) }
                            if (msg.text.isNotBlank()) {
                                text(msg.text)
                            }
                        }
                    )
                }
        }

        val outgoingContent = content("user") {
            attachedImages.forEach { bmp -> image(bmp) }
            if (userPrompt.isNotBlank()) {
                text(userPrompt)
            } else if (attachedImages.isNotEmpty()) {
                text("Please analyze this photo and help me with this work.")
            }
        }

        return runWithFallback { model ->
            val chat = model.startChat(history = history)
            val accumulated = StringBuilder()
            chat.sendMessageStream(outgoingContent).collect { chunk ->
                val delta = chunk.text
                if (!delta.isNullOrEmpty()) {
                    accumulated.append(delta)
                    onStreamingText(accumulated.toString())
                }
            }
            accumulated.toString()
        }
    }

    suspend fun decodeImages(uris: List<Uri>): List<Bitmap> = withContext(Dispatchers.IO) {
        uris.take(3).mapNotNull { uri -> decodeScaledBitmap(uri) }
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
