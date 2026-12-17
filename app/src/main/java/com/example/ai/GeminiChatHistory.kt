package com.example.ai

import android.graphics.Bitmap
import androidx.compose.runtime.Immutable
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.roundToInt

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

data class GeminiWebSource(
    val title: String,
    val uri: String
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

@Immutable
data class SavedGeminiChat(
    val chatId: String,
    val title: String,
    val preview: String,
    val messages: List<GeminiChatMessage>,
    val createdAtMillis: Long,
    val updatedAtMillis: Long
)

object GeminiChatCodec {
    private const val MAX_MESSAGES_JSON_CHARS = 190_000
    private const val MAX_SAVED_MESSAGES = 200
    private const val MAX_SINGLE_MESSAGE_CHARS = 24_000
    private const val MAX_SAVED_ATTACHMENTS = 5

    fun newChatId(): String {
        val rand = UUID.randomUUID().toString().replace("-", "").take(8)
        return "chat_${System.currentTimeMillis()}_$rand"
    }

    fun generateTitle(messages: List<GeminiChatMessage>): String {
        val firstUser = messages.firstOrNull { it.role == ChatRole.USER }
        val rawText = firstUser?.text.orEmpty()
            .lineSequence()
            .map { it.trim() }
            .firstOrNull { it.isNotEmpty() }
            ?.replace(Regex("^[#*\\->\\s]+"), "")
            ?.replace("**", "")
            ?.replace("`", "")
            ?.replace(Regex("\\s+"), " ")
            ?.trim()
            .orEmpty()

        val candidate = when {
            rawText.isNotEmpty() -> rawText
            firstUser?.attachments?.isNotEmpty() == true -> firstUser.attachments.first().name
            else -> messages.firstOrNull { it.text.isNotBlank() }?.text?.trim().orEmpty()
        }

        val cleaned = candidate.take(64).trim()
        return cleaned.ifBlank { "Study Chat" }
    }

    fun generatePreview(messages: List<GeminiChatMessage>): String {
        val lastMeaningful = messages.lastOrNull { !it.isStreaming && !it.isError && it.text.isNotBlank() }
            ?: messages.lastOrNull { it.text.isNotBlank() }
        val raw = lastMeaningful?.text.orEmpty()
            .replace("**", "")
            .replace("`", "")
            .replace(Regex("\\s+"), " ")
            .trim()
        return raw.take(180)
    }

    fun encodeMessagesJson(messages: List<GeminiChatMessage>): Pair<String, Int> {
        val savable = messages
            .filter { !it.isStreaming && !it.isError && (it.text.isNotBlank() || it.attachments.isNotEmpty()) }
            .takeLast(MAX_SAVED_MESSAGES)

        if (savable.isEmpty()) return "[]" to 0

        var slice = savable
        while (slice.isNotEmpty()) {
            val arr = JSONArray()
            slice.forEach { msg ->
                val obj = JSONObject()
                obj.put("id", msg.id.take(80))
                obj.put("role", if (msg.role == ChatRole.USER) "user" else "assistant")
                obj.put("text", msg.text.take(MAX_SINGLE_MESSAGE_CHARS))
                if (msg.savedAsNote) {
                    obj.put("savedAsNote", true)
                }
                if (msg.attachments.isNotEmpty()) {
                    val attArr = JSONArray()
                    msg.attachments.take(MAX_SAVED_ATTACHMENTS).forEach { att ->
                        val attObj = JSONObject()
                        attObj.put("name", att.name.take(120))
                        attObj.put("badge", att.badge.take(12))
                        attObj.put("mimeType", att.mimeType.take(80))
                        attArr.put(attObj)
                    }
                    obj.put("attachments", attArr)
                }
                if (msg.webSources.isNotEmpty()) {
                    val srcArr = JSONArray()
                    msg.webSources.take(8).forEach { src ->
                        val srcObj = JSONObject()
                        srcObj.put("title", src.title.take(100))
                        srcObj.put("uri", src.uri.take(400))
                        srcArr.put(srcObj)
                    }
                    obj.put("webSources", srcArr)
                }
                if (msg.searchQueries.isNotEmpty()) {
                    val qArr = JSONArray()
                    msg.searchQueries.take(4).forEach { q ->
                        qArr.put(q.take(160))
                    }
                    obj.put("searchQueries", qArr)
                }
                arr.put(obj)
            }
            val encoded = arr.toString()
            if (encoded.length <= MAX_MESSAGES_JSON_CHARS) {
                return encoded to slice.size
            }
            if (slice.size <= 1) {
                // Single huge message fallback: aggressively truncate its text
                val single = slice.first()
                val fallbackArr = JSONArray()
                val obj = JSONObject()
                obj.put("id", single.id.take(80))
                obj.put("role", if (single.role == ChatRole.USER) "user" else "assistant")
                obj.put("text", single.text.take(8_000))
                fallbackArr.put(obj)
                return fallbackArr.toString() to 1
            }
            // Drop oldest messages until payload fits comfortably within Firestore rules bound
            slice = slice.drop(1)
        }
        return "[]" to 0
    }

    fun decodeMessagesJson(rawJson: String): List<GeminiChatMessage> {
        if (rawJson.isBlank()) return emptyList()
        return runCatching {
            val arr = JSONArray(rawJson)
            buildList(arr.length()) {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val role = if (obj.optString("role").equals("user", ignoreCase = true)) {
                        ChatRole.USER
                    } else {
                        ChatRole.ASSISTANT
                    }
                    val id = obj.optString("id").ifBlank { UUID.randomUUID().toString() }
                    val text = obj.optString("text", "")
                    val savedAsNote = obj.optBoolean("savedAsNote", false)
                    val attArr = obj.optJSONArray("attachments")
                    val attachments = if (attArr != null && attArr.length() > 0) {
                        buildList(attArr.length()) {
                            for (j in 0 until attArr.length()) {
                                val attObj = attArr.optJSONObject(j) ?: continue
                                val name = attObj.optString("name", "Attachment")
                                val badge = attObj.optString("badge", "FILE").ifBlank { "FILE" }
                                val mimeType = attObj.optString("mimeType", "application/octet-stream")
                                add(
                                    GeminiAttachment(
                                        name = name,
                                        mimeType = mimeType,
                                        badge = badge
                                    )
                                )
                            }
                        }
                    } else {
                        emptyList()
                    }
                    val srcArr = obj.optJSONArray("webSources")
                    val webSources = if (srcArr != null && srcArr.length() > 0) {
                        buildList(srcArr.length()) {
                            for (j in 0 until srcArr.length()) {
                                val srcObj = srcArr.optJSONObject(j) ?: continue
                                val uri = srcObj.optString("uri", "").trim()
                                val safeHttp = uri.startsWith("https://", ignoreCase = true) ||
                                    uri.startsWith("http://", ignoreCase = true)
                                if (safeHttp) {
                                    val title = srcObj.optString("title", "Web source").trim()
                                        .ifBlank { "Web source" }
                                    add(GeminiWebSource(title = title.take(80), uri = uri))
                                }
                            }
                        }
                    } else {
                        emptyList()
                    }
                    val qArr = obj.optJSONArray("searchQueries")
                    val searchQueries = if (qArr != null && qArr.length() > 0) {
                        buildList(qArr.length()) {
                            for (j in 0 until qArr.length()) {
                                val q = qArr.optString(j, "").trim()
                                if (q.isNotEmpty()) add(q.take(160))
                            }
                        }
                    } else {
                        emptyList()
                    }
                    if (text.isNotBlank() || attachments.isNotEmpty()) {
                        add(
                            GeminiChatMessage(
                                id = id,
                                role = role,
                                text = text,
                                attachments = attachments,
                                isStreaming = false,
                                isError = false,
                                savedAsNote = savedAsNote,
                                webSources = webSources,
                                searchQueries = searchQueries
                            )
                        )
                    }
                }
            }
        }.getOrElse { emptyList() }
    }

    fun formatRelativeTime(timestampMillis: Long): String {
        if (timestampMillis <= 0L) return ""
        val now = System.currentTimeMillis()
        val diffMs = (now - timestampMillis).coerceAtLeast(0L)
        val diffMin = diffMs / 60_000L
        val diffHr = diffMin / 60L
        if (diffMin < 1L) return "Just now"
        if (diffMin < 60L) return "${diffMin}m ago"
        if (diffHr < 24L) return "${diffHr}h ago"

        val nowCal = Calendar.getInstance().apply { timeInMillis = now }
        val targetCal = Calendar.getInstance().apply { timeInMillis = timestampMillis }
        val dayDiff = nowCal.get(Calendar.DAY_OF_YEAR) - targetCal.get(Calendar.DAY_OF_YEAR)
        if (nowCal.get(Calendar.YEAR) == targetCal.get(Calendar.YEAR) && dayDiff == 1) {
            return "Yesterday"
        }
        val fmt = SimpleDateFormat("MMM d", Locale.getDefault())
        return fmt.format(Date(timestampMillis))
    }
}
