package com.example.data.local

import androidx.compose.runtime.Immutable
import com.example.data.remote.CanvasDateParser
import com.example.data.remote.CanvasSubmissionCommentDto
import com.example.data.security.UrlSecurityValidator
import org.json.JSONArray
import org.json.JSONObject

@Immutable
data class SubmissionComment(
    val id: Long = 0L,
    val authorName: String,
    val comment: String,
    val createdAtMillis: Long? = null
)

object SubmissionCommentCodec {
    private const val MAX_COMMENTS = 30
    private const val MAX_JSON_LENGTH = 11_500

    fun encodeFromCanvasDtos(dtos: List<CanvasSubmissionCommentDto>?): String {
        if (dtos.isNullOrEmpty()) return ""
        val normalized = dtos.mapNotNull { dto ->
            val rawText = dto.comment?.trim().orEmpty()
            if (rawText.isEmpty()) return@mapNotNull null
            val cleanText = UrlSecurityValidator.stripHtmlToPlainText(rawText).take(2_000)
            if (cleanText.isBlank()) return@mapNotNull null
            val author = dto.authorName?.trim()?.takeIf { it.isNotEmpty() }
                ?: dto.author?.displayName?.trim()?.takeIf { it.isNotEmpty() }
                ?: "Teacher"
            val createdAtMillis = CanvasDateParser.parseIsoToEpochMillis(dto.createdAt ?: dto.editedAt)
            SubmissionComment(
                id = dto.id ?: 0L,
                authorName = author.take(120),
                comment = cleanText,
                createdAtMillis = createdAtMillis
            )
        }.sortedBy { it.createdAtMillis ?: Long.MAX_VALUE }
            .takeLast(MAX_COMMENTS)

        return encode(normalized)
    }

    fun encode(comments: List<SubmissionComment>): String {
        if (comments.isEmpty()) return ""
        val array = JSONArray()
        for (item in comments.takeLast(MAX_COMMENTS)) {
            val cleanComment = item.comment.trim().take(2_000)
            if (cleanComment.isEmpty()) continue
            val obj = JSONObject()
                .put("id", item.id)
                .put("authorName", item.authorName.trim().ifBlank { "Teacher" }.take(120))
                .put("comment", cleanComment)
            if (item.createdAtMillis != null && item.createdAtMillis >= 0L) {
                obj.put("createdAtMillis", item.createdAtMillis)
            }
            array.put(obj)
            if (array.toString().length > MAX_JSON_LENGTH) {
                // Trim oldest comments if payload approaches Firestore limit
                val trimmed = JSONArray()
                for (i in 1 until array.length()) {
                    trimmed.put(array.get(i))
                }
                return trimmed.toString().take(MAX_JSON_LENGTH)
            }
        }
        return if (array.length() == 0) "" else array.toString()
    }

    fun decode(rawJson: String?): List<SubmissionComment> {
        val clean = rawJson?.trim().orEmpty()
        if (clean.isEmpty() || clean == "[]") return emptyList()
        return runCatching {
            val array = JSONArray(clean)
            val result = ArrayList<SubmissionComment>(array.length())
            for (i in 0 until array.length()) {
                val obj = array.optJSONObject(i) ?: continue
                val commentText = obj.optString("comment", "").trim()
                if (commentText.isEmpty()) continue
                val author = obj.optString("authorName", "").trim().ifBlank { "Teacher" }
                val createdAt = if (obj.has("createdAtMillis") && !obj.isNull("createdAtMillis")) {
                    obj.optLong("createdAtMillis", -1L).takeIf { it >= 0L }
                } else {
                    null
                }
                result.add(
                    SubmissionComment(
                        id = obj.optLong("id", 0L),
                        authorName = author,
                        comment = commentText,
                        createdAtMillis = createdAt
                    )
                )
            }
            result.sortedBy { it.createdAtMillis ?: Long.MAX_VALUE }
        }.getOrDefault(emptyList())
    }

    fun count(rawJson: String?): Int {
        val clean = rawJson?.trim().orEmpty()
        if (clean.isEmpty() || clean == "[]") return 0
        return runCatching { JSONArray(clean).length() }.getOrDefault(0)
    }
}
