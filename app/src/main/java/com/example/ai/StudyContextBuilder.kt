package com.example.ai

import com.example.data.local.AcademicItemEntity
import com.example.data.local.AnnouncementEntity
import com.example.data.local.CourseEntity
import com.example.data.local.PersonalNoteEntity
import com.example.ui.MainUiState
import com.example.ui.util.DisplayNameParser
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeFormatter
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

data class StudySyncDigest(
    val courseCount: Int,
    val dueTodayCount: Int,
    val overdueCount: Int,
    val upcomingCount: Int,
    val classesTodayCount: Int,
    val activeNotesCount: Int,
    val hasAnyWork: Boolean
)

object StudyContextBuilder {

    fun buildDigest(uiState: MainUiState): StudySyncDigest {
        val upcomingPending = uiState.allItems.count { !it.isDone }
        val hasWork = uiState.courses.isNotEmpty() ||
            uiState.allItems.isNotEmpty() ||
            uiState.allClassSessions.isNotEmpty() ||
            uiState.activeNotesCount > 0
        return StudySyncDigest(
            courseCount = uiState.courses.size,
            dueTodayCount = uiState.dueTodayPendingItems.size,
            overdueCount = uiState.overdueItems.size,
            upcomingCount = upcomingPending,
            classesTodayCount = uiState.todayClasses.size,
            activeNotesCount = uiState.activeNotesCount,
            hasAnyWork = hasWork
        )
    }

    fun buildSuggestedPrompts(uiState: MainUiState): List<String> {
        val prompts = mutableListOf<String>()
        val topUrgent = uiState.overdueItems.firstOrNull() ?: uiState.dueTodayPendingItems.firstOrNull()
        if (topUrgent != null) {
            prompts.add("Help me finish \"${topUrgent.title.take(36)}\"")
        }
        if (uiState.overdueItems.isNotEmpty() || uiState.dueTodayPendingItems.isNotEmpty()) {
            prompts.add("Build my study plan for today")
            prompts.add("What should I prioritize first?")
        } else if (uiState.allItems.any { !it.isDone }) {
            prompts.add("What's coming up this week?")
            prompts.add("Help me get ahead on assignments")
        } else {
            prompts.add("Plan my study routine for today")
        }
        val lowestCourse = uiState.courses
            .filter { !uiState.excludedGradeCourseIds.contains(it.id) && it.currentScore != null }
            .minByOrNull { it.currentScore ?: Double.MAX_VALUE }
        if (lowestCourse != null) {
            prompts.add("How can I raise my grade in ${lowestCourse.courseCode.ifBlank { lowestCourse.name }.take(24)}?")
        } else if (uiState.todayClasses.isNotEmpty()) {
            prompts.add("Prep me for today's classes")
        }
        if (uiState.activeNotesCount > 0) {
            prompts.add("Turn my notes & tasks into an action list")
        }
        return prompts.distinct().take(4)
    }

    fun buildAssignmentHelpPrompt(
        item: AcademicItemEntity,
        course: CourseEntity?,
        nowMillis: Long = System.currentTimeMillis(),
        isGradeExcluded: Boolean = false
    ): String {
        val dueText = item.dueAtMillis?.let {
            DueDateFormatter.formatFullDueDateTime(it, item.isAllDay)
        } ?: "No due date listed"
        val status = when {
            item.canvasGraded -> "Graded"
            item.canvasSubmitted -> "Submitted"
            item.localCompleted -> "Checked off"
            item.canvasMissing -> "Missing / Overdue"
            item.dueAtMillis != null && item.dueAtMillis < nowMillis -> "Past due"
            else -> "To Do"
        }
        val pointsText = DueDateFormatter.formatPoints(item.pointsPossible) ?: "Not specified"
        val gradeText = if (isGradeExcluded) null else course?.let { GradeFormatter.formatCourseGrade(it)?.label }
        val descSnippet = item.descriptionPlain.trim().take(1800)

        return buildString {
            appendLine("Help me with this specific assignment:")
            appendLine("- Title: ${item.title}")
            appendLine("- Course: ${item.courseName}" + (gradeText?.let { " (Current grade: $it)" } ?: ""))
            appendLine("- Type: ${item.itemType}")
            appendLine("- Due: $dueText ($status)")
            appendLine("- Points: $pointsText")
            if (descSnippet.isNotBlank()) {
                appendLine("- Instructions/Details:")
                appendLine(descSnippet)
            }
            appendLine()
            append("Break down what I need to do, give me a step-by-step plan or outline to get started, and ask if I want you to explain any concept or check my draft.")
        }
    }

    fun buildAnnouncementHelpPrompt(announcement: AnnouncementEntity): String {
        val postedLabel = SimpleDateFormat("EEE, MMM d 'at' h:mm a", Locale.US)
            .format(Date(announcement.postedAtMillis))
        val bodySnippet = announcement.messagePlain.trim().take(2400)
        return buildString {
            appendLine("Summarize this Canvas announcement and tell me what I actually need to do or remember:")
            appendLine("- Course: ${announcement.courseName}")
            appendLine("- Title: ${announcement.title}")
            if (announcement.authorName.isNotBlank()) {
                appendLine("- Posted by: ${announcement.authorName}")
            }
            appendLine("- Posted: $postedLabel")
            if (bodySnippet.isNotBlank()) {
                appendLine("- Message:")
                appendLine(bodySnippet)
            }
        }
    }

