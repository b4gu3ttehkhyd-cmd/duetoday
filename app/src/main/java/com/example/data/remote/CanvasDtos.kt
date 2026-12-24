package com.example.data.remote

import com.squareup.moshi.FromJson
import com.squareup.moshi.Json
import com.squareup.moshi.JsonClass
import com.squareup.moshi.JsonReader
import com.squareup.moshi.ToJson

@JsonClass(generateAdapter = true)
data class CanvasUserDto(
    val id: Long,
    val name: String? = null,
    @Json(name = "short_name") val shortName: String? = null
)

@JsonClass(generateAdapter = true)
data class CanvasCourseEnrollmentDto(
    val type: String? = null,
    val role: String? = null,
    @Json(name = "enrollment_state") val enrollmentState: String? = null,
    @Json(name = "computed_current_score") val computedCurrentScore: Double? = null,
    @Json(name = "computed_current_grade") val computedCurrentGrade: String? = null,
    @Json(name = "computed_final_score") val computedFinalScore: Double? = null,
    @Json(name = "computed_final_grade") val computedFinalGrade: String? = null,
    @Json(name = "current_period_computed_current_score") val currentPeriodScore: Double? = null,
    @Json(name = "current_period_computed_current_grade") val currentPeriodGrade: String? = null
)

@JsonClass(generateAdapter = true)
data class CanvasEnrollmentGradesDto(
    @Json(name = "current_score") val currentScore: Double? = null,
    @Json(name = "current_grade") val currentGrade: String? = null,
    @Json(name = "final_score") val finalScore: Double? = null,
    @Json(name = "final_grade") val finalGrade: String? = null
)

@JsonClass(generateAdapter = true)
data class CanvasUserEnrollmentDto(
    @Json(name = "course_id") val courseId: Long? = null,
    val type: String? = null,
    @Json(name = "enrollment_state") val enrollmentState: String? = null,
    val grades: CanvasEnrollmentGradesDto? = null
)

@JsonClass(generateAdapter = true)
data class CanvasCourseDto(
    val id: Long,
    val name: String? = null,
    @Json(name = "course_code") val courseCode: String? = null,
    @Json(name = "workflow_state") val workflowState: String? = null,
    @Json(name = "access_restricted_by_date") val accessRestrictedByDate: Boolean? = null,
    val enrollments: List<CanvasCourseEnrollmentDto>? = null
)

@JsonClass(generateAdapter = true)
data class CanvasSubmissionCommentAuthorDto(
    val id: Long? = null,
    @Json(name = "display_name") val displayName: String? = null
)

@JsonClass(generateAdapter = true)
data class CanvasSubmissionCommentDto(
    val id: Long? = null,
    @Json(name = "author_id") val authorId: Long? = null,
    @Json(name = "author_name") val authorName: String? = null,
    val comment: String? = null,
    @Json(name = "created_at") val createdAt: String? = null,
    @Json(name = "edited_at") val editedAt: String? = null,
    val author: CanvasSubmissionCommentAuthorDto? = null
)

@JsonClass(generateAdapter = true)
data class CanvasAssignmentSubmissionDto(
    @Json(name = "assignment_id") val assignmentId: Long? = null,
    @Json(name = "workflow_state") val workflowState: String? = null,
    val missing: Boolean? = null,
    val excused: Boolean? = null,
    val late: Boolean? = null,
    val score: Double? = null,
    val grade: String? = null,
    @Json(name = "entered_score") val enteredScore: Double? = null,
    @Json(name = "entered_grade") val enteredGrade: String? = null,
    @Json(name = "submitted_at") val submittedAt: String? = null,
    @Json(name = "graded_at") val gradedAt: String? = null,
    @Json(name = "submission_comments") val submissionComments: List<CanvasSubmissionCommentDto>? = null
)

