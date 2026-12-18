package com.example.ui.util

import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import java.util.Locale
import kotlin.math.abs

enum class GradeTier {
    HIGH,      // >= 90% or A
    GOOD,      // 80-89% or B
    MODERATE,  // 70-79% or C
    NEEDS_WORK // < 70% or D/F
}

data class CourseGradeDisplay(
    val label: String,
    val letterGrade: String?,
    val percentageScore: Double?,
    val tier: GradeTier
)

object GradeFormatter {

    fun formatCourseGrade(course: CourseEntity): CourseGradeDisplay? {
        val score = course.currentScore?.takeIf { !it.isNaN() && !it.isInfinite() && it >= 0.0 }
        val letter = course.currentGrade?.trim()?.takeIf { it.isNotEmpty() }
        if (score == null && letter == null) return null

        val scoreText = score?.let { value ->
            val rounded = kotlin.math.round(value * 10.0) / 10.0
            if (abs(rounded - rounded.toInt()) < 0.05) {
                "${rounded.toInt()}%"
            } else {
                String.format(Locale.US, "%.1f%%", rounded)
            }
        }

        val label = when {
            letter != null && scoreText != null -> "$letter ($scoreText)"
            letter != null -> letter
            scoreText != null -> scoreText
            else -> return null
        }

        val tier = when {
            score != null -> when {
                score >= 90.0 -> GradeTier.HIGH
                score >= 80.0 -> GradeTier.GOOD
                score >= 70.0 -> GradeTier.MODERATE
                else -> GradeTier.NEEDS_WORK
            }
            letter != null -> when (letter.uppercase(Locale.US).firstOrNull()) {
                'A' -> GradeTier.HIGH
                'B' -> GradeTier.GOOD
                'C' -> GradeTier.MODERATE
                else -> GradeTier.NEEDS_WORK
            }
            else -> GradeTier.GOOD
        }

        return CourseGradeDisplay(
            label = label,
            letterGrade = letter,
            percentageScore = score,
            tier = tier
        )
    }

    /**
     * Matches a weekly scheduled class session (from Alma/manual entry) to its corresponding
     * graded Canvas course so its live grade can be surfaced on Today's Classes and Class Schedule.
     */
    fun findMatchingCourseForSession(
        session: ClassSessionEntity,
        courses: List<CourseEntity>
    ): CourseEntity? {
        val gradedCourses = courses.filter { it.currentScore != null || !it.currentGrade.isNullOrBlank() }
        return findMatchingCourseForSessionAny(session, gradedCourses)
    }

    /**
     * Matches a weekly scheduled class session against ALL synced Canvas courses (including
     * courses without a posted grade yet) so tapping a class jumps directly to its assignments.
     */
    fun findMatchingCourseForSessionAny(
        session: ClassSessionEntity,
        courses: List<CourseEntity>
    ): CourseEntity? {
        if (courses.isEmpty()) return null

        val sessionNameNorm = normalize(session.className)
        val sessionCodeNorm = normalize(session.courseCode)
        if (sessionNameNorm.isEmpty() && sessionCodeNorm.isEmpty()) return null

        // 1. Exact normalized match on name or course code
        courses.firstOrNull { c ->
            val cn = normalize(c.name)
            val cc = normalize(c.courseCode)
            (sessionNameNorm.isNotEmpty() && (cn == sessionNameNorm || cc == sessionNameNorm)) ||
                (sessionCodeNorm.length >= 3 && (cn == sessionCodeNorm || cc == sessionCodeNorm))
        }?.let { return it }

        // 2. Substring match (e.g., "Biology B" <-> "Biology B (S1/S2)" or "AP Chinese I" <-> "AP Chinese")
        courses.firstOrNull { c ->
            val cn = normalize(c.name)
            val cc = normalize(c.courseCode)
            (sessionNameNorm.length >= 4 && (cn.contains(sessionNameNorm) || sessionNameNorm.contains(cn))) ||
                (sessionCodeNorm.length >= 3 && (cc.contains(sessionCodeNorm) || sessionCodeNorm.contains(cc) || cn.contains(sessionCodeNorm))) ||
                (cc.length >= 4 && sessionNameNorm.length >= 4 && (cc.contains(sessionNameNorm) || sessionNameNorm.contains(cc)))
        }?.let { return it }

        // 3. Token overlap (at least 2 meaningful tokens or 1 distinctive subject token >= 5 chars)
        val sessionTokens = tokenize(session.className) + tokenize(session.courseCode)
        if (sessionTokens.isEmpty()) return null

        return courses
            .map { c ->
                val courseTokens = tokenize(c.name) + tokenize(c.courseCode)
                val overlap = sessionTokens.intersect(courseTokens)
                val score = overlap.sumOf { tok -> if (tok.length >= 5) 2 else 1 }
                c to score
            }
            .filter { (_, score) -> score >= 2 }
            .maxByOrNull { (_, score) -> score }
            ?.first
    }

    private fun normalize(raw: String): String {
        return raw.lowercase(Locale.US)
            .replace(Regex("[^a-z0-9 ]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
    }

    private val stopWords = setOf(
        "class", "course", "period", "section", "grade", "hs", "ms", "s1", "s2",
        "g9", "g10", "g11", "g12", "honors", "the", "and", "for", "of"
    )

    private fun tokenize(raw: String): Set<String> {
        return normalize(raw)
            .split(" ")
            .filter { it.length >= 3 && it !in stopWords }
            .toSet()
    }
}
