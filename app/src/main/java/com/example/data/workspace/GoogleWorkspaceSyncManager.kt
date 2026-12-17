package com.example.data.workspace

import android.util.Log
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.DueTodayDatabase
import com.example.data.security.SecureCredentialsStore
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeFormatter
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

private const val TAG = "WorkspaceSync"
private const val CALENDAR_BASE_URL = "https://www.googleapis.com/calendar/v3"
private const val TASKS_BASE_URL = "https://tasks.googleapis.com/tasks/v1"
private const val CALENDAR_TITLE = "DueToday"
private const val TASK_LIST_TITLE = "DueToday"
private const val EXT_PROP_APP = "duetodayApp"
private const val EXT_PROP_KEY = "duetodayKey"
private const val EXT_PROP_HASH = "duetodayHash"
private const val TASK_KEY_REGEX_PREFIX = "[DueToday:"

data class WorkspaceSyncResult(
    val eventsCount: Int,
    val tasksCount: Int
)

class WorkspaceAuthExpiredException(message: String) : IOException(message)

/**
 * Syncs DueToday's weekly class schedule, Canvas deadlines, course grades, and personal notes to
 * a dedicated "DueToday" Google Calendar and "DueToday" Google Tasks list so the Gemini app's
 * Google Workspace connectors can read the student's live coursework.
 */
