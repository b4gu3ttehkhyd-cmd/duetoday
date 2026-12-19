package com.example.data.cloud

import androidx.annotation.Keep
import com.example.ai.GeminiChatCodec
import com.example.ai.SavedGeminiChat
import com.example.data.local.AcademicItemEntity
import com.example.data.local.AnnouncementEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.PersonalNoteEntity
import com.example.reminders.NoteReminderSchedule
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp
import java.security.MessageDigest

@Keep
@IgnoreExtraProperties
data class CloudUserProfile(
    @DocumentId val id: String = "",
    val userId: String = "",
    val displayName: String = "",
    val email: String = "",
    val showCompletedInToday: Boolean = true,
    val classRemindersEnabled: Boolean = false,
    val morningSummaryEnabled: Boolean = true,
    val morningSummaryHour: Long = 7L,
    val morningSummaryMinute: Long = 30L,
    val assignmentRemindersEnabled: Boolean = true,
    val assignmentReminderLeadHours: Long = 2L,
    val canvasSchoolHost: String? = null,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class CloudClassSession(
    @DocumentId val id: String = "",
    val userId: String = "",
    val localId: Long = 0L,
    val className: String = "",
    val courseCode: String = "",
    val location: String = "",
    val instructor: String = "",
    val dayOfWeek: Long = 1L,
    val startMinuteOfDay: Long = 540L,
    val endMinuteOfDay: Long = 590L,
    val colorIndex: Long = 0L,
    val reminderEnabled: Boolean = true,
    val reminderMinutesBefore: Long = 15L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun toEntity(): ClassSessionEntity = ClassSessionEntity(
        id = localId.coerceAtLeast(1L),
        className = className,
        courseCode = courseCode,
        location = location,
        instructor = instructor,
        dayOfWeek = dayOfWeek.toInt().coerceIn(1, 7),
        startMinuteOfDay = startMinuteOfDay.toInt().coerceIn(0, 1439),
        endMinuteOfDay = endMinuteOfDay.toInt().coerceIn(0, 1439),
        colorIndex = colorIndex.toInt().coerceIn(0, 7),
        reminderEnabled = reminderEnabled,
        reminderMinutesBefore = reminderMinutesBefore.toInt().coerceIn(0, 180)
    )
}

@Keep
@IgnoreExtraProperties
data class CloudPersonalNote(
    @DocumentId val id: String = "",
    val userId: String = "",
    val localId: Long = 0L,
    val title: String = "",
    val body: String = "",
    val remindAtMillis: Long? = null,
    val reminderRecurrence: String? = null,
    val reminderStartMillis: Long? = null,
    val reminderEndMillis: Long? = null,
    val reminderMinuteOfDay: Long? = null,
    val completed: Boolean = false,
    val pinned: Boolean = false,
    val colorIndex: Long = 0L,
    val createdAtMillis: Long = 0L,
    val updatedAtMillis: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun toEntity(): PersonalNoteEntity {
        val normalizedRec = NoteReminderSchedule.normalizeRecurrenceOrNull(reminderRecurrence)
        val validStart = if (normalizedRec != null) reminderStartMillis?.takeIf { it >= 0L } else null
        val validEnd = if (normalizedRec != null && validStart != null) {
            reminderEndMillis?.takeIf { it >= validStart }
        } else null
        val validMinute = if (normalizedRec != null) {
            reminderMinuteOfDay?.toInt()?.coerceIn(0, 1439)
                ?: NoteReminderSchedule.resolveMinuteOfDay(remindAtMillis, validStart, null)
        } else null
        return PersonalNoteEntity(
            id = localId.coerceAtLeast(1L),
            title = title,
            body = body,
            remindAtMillis = remindAtMillis?.takeIf { it >= 0L },
            reminderRecurrence = normalizedRec,
            reminderStartMillis = validStart,
            reminderEndMillis = validEnd,
            reminderMinuteOfDay = validMinute,
            isCompleted = completed,
            isPinned = pinned,
            colorIndex = colorIndex.toInt().coerceIn(0, 7),
            createdAtMillis = createdAtMillis.coerceAtLeast(0L),
            updatedAtMillis = updatedAtMillis.coerceAtLeast(0L)
        )
    }
}

@Keep
@IgnoreExtraProperties
data class CloudAcademicItem(
    @DocumentId val id: String = "",
    val userId: String = "",
    val itemId: String = "",
    val courseId: String = "",
    val courseName: String = "",
    val courseColorIndex: Long = 0L,
    val title: String = "",
    val itemType: String = "ASSIGNMENT",
    val dueAtMillis: Long? = null,
    val allDay: Boolean = false,
    val pointsPossible: Double? = null,
    val descriptionPlain: String = "",
    val htmlUrl: String? = null,
    val canvasSubmitted: Boolean = false,
    val canvasGraded: Boolean = false,
    val canvasMissing: Boolean = false,
    val canvasLate: Boolean = false,
    val score: Double? = null,
    val grade: String? = null,
    val gradedAtMillis: Long? = null,
    val teacherCommentsJson: String? = null,
    val localCompleted: Boolean = false,
    val syncedAtMillis: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun toEntity(): AcademicItemEntity = AcademicItemEntity(
        id = itemId.ifBlank { id },
        courseId = courseId.ifBlank { "cloud_course" },
        courseName = courseName,
        courseColorIndex = courseColorIndex.toInt().coerceIn(0, 7),
        title = title,
        itemType = ALLOWED_ITEM_TYPES.firstOrNull { it == itemType } ?: "ASSIGNMENT",
        dueAtMillis = dueAtMillis,
        isAllDay = allDay,
        pointsPossible = pointsPossible,
        descriptionPlain = descriptionPlain,
        htmlUrl = htmlUrl,
        canvasSubmitted = canvasSubmitted,
        canvasGraded = canvasGraded,
        canvasMissing = canvasMissing,
        localCompleted = localCompleted,
        syncedAtMillis = syncedAtMillis.coerceAtLeast(0L),
        canvasLate = canvasLate,
        score = score?.takeIf { it >= 0.0 && it <= 100_000.0 && !it.isNaN() && !it.isInfinite() },
        grade = grade?.trim()?.takeIf { it.isNotEmpty() }?.take(40),
        gradedAtMillis = gradedAtMillis?.takeIf { it >= 0L },
        teacherCommentsJson = teacherCommentsJson?.trim()?.take(12_000).orEmpty()
    )
}

@Keep
@IgnoreExtraProperties
data class CloudCourse(
    @DocumentId val id: String = "",
    val userId: String = "",
    val courseId: String = "",
    val name: String = "",
    val courseCode: String = "",
    val colorIndex: Long = 0L,
    val currentScore: Double? = null,
    val currentGrade: String? = null,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun toEntity(): CourseEntity = CourseEntity(
        id = courseId.ifBlank { id },
        name = name,
        courseCode = courseCode,
        colorIndex = colorIndex.toInt().coerceIn(0, 7),
        currentScore = currentScore,
        currentGrade = currentGrade
    )
}

@Keep
@IgnoreExtraProperties
data class CloudCanvasIntegration(
    @DocumentId val id: String = "",
    val userId: String = "",
    val mode: String = "",
    val schoolHost: String = "",
    val accessToken: String = "",
    val icsFeedUrl: String = "",
    val proxyUrl: String = "",
    val studentName: String = "",
    val lastSyncMillis: Long = 0L,
    val autoSyncEnabled: Boolean = true,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class CloudGeminiChat(
    @DocumentId val id: String = "",
    val userId: String = "",
    val chatId: String = "",
    val title: String = "",
    val preview: String = "",
    val messagesJson: String = "[]",
    val messageCount: Long = 0L,
    val createdAtMillis: Long = 0L,
    val updatedAtMillis: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun toSavedChat(): SavedGeminiChat {
        val resolvedId = chatId.ifBlank { id }
        val decoded = GeminiChatCodec.decodeMessagesJson(messagesJson)
        val resolvedTitle = title.trim().ifBlank { GeminiChatCodec.generateTitle(decoded) }
        val resolvedPreview = preview.trim().ifBlank { GeminiChatCodec.generatePreview(decoded) }
        return SavedGeminiChat(
            chatId = resolvedId,
            title = resolvedTitle,
            preview = resolvedPreview,
            messages = decoded,
            createdAtMillis = createdAtMillis.coerceAtLeast(0L),
            updatedAtMillis = updatedAtMillis.coerceAtLeast(createdAtMillis).coerceAtLeast(0L)
        )
    }
}

@Keep
@IgnoreExtraProperties
data class CloudAnnouncement(
    @DocumentId val id: String = "",
    val userId: String = "",
    val announcementId: String = "",
    val courseId: String = "",
    val courseName: String = "",
    val courseColorIndex: Long = 0L,
    val title: String = "",
    val messagePlain: String = "",
    val authorName: String = "",
    val postedAtMillis: Long = 0L,
    val htmlUrl: String? = null,
    val read: Boolean = false,
    val syncedAtMillis: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun toEntity(): AnnouncementEntity = AnnouncementEntity(
        id = announcementId.ifBlank { id },
        courseId = courseId.ifBlank { "cloud_course" },
        courseName = courseName,
        courseColorIndex = courseColorIndex.toInt().coerceIn(0, 7),
        title = title,
        messagePlain = messagePlain,
        authorName = authorName,
        postedAtMillis = postedAtMillis.coerceAtLeast(0L),
        htmlUrl = htmlUrl,
        isRead = read,
        syncedAtMillis = syncedAtMillis.coerceAtLeast(0L)
    )
}

@Keep
@IgnoreExtraProperties
data class CloudUserPresence(
    @DocumentId val id: String = "",
    val userId: String = "",
    val email: String = "",
    val displayName: String = "",
    val online: Boolean = false,
    val platform: String = "ANDROID",
    val lastChangedAtMillis: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun isEffectivelyOnline(nowMillis: Long = System.currentTimeMillis()): Boolean {
        if (!online) return false
        if (lastChangedAtMillis <= 0L) return false
        val ageMs = nowMillis - lastChangedAtMillis
        if (ageMs < -PRESENCE_FUTURE_SKEW_TOLERANCE_MILLIS) return false
        return ageMs < PRESENCE_EXPIRY_MILLIS
    }

    companion object {
        const val PRESENCE_EXPIRY_MILLIS: Long = 24L * 60L * 60L * 1000L
        const val PRESENCE_FUTURE_SKEW_TOLERANCE_MILLIS: Long = 5L * 60L * 1000L
    }
}

internal val ALLOWED_ITEM_TYPES = setOf("ASSIGNMENT", "QUIZ", "DISCUSSION", "EVENT", "TODO")

object CloudDocIds {
    fun classSessionDocId(localId: Long): String = "s_${localId.coerceAtLeast(1L)}"

    fun personalNoteDocId(localId: Long): String = "n_${localId.coerceAtLeast(1L)}"

    fun courseDocId(rawCourseId: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(rawCourseId.toByteArray(Charsets.UTF_8))
        val hex = digest.joinToString("") { "%02x".format(it) }.take(32)
        return "crs_$hex"
    }

    fun academicItemDocId(rawItemId: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(rawItemId.toByteArray(Charsets.UTF_8))
        val hex = digest.joinToString("") { "%02x".format(it) }.take(32)
        return "item_$hex"
    }

    fun announcementDocId(rawAnnouncementId: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(rawAnnouncementId.toByteArray(Charsets.UTF_8))
        val hex = digest.joinToString("") { "%02x".format(it) }.take(32)
        return "ann_$hex"
    }
}

object CloudPayloadMappers {

    fun classSessionCreateMap(userId: String, entity: ClassSessionEntity): Map<String, Any> = mapOf(
        "userId" to userId,
        "localId" to entity.id.coerceAtLeast(1L),
        "className" to entity.className.trim().ifBlank { "Class" }.take(160),
        "courseCode" to entity.courseCode.trim().take(80),
        "location" to entity.location.trim().take(160),
        "instructor" to entity.instructor.trim().take(120),
        "dayOfWeek" to entity.dayOfWeek.coerceIn(1, 7).toLong(),
        "startMinuteOfDay" to entity.startMinuteOfDay.coerceIn(0, 1439).toLong(),
        "endMinuteOfDay" to entity.endMinuteOfDay.coerceIn(0, 1439).toLong(),
        "colorIndex" to entity.colorIndex.coerceIn(0, 7).toLong(),
        "reminderEnabled" to entity.reminderEnabled,
        "reminderMinutesBefore" to entity.reminderMinutesBefore.coerceIn(0, 180).toLong(),
        "createdAt" to FieldValue.serverTimestamp(),
        "updatedAt" to FieldValue.serverTimestamp()
    )

    fun classSessionUpdateMap(entity: ClassSessionEntity): Map<String, Any> = mapOf(
        "className" to entity.className.trim().ifBlank { "Class" }.take(160),
        "courseCode" to entity.courseCode.trim().take(80),
        "location" to entity.location.trim().take(160),
        "instructor" to entity.instructor.trim().take(120),
        "dayOfWeek" to entity.dayOfWeek.coerceIn(1, 7).toLong(),
        "startMinuteOfDay" to entity.startMinuteOfDay.coerceIn(0, 1439).toLong(),
        "endMinuteOfDay" to entity.endMinuteOfDay.coerceIn(0, 1439).toLong(),
        "colorIndex" to entity.colorIndex.coerceIn(0, 7).toLong(),
        "reminderEnabled" to entity.reminderEnabled,
        "reminderMinutesBefore" to entity.reminderMinutesBefore.coerceIn(0, 180).toLong(),
        "updatedAt" to FieldValue.serverTimestamp()
    )

    fun personalNoteCreateMap(userId: String, entity: PersonalNoteEntity): Map<String, Any> {
        val normalizedRec = NoteReminderSchedule.normalizeRecurrenceOrNull(entity.reminderRecurrence)
        val validStart = if (normalizedRec != null) entity.reminderStartMillis?.coerceAtLeast(0L) else null
        val validEnd = if (normalizedRec != null && validStart != null) {
            entity.reminderEndMillis?.takeIf { it >= validStart }
        } else null
        val validMinute = if (normalizedRec != null) {
            NoteReminderSchedule.resolveMinuteOfDay(entity.remindAtMillis, validStart, entity.reminderMinuteOfDay)
                ?.coerceIn(0, 1439)?.toLong()
        } else null
        val raw = mutableMapOf<String, Any?>(
            "userId" to userId,
            "localId" to entity.id.coerceAtLeast(1L),
            "title" to entity.title.trim().ifBlank { "Note" }.take(300),
            "body" to entity.body.trim().take(5000),
            "remindAtMillis" to entity.remindAtMillis?.coerceAtLeast(0L),
            "reminderRecurrence" to normalizedRec,
            "reminderStartMillis" to validStart,
            "reminderEndMillis" to validEnd,
            "reminderMinuteOfDay" to validMinute,
            "completed" to entity.isCompleted,
            "pinned" to entity.isPinned,
            "colorIndex" to entity.colorIndex.coerceIn(0, 7).toLong(),
            "createdAtMillis" to entity.createdAtMillis.coerceAtLeast(0L),
            "updatedAtMillis" to entity.updatedAtMillis.coerceAtLeast(0L),
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        @Suppress("UNCHECKED_CAST")
        return raw.filterValues { it != null } as Map<String, Any>
    }

    fun personalNoteUpdateMap(entity: PersonalNoteEntity): Map<String, Any> {
        val normalizedRec = NoteReminderSchedule.normalizeRecurrenceOrNull(entity.reminderRecurrence)
        val validStart = if (normalizedRec != null) entity.reminderStartMillis?.coerceAtLeast(0L) else null
        val validEnd = if (normalizedRec != null && validStart != null) {
            entity.reminderEndMillis?.takeIf { it >= validStart }
        } else null
        val validMinute = if (normalizedRec != null) {
            NoteReminderSchedule.resolveMinuteOfDay(entity.remindAtMillis, validStart, entity.reminderMinuteOfDay)
                ?.coerceIn(0, 1439)?.toLong()
        } else null
        return mapOf(
            "title" to entity.title.trim().ifBlank { "Note" }.take(300),
            "body" to entity.body.trim().take(5000),
            "remindAtMillis" to (entity.remindAtMillis?.coerceAtLeast(0L) ?: FieldValue.delete()),
            "reminderRecurrence" to (normalizedRec ?: FieldValue.delete()),
            "reminderStartMillis" to (validStart ?: FieldValue.delete()),
            "reminderEndMillis" to (validEnd ?: FieldValue.delete()),
            "reminderMinuteOfDay" to (validMinute ?: FieldValue.delete()),
            "completed" to entity.isCompleted,
            "pinned" to entity.isPinned,
            "colorIndex" to entity.colorIndex.coerceIn(0, 7).toLong(),
            "updatedAtMillis" to entity.updatedAtMillis.coerceAtLeast(0L),
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    fun academicItemCreateMap(userId: String, entity: AcademicItemEntity): Map<String, Any> {
        val safeType = ALLOWED_ITEM_TYPES.firstOrNull { it == entity.itemType } ?: "ASSIGNMENT"
        val validScore = entity.score?.takeIf { it >= 0.0 && it <= 100_000.0 && !it.isNaN() && !it.isInfinite() }
        val validGrade = entity.grade?.trim()?.takeIf { it.isNotEmpty() }?.take(40)
        val validGradedAt = entity.gradedAtMillis?.takeIf { it >= 0L }
        val validCommentsJson = entity.teacherCommentsJson.trim().takeIf { it.isNotEmpty() }?.take(12_000)
        val raw = mutableMapOf<String, Any?>(
            "userId" to userId,
            "itemId" to entity.id.trim().ifBlank { "item" }.take(256),
            "courseId" to entity.courseId.trim().ifBlank { "course" }.take(128),
            "courseName" to entity.courseName.trim().take(200),
            "courseColorIndex" to entity.courseColorIndex.coerceIn(0, 7).toLong(),
            "title" to entity.title.trim().ifBlank { "Assignment" }.take(400),
            "itemType" to safeType,
            "dueAtMillis" to entity.dueAtMillis?.coerceAtLeast(0L),
            "allDay" to entity.isAllDay,
            "pointsPossible" to entity.pointsPossible?.takeIf { it >= 0.0 && !it.isNaN() && !it.isInfinite() },
            "descriptionPlain" to entity.descriptionPlain.take(8000),
            "htmlUrl" to entity.htmlUrl?.takeIf { it.isNotBlank() }?.take(1000),
            "canvasSubmitted" to entity.canvasSubmitted,
            "canvasGraded" to entity.canvasGraded,
            "canvasMissing" to entity.canvasMissing,
            "canvasLate" to entity.canvasLate,
            "score" to validScore,
            "grade" to validGrade,
            "gradedAtMillis" to validGradedAt,
            "teacherCommentsJson" to validCommentsJson,
            "localCompleted" to entity.localCompleted,
            "syncedAtMillis" to entity.syncedAtMillis.coerceAtLeast(0L),
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        @Suppress("UNCHECKED_CAST")
        return raw.filterValues { it != null } as Map<String, Any>
    }

    fun academicItemUpdateMap(entity: AcademicItemEntity): Map<String, Any> {
        val safeType = ALLOWED_ITEM_TYPES.firstOrNull { it == entity.itemType } ?: "ASSIGNMENT"
        val validScore = entity.score?.takeIf { it >= 0.0 && it <= 100_000.0 && !it.isNaN() && !it.isInfinite() }
        val validGrade = entity.grade?.trim()?.takeIf { it.isNotEmpty() }?.take(40)
        val validGradedAt = entity.gradedAtMillis?.takeIf { it >= 0L }
        val validCommentsJson = entity.teacherCommentsJson.trim().takeIf { it.isNotEmpty() }?.take(12_000)
        return mapOf(
            "courseId" to entity.courseId.trim().ifBlank { "course" }.take(128),
            "courseName" to entity.courseName.trim().take(200),
            "courseColorIndex" to entity.courseColorIndex.coerceIn(0, 7).toLong(),
            "title" to entity.title.trim().ifBlank { "Assignment" }.take(400),
            "itemType" to safeType,
            "dueAtMillis" to (entity.dueAtMillis?.coerceAtLeast(0L) ?: FieldValue.delete()),
            "allDay" to entity.isAllDay,
            "pointsPossible" to (entity.pointsPossible?.takeIf { it >= 0.0 && !it.isNaN() && !it.isInfinite() }
                ?: FieldValue.delete()),
            "descriptionPlain" to entity.descriptionPlain.take(8000),
            "htmlUrl" to (entity.htmlUrl?.takeIf { it.isNotBlank() }?.take(1000) ?: FieldValue.delete()),
            "canvasSubmitted" to entity.canvasSubmitted,
            "canvasGraded" to entity.canvasGraded,
            "canvasMissing" to entity.canvasMissing,
            "canvasLate" to entity.canvasLate,
            "score" to (validScore ?: FieldValue.delete()),
            "grade" to (validGrade ?: FieldValue.delete()),
            "gradedAtMillis" to (validGradedAt ?: FieldValue.delete()),
            "teacherCommentsJson" to (validCommentsJson ?: FieldValue.delete()),
            "localCompleted" to entity.localCompleted,
            "syncedAtMillis" to entity.syncedAtMillis.coerceAtLeast(0L),
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    fun courseCreateMap(userId: String, entity: CourseEntity): Map<String, Any> {
        val validScore = entity.currentScore?.takeIf { it in 0.0..200.0 && !it.isNaN() && !it.isInfinite() }
        val validGrade = entity.currentGrade?.trim()?.takeIf { it.isNotEmpty() }?.take(24)
        val raw = mutableMapOf<String, Any?>(
            "userId" to userId,
            "courseId" to entity.id.trim().ifBlank { "course" }.take(128),
            "name" to entity.name.trim().ifBlank { "Course" }.take(200),
            "courseCode" to entity.courseCode.trim().take(120),
            "colorIndex" to entity.colorIndex.coerceIn(0, 7).toLong(),
            "currentScore" to validScore,
            "currentGrade" to validGrade,
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        @Suppress("UNCHECKED_CAST")
        return raw.filterValues { it != null } as Map<String, Any>
    }

    fun courseUpdateMap(entity: CourseEntity): Map<String, Any> {
        val validScore = entity.currentScore?.takeIf { it in 0.0..200.0 && !it.isNaN() && !it.isInfinite() }
        val validGrade = entity.currentGrade?.trim()?.takeIf { it.isNotEmpty() }?.take(24)
        return mapOf(
            "name" to entity.name.trim().ifBlank { "Course" }.take(200),
            "courseCode" to entity.courseCode.trim().take(120),
            "colorIndex" to entity.colorIndex.coerceIn(0, 7).toLong(),
            "currentScore" to (validScore ?: FieldValue.delete()),
            "currentGrade" to (validGrade ?: FieldValue.delete()),
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    fun canvasIntegrationCreateMap(
        userId: String,
        mode: String,
        schoolHost: String,
        accessToken: String,
        icsFeedUrl: String,
        studentName: String,
        lastSyncMillis: Long
    ): Map<String, Any> {
        val safeMode = if (mode == "ICS_FEED") "ICS_FEED" else "CANVAS_API"
        return mapOf(
            "userId" to userId,
            "mode" to safeMode,
            "schoolHost" to schoolHost.trim().take(200),
            "accessToken" to accessToken.trim().take(2000),
            "icsFeedUrl" to icsFeedUrl.trim().take(2000),
            "proxyUrl" to "",
            "studentName" to studentName.trim().take(160),
            "lastSyncMillis" to lastSyncMillis.coerceAtLeast(0L),
            "autoSyncEnabled" to true,
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    fun canvasIntegrationUpdateMap(
        mode: String,
        schoolHost: String,
        accessToken: String,
        icsFeedUrl: String,
        studentName: String,
        lastSyncMillis: Long
    ): Map<String, Any> {
        val safeMode = if (mode == "ICS_FEED") "ICS_FEED" else "CANVAS_API"
        return mapOf(
            "mode" to safeMode,
            "schoolHost" to schoolHost.trim().take(200),
            "accessToken" to accessToken.trim().take(2000),
            "icsFeedUrl" to icsFeedUrl.trim().take(2000),
            "studentName" to studentName.trim().take(160),
            "lastSyncMillis" to lastSyncMillis.coerceAtLeast(0L),
            "autoSyncEnabled" to true,
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    fun geminiChatCreateMap(userId: String, chat: SavedGeminiChat): Map<String, Any> {
        val (encodedJson, count) = GeminiChatCodec.encodeMessagesJson(chat.messages)
        val safeTitle = chat.title.trim().ifBlank { GeminiChatCodec.generateTitle(chat.messages) }.take(160)
        val safePreview = chat.preview.trim().ifBlank { GeminiChatCodec.generatePreview(chat.messages) }.take(300)
        val safeCreated = chat.createdAtMillis.coerceAtLeast(0L)
        val safeUpdated = chat.updatedAtMillis.coerceAtLeast(safeCreated).coerceAtLeast(0L)
        return mapOf(
            "userId" to userId,
            "chatId" to chat.chatId.trim().take(128),
            "title" to safeTitle,
            "preview" to safePreview,
            "messagesJson" to encodedJson,
            "messageCount" to count.coerceIn(0, 500).toLong(),
            "createdAtMillis" to safeCreated,
            "updatedAtMillis" to safeUpdated,
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    fun geminiChatUpdateMap(chat: SavedGeminiChat): Map<String, Any> {
        val (encodedJson, count) = GeminiChatCodec.encodeMessagesJson(chat.messages)
        val safeTitle = chat.title.trim().ifBlank { GeminiChatCodec.generateTitle(chat.messages) }.take(160)
        val safePreview = chat.preview.trim().ifBlank { GeminiChatCodec.generatePreview(chat.messages) }.take(300)
        val safeUpdated = chat.updatedAtMillis.coerceAtLeast(0L)
        return mapOf(
            "title" to safeTitle,
            "preview" to safePreview,
            "messagesJson" to encodedJson,
            "messageCount" to count.coerceIn(0, 500).toLong(),
            "updatedAtMillis" to safeUpdated,
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    fun announcementCreateMap(userId: String, entity: AnnouncementEntity): Map<String, Any> {
        val raw = mutableMapOf<String, Any?>(
            "userId" to userId,
            "announcementId" to entity.id.trim().ifBlank { "ann" }.take(256),
            "courseId" to entity.courseId.trim().ifBlank { "course" }.take(128),
            "courseName" to entity.courseName.trim().take(200),
            "courseColorIndex" to entity.courseColorIndex.coerceIn(0, 7).toLong(),
            "title" to entity.title.trim().ifBlank { "Announcement" }.take(400),
            "messagePlain" to entity.messagePlain.take(8000),
            "authorName" to entity.authorName.trim().take(160),
            "postedAtMillis" to entity.postedAtMillis.coerceAtLeast(0L),
            "htmlUrl" to entity.htmlUrl?.takeIf { it.isNotBlank() }?.take(1000),
            "read" to entity.isRead,
            "syncedAtMillis" to entity.syncedAtMillis.coerceAtLeast(0L),
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        @Suppress("UNCHECKED_CAST")
        return raw.filterValues { it != null } as Map<String, Any>
    }

    fun announcementUpdateMap(entity: AnnouncementEntity): Map<String, Any> = mapOf(
        "courseId" to entity.courseId.trim().ifBlank { "course" }.take(128),
        "courseName" to entity.courseName.trim().take(200),
        "courseColorIndex" to entity.courseColorIndex.coerceIn(0, 7).toLong(),
        "title" to entity.title.trim().ifBlank { "Announcement" }.take(400),
        "messagePlain" to entity.messagePlain.take(8000),
        "authorName" to entity.authorName.trim().take(160),
        "postedAtMillis" to entity.postedAtMillis.coerceAtLeast(0L),
        "htmlUrl" to (entity.htmlUrl?.takeIf { it.isNotBlank() }?.take(1000) ?: FieldValue.delete()),
        "read" to entity.isRead,
        "syncedAtMillis" to entity.syncedAtMillis.coerceAtLeast(0L),
        "updatedAt" to FieldValue.serverTimestamp()
    )

    fun userPresenceCreateMap(
        userId: String,
        email: String,
        displayName: String,
        online: Boolean,
        platform: String,
        changedAtMillis: Long
    ): Map<String, Any> {
        val safePlatform = when (platform.uppercase()) {
            "ANDROID", "WEB", "IOS_PWA" -> platform.uppercase()
            else -> "ANDROID"
        }
        return mapOf(
            "userId" to userId.trim().take(128),
            "email" to email.trim().take(200),
            "displayName" to displayName.trim().take(120),
            "online" to online,
            "platform" to safePlatform,
            "lastChangedAtMillis" to changedAtMillis.coerceAtLeast(0L),
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    fun userPresenceUpdateMap(
        email: String,
        displayName: String,
        online: Boolean,
        platform: String,
        changedAtMillis: Long
    ): Map<String, Any> {
        val safePlatform = when (platform.uppercase()) {
            "ANDROID", "WEB", "IOS_PWA" -> platform.uppercase()
            else -> "ANDROID"
        }
        return mapOf(
            "email" to email.trim().take(200),
            "displayName" to displayName.trim().take(120),
            "online" to online,
            "platform" to safePlatform,
            "lastChangedAtMillis" to changedAtMillis.coerceAtLeast(0L),
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }
}
