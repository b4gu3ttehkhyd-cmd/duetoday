package com.example.ui.util

/**
 * Consistent display-name parser shared across DueToday Android screens.
 * Mirrors Web's `extractGreetingName` / `resolveGreetingName` in `web/js/formatters.js`.
 *
 * Examples:
 * - "Ho, Yue Dung (Jeffrey)"  -> "Jeffrey" (parenthesized preferred name wins)
 * - "Ho, Yue Dung (Jeffrey) (HKAA)" -> "Jeffrey" (ignores non-name labels)
 * - "Jeffrey Ho"              -> "Jeffrey"
 * - "Ho, Yue Dung"            -> "Yue" (first given name after surname comma, never surname)
 * - User-set preferred/display name always takes priority over raw Canvas roster formatting.
 */
object DisplayNameParser {
    private val PAREN_REGEX = Regex("""[（(]([^()（）]+)[)）]""")
    private val NON_NAME_LABEL_REGEX = Regex(
        """^(student|hkaa|grade\s*\d+|g\d+|year\s*\d+|y\d+|class\s+of\s+\d+|teacher|staff|admin|faculty|canvas|guest|\d+)$""",
        RegexOption.IGNORE_CASE
    )
    private val PLACEHOLDER_NAMES = setOf("student", "duetoday student")
    private val LETTER_OR_CJK_REGEX = Regex("""[A-Za-z\u4e00-\u9fff]""")
    private val EDGE_PUNCT_REGEX = Regex("""^[,.;:\-'"\s]+|[,.;:\-'"\s]+$""")
    private val WHITESPACE_REGEX = Regex("""\s+""")

    fun extractParenthesizedPreferredName(rawDisplayName: String?): String? {
        val cleaned = rawDisplayName?.trim().orEmpty()
        if (cleaned.isEmpty()) return null
        for (match in PAREN_REGEX.findAll(cleaned)) {
            val candidate = match.groupValues.getOrNull(1)
                ?.trim()
                ?.replace(EDGE_PUNCT_REGEX, "")
                .orEmpty()
            if (
                candidate.isNotEmpty() &&
                LETTER_OR_CJK_REGEX.containsMatchIn(candidate) &&
                !NON_NAME_LABEL_REGEX.matches(candidate)
            ) {
                val firstToken = candidate.split(WHITESPACE_REGEX).firstOrNull { it.isNotBlank() }
                    ?.replace(EDGE_PUNCT_REGEX, "")
                    .orEmpty()
                if (firstToken.isNotEmpty()) {
                    return firstToken
                }
            }
        }
        return null
    }

    /**
     * Extracts a friendly greeting first name from a single raw display name string.
     * Returns empty string when blank so callers can choose a localized default greeting.
     */
    fun extractGreetingName(rawDisplayName: String?): String {
        val cleaned = rawDisplayName?.trim().orEmpty()
        if (cleaned.isEmpty()) return ""

        // 1. Always prefer a valid parenthesized preferred name (e.g. "Ho, Yue Dung (Jeffrey)" -> "Jeffrey").
        extractParenthesizedPreferredName(cleaned)?.let { return it }

        // Strip any remaining parenthetical tags (e.g. "(HKAA)", "(Grade 10)") before parsing.
        val withoutParens = cleaned
            .replace(PAREN_REGEX, " ")
            .replace(WHITESPACE_REGEX, " ")
            .trim()
        if (withoutParens.isEmpty()) return ""

        // 2. If formatted as "Surname, Given Name(s)", pick the first given name after the comma.
        if (withoutParens.contains(",")) {
            val afterComma = withoutParens.substringAfter(",").trim()
            val givenToken = afterComma.split(WHITESPACE_REGEX)
                .firstOrNull { it.isNotBlank() }
                ?.replace(EDGE_PUNCT_REGEX, "")
                .orEmpty()
            if (givenToken.isNotEmpty()) return givenToken
        }

        // 3. Standard "First Last" format.
        return withoutParens.split(WHITESPACE_REGEX)
            .firstOrNull { it.isNotBlank() }
            ?.replace(EDGE_PUNCT_REGEX, "")
            .orEmpty()
    }

    private fun isMeaningfulName(raw: String?): Boolean {
        val trimmed = raw?.trim().orEmpty()
        return trimmed.isNotEmpty() && trimmed.lowercase() !in PLACEHOLDER_NAMES
    }

    /**
     * Resolves the best greeting first name across:
     * 1. Explicit user-set preferred name in DueToday settings (if present)
     * 2. User-set DueToday / Firebase displayName vs Canvas studentName:
     *    - Prefers any parenthesized preferred name when one source only has "Surname, Given"
     *    - Otherwise respects the user's DueToday / Firebase displayName before Canvas roster name
     */
    fun resolveGreetingName(
        preferredName: String? = null,
        displayName: String? = null,
        studentName: String? = null
    ): String {
        if (isMeaningfulName(preferredName)) {
            val parsed = extractGreetingName(preferredName)
            if (parsed.isNotEmpty()) return parsed
        }

        val cleanDisplay = displayName?.trim().orEmpty().takeIf { isMeaningfulName(it) }.orEmpty()
        val cleanStudent = studentName?.trim().orEmpty().takeIf { isMeaningfulName(it) }.orEmpty()

        val displayParen = extractParenthesizedPreferredName(cleanDisplay)
        if (!displayParen.isNullOrEmpty()) return displayParen

        val studentParen = extractParenthesizedPreferredName(cleanStudent)
        if (cleanDisplay.isNotEmpty()) {
            // If displayName is raw roster "Surname, Given" without a preferred name,
            // but Canvas has a parenthesized preferred name (e.g. "Ho, Yue Dung (Jeffrey)"), use it.
            if (cleanDisplay.contains(",") && !studentParen.isNullOrEmpty()) {
                return studentParen
            }
            val parsed = extractGreetingName(cleanDisplay)
            if (parsed.isNotEmpty()) return parsed
        }

        if (!studentParen.isNullOrEmpty()) return studentParen
        if (cleanStudent.isNotEmpty()) {
            val parsed = extractGreetingName(cleanStudent)
            if (parsed.isNotEmpty()) return parsed
        }

        return ""
    }

    /**
     * Computes a consistent single-character avatar initial using the resolved preferred first name.
     */
    fun extractDisplayInitial(
        preferredName: String? = null,
        displayName: String? = null,
        studentName: String? = null,
        email: String? = null,
        fallback: Char = 'G'
    ): String {
        val greeting = resolveGreetingName(
            preferredName = preferredName,
            displayName = displayName,
            studentName = studentName
        )
        val ch = greeting.firstOrNull()
            ?: displayName?.trim()?.firstOrNull()
            ?: studentName?.trim()?.firstOrNull()
            ?: email?.trim()?.firstOrNull()
            ?: fallback
        return ch.uppercaseChar().toString()
    }
}
