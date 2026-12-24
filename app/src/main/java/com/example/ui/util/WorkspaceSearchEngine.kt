package com.example.ui.util

import androidx.compose.runtime.Immutable
import com.example.data.local.AcademicItemEntity
import com.example.data.local.AnnouncementEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.PersonalNoteEntity

enum class WorkspaceSearchCategory {
    ASSIGNMENTS,
    CLASSES,
    ANNOUNCEMENTS,
    NOTES
}

@Immutable
sealed interface WorkspaceSearchEntry {
    data class Assignment(
        val item: AcademicItemEntity,
        val course: CourseEntity?
    ) : WorkspaceSearchEntry

    data class ClassSession(
        val session: ClassSessionEntity
    ) : WorkspaceSearchEntry

    data class Announcement(
        val announcement: AnnouncementEntity
    ) : WorkspaceSearchEntry

    data class Note(
        val note: PersonalNoteEntity
    ) : WorkspaceSearchEntry
}

@Immutable
data class WorkspaceSearchGroup(
    val category: WorkspaceSearchCategory,
    val label: String,
    val entries: List<WorkspaceSearchEntry>
)

@Immutable
data class WorkspaceSearchResult(
    val query: String,
    val groups: List<WorkspaceSearchGroup>,
    val totalCount: Int
)

/**
 * Unified Search Everything engine matching web/js/workspace-search.js:
 * searches tasks/assignments, classes, announcements, and notes together, grouped by type.
 */
object WorkspaceSearchEngine {

    fun search(
        query: String,
        items: List<AcademicItemEntity>,
        courses: List<CourseEntity>,
        classes: List<ClassSessionEntity>,
        announcements: List<AnnouncementEntity>,
        notes: List<PersonalNoteEntity>
    ): WorkspaceSearchResult {
        val trimmed = query.trim().lowercase()
        val terms = if (trimmed.isEmpty()) emptyList() else trimmed.split(Regex("\\s+")).filter { it.isNotEmpty() }
        val courseById = courses.associateBy { it.id }

        fun matchesAll(haystack: String): Boolean {
            if (terms.isEmpty()) return true
            val lower = haystack.lowercase()
            return terms.all { lower.contains(it) }
        }

        val assignmentLimit = if (terms.isNotEmpty()) 12 else 4
        val otherLimit = if (terms.isNotEmpty()) 10 else 3

        val assignmentHits = ArrayList<WorkspaceSearchEntry.Assignment>()
        for (it in items) {
            val course = courseById[it.courseId]
            val courseName = course?.name ?: it.courseName
            val courseCode = course?.courseCode.orEmpty()
            val hay = "${it.title} $courseName $courseCode ${it.descriptionPlain}"
            if (matchesAll(hay)) {
                assignmentHits.add(WorkspaceSearchEntry.Assignment(it, course))
                if (assignmentHits.size >= assignmentLimit) break
            }
        }

        val classHits = ArrayList<WorkspaceSearchEntry.ClassSession>()
        for (cls in classes) {
            val dayName = DueDateFormatter.fullDayLabel(cls.dayOfWeek)
            val hay = "${cls.className} ${cls.courseCode} ${cls.location} ${cls.instructor} $dayName"
            if (matchesAll(hay)) {
                classHits.add(WorkspaceSearchEntry.ClassSession(cls))
                if (classHits.size >= otherLimit) break
            }
        }

        val announcementHits = ArrayList<WorkspaceSearchEntry.Announcement>()
        for (ann in announcements) {
            val hay = "${ann.title} ${ann.courseName} ${ann.messagePlain} ${ann.authorName}"
            if (matchesAll(hay)) {
                announcementHits.add(WorkspaceSearchEntry.Announcement(ann))
                if (announcementHits.size >= otherLimit) break
            }
        }

        val noteHits = ArrayList<WorkspaceSearchEntry.Note>()
        for (note in notes) {
            val hay = "${note.title} ${note.body}"
            if (matchesAll(hay)) {
                noteHits.add(WorkspaceSearchEntry.Note(note))
                if (noteHits.size >= otherLimit) break
            }
        }

        val groups = buildList {
            if (assignmentHits.isNotEmpty()) {
                add(WorkspaceSearchGroup(WorkspaceSearchCategory.ASSIGNMENTS, "Assignments", assignmentHits))
            }
            if (classHits.isNotEmpty()) {
                add(WorkspaceSearchGroup(WorkspaceSearchCategory.CLASSES, "Classes", classHits))
            }
            if (announcementHits.isNotEmpty()) {
                add(WorkspaceSearchGroup(WorkspaceSearchCategory.ANNOUNCEMENTS, "Announcements", announcementHits))
            }
            if (noteHits.isNotEmpty()) {
                add(WorkspaceSearchGroup(WorkspaceSearchCategory.NOTES, "Notes", noteHits))
            }
        }

        val total = assignmentHits.size + classHits.size + announcementHits.size + noteHits.size
        return WorkspaceSearchResult(query = trimmed, groups = groups, totalCount = total)
    }
}
