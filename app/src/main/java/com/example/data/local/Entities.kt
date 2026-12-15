package com.example.data.local

import androidx.compose.runtime.Immutable
import androidx.room.Entity
import androidx.room.PrimaryKey

@Immutable
@Entity(tableName = "courses")
data class CourseEntity(
    @PrimaryKey val id: String,
    val name: String,
    val courseCode: String,
    val colorIndex: Int,
    val currentScore: Double? = null,
    val currentGrade: String? = null
)

@Immutable
@Entity(tableName = "academic_items")
data class AcademicItemEntity(
    @PrimaryKey val id: String,
    val courseId: String,
    val courseName: String,
    val courseColorIndex: Int,
    val title: String,
    val itemType: String, // ASSIGNMENT, QUIZ, DISCUSSION, EVENT, TODO
    val dueAtMillis: Long?,
    val isAllDay: Boolean,
    val pointsPossible: Double?,
    val descriptionPlain: String,
    val htmlUrl: String?,
    val canvasSubmitted: Boolean,
    val canvasGraded: Boolean,
    val canvasMissing: Boolean,
    val localCompleted: Boolean,
    val syncedAtMillis: Long,
    val canvasLate: Boolean = false,
    val score: Double? = null,
    val grade: String? = null,
    val gradedAtMillis: Long? = null,
    val teacherCommentsJson: String = ""
) {
    val isDone: Boolean
        get() = localCompleted || canvasSubmitted || (canvasGraded && !canvasMissing)

    val hasPostedGrade: Boolean
        get() = score != null || !grade.isNullOrBlank()
}

/**
 * Represents a recurring weekly class meeting on a specific day of week.
 * [dayOfWeek] uses ISO numbering: 1 = Monday .. 7 = Sunday.
 */
@Immutable
@Entity(tableName = "class_sessions")
data class ClassSessionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0L,
    val className: String,
    val courseCode: String,
    val location: String,
    val instructor: String,
    val dayOfWeek: Int, // 1 = Mon .. 7 = Sun
    val startMinuteOfDay: Int, // 0..1439
    val endMinuteOfDay: Int, // 0..1439
    val colorIndex: Int,
    val reminderEnabled: Boolean = true,
    val reminderMinutesBefore: Int = 15
)

/**
 * Represents a personal note or to-do task with an optional one-time or recurring daily reminder schedule.
 */
@Immutable
@Entity(tableName = "personal_notes")
data class PersonalNoteEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0L,
    val title: String,
    val body: String = "",
    val remindAtMillis: Long? = null,
    val reminderRecurrence: String? = null, // null / "NONE" for one-time, "DAILY" for daily repeat
    val reminderStartMillis: Long? = null,
    val reminderEndMillis: Long? = null,
    val reminderMinuteOfDay: Int? = null, // 0..1439 local minute of day for daily repeat
    val isCompleted: Boolean = false,
    val isPinned: Boolean = false,
    val colorIndex: Int = 0,
    val createdAtMillis: Long = System.currentTimeMillis(),
    val updatedAtMillis: Long = System.currentTimeMillis()
)

/**
 * Represents a synced Canvas course announcement with cross-device read state.
 */
@Immutable
@Entity(tableName = "announcements")
data class AnnouncementEntity(
    @PrimaryKey val id: String,
    val courseId: String,
    val courseName: String,
    val courseColorIndex: Int,
    val title: String,
    val messagePlain: String,
    val authorName: String,
    val postedAtMillis: Long,
    val htmlUrl: String?,
    val isRead: Boolean = false,
    val syncedAtMillis: Long
)
