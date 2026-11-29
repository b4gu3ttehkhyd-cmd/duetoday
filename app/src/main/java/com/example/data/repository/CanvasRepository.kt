package com.example.data.repository

import android.content.Context
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.DueTodayDatabase
import com.example.data.remote.CanvasApiService
import com.example.data.remote.CanvasDateParser
import com.example.data.remote.FlexiblePlannerSubmissionAdapter
import com.example.data.remote.IcsFeedParser
import com.example.data.security.AccountMetadata
import com.example.data.security.ConnectionMode
import com.example.data.security.SecureCredentialsStore
import com.example.data.security.UrlSecurityValidator
import com.example.reminders.ClassReminderScheduler
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.io.IOException
import java.net.UnknownHostException
import java.util.concurrent.TimeUnit
import kotlin.math.abs

data class SyncSummary(
    val courseCount: Int,
    val itemCount: Int
)

class CanvasRepository(
    context: Context,
    private val database: DueTodayDatabase,
    private val credentialsStore: SecureCredentialsStore
) {
    private val appContext = context.applicationContext
    private val canvasDao = database.canvasDao()
    private val classScheduleDao = database.classScheduleDao()

    val accountMetadata: StateFlow<AccountMetadata> = credentialsStore.metadata
    val courses: Flow<List<CourseEntity>> = canvasDao.observeCourses()
    val academicItems: Flow<List<AcademicItemEntity>> = canvasDao.observeItems()
    val classSessions: Flow<List<ClassSessionEntity>> = classScheduleDao.observeAllSessions()

    private val moshi: Moshi = Moshi.Builder()
        .add(FlexiblePlannerSubmissionAdapter())
        .addLast(KotlinJsonAdapterFactory())
        .build()

    suspend fun connectWithAccessToken(rawDomain: String, rawToken: String): Result<SyncSummary> {
        val token = rawToken.trim()
        if (token.isEmpty()) {
            return Result.failure(IllegalArgumentException("Paste your Canvas Personal Access Token."))
        }
        val baseUrl = UrlSecurityValidator.normalizeAndValidateCanvasBaseUrl(rawDomain)
            .getOrElse { return Result.failure(it) }

        return fetchAndCacheCanvasApi(baseUrl = baseUrl, accessToken = token, persistCredentials = true)
    }

    suspend fun connectWithIcsFeed(rawIcsUrl: String): Result<SyncSummary> {
        val validUrl = UrlSecurityValidator.normalizeAndValidateIcsUrl(rawIcsUrl)
            .getOrElse { return Result.failure(it) }

        return fetchAndCacheIcsFeed(icsUrl = validUrl, persistCredentials = true)
    }

    suspend fun syncNow(): Result<SyncSummary> {
        val meta = accountMetadata.value
        val secret = credentialsStore.readSecret()
        return when (meta.mode) {
            ConnectionMode.CANVAS_API -> {
                if (meta.baseUrl.isBlank() || secret.isNullOrBlank()) {
                    Result.failure(IllegalStateException("Canvas credentials are missing. Re-link your account."))
                } else {
                    fetchAndCacheCanvasApi(baseUrl = meta.baseUrl, accessToken = secret, persistCredentials = false)
                }
            }
            ConnectionMode.ICS_FEED -> {
                if (secret.isNullOrBlank()) {
                    Result.failure(IllegalStateException("Canvas calendar link is missing. Re-link your account."))
                } else {
                    fetchAndCacheIcsFeed(icsUrl = secret, persistCredentials = false)
                }
            }
            ConnectionMode.NONE -> {
                Result.failure(IllegalStateException("No school Canvas account is linked yet."))
            }
        }
    }

    suspend fun toggleLocalCompleted(itemId: String, completed: Boolean) = withContext(Dispatchers.IO) {
        canvasDao.setLocalCompleted(itemId, completed)
    }

    fun setShowCompletedInToday(show: Boolean) {
        credentialsStore.setShowCompletedInToday(show)
    }

    fun skipOnboardingForNow() {
        credentialsStore.setOnboardingSkipped(true)
    }

    suspend fun disconnectCanvas() = withContext(Dispatchers.IO) {
        credentialsStore.clearConnection()
        canvasDao.clearAll()
    }

    // --- Class Schedule & Reminders ---

    suspend fun saveClassSessions(
        editingSessionId: Long?,
        className: String,
        courseCode: String,
        location: String,
        instructor: String,
        daysOfWeek: Set<Int>,
        startMinuteOfDay: Int,
        endMinuteOfDay: Int,
        colorIndex: Int,
        reminderEnabled: Boolean,
        reminderMinutesBefore: Int
    ) = withContext(Dispatchers.IO) {
        val cleanName = className.trim()
        if (cleanName.isEmpty() || daysOfWeek.isEmpty()) return@withContext

        if (editingSessionId != null) {
            val primaryDay = daysOfWeek.first()
            classScheduleDao.upsertSession(
                ClassSessionEntity(
                    id = editingSessionId,
                    className = cleanName,
                    courseCode = courseCode.trim(),
                    location = location.trim(),
                    instructor = instructor.trim(),
                    dayOfWeek = primaryDay,
                    startMinuteOfDay = startMinuteOfDay,
                    endMinuteOfDay = endMinuteOfDay,
                    colorIndex = colorIndex,
                    reminderEnabled = reminderEnabled,
                    reminderMinutesBefore = reminderMinutesBefore
                )
            )
            val extraDays = daysOfWeek.drop(1)
            if (extraDays.isNotEmpty()) {
                classScheduleDao.insertSessions(
                    extraDays.map { day ->
                        ClassSessionEntity(
                            className = cleanName,
                            courseCode = courseCode.trim(),
                            location = location.trim(),
                            instructor = instructor.trim(),
                            dayOfWeek = day,
                            startMinuteOfDay = startMinuteOfDay,
                            endMinuteOfDay = endMinuteOfDay,
                            colorIndex = colorIndex,
                            reminderEnabled = reminderEnabled,
                            reminderMinutesBefore = reminderMinutesBefore
                        )
                    }
                )
            }
        } else {
            val entities = daysOfWeek.sorted().map { day ->
                ClassSessionEntity(
                    className = cleanName,
                    courseCode = courseCode.trim(),
                    location = location.trim(),
                    instructor = instructor.trim(),
                    dayOfWeek = day,
                    startMinuteOfDay = startMinuteOfDay,
                    endMinuteOfDay = endMinuteOfDay,
                    colorIndex = colorIndex,
                    reminderEnabled = reminderEnabled,
                    reminderMinutesBefore = reminderMinutesBefore
                )
            }
            classScheduleDao.insertSessions(entities)
        }

        rescheduleRemindersInternal()
    }

    suspend fun deleteClassSession(sessionId: Long) = withContext(Dispatchers.IO) {
        ClassReminderScheduler.cancelSessionReminder(appContext, sessionId)
        classScheduleDao.deleteById(sessionId)
        rescheduleRemindersInternal()
    }

    suspend fun setClassRemindersEnabled(enabled: Boolean) = withContext(Dispatchers.IO) {
        credentialsStore.setClassRemindersEnabled(enabled)
        rescheduleRemindersInternal()
    }

    suspend fun setMorningSummary(enabled: Boolean, hour: Int, minute: Int) = withContext(Dispatchers.IO) {
        credentialsStore.setMorningSummarySettings(enabled, hour, minute)
        rescheduleRemindersInternal()
    }

    suspend fun sendTestTodayClassesReminder(): Boolean = withContext(Dispatchers.IO) {
        val todayIso = com.example.ui.util.DueDateFormatter.currentIsoDayOfWeek()
        val todaySessions = classScheduleDao.getSessionsForDayOnce(todayIso)
        ClassReminderScheduler.postTodayClassesSummaryNotification(appContext, todaySessions)
    }

    suspend fun rescheduleRemindersInternal() = withContext(Dispatchers.IO) {
        val allSessions = classScheduleDao.getAllSessionsOnce()
        ClassReminderScheduler.rescheduleAll(appContext, allSessions, credentialsStore.metadata.value)
    }

    // --- Real Canvas LMS REST API Sync ---

    private suspend fun fetchAndCacheCanvasApi(
        baseUrl: String,
        accessToken: String,
        persistCredentials: Boolean
    ): Result<SyncSummary> = withContext(Dispatchers.IO) {
        try {
            val api = createCanvasApiService(baseUrl, accessToken)
            val now = System.currentTimeMillis()
            val preservedLocalDone = canvasDao.getLocallyCompletedIds().toSet()

            // Verify credentials via /api/v1/users/self first
            val user = api.getCurrentUser()
            val studentName = (user.shortName?.takeIf { it.isNotBlank() } ?: user.name.orEmpty()).trim()

            // Fetch courses, planner items, todo queue, missing submissions, and upcoming events in parallel
            val (rawCourses, rawPlanner, rawTodo, rawMissing, rawUpcoming) = coroutineScope {
                val coursesDef = async { runCatching { api.getActiveCourses() }.getOrDefault(emptyList()) }
                val plannerDef = async {
                    val startIso = CanvasDateParser.formatIsoDateOnlyOffsetDays(-14, now)
                    val endIso = CanvasDateParser.formatIsoDateOnlyOffsetDays(60, now)
                    runCatching { api.getPlannerItems(startIso, endIso) }.getOrDefault(emptyList())
                }
                val todoDef = async { runCatching { api.getTodoItems() }.getOrDefault(emptyList()) }
                val missingDef = async { runCatching { api.getMissingSubmissions() }.getOrDefault(emptyList()) }
                val upcomingDef = async { runCatching { api.getUpcomingEvents() }.getOrDefault(emptyList()) }
                Tuple5(
                    coursesDef.await(),
                    plannerDef.await(),
                    todoDef.await(),
                    missingDef.await(),
                    upcomingDef.await()
                )
            }

            val activeCourses = rawCourses
                .filter { it.accessRestrictedByDate != true && !it.name.isNullOrBlank() }
                .mapIndexed { idx, dto ->
                    val name = dto.name?.trim().orEmpty()
                    val code = dto.courseCode?.trim()?.ifBlank { name } ?: name
                    CourseEntity(
                        id = dto.id.toString(),
                        name = name,
                        courseCode = code,
                        colorIndex = stableColorIndex(dto.id.toString(), idx)
                    )
                }

            val courseMap = activeCourses.associateBy { it.id }.toMutableMap()
            val mergedItems = LinkedHashMap<String, AcademicItemEntity>()

            fun resolveCourse(courseId: Long?, fallbackName: String?): CourseEntity {
                val idKey = courseId?.toString()
                if (idKey != null && courseMap.containsKey(idKey)) {
                    return courseMap.getValue(idKey)
                }
                val displayName = fallbackName?.trim()?.ifBlank { "Canvas" } ?: "Canvas"
                val synthId = idKey ?: "ctx_${abs(displayName.hashCode())}"
                return courseMap.getOrPut(synthId) {
                    CourseEntity(
                        id = synthId,
                        name = displayName,
                        courseCode = displayName,
                        colorIndex = stableColorIndex(synthId, courseMap.size)
                    )
                }
            }

            fun resolveAbsoluteUrl(rawUrl: String?): String? {
                if (rawUrl.isNullOrBlank()) return null
                val full = if (rawUrl.startsWith("/")) {
                    baseUrl.trimEnd('/') + rawUrl
                } else {
                    rawUrl
                }
                return full.takeIf { UrlSecurityValidator.isSafeExternalWebUrl(it) }
            }

            // 1. Planner items (richest source of student due dates + submission states)
            for (item in rawPlanner) {
                val plannable = item.plannable ?: continue
                val title = plannable.title?.trim().orEmpty()
                if (title.isEmpty()) continue
                val rawType = item.plannableType.orEmpty().lowercase()
                if (rawType == "announcement") continue

                val itemType = when {
                    rawType.contains("quiz") -> "QUIZ"
                    rawType.contains("discussion") -> "DISCUSSION"
                    rawType.contains("calendar_event") -> "EVENT"
                    rawType.contains("planner_note") -> "TODO"
                    else -> "ASSIGNMENT"
                }

                val stableKey = when (itemType) {
                    "ASSIGNMENT", "QUIZ", "DISCUSSION" -> "asgn_${item.plannableId ?: plannable.id ?: title.hashCode()}"
                    else -> "plan_${item.plannableId ?: plannable.id ?: title.hashCode()}"
                }

                val course = resolveCourse(item.courseId, item.contextName)
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(
                    plannable.dueAt ?: plannable.todoDate ?: item.plannableDate
                )

                val sub = item.submissions
                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = itemType,
                    dueAtMillis = dueMillis,
                    isAllDay = plannable.allDay == true,
                    pointsPossible = plannable.pointsPossible,
                    descriptionPlain = UrlSecurityValidator.stripHtmlToPlainText(plannable.details),
                    htmlUrl = resolveAbsoluteUrl(item.htmlUrl),
                    canvasSubmitted = sub?.submitted == true || sub?.excused == true,
                    canvasGraded = sub?.graded == true,
                    canvasMissing = sub?.missing == true,
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now
                )
            }

            // 2. Missing submissions (ensures overdue/missing assignments are always highlighted)
            for (asgn in rawMissing) {
                val title = asgn.name?.trim().orEmpty()
                if (title.isEmpty()) continue
                val stableKey = "asgn_${asgn.id}"
                val course = resolveCourse(asgn.courseId, null)
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(asgn.dueAt)
                val existing = mergedItems[stableKey]
                val desc = UrlSecurityValidator.stripHtmlToPlainText(asgn.description)

                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = if (asgn.isQuizAssignment == true) "QUIZ" else "ASSIGNMENT",
                    dueAtMillis = dueMillis ?: existing?.dueAtMillis,
                    isAllDay = false,
                    pointsPossible = asgn.pointsPossible ?: existing?.pointsPossible,
                    descriptionPlain = desc.ifBlank { existing?.descriptionPlain.orEmpty() },
                    htmlUrl = resolveAbsoluteUrl(asgn.htmlUrl) ?: existing?.htmlUrl,
                    canvasSubmitted = false,
                    canvasGraded = false,
                    canvasMissing = true,
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now
                )
            }

            // 3. Canvas To-Do items
            for (todo in rawTodo) {
                val asgn = todo.assignment ?: continue
                val title = asgn.name?.trim().orEmpty()
                if (title.isEmpty()) continue
                val stableKey = "asgn_${asgn.id}"
                val course = resolveCourse(todo.courseId ?: asgn.courseId, todo.contextName)
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(asgn.dueAt)
                val existing = mergedItems[stableKey]
                val desc = UrlSecurityValidator.stripHtmlToPlainText(asgn.description)

                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = if (asgn.isQuizAssignment == true) "QUIZ" else "ASSIGNMENT",
                    dueAtMillis = dueMillis ?: existing?.dueAtMillis,
                    isAllDay = false,
                    pointsPossible = asgn.pointsPossible ?: existing?.pointsPossible,
                    descriptionPlain = desc.ifBlank { existing?.descriptionPlain.orEmpty() },
                    htmlUrl = resolveAbsoluteUrl(asgn.htmlUrl ?: todo.htmlUrl) ?: existing?.htmlUrl,
                    canvasSubmitted = existing?.canvasSubmitted ?: false,
                    canvasGraded = existing?.canvasGraded ?: false,
                    canvasMissing = existing?.canvasMissing ?: false,
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now
                )
            }

            // 4. Upcoming events
            for (event in rawUpcoming) {
                val asgn = event.assignment
                val title = (asgn?.name ?: event.title)?.trim().orEmpty()
                if (title.isEmpty()) continue
                val stableKey = if (asgn != null) "asgn_${asgn.id}" else "evt_${event.id ?: title.hashCode()}"
                val course = resolveCourse(asgn?.courseId, event.contextName)
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(asgn?.dueAt ?: event.startAt ?: event.endAt)
                val existing = mergedItems[stableKey]
                val desc = UrlSecurityValidator.stripHtmlToPlainText(asgn?.description ?: event.description)

                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = when {
                        asgn?.isQuizAssignment == true -> "QUIZ"
                        asgn != null -> "ASSIGNMENT"
                        else -> "EVENT"
                    },
                    dueAtMillis = dueMillis ?: existing?.dueAtMillis,
                    isAllDay = event.allDay == true,
                    pointsPossible = asgn?.pointsPossible ?: existing?.pointsPossible,
                    descriptionPlain = desc.ifBlank { existing?.descriptionPlain.orEmpty() },
                    htmlUrl = resolveAbsoluteUrl(asgn?.htmlUrl ?: event.htmlUrl) ?: existing?.htmlUrl,
                    canvasSubmitted = existing?.canvasSubmitted ?: false,
                    canvasGraded = existing?.canvasGraded ?: false,
                    canvasMissing = existing?.canvasMissing ?: false,
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now
                )
            }

            // 5. Enrich upcoming course assignments (up to 10 active courses concurrently)
            val perCourseAssignments = coroutineScope {
                activeCourses.take(10).map { course ->
                    async {
                        val courseIdLong = course.id.toLongOrNull() ?: return@async emptyList()
                        runCatching { api.getCourseAssignments(courseIdLong) }.getOrDefault(emptyList())
                            .map { course to it }
                    }
                }.awaitAll().flatten()
            }

            for ((course, asgn) in perCourseAssignments) {
                if (asgn.published == false) continue
                val title = asgn.name?.trim().orEmpty()
                if (title.isEmpty()) continue
                val stableKey = "asgn_${asgn.id}"
                val existing = mergedItems[stableKey]
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(asgn.dueAt)
                val sub = asgn.submission
                val submitted = sub?.workflowState in setOf("submitted", "graded", "pending_review") ||
                    sub?.submittedAt != null ||
                    sub?.excused == true
                val graded = sub?.workflowState == "graded" || sub?.gradedAt != null
                val missing = sub?.missing == true
                val desc = UrlSecurityValidator.stripHtmlToPlainText(asgn.description)

                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = if (asgn.isQuizAssignment == true) "QUIZ" else "ASSIGNMENT",
                    dueAtMillis = dueMillis ?: existing?.dueAtMillis,
                    isAllDay = false,
                    pointsPossible = asgn.pointsPossible ?: existing?.pointsPossible,
                    descriptionPlain = desc.ifBlank { existing?.descriptionPlain.orEmpty() },
                    htmlUrl = resolveAbsoluteUrl(asgn.htmlUrl) ?: existing?.htmlUrl,
                    canvasSubmitted = submitted || (existing?.canvasSubmitted == true),
                    canvasGraded = graded || (existing?.canvasGraded == true),
                    canvasMissing = missing || (existing?.canvasMissing == true),
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now
                )
            }

            val finalCourses = courseMap.values.sortedBy { it.name.lowercase() }
            val finalItems = mergedItems.values.toList()

            canvasDao.replaceCache(finalCourses, finalItems)

            val schoolHost = UrlSecurityValidator.extractHostDisplay(baseUrl)
            if (persistCredentials) {
                credentialsStore.saveApiConnection(
                    baseUrl = baseUrl,
                    schoolHost = schoolHost,
                    accessToken = accessToken,
                    studentName = studentName,
                    syncTimeMillis = now
                )
            } else {
                credentialsStore.updateLastSync(now, studentName)
            }

            Result.success(SyncSummary(courseCount = finalCourses.size, itemCount = finalItems.size))
        } catch (e: HttpException) {
            val friendly = when (e.code()) {
                401 -> "Canvas rejected that Access Token (401). Double-check the token or generate a new one in Canvas Settings."
                403 -> "Access denied (403). Your school may restrict API access — try linking with the Calendar Feed (.ics) tab instead."
                404 -> "Canvas API wasn't found at that URL (404). Verify your school's Canvas domain (e.g., school.instructure.com)."
                else -> "Canvas returned HTTP ${e.code()}. Please try again in a moment."
            }
            Result.failure(IOException(friendly, e))
        } catch (e: UnknownHostException) {
            Result.failure(IOException("Couldn't reach that school Canvas domain. Check your spelling and internet connection.", e))
        } catch (e: Exception) {
            Result.failure(IOException(e.message ?: "Unable to sync with Canvas right now.", e))
        }
    }

    // --- Real Canvas Calendar Feed (.ics) Sync ---

    private suspend fun fetchAndCacheIcsFeed(
        icsUrl: String,
        persistCredentials: Boolean
    ): Result<SyncSummary> = withContext(Dispatchers.IO) {
        try {
            val client = OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(20, TimeUnit.SECONDS)
                .followRedirects(true)
                .followSslRedirects(false)
                .build()

            val request = Request.Builder()
                .url(icsUrl)
                .header("Accept", "text/calendar, text/plain;q=0.9")
                .build()

            val bodyText = client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    val msg = when (response.code) {
                        401, 403 -> "Calendar feed access denied (${response.code}). Copy a fresh Calendar Feed link from Canvas."
                        404 -> "Calendar feed not found (404). Check that you copied the full .ics link."
                        else -> "Server returned HTTP ${response.code} for the calendar feed."
                    }
                    throw IOException(msg)
                }
                val body = response.body ?: throw IOException("Calendar feed response was empty.")
                // Cap feed size at 5 MB to protect device memory
                val bytes = body.source().use { source ->
                    source.request(5L * 1024L * 1024L)
                    val buffer = source.buffer
                    val readLen = minOf(buffer.size, 5L * 1024L * 1024L)
                    buffer.readByteArray(readLen)
                }
                String(bytes, Charsets.UTF_8)
            }

            if (!bodyText.contains("BEGIN:VCALENDAR", ignoreCase = true)) {
                throw IOException("That link didn't return a valid Canvas .ics calendar feed. Make sure you copied the Calendar Feed URL from Canvas Calendar.")
            }

            val now = System.currentTimeMillis()
            val preservedLocalDone = canvasDao.getLocallyCompletedIds().toSet()
            val parsedEvents = IcsFeedParser.parse(bodyText)

            // Keep events from 14 days ago onward so older semesters don't clutter the agenda
            val cutoffMillis = now - TimeUnit.DAYS.toMillis(14)
            val relevantEvents = parsedEvents.filter { it.dueAtMillis == null || it.dueAtMillis >= cutoffMillis }

            val coursesByName = LinkedHashMap<String, CourseEntity>()
            val items = relevantEvents.map { ev ->
                val course = coursesByName.getOrPut(ev.courseName) {
                    val cid = "ics_course_${abs(ev.courseName.hashCode())}"
                    CourseEntity(
                        id = cid,
                        name = ev.courseName,
                        courseCode = ev.courseName,
                        colorIndex = stableColorIndex(cid, coursesByName.size)
                    )
                }
                AcademicItemEntity(
                    id = ev.uid,
                    courseId = course.id,
                    courseName = course.name,
                    courseColorIndex = course.colorIndex,
                    title = ev.title,
                    itemType = ev.itemType,
                    dueAtMillis = ev.dueAtMillis,
                    isAllDay = ev.isAllDay,
                    pointsPossible = null,
                    descriptionPlain = ev.descriptionPlain,
                    htmlUrl = ev.htmlUrl,
                    canvasSubmitted = false,
                    canvasGraded = false,
                    canvasMissing = false,
                    localCompleted = preservedLocalDone.contains(ev.uid),
                    syncedAtMillis = now
                )
            }

            val finalCourses = coursesByName.values.sortedBy { it.name.lowercase() }
            canvasDao.replaceCache(finalCourses, items)

            val schoolHost = UrlSecurityValidator.extractHostDisplay(icsUrl)
            if (persistCredentials) {
                credentialsStore.saveIcsConnection(
                    icsUrl = icsUrl,
                    schoolHost = schoolHost,
                    syncTimeMillis = now
                )
            } else {
                credentialsStore.updateLastSync(now)
            }

            Result.success(SyncSummary(courseCount = finalCourses.size, itemCount = items.size))
        } catch (e: UnknownHostException) {
            Result.failure(IOException("Couldn't reach the Canvas calendar server. Check your internet connection.", e))
        } catch (e: Exception) {
            Result.failure(IOException(e.message ?: "Unable to fetch Canvas calendar feed.", e))
        }
    }

    private fun createCanvasApiService(baseUrl: String, accessToken: String): CanvasApiService {
        // Authorization header is attached per request and never logged.
        val okHttp = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                val request = chain.request().newBuilder()
                    .header("Authorization", "Bearer $accessToken")
                    .header("Accept", "application/json")
                    .build()
                chain.proceed(request)
            }
            .build()

        return Retrofit.Builder()
            .baseUrl(baseUrl)
            .client(okHttp)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
            .create(CanvasApiService::class.java)
    }

    private fun stableColorIndex(id: String, fallbackIndex: Int): Int {
        return abs(id.hashCode() + fallbackIndex) % 8
    }

    private data class Tuple5<A, B, C, D, E>(
        val first: A,
        val second: B,
        val third: C,
        val fourth: D,
        val fifth: E
    )
}
