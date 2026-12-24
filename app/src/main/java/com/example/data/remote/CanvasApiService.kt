package com.example.data.remote

import retrofit2.http.GET
import retrofit2.http.Path
import retrofit2.http.Query

interface CanvasApiService {

    @GET("api/v1/users/self")
    suspend fun getCurrentUser(): CanvasUserDto

    @GET("api/v1/courses")
    suspend fun getActiveCourses(
        @Query("enrollment_state") enrollmentState: String = "active",
        @Query("include[]") includeFields: List<String> = listOf("total_scores", "current_grading_period_scores"),
        @Query("per_page") perPage: Int = 50
    ): List<CanvasCourseDto>

    @GET("api/v1/users/self/enrollments")
    suspend fun getStudentEnrollments(
        @Query("type[]") types: List<String> = listOf("StudentEnrollment"),
        @Query("state[]") states: List<String> = listOf("active"),
        @Query("per_page") perPage: Int = 50
    ): List<CanvasUserEnrollmentDto>

    @GET("api/v1/planner/items")
    suspend fun getPlannerItems(
        @Query("start_date") startDateIso: String,
        @Query("end_date") endDateIso: String,
        @Query("per_page") perPage: Int = 100
    ): List<CanvasPlannerItemDto>

    @GET("api/v1/users/self/todo")
    suspend fun getTodoItems(
        @Query("per_page") perPage: Int = 50
    ): List<CanvasTodoItemDto>

    @GET("api/v1/users/self/missing_submissions")
    suspend fun getMissingSubmissions(
        @Query("per_page") perPage: Int = 100
    ): List<CanvasAssignmentDto>

    @GET("api/v1/users/self/upcoming_events")
    suspend fun getUpcomingEvents(): List<CanvasUpcomingEventDto>

    @GET("api/v1/courses/{courseId}/assignments")
    suspend fun getCourseAssignments(
        @Path("courseId") courseId: Long,
        @Query("bucket") bucket: String = "upcoming",
        @Query("order_by") orderBy: String = "due_at",
        @Query("include[]") includeSubmission: String = "submission",
        @Query("per_page") perPage: Int = 40
    ): List<CanvasAssignmentDto>

    @GET("api/v1/courses/{courseId}/students/submissions")
    suspend fun getCourseSubmissions(
        @Path("courseId") courseId: Long,
        @Query("student_ids[]") studentId: String = "self",
        @Query("include[]") includeFields: List<String> = listOf("submission_comments"),
        @Query("per_page") perPage: Int = 100
    ): List<CanvasAssignmentSubmissionDto>

    @GET("api/v1/courses/{courseId}/assignments/{assignmentId}/submissions/self")
    suspend fun getAssignmentSubmission(
        @Path("courseId") courseId: Long,
        @Path("assignmentId") assignmentId: Long,
        @Query("include[]") includeFields: List<String> = listOf("submission_comments")
    ): CanvasAssignmentSubmissionDto

    @GET("api/v1/announcements")
    suspend fun getAnnouncements(
        @Query("context_codes[]") contextCodes: List<String>,
        @Query("start_date") startDateIso: String,
        @Query("end_date") endDateIso: String,
        @Query("active_only") activeOnly: Boolean = true,
        @Query("per_page") perPage: Int = 50
    ): List<CanvasAnnouncementDto>

    @GET("api/v1/courses/{courseId}/assignments/{assignmentId}")
    suspend fun getAssignmentDetail(
        @Path("courseId") courseId: Long,
        @Path("assignmentId") assignmentId: Long
    ): CanvasAssignmentDto

    @GET("api/v1/courses/{courseId}/files/{fileId}")
    suspend fun getCourseFileMetadata(
        @Path("courseId") courseId: Long,
        @Path("fileId") fileId: Long
    ): CanvasFileDto

    @GET("api/v1/files/{fileId}")
    suspend fun getFileMetadata(
        @Path("fileId") fileId: Long
    ): CanvasFileDto

    @GET("api/v1/courses/{courseId}/pages")
    suspend fun getCoursePages(
        @Path("courseId") courseId: Long,
        @Query("per_page") perPage: Int = 100,
        @Query("sort") sort: String = "updated_at",
        @Query("order") order: String = "desc"
    ): List<CanvasPageDto>

    @GET("api/v1/courses/{courseId}/pages/{pageUrl}")
    suspend fun getCoursePageDetail(
        @Path("courseId") courseId: Long,
        @Path("pageUrl") pageUrl: String
    ): CanvasPageDto

    @GET("api/v1/courses/{courseId}/files")
    suspend fun getCourseFiles(
        @Path("courseId") courseId: Long,
        @Query("per_page") perPage: Int = 100,
        @Query("sort") sort: String = "updated_at",
        @Query("order") order: String = "desc"
    ): List<CanvasFileDto>
}