class GoogleWorkspaceSyncManager(
    private val database: DueTodayDatabase,
    private val credentialsStore: SecureCredentialsStore
) {
    private val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(25, TimeUnit.SECONDS)
        .build()

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    suspend fun syncAll(accessToken: String): Result<WorkspaceSyncResult> = withContext(Dispatchers.IO) {
        try {
            val courses = database.canvasDao().getAllCoursesOnce()
            val items = database.canvasDao().getAllItemsOnce()
            val sessions = database.classScheduleDao().getAllSessionsOnce()

            val (eventsCount, tasksCount) = coroutineScope {
                val calendarDeferred = async {
                    syncGoogleCalendar(
                        token = accessToken,
                        courses = courses,
                        items = items,
                        sessions = sessions
                    )
                }
                val tasksDeferred = async {
                    syncGoogleTasks(
                        token = accessToken,
                        courses = courses,
                        items = items
                    )
                }
                calendarDeferred.await() to tasksDeferred.await()
            }

            credentialsStore.updateWorkspaceSyncResult(
                syncTimeMillis = System.currentTimeMillis(),
                eventsCount = eventsCount,
                tasksCount = tasksCount
            )
            Result.success(WorkspaceSyncResult(eventsCount = eventsCount, tasksCount = tasksCount))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Google Calendar & Tasks sync failed", e)
            Result.failure(e)
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Google Calendar v3 Sync
    // ---------------------------------------------------------------------------------------------

    private suspend fun syncGoogleCalendar(
        token: String,
        courses: List<CourseEntity>,
        items: List<AcademicItemEntity>,
        sessions: List<ClassSessionEntity>
    ): Int {
        val calendarId = ensureDueTodayCalendarId(token)
        val encodedCalId = encodePath(calendarId)
        val existingByKey = fetchExistingCalendarEvents(token, encodedCalId)

        val desiredEvents = buildDesiredCalendarEvents(
            courses = courses,
            items = items,
            sessions = sessions
        )
        val desiredKeys = desiredEvents.map { it.key }.toSet()

        val upserts = desiredEvents.filter { desired ->
            val existing = existingByKey[desired.key]
            existing == null || existing.hash != desired.hash
        }
        val deletions = existingByKey.values.filter { it.key !in desiredKeys }

        // Apply creates/updates in bounded concurrent chunks
        upserts.chunked(5).forEach { chunk ->
            coroutineScope {
                chunk.map { desired ->
                    async {
                        val existing = existingByKey[desired.key]
                        if (existing == null) {
                            apiJson(
                                method = "POST",
                                url = "$CALENDAR_BASE_URL/calendars/$encodedCalId/events",
                                token = token,
                                body = desired.payload
                            )
                        } else {
                            apiJson(
                                method = "PUT",
                                url = "$CALENDAR_BASE_URL/calendars/$encodedCalId/events/${encodePath(existing.eventId)}",
                                token = token,
                                body = desired.payload
                            )
                        }
                    }
                }.awaitAll()
            }
        }

        // Remove stale events previously synced by DueToday
        deletions.chunked(5).forEach { chunk ->
            coroutineScope {
                chunk.map { stale ->
                    async {
                        runCatching {
                            apiDelete(
                                url = "$CALENDAR_BASE_URL/calendars/$encodedCalId/events/${encodePath(stale.eventId)}",
                                token = token
                            )
                        }
                    }
                }.awaitAll()
            }
        }

        return desiredEvents.size
    }

    private fun ensureDueTodayCalendarId(token: String): String {
        val cachedId = credentialsStore.getWorkspaceCalendarId()
        if (!cachedId.isNullOrBlank()) {
            val check = runCatching {
                apiJson(
                    method = "GET",
                    url = "$CALENDAR_BASE_URL/users/me/calendarList/${encodePath(cachedId)}",
                    token = token
                )
            }
            val cachedEntry = check.getOrNull()
            if (cachedEntry != null && isOwnedDueTodayCalendarEntry(cachedEntry, allowAnyTitle = true)) {
                return cachedId
            }
            val err = check.exceptionOrNull()
            if (err is WorkspaceAuthExpiredException) throw err
            // Cached ID is missing, deleted, or not owned by the current student — clear and rediscover/create.
            credentialsStore.setWorkspaceCalendarId(null)
        }

        // Search existing calendars strictly for an OWNED "DueToday" secondary calendar (never a shared writer calendar)
        var pageToken: String? = null
        do {
            val pageQuery = pageToken?.let { "&pageToken=${encodeQuery(it)}" }.orEmpty()
            val listJson = apiJson(
                method = "GET",
                url = "$CALENDAR_BASE_URL/users/me/calendarList?minAccessRole=owner$pageQuery",
                token = token
            )
            val entries = listJson.optJSONArray("items") ?: JSONArray()
            for (i in 0 until entries.length()) {
                val entry = entries.optJSONObject(i) ?: continue
                if (isOwnedDueTodayCalendarEntry(entry, allowAnyTitle = false)) {
                    val foundId = entry.optString("id")
                    if (foundId.isNotBlank()) {
                        credentialsStore.setWorkspaceCalendarId(foundId)
                        return foundId
                    }
                }
            }
            pageToken = listJson.optString("nextPageToken").takeIf { it.isNotBlank() }
        } while (pageToken != null)

        // Create dedicated "DueToday" calendar
        val timeZoneId = TimeZone.getDefault().id
        val createBody = JSONObject()
            .put("summary", CALENDAR_TITLE)
            .put(
                "description",
                "Weekly classes and Canvas assignment deadlines synced from DueToday."
            )
            .put("timeZone", timeZoneId)

        val created = apiJson(
            method = "POST",
            url = "$CALENDAR_BASE_URL/calendars",
            token = token,
            body = createBody
        )
        val newId = created.optString("id")
        if (newId.isBlank()) {
            throw IOException("Google Calendar did not return a calendar ID.")
        }
        credentialsStore.setWorkspaceCalendarId(newId)
        return newId
    }

    private data class ExistingCalendarEvent(
        val eventId: String,
        val key: String,
        val hash: String
    )

    private data class DesiredCalendarEvent(
        val key: String,
        val hash: String,
        val payload: JSONObject
    )

    private fun fetchExistingCalendarEvents(
        token: String,
        encodedCalId: String
    ): Map<String, ExistingCalendarEvent> {
        val result = LinkedHashMap<String, ExistingCalendarEvent>()
        var pageToken: String? = null
        val propFilter = encodeQuery("$EXT_PROP_APP=true")

        do {
            val pageQuery = pageToken?.let { "&pageToken=${encodeQuery(it)}" }.orEmpty()
            val response = apiJson(
                method = "GET",
                url = "$CALENDAR_BASE_URL/calendars/$encodedCalId/events" +
                    "?privateExtendedProperty=$propFilter&singleEvents=false&showDeleted=false&maxResults=2500$pageQuery",
                token = token
            )
            val entries = response.optJSONArray("items") ?: JSONArray()
            for (i in 0 until entries.length()) {
                val obj = entries.optJSONObject(i) ?: continue
                val eventId = obj.optString("id").takeIf { it.isNotBlank() } ?: continue
                val privProps = obj.optJSONObject("extendedProperties")?.optJSONObject("private")
                val key = privProps?.optString(EXT_PROP_KEY)?.takeIf { it.isNotBlank() } ?: continue
                val hash = privProps.optString(EXT_PROP_HASH)
                if (!result.containsKey(key)) {
                    result[key] = ExistingCalendarEvent(eventId = eventId, key = key, hash = hash)
                }
            }
            pageToken = response.optString("nextPageToken").takeIf { it.isNotBlank() }
        } while (pageToken != null)

        return result
    }

    private fun buildDesiredCalendarEvents(
        courses: List<CourseEntity>,
        items: List<AcademicItemEntity>,
        sessions: List<ClassSessionEntity>
    ): List<DesiredCalendarEvent> {
        val now = System.currentTimeMillis()
        val windowStart = now - 7L * 24L * 60L * 60L * 1000L
        val windowEnd = now + 90L * 24L * 60L * 60L * 1000L
        val timeZone = TimeZone.getDefault()
        val timeZoneId = timeZone.id
        val courseById = courses.associateBy { it.id }

        val desired = ArrayList<DesiredCalendarEvent>()

        // 1. Recurring weekly classes (synced with RRULE:FREQ=WEEKLY)
        sessions.forEach { session ->
            val key = "class_${session.id}"
            val byDay = isoDayToRRuleByDay(session.dayOfWeek)
            val summary = buildString {
                append(session.className.trim())
                val code = session.courseCode.trim()
                if (code.isNotBlank() && !session.className.contains(code, ignoreCase = true)) {
                    append(" (").append(code).append(')')
                }
            }
            val startMillis = currentWeekClassDateTimeMillis(session.dayOfWeek, session.startMinuteOfDay, now)
            val endMillis = currentWeekClassDateTimeMillis(
                session.dayOfWeek,
                session.endMinuteOfDay.coerceAtLeast(session.startMinuteOfDay + 15),
                now
            )
            val description = buildString {
                append("Weekly class from DueToday")
                if (session.courseCode.isNotBlank()) append("\nCourse: ${session.courseCode}")
                if (session.instructor.isNotBlank()) append("\nInstructor: ${session.instructor}")
                if (session.location.isNotBlank()) append("\nRoom: ${session.location}")
                append("\nTime: ${DueDateFormatter.formatTimeRange(session.startMinuteOfDay, session.endMinuteOfDay)}")
            }

            val startIso = formatRfc3339DateTime(startMillis, timeZone)
            val endIso = formatRfc3339DateTime(endMillis, timeZone)
            val rrule = "RRULE:FREQ=WEEKLY;BYDAY=$byDay"
            val hash = sha256(
                "CLASS|$summary|${session.location}|$description|$startIso|$endIso|$timeZoneId|$rrule"
            )

            val payload = JSONObject()
                .put("summary", summary)
                .put("location", session.location.trim())
                .put("description", description)
                .put(
                    "start",
                    JSONObject()
                        .put("dateTime", startIso)
                        .put("timeZone", timeZoneId)
                )
                .put(
                    "end",
                    JSONObject()
                        .put("dateTime", endIso)
                        .put("timeZone", timeZoneId)
                )
                .put("recurrence", JSONArray().put(rrule))
                .put(
                    "extendedProperties",
                    JSONObject().put(
                        "private",
                        JSONObject()
                            .put(EXT_PROP_APP, "true")
                            .put(EXT_PROP_KEY, key)
                            .put(EXT_PROP_HASH, hash)
                    )
                )

            desired.add(DesiredCalendarEvent(key = key, hash = hash, payload = payload))
        }

        // 2. Canvas assignments, quizzes, and deadlines within [-7d, +90d]
        val datedItems = items
            .filter { item ->
                val due = item.dueAtMillis ?: return@filter false
                due in windowStart..windowEnd
            }
            .sortedBy { it.dueAtMillis }
            .take(150)

        datedItems.forEach { item ->
            val dueMillis = item.dueAtMillis ?: return@forEach
            val key = "item_${item.id}"
            val course = courseById[item.courseId]
            val grade = course?.let { GradeFormatter.formatCourseGrade(it) }

            val summary = buildString {
                if (item.isDone) append("[Done] ")
                if (item.courseName.isNotBlank()) {
                    append(item.courseName.trim()).append(": ")
                }
                append(item.title.trim())
            }

            val statusLabel = when {
                item.canvasMissing && item.canvasGraded && !item.localCompleted -> "Missing (Graded)"
                item.canvasMissing && !item.localCompleted -> "Missing"
                item.canvasSubmitted -> "Submitted"
                item.canvasGraded -> "Graded"
                item.localCompleted -> "Checked off"
                else -> "To Do"
            }

            val description = buildString {
                append("Type: ").append(item.itemType.lowercase().replaceFirstChar { it.uppercase() })
                if (course != null) {
                    append("\nCourse: ").append(course.name)
                } else if (item.courseName.isNotBlank()) {
                    append("\nCourse: ").append(item.courseName)
                }
                if (grade != null) {
                    append(" (Current grade: ").append(grade).append(")")
                }
                append("\nStatus: ").append(statusLabel)
                DueDateFormatter.formatPoints(item.pointsPossible)?.let { pts ->
                    append("\nPoints: ").append(pts)
                }
                if (!item.htmlUrl.isNullOrBlank()) {
                    append("\nCanvas link: ").append(item.htmlUrl)
                }
                if (item.descriptionPlain.isNotBlank()) {
                    append("\n\n").append(item.descriptionPlain.take(1200))
                }
            }

            val startJson = JSONObject()
            val endJson = JSONObject()
            val timeSignature: String
            if (item.isAllDay) {
                val startDate = formatLocalDate(dueMillis)
                val endDate = formatLocalDate(DueDateFormatter.addDaysMillis(dueMillis, 1))
                startJson.put("date", startDate)
                endJson.put("date", endDate)
                timeSignature = "ALLDAY|$startDate|$endDate"
            } else {
                val startIso = formatRfc3339DateTime(dueMillis, timeZone)
                val endIso = formatRfc3339DateTime(dueMillis + 30L * 60_000L, timeZone)
                startJson.put("dateTime", startIso).put("timeZone", timeZoneId)
                endJson.put("dateTime", endIso).put("timeZone", timeZoneId)
                timeSignature = "TIMED|$startIso|$endIso|$timeZoneId"
            }

            val hash = sha256("ITEM|$summary|$description|$timeSignature")
            val payload = JSONObject()
                .put("summary", summary)
                .put("description", description)
                .put("start", startJson)
                .put("end", endJson)
                .put(
                    "extendedProperties",
                    JSONObject().put(
                        "private",
                        JSONObject()
                            .put(EXT_PROP_APP, "true")
                            .put(EXT_PROP_KEY, key)
                            .put(EXT_PROP_HASH, hash)
                    )
                )

            desired.add(DesiredCalendarEvent(key = key, hash = hash, payload = payload))
        }

        return desired
    }

    // ---------------------------------------------------------------------------------------------
    // Google Tasks v1 Sync
    // ---------------------------------------------------------------------------------------------

    private suspend fun syncGoogleTasks(
        token: String,
        courses: List<CourseEntity>,
        items: List<AcademicItemEntity>
    ): Int {
        val taskListId = ensureDueTodayTaskListId(token)
        val encodedListId = encodePath(taskListId)
        val existingByKey = fetchExistingTasks(token, encodedListId)

        val desiredTasks = buildDesiredTasks(
            courses = courses,
            items = items
        )
        val desiredKeys = desiredTasks.map { it.key }.toSet()

        val upserts = desiredTasks.filter { desired ->
            val existing = existingByKey[desired.key]
            existing == null ||
                existing.title != desired.title ||
                existing.status != desired.status ||
                existing.dueDateOnly != desired.dueDateOnly ||
                existing.notes != desired.notes
        }
        val deletions = existingByKey.values.filter { it.key !in desiredKeys }

        upserts.chunked(5).forEach { chunk ->
            coroutineScope {
                chunk.map { desired ->
                    async {
                        val existing = existingByKey[desired.key]
                        if (existing == null) {
                            apiJson(
                                method = "POST",
                                url = "$TASKS_BASE_URL/lists/$encodedListId/tasks",
                                token = token,
                                body = desired.toJson(isPatch = false)
                            )
                        } else {
                            apiJson(
                                method = "PATCH",
                                url = "$TASKS_BASE_URL/lists/$encodedListId/tasks/${encodePath(existing.taskId)}",
                                token = token,
                                body = desired.toJson(isPatch = true)
                            )
                        }
                    }
                }.awaitAll()
            }
        }

        deletions.chunked(5).forEach { chunk ->
            coroutineScope {
                chunk.map { stale ->
                    async {
                        runCatching {
                            apiDelete(
                                url = "$TASKS_BASE_URL/lists/$encodedListId/tasks/${encodePath(stale.taskId)}",
                                token = token
                            )
                        }
                    }
                }.awaitAll()
            }
        }

        return desiredTasks.size
    }

    private fun ensureDueTodayTaskListId(token: String): String {
        val cachedId = credentialsStore.getWorkspaceTaskListId()
        if (!cachedId.isNullOrBlank()) {
            val check = runCatching {
                apiJson(
                    method = "GET",
                    url = "$TASKS_BASE_URL/users/@me/lists/${encodePath(cachedId)}",
                    token = token
                )
            }
            if (check.isSuccess) {
                return cachedId
            }
            val err = check.exceptionOrNull()
            if (err is WorkspaceAuthExpiredException) throw err
        }

        var pageToken: String? = null
        do {
            val pageQuery = pageToken?.let { "&pageToken=${encodeQuery(it)}" }.orEmpty()
            val listJson = apiJson(
                method = "GET",
                url = "$TASKS_BASE_URL/users/@me/lists?maxResults=100$pageQuery",
                token = token
            )
            val entries = listJson.optJSONArray("items") ?: JSONArray()
            for (i in 0 until entries.length()) {
                val entry = entries.optJSONObject(i) ?: continue
                if (entry.optString("title") == TASK_LIST_TITLE) {
                    val foundId = entry.optString("id")
                    if (foundId.isNotBlank()) {
                        credentialsStore.setWorkspaceTaskListId(foundId)
                        return foundId
                    }
                }
            }
            pageToken = listJson.optString("nextPageToken").takeIf { it.isNotBlank() }
        } while (pageToken != null)

        val created = apiJson(
            method = "POST",
            url = "$TASKS_BASE_URL/users/@me/lists",
            token = token,
            body = JSONObject().put("title", TASK_LIST_TITLE)
        )
        val newId = created.optString("id")
        if (newId.isBlank()) {
            throw IOException("Google Tasks did not return a task list ID.")
        }
        credentialsStore.setWorkspaceTaskListId(newId)
        return newId
    }

    private data class ExistingGoogleTask(
        val taskId: String,
        val key: String,
        val title: String,
        val status: String,
        val dueDateOnly: String?,
        val notes: String
    )

    private data class DesiredGoogleTask(
        val key: String,
        val title: String,
        val status: String,
        val dueDateOnly: String?,
        val notes: String
    ) {
        fun toJson(isPatch: Boolean): JSONObject {
            val obj = JSONObject()
                .put("title", title)
                .put("notes", notes)
                .put("status", status)
            if (dueDateOnly != null) {
                obj.put("due", "${dueDateOnly}T00:00:00.000Z")
            } else if (isPatch) {
                obj.put("due", JSONObject.NULL)
            }
            if (isPatch && status == "needsAction") {
                obj.put("completed", JSONObject.NULL)
            }
            return obj
        }
    }

    private fun fetchExistingTasks(
        token: String,
        encodedListId: String
    ): Map<String, ExistingGoogleTask> {
        val result = LinkedHashMap<String, ExistingGoogleTask>()
        var pageToken: String? = null

        do {
            val pageQuery = pageToken?.let { "&pageToken=${encodeQuery(it)}" }.orEmpty()
            val response = apiJson(
                method = "GET",
                url = "$TASKS_BASE_URL/lists/$encodedListId/tasks" +
                    "?showCompleted=true&showHidden=true&maxResults=100$pageQuery",
                token = token
            )
            val entries = response.optJSONArray("items") ?: JSONArray()
            for (i in 0 until entries.length()) {
                val obj = entries.optJSONObject(i) ?: continue
                if (obj.optBoolean("deleted", false)) continue
                val taskId = obj.optString("id").takeIf { it.isNotBlank() } ?: continue
                val notesText = obj.optString("notes")
                val key = extractTaskKey(notesText) ?: continue
                val dueDateOnly = obj.optString("due").takeIf { it.length >= 10 }?.substring(0, 10)
                if (!result.containsKey(key)) {
                    result[key] = ExistingGoogleTask(
                        taskId = taskId,
                        key = key,
                        title = obj.optString("title"),
                        status = obj.optString("status").ifBlank { "needsAction" },
                        dueDateOnly = dueDateOnly,
                        notes = notesText
                    )
                }
            }
            pageToken = response.optString("nextPageToken").takeIf { it.isNotBlank() }
        } while (pageToken != null)

        return result
    }

    private fun buildDesiredTasks(
        courses: List<CourseEntity>,
        items: List<AcademicItemEntity>
    ): List<DesiredGoogleTask> {
        val now = System.currentTimeMillis()
        val futureCutoff = now + 90L * 24L * 60L * 60L * 1000L
        val courseById = courses.associateBy { it.id }

        val desired = ArrayList<DesiredGoogleTask>()

        // Sync only uncompleted Canvas work that actually has a due date
        val dueItems = items
            .filter { item ->
                val due = item.dueAtMillis ?: return@filter false
                !item.isDone && due <= futureCutoff
            }
            .sortedBy { it.dueAtMillis }
            .take(100)

        dueItems.forEach { item ->
            val key = "item_${item.id}"
            val course = courseById[item.courseId]
            val grade = course?.let { GradeFormatter.formatCourseGrade(it) }
            val title = buildString {
                if (item.courseName.isNotBlank()) {
                    append(item.courseName.trim()).append(": ")
                }
                append(item.title.trim())
            }.take(950)

            val dueDateOnly = item.dueAtMillis?.let { formatLocalDate(it) }
            val statusLabel = if (item.canvasMissing) "Missing" else "To Do"

            val notesText = buildString {
                item.dueAtMillis?.let {
                    append("Due: ").append(DueDateFormatter.formatFullDueDateTime(it, item.isAllDay)).append('\n')
                }
                if (course != null) {
                    append("Course: ").append(course.name)
                } else if (item.courseName.isNotBlank()) {
                    append("Course: ").append(item.courseName)
                }
                if (grade != null) {
                    append(" (Grade: ").append(grade).append(')')
                }
                append("\nStatus: ").append(statusLabel)
                DueDateFormatter.formatPoints(item.pointsPossible)?.let { pts ->
                    append(" • ").append(pts)
                }
                if (!item.htmlUrl.isNullOrBlank()) {
                    append("\nCanvas: ").append(item.htmlUrl)
                }
                if (item.descriptionPlain.isNotBlank()) {
                    append("\n\n").append(item.descriptionPlain.take(1400))
                }
                append("\n\n").append(TASK_KEY_REGEX_PREFIX).append(key).append(']')
            }

            desired.add(
                DesiredGoogleTask(
                    key = key,
                    title = title,
                    status = "needsAction",
                    dueDateOnly = dueDateOnly,
                    notes = notesText
                )
            )
        }

        return desired
    }

    // ---------------------------------------------------------------------------------------------
    // HTTP & Formatting Helpers
    // ---------------------------------------------------------------------------------------------

    private fun apiJson(
        method: String,
        url: String,
        token: String,
        body: JSONObject? = null
    ): JSONObject {
        val builder = Request.Builder()
            .url(url)
            .header("Authorization", "Bearer $token")
            .header("Accept", "application/json")

        val requestBody = body?.toString()?.toRequestBody(jsonMediaType)
        when (method) {
            "GET" -> builder.get()
            "POST" -> builder.post(requestBody ?: "{}".toRequestBody(jsonMediaType))
            "PUT" -> builder.put(requestBody ?: "{}".toRequestBody(jsonMediaType))
            "PATCH" -> builder.patch(requestBody ?: "{}".toRequestBody(jsonMediaType))
            else -> throw IllegalArgumentException("Unsupported method $method")
        }

        httpClient.newCall(builder.build()).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            if (response.code == 401 || response.code == 403) {
                throw WorkspaceAuthExpiredException(
                    extractGoogleApiError(raw) ?: "Google Calendar & Tasks permission needs to be reconnected."
                )
            }
            if (!response.isSuccessful) {
                throw IOException(
                    extractGoogleApiError(raw) ?: "Google Workspace request failed (HTTP ${response.code})."
                )
            }
            return if (raw.isBlank()) JSONObject() else JSONObject(raw)
        }
    }

    private fun apiDelete(url: String, token: String) {
        val request = Request.Builder()
            .url(url)
            .header("Authorization", "Bearer $token")
            .delete()
            .build()

        httpClient.newCall(request).execute().use { response ->
            if (response.code == 404 || response.code == 410) return
            val raw = response.body?.string().orEmpty()
            if (response.code == 401 || response.code == 403) {
                throw WorkspaceAuthExpiredException(
                    extractGoogleApiError(raw) ?: "Google Calendar & Tasks permission needs to be reconnected."
                )
            }
            if (!response.isSuccessful) {
                throw IOException(
                    extractGoogleApiError(raw) ?: "Google Workspace delete failed (HTTP ${response.code})."
                )
            }
        }
    }

    private fun extractGoogleApiError(raw: String): String? {
        return runCatching {
            val root = JSONObject(raw)
            root.optJSONObject("error")?.optString("message")?.takeIf { it.isNotBlank() }
        }.getOrNull()
    }

    private fun extractTaskKey(notes: String): String? {
        val start = notes.lastIndexOf(TASK_KEY_REGEX_PREFIX)
        if (start == -1) return null
        val keyStart = start + TASK_KEY_REGEX_PREFIX.length
        val end = notes.indexOf(']', startIndex = keyStart)
        if (end == -1) return null
        return notes.substring(keyStart, end).takeIf { it.isNotBlank() }
    }

    private fun isoDayToRRuleByDay(isoDay: Int): String = when (isoDay) {
        1 -> "MO"
        2 -> "TU"
        3 -> "WE"
        4 -> "TH"
        5 -> "FR"
        6 -> "SA"
        7 -> "SU"
        else -> "MO"
    }

    private fun currentWeekClassDateTimeMillis(
        targetIsoDay: Int,
        minuteOfDay: Int,
        nowMillis: Long
    ): Long {
        val clampedMinute = minuteOfDay.coerceIn(0, 1439)
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMillis
            firstDayOfWeek = Calendar.MONDAY
            set(Calendar.DAY_OF_WEEK, DueDateFormatter.isoDayToCalendar(targetIsoDay))
            set(Calendar.HOUR_OF_DAY, clampedMinute / 60)
            set(Calendar.MINUTE, clampedMinute % 60)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return cal.timeInMillis
    }

    private fun formatLocalDate(epochMillis: Long): String {
        return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(epochMillis))
    }

    private fun formatRfc3339DateTime(epochMillis: Long, timeZone: TimeZone): String {
        val dateTimeStr = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply {
            this.timeZone = timeZone
        }.format(Date(epochMillis))
        val offsetMillis = timeZone.getOffset(epochMillis)
        if (offsetMillis == 0) return "${dateTimeStr}Z"
        val sign = if (offsetMillis >= 0) '+' else '-'
        val absMinutes = kotlin.math.abs(offsetMillis) / 60_000
        val hours = absMinutes / 60
        val minutes = absMinutes % 60
        return String.format(Locale.US, "%s%c%02d:%02d", dateTimeStr, sign, hours, minutes)
    }

    private fun encodePath(segment: String): String {
        return URLEncoder.encode(segment, "UTF-8").replace("+", "%20")
    }

    private fun encodeQuery(value: String): String {
        return URLEncoder.encode(value, "UTF-8")
    }

    private fun sha256(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }.take(24)
    }

    companion object {
        internal fun isOwnedDueTodayCalendarEntry(
            entry: JSONObject,
            allowAnyTitle: Boolean = false
        ): Boolean {
            if (entry.optBoolean("primary", false)) return false
            if (!entry.optString("accessRole").equals("owner", ignoreCase = true)) return false
            if (!allowAnyTitle && entry.optString("summary") != CALENDAR_TITLE) return false
            return true
        }
    }
}
