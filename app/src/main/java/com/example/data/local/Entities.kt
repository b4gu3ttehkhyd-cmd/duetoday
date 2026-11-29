package com.example.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "courses")
data class CourseEntity(
    @PrimaryKey val id: String,
    val name: String,
    val courseCode: String,
    val colorIndex: Int
)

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
    val syncedAtMillis: Long
) {
    val isDone: Boolean
        get() = localCompleted || canvasSubmitted || canvasGraded
}

/**
 * Represents a recurring weekly class meeting on a specific day of week.
 * [dayOfWeek] uses ISO numbering: 1 = Monday .. 7 = Sunday.
 */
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