    fun buildNoteHelpPrompt(note: PersonalNoteEntity): String {
        val reminderText = com.example.reminders.NoteReminderSchedule.formatNoteScheduleSummary(note)
            ?: "No reminder set"
        val status = if (note.isCompleted) "Done" else "To Do"
        val bodySnippet = note.body.trim().take(2400)
        return buildString {
            appendLine("Help me with this personal note / task:")
            appendLine("- Title: ${note.title}")
            appendLine("- Status: $status" + if (note.isPinned) " (Pinned)" else "")
            appendLine("- Reminder: $reminderText")
            if (bodySnippet.isNotBlank()) {
                appendLine("- Details:")
                appendLine(bodySnippet)
            }
            appendLine()
            append("Help me organize this into clear next steps, answer any questions in it, or suggest how to tackle it efficiently.")
        }
    }

    fun buildWorkspaceSnapshot(
        uiState: MainUiState,
        nowMillis: Long = System.currentTimeMillis()
    ): String {
        val nowFormat = SimpleDateFormat("EEEE, MMM d, yyyy 'at' h:mm a", Locale.US)
        val dateFormat = SimpleDateFormat("EEE, MMM d h:mm a", Locale.US)
        val tzName = TimeZone.getDefault().id
        val studentName = DisplayNameParser.resolveGreetingName(
            displayName = uiState.signedInDisplayName,
            studentName = uiState.account.studentName
        ).ifBlank { "Student" }
        val nowMinute = DueDateFormatter.currentMinuteOfDay(nowMillis)
        val todayIso = DueDateFormatter.currentIsoDayOfWeek(nowMillis)

        return buildString {
            appendLine("CURRENT TIME: ${nowFormat.format(Date(nowMillis))} ($tzName)")
            appendLine("STUDENT: $studentName")
            appendLine(
                "CANVAS SYNC STATUS: " + if (uiState.account.isConnected) {
                    "Connected (${uiState.account.schoolHost.ifBlank { "Canvas" }}, last synced ${DueDateFormatter.formatRelativeSyncTime(uiState.account.lastSyncEpochMillis, nowMillis)})"
                } else {
                    "Canvas not linked yet"
                }
            )
            appendLine()

            // 1. Courses & Live Grades
            appendLine("=== COURSES & LIVE GRADES (${uiState.courses.size}) ===")
            if (uiState.courses.isEmpty()) {
                appendLine("No Canvas courses synced yet.")
            } else {
                val pendingCountByCourse = uiState.allItems
                    .filter { !it.isDone }
                    .groupingBy { it.courseId }
                    .eachCount()
                uiState.courses.forEach { course ->
                    val grade = if (uiState.excludedGradeCourseIds.contains(course.id)) {
                        "Grades turned off (non-graded class)"
                    } else {
                        GradeFormatter.formatCourseGrade(course)?.label ?: "No grade posted"
                    }
                    val pendingCount = pendingCountByCourse[course.id] ?: 0
                    val code = course.courseCode.takeIf { it.isNotBlank() && it != course.name }
                        ?.let { " [$it]" }.orEmpty()
                    appendLine("- ${course.name}$code | Grade: $grade | Pending items: $pendingCount")
                }
            }
            appendLine()

            // 2. Overdue / Missing Assignments
            appendLine("=== OVERDUE / MISSING WORK (${uiState.overdueItems.size}) ===")
            if (uiState.overdueItems.isEmpty()) {
                appendLine("None.")
            } else {
                uiState.overdueItems.take(15).forEach { item ->
                    appendItemLine(this, item, dateFormat, includeDescription = true)
                }
            }
            appendLine()

            // 3. Due Today
            appendLine("=== DUE TODAY PENDING (${uiState.dueTodayPendingItems.size}) ===")
            if (uiState.dueTodayPendingItems.isEmpty()) {
                appendLine("None pending for today.")
            } else {
                uiState.dueTodayPendingItems.forEach { item ->
                    appendItemLine(this, item, dateFormat, includeDescription = true)
                }
            }
            if (uiState.dueTodayCompletedItems.isNotEmpty()) {
                appendLine("Completed today (${uiState.dueTodayCompletedItems.size}): " +
                    uiState.dueTodayCompletedItems.joinToString("; ") { "${it.title} (${it.courseName})" })
            }
            appendLine()

            // 4. Upcoming & Undated Pending Work
            val urgentIds = (uiState.overdueItems + uiState.dueTodayPendingItems).map { it.id }.toSet()
            val upcomingPending = uiState.allItems
                .filter { !it.isDone && it.id !in urgentIds }
                .sortedWith(compareBy<AcademicItemEntity>({ it.dueAtMillis ?: Long.MAX_VALUE }, { it.courseName }))
            appendLine("=== UPCOMING & OTHER PENDING WORK (${upcomingPending.size}) ===")
            if (upcomingPending.isEmpty()) {
                appendLine("No other pending Canvas assignments.")
            } else {
                upcomingPending.take(25).forEach { item ->
                    appendItemLine(this, item, dateFormat, includeDescription = true)
                }
                if (upcomingPending.size > 25) {
                    appendLine("...plus ${upcomingPending.size - 25} more later/undated items.")
                }
            }
            appendLine()

            // 5. Today's Classes & Weekly Timetable
            appendLine("=== TODAY'S CLASSES (${DueDateFormatter.fullDayLabel(todayIso)}, ${uiState.todayClasses.size}) ===")
            if (uiState.todayClasses.isEmpty()) {
                appendLine("No classes scheduled for today.")
            } else {
                uiState.todayClasses.forEach { session ->
                    val (_, statusLabel) = DueDateFormatter.evaluateClassStatusToday(
                        session.startMinuteOfDay,
                        session.endMinuteOfDay,
                        nowMinute
                    )
                    val timeRange = DueDateFormatter.formatTimeRange(session.startMinuteOfDay, session.endMinuteOfDay)
                    val room = session.location.takeIf { it.isNotBlank() }?.let { " | Room: $it" }.orEmpty()
                    val teacher = session.instructor.takeIf { it.isNotBlank() }?.let { " | Teacher: $it" }.orEmpty()
                    appendLine("- $timeRange: ${session.className} [$statusLabel]$room$teacher")
                }
            }
            if (uiState.allClassSessions.isNotEmpty()) {
                appendLine("Weekly Schedule Summary:")
                (1..7).forEach { day ->
                    val daySessions = uiState.allClassSessions
                        .filter { it.dayOfWeek == day }
                        .sortedBy { it.startMinuteOfDay }
                    if (daySessions.isNotEmpty()) {
                        val line = daySessions.joinToString(", ") { s ->
                            "${s.className} (${DueDateFormatter.formatTimeRange(s.startMinuteOfDay, s.endMinuteOfDay)})"
                        }
                        appendLine("  ${DueDateFormatter.shortDayLabel(day)}: $line")
                    }
                }
            }
            appendLine()

            // 6. Personal Notes & Reminders
            val activeNotes = uiState.personalNotes.filter { !it.isCompleted }
            appendLine("=== PERSONAL NOTES & TO-DOS (${activeNotes.size} active) ===")
            if (activeNotes.isEmpty()) {
                appendLine("No active personal notes.")
            } else {
                activeNotes.take(15).forEach { note ->
                    val pinTag = if (note.isPinned) "[PINNED] " else ""
                    val remSummary = com.example.reminders.NoteReminderSchedule.formatNoteScheduleSummary(note, nowMillis)
                    val remTag = remSummary?.let { " | Reminder: $it" }.orEmpty()
                    val bodySnippet = note.body.trim().replace(Regex("\\s+"), " ").take(180)
                        .takeIf { it.isNotBlank() }?.let { " — $it" }.orEmpty()
                    appendLine("- $pinTag${note.title}$remTag$bodySnippet")
                }
            }

            // 7. Recent Canvas Course Announcements
            if (uiState.announcements.isNotEmpty()) {
                appendLine()
                appendLine("=== RECENT CANVAS ANNOUNCEMENTS (${uiState.announcements.size}, ${uiState.unreadAnnouncementsCount} unread) ===")
                uiState.announcements.take(8).forEach { ann ->
                    val readTag = if (!ann.isRead) "[UNREAD] " else ""
                    val authorTag = ann.authorName.takeIf { it.isNotBlank() }?.let { " by $it" }.orEmpty()
                    val postedStr = dateFormat.format(Date(ann.postedAtMillis))
                    val snippet = ann.messagePlain.trim().replace(Regex("\\s+"), " ").take(260)
                    appendLine("- $readTag[${ann.courseName}] ${ann.title}$authorTag ($postedStr)")
                    if (snippet.isNotBlank()) {
                        appendLine("  Message: $snippet")
                    }
                }
            }
        }.trim()
    }

    private fun appendItemLine(
        sb: StringBuilder,
        item: AcademicItemEntity,
        dateFormat: SimpleDateFormat,
        includeDescription: Boolean
    ) {
        val dueLabel = when {
            item.dueAtMillis == null -> "No due date"
            item.isAllDay -> "${SimpleDateFormat("EEE, MMM d", Locale.US).format(Date(item.dueAtMillis))} (All day)"
            else -> dateFormat.format(Date(item.dueAtMillis))
        }
        val pts = DueDateFormatter.formatPoints(item.pointsPossible)?.let { " | $it" }.orEmpty()
        val missingTag = if (item.canvasMissing) " [MISSING]" else ""
        sb.appendLine("- [${item.courseName}] ${item.title} (${item.itemType})$missingTag | Due: $dueLabel$pts")
        if (includeDescription && item.descriptionPlain.isNotBlank()) {
            val cleanDesc = item.descriptionPlain
                .replace(Regex("\\s+"), " ")
                .trim()
                .take(280)
            sb.appendLine("  Details: $cleanDesc")
        }
    }
}