@JsonClass(generateAdapter = true)
data class CanvasAttachmentDto(
    val id: Long? = null,
    @Json(name = "display_name") val displayName: String? = null,
    val filename: String? = null,
    @Json(name = "content-type") val contentType: String? = null,
    @Json(name = "content_type") val contentTypeAlt: String? = null,
    @Json(name = "mime_class") val mimeClass: String? = null,
    val size: Long? = null,
    val url: String? = null,
    @Json(name = "html_url") val htmlUrl: String? = null,
    @Json(name = "locked_for_user") val lockedForUser: Boolean? = null
)

@JsonClass(generateAdapter = true)
data class CanvasFileDto(
    val id: Long,
    @Json(name = "display_name") val displayName: String? = null,
    val filename: String? = null,
    @Json(name = "content-type") val contentType: String? = null,
    @Json(name = "content_type") val contentTypeAlt: String? = null,
    @Json(name = "mime_class") val mimeClass: String? = null,
    val size: Long? = null,
    val url: String? = null,
    @Json(name = "updated_at") val updatedAt: String? = null,
    @Json(name = "modified_at") val modifiedAt: String? = null,
    @Json(name = "created_at") val createdAt: String? = null,
    @Json(name = "hidden_for_user") val hiddenForUser: Boolean? = null,
    @Json(name = "locked_for_user") val lockedForUser: Boolean? = null
)

@JsonClass(generateAdapter = true)
data class CanvasPageDto(
    @Json(name = "page_id") val pageId: Long? = null,
    val url: String? = null,
    val title: String? = null,
    val body: String? = null,
    val published: Boolean? = null,
    @Json(name = "front_page") val frontPage: Boolean? = null,
    @Json(name = "updated_at") val updatedAt: String? = null,
    @Json(name = "created_at") val createdAt: String? = null,
    @Json(name = "html_url") val htmlUrl: String? = null
)

@JsonClass(generateAdapter = true)
data class CanvasAssignmentDto(
    val id: Long,
    val name: String? = null,
    val description: String? = null,
    @Json(name = "due_at") val dueAt: String? = null,
    @Json(name = "points_possible") val pointsPossible: Double? = null,
    @Json(name = "course_id") val courseId: Long? = null,
    @Json(name = "html_url") val htmlUrl: String? = null,
    @Json(name = "is_quiz_assignment") val isQuizAssignment: Boolean? = null,
    @Json(name = "submission_types") val submissionTypes: List<String>? = null,
    val submission: CanvasAssignmentSubmissionDto? = null,
    val attachments: List<CanvasAttachmentDto>? = null,
    val published: Boolean? = null
)

@JsonClass(generateAdapter = true)
data class CanvasTodoItemDto(
    val type: String? = null,
    @Json(name = "context_name") val contextName: String? = null,
    @Json(name = "course_id") val courseId: Long? = null,
    val assignment: CanvasAssignmentDto? = null,
    @Json(name = "html_url") val htmlUrl: String? = null
)

/**
 * Canvas Planner items return `submissions` as either `false` (boolean) or an object.
 * [FlexiblePlannerSubmissionAdapter] handles both safely.
 */
data class CanvasPlannerSubmissionDto(
    val submitted: Boolean = false,
    val excused: Boolean = false,
    val graded: Boolean = false,
    val missing: Boolean = false,
    val late: Boolean = false
)

class FlexiblePlannerSubmissionAdapter {
    @FromJson
    fun fromJson(reader: JsonReader): CanvasPlannerSubmissionDto? {
        return when (reader.peek()) {
            JsonReader.Token.BOOLEAN -> {
                reader.nextBoolean()
                null
            }
            JsonReader.Token.NULL -> {
                reader.nextNull<Unit>()
                null
            }
            JsonReader.Token.BEGIN_OBJECT -> {
                var submitted = false
                var excused = false
                var graded = false
                var missing = false
                var late = false
                reader.beginObject()
                while (reader.hasNext()) {
                    when (reader.nextName()) {
                        "submitted" -> submitted = readSafeBoolean(reader)
                        "excused" -> excused = readSafeBoolean(reader)
                        "graded" -> graded = readSafeBoolean(reader)
                        "missing" -> missing = readSafeBoolean(reader)
                        "late" -> late = readSafeBoolean(reader)
                        else -> reader.skipValue()
                    }
                }
                reader.endObject()
                CanvasPlannerSubmissionDto(
                    submitted = submitted,
                    excused = excused,
                    graded = graded,
                    missing = missing,
                    late = late
                )
            }
            else -> {
                reader.skipValue()
                null
            }
        }
    }

    @ToJson
    fun toJson(value: CanvasPlannerSubmissionDto?): Map<String, Boolean>? {
        if (value == null) return null
        return mapOf(
            "submitted" to value.submitted,
            "excused" to value.excused,
            "graded" to value.graded,
            "missing" to value.missing,
            "late" to value.late
        )
    }

    private fun readSafeBoolean(reader: JsonReader): Boolean {
        return when (reader.peek()) {
            JsonReader.Token.BOOLEAN -> reader.nextBoolean()
            JsonReader.Token.NULL -> {
                reader.nextNull<Unit>()
                false
            }
            else -> {
                reader.skipValue()
                false
            }
        }
    }
}

@JsonClass(generateAdapter = true)
data class CanvasPlannerOverrideDto(
    @Json(name = "marked_complete") val markedComplete: Boolean? = null,
    val dismissed: Boolean? = null
)

@JsonClass(generateAdapter = true)
data class CanvasPlannableDto(
    val id: Long? = null,
    @Json(name = "assignment_id") val assignmentId: Long? = null,
    @Json(name = "course_id") val courseId: Long? = null,
    val title: String? = null,
    @Json(name = "due_at") val dueAt: String? = null,
    @Json(name = "todo_date") val todoDate: String? = null,
    @Json(name = "points_possible") val pointsPossible: Double? = null,
    val description: String? = null,
    val details: String? = null,
    val message: String? = null,
    @Json(name = "created_at") val createdAt: String? = null,
    @Json(name = "updated_at") val updatedAt: String? = null,
    @Json(name = "all_day") val allDay: Boolean? = null
)

@JsonClass(generateAdapter = true)
data class CanvasPlannerItemDto(
    @Json(name = "context_type") val contextType: String? = null,
    @Json(name = "course_id") val courseId: Long? = null,
    @Json(name = "context_name") val contextName: String? = null,
    @Json(name = "plannable_id") val plannableId: Long? = null,
    @Json(name = "plannable_type") val plannableType: String? = null,
    @Json(name = "plannable_date") val plannableDate: String? = null,
    val plannable: CanvasPlannableDto? = null,
    val submissions: CanvasPlannerSubmissionDto? = null,
    @Json(name = "planner_override") val plannerOverride: CanvasPlannerOverrideDto? = null,
    @Json(name = "html_url") val htmlUrl: String? = null
)

@JsonClass(generateAdapter = true)
data class CanvasUpcomingEventDto(
    val id: String? = null,
    val title: String? = null,
    val description: String? = null,
    @Json(name = "start_at") val startAt: String? = null,
    @Json(name = "end_at") val endAt: String? = null,
    @Json(name = "all_day") val allDay: Boolean? = null,
    val type: String? = null,
    @Json(name = "context_name") val contextName: String? = null,
    @Json(name = "html_url") val htmlUrl: String? = null,
    val assignment: CanvasAssignmentDto? = null
)

@JsonClass(generateAdapter = true)
data class CanvasAnnouncementAuthorDto(
    val id: Long? = null,
    @Json(name = "display_name") val displayName: String? = null
)

@JsonClass(generateAdapter = true)
data class CanvasAnnouncementDto(
    val id: Long,
    val title: String? = null,
    val message: String? = null,
    @Json(name = "posted_at") val postedAt: String? = null,
    @Json(name = "created_at") val createdAt: String? = null,
    @Json(name = "last_reply_at") val lastReplyAt: String? = null,
    @Json(name = "context_code") val contextCode: String? = null,
    @Json(name = "html_url") val htmlUrl: String? = null,
    @Json(name = "user_name") val userName: String? = null,
    val author: CanvasAnnouncementAuthorDto? = null,
    @Json(name = "read_state") val readState: String? = null
)
