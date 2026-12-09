package com.example.ai

/**
 * Converts any accidental LaTeX / TeX math syntax (e.g. `$$x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$$`)
 * into clean, human-readable plain math notation (`x = (-b ± √(b² - 4ac)) / (2a)`).
 * Preserves real currency values like `$5` or `$12.50`.
 */
object MathTextFormatter {

    private val SUPERSCRIPT_MAP = mapOf(
        '0' to '⁰',
        '1' to '¹',
        '2' to '²',
        '3' to '³',
        '4' to '⁴',
        '5' to '⁵',
        '6' to '⁶',
        '7' to '⁷',
        '8' to '⁸',
        '9' to '⁹',
        '+' to '⁺',
        '-' to '⁻',
        'n' to 'ⁿ',
        'i' to 'ⁱ'
    )

    private val INLINE_DOLLAR_REGEX = Regex("""(?<!\\)\$([^$\n]+?)(?<!\\)\$""")
    private val DISPLAY_DOLLAR_REGEX = Regex("""\$\$([\s\S]*?)\$\$""")
    private val BRACKET_MATH_REGEX = Regex("""\\\[([\s\S]*?)\\\]""")
    private val PAREN_MATH_REGEX = Regex("""\\\(([\s\S]*?)\\\)""")
    private val MATH_SIGNAL_REGEX = Regex("""[\\=^_+*/<>±×÷√∑∫]|^[a-zA-Z]$""")

    private val SYMBOL_REPLACEMENTS: List<Pair<Regex, String>> = listOf(
        Regex("""\\left\s*""") to "",
        Regex("""\\right\s*""") to "",
        Regex("""\\(?:quad|qquad)\b""") to " ",
        Regex("""\\[,;:!]""") to " ",
        Regex("""\\pm\b""") to "±",
        Regex("""\\mp\b""") to "∓",
        Regex("""\\times\b""") to "×",
        Regex("""\\cdot\b""") to "·",
        Regex("""\\div\b""") to "÷",
        Regex("""\\leq\b|\\le\b""") to "≤",
        Regex("""\\geq\b|\\ge\b""") to "≥",
        Regex("""\\neq\b|\\ne\b""") to "≠",
        Regex("""\\approx\b""") to "≈",
        Regex("""\\equiv\b""") to "≡",
        Regex("""\\sim\b""") to "~",
        Regex("""\\infty\b""") to "∞",
        Regex("""\\pi\b""") to "π",
        Regex("""\\theta\b""") to "θ",
        Regex("""\\alpha\b""") to "α",
        Regex("""\\beta\b""") to "β",
        Regex("""\\gamma\b""") to "γ",
        Regex("""\\delta\b""") to "δ",
        Regex("""\\Delta\b""") to "Δ",
        Regex("""\\sigma\b""") to "σ",
        Regex("""\\Sigma\b""") to "Σ",
        Regex("""\\mu\b""") to "μ",
        Regex("""\\lambda\b""") to "λ",
        Regex("""\\omega\b""") to "ω",
        Regex("""\\Rightarrow\b""") to "⇒",
        Regex("""\\Leftrightarrow\b""") to "⇔",
        Regex("""\\rightarrow\b|\\to\b""") to "→",
        Regex("""\\leftarrow\b""") to "←",
        Regex("""\^\s*\\circ\b|\\circ\b|\\degree\b""") to "°",
        Regex("""\\%""") to "%"
    )

    private val DIGIT_DASH_RANGE_REGEX = Regex("""(\d)\s*[—–]\s*(\d)""")
    private val PROSE_EM_DASH_LOWER_REGEX = Regex("""([A-Za-z0-9)])\s*—\s*([a-z])""")
    private val REMAINING_EM_EN_DASH_REGEX = Regex("""\s*[—–]\s*""")

    fun cleanReadableMath(raw: String): String {
        if (raw.isEmpty()) return raw

        var out = raw

        if ('$' in out || '\\' in out || '^' in out) {
            // 1. Unwrap explicit display/inline LaTeX delimiters
            out = DISPLAY_DOLLAR_REGEX.replace(out) { m -> convertLatexFragment(m.groupValues[1].trim()) }
            out = BRACKET_MATH_REGEX.replace(out) { m -> convertLatexFragment(m.groupValues[1].trim()) }
            out = PAREN_MATH_REGEX.replace(out) { m -> convertLatexFragment(m.groupValues[1].trim()) }

            // 2. Unwrap $...$ only when the contents look like math (never currency like "$5 to $10")
            out = INLINE_DOLLAR_REGEX.replace(out) { m ->
                val inner = m.groupValues[1]
                val trimmed = inner.trim()
                val startsWithDigitCurrency = trimmed.isNotEmpty() &&
                    trimmed[0].isDigit() &&
                    !MATH_SIGNAL_REGEX.containsMatchIn(trimmed)
                if (trimmed.isEmpty() || startsWithDigitCurrency) {
                    m.value
                } else if (MATH_SIGNAL_REGEX.containsMatchIn(trimmed)) {
                    convertLatexFragment(trimmed)
                } else {
                    m.value
                }
            }

            // 3. Also clean any bare LaTeX commands left outside delimiters (e.g. \frac, \sqrt, \pm)
            if ('\\' in out) {
                out = convertLatexFragment(out)
            }
        }

        // 4. Normalize mechanical AI typography tells (curly quotes and em/en dashes)
        if ('\u201C' in out || '\u201D' in out || '\u2018' in out || '\u2019' in out) {
            out = out
                .replace('\u201C', '"')
                .replace('\u201D', '"')
                .replace('\u2018', '\'')
                .replace('\u2019', '\'')
        }
        if ('—' in out || '–' in out) {
            out = DIGIT_DASH_RANGE_REGEX.replace(out, "$1-$2")
            out = PROSE_EM_DASH_LOWER_REGEX.replace(out, "$1, $2")
            out = REMAINING_EM_EN_DASH_REGEX.replace(out, " - ")
        }

        return out
    }

    private val LEADING_HASH_HEADER_REGEX = Regex("""(?m)^[ \t]*#{1,6}[ \t]*""")

    fun cleanPlainCopy(raw: String): String {
        val readable = cleanReadableMath(raw)
        if (readable.isEmpty()) return readable
        return LEADING_HASH_HEADER_REGEX.replace(readable, "")
            .replace(Regex("""(?m)^[ \t]*```[a-zA-Z0-9_-]*[ \t]*$"""), "")
            .replace(Regex("""\n{3,}"""), "\n\n")
            .trim()
    }

    private fun convertLatexFragment(input: String): String {
        var s = input

        // Unwrap formatting wrappers like \text{...}, \mathrm{...}, \mathbf{...}, \boxed{...}
        s = unwrapCommand(s, listOf("\\text", "\\mathrm", "\\mathbf", "\\mathit", "\\mathsf", "\\boxed"))

        // Iteratively expand nested \sqrt and \frac from innermost outward
        var guard = 0
        while (guard < 12) {
            val before = s
            s = replaceSqrt(s)
            s = replaceFrac(s)
            if (s == before) break
            guard++
        }

        // Replace symbol commands
        for ((regex, replacement) in SYMBOL_REPLACEMENTS) {
            s = regex.replace(s, replacement)
        }

        // Convert simple exponents like ^{2}, ^{-1}, ^2, ^3 into Unicode superscripts
        s = Regex("""\^\{([0-9+\-ni]+)\}""").replace(s) { m ->
            m.groupValues[1].map { SUPERSCRIPT_MAP[it] ?: it }.joinToString("")
        }
        s = Regex("""\^([0-9n])(?![0-9])""").replace(s) { m ->
            val ch = m.groupValues[1][0]
            (SUPERSCRIPT_MAP[ch] ?: ch).toString()
        }

        // Clean leftover simple braced groups after symbol replacement (e.g. x_{1} -> x_1)
        s = Regex("""_\{([^{}]+)\}""").replace(s) { m -> "_${m.groupValues[1]}" }
        s = Regex("""[ \t]{2,}""").replace(s, " ")
        return s.trim()
    }

    private fun unwrapCommand(input: String, commands: List<String>): String {
        var s = input
        for (cmd in commands) {
            var idx = s.indexOf(cmd)
            var guard = 0
            while (idx >= 0 && guard < 20) {
                val afterCmd = idx + cmd.length
                val braceStart = skipSpaces(s, afterCmd)
                if (braceStart < s.length && s[braceStart] == '{') {
                    val braceEnd = findMatchingBrace(s, braceStart)
                    if (braceEnd > braceStart) {
                        val inner = s.substring(braceStart + 1, braceEnd)
                        s = s.substring(0, idx) + inner + s.substring(braceEnd + 1)
                        idx = s.indexOf(cmd, idx + inner.length)
                        guard++
                        continue
                    }
                }
                idx = s.indexOf(cmd, afterCmd)
                guard++
            }
        }
        return s
    }

    private fun replaceSqrt(input: String): String {
        var s = input
        val token = "\\sqrt"
        var idx = s.indexOf(token)
        var guard = 0
        while (idx >= 0 && guard < 20) {
            var pos = skipSpaces(s, idx + token.length)
            var rootPrefix = "√"
            if (pos < s.length && s[pos] == '[') {
                val closeBracket = s.indexOf(']', pos + 1)
                if (closeBracket > pos) {
                    val degree = s.substring(pos + 1, closeBracket).trim()
                    rootPrefix = when (degree) {
                        "3" -> "∛"
                        "4" -> "∜"
                        else -> "${degree}√"
                    }
                    pos = skipSpaces(s, closeBracket + 1)
                }
            }
            if (pos < s.length && s[pos] == '{') {
                val end = findMatchingBrace(s, pos)
                if (end > pos) {
                    val inner = s.substring(pos + 1, end).trim()
                    val formatted = if (isSimpleAtom(inner)) "$rootPrefix$inner" else "$rootPrefix($inner)"
                    s = s.substring(0, idx) + formatted + s.substring(end + 1)
                    idx = s.indexOf(token, idx + formatted.length)
                    guard++
                    continue
                }
            }
            idx = s.indexOf(token, idx + token.length)
            guard++
        }
        return s
    }

    private fun replaceFrac(input: String): String {
        var s = input
        val commands = listOf("\\dfrac", "\\tfrac", "\\frac")
        for (cmd in commands) {
            var idx = s.indexOf(cmd)
            var guard = 0
            while (idx >= 0 && guard < 20) {
                val numStart = skipSpaces(s, idx + cmd.length)
                if (numStart < s.length && s[numStart] == '{') {
                    val numEnd = findMatchingBrace(s, numStart)
                    if (numEnd > numStart) {
                        val denStart = skipSpaces(s, numEnd + 1)
                        if (denStart < s.length && s[denStart] == '{') {
                            val denEnd = findMatchingBrace(s, denStart)
                            if (denEnd > denStart) {
                                val num = s.substring(numStart + 1, numEnd).trim()
                                val den = s.substring(denStart + 1, denEnd).trim()
                                val numOut = if (isSimpleAtom(num)) num else "($num)"
                                val denOut = if (isSimpleAtom(den)) den else "($den)"
                                val formatted = if (isSimpleAtom(num) && isSimpleAtom(den)) {
                                    "$numOut/$denOut"
                                } else {
                                    "$numOut / $denOut"
                                }
                                s = s.substring(0, idx) + formatted + s.substring(denEnd + 1)
                                idx = s.indexOf(cmd, idx + formatted.length)
                                guard++
                                continue
                            }
                        }
                    }
                }
                idx = s.indexOf(cmd, idx + cmd.length)
                guard++
            }
        }
        return s
    }

    private fun isSimpleAtom(expr: String): Boolean {
        if (expr.isEmpty() || expr.length > 6) return false
        return expr.all { it.isLetterOrDigit() || it == '.' }
    }

    private fun skipSpaces(s: String, start: Int): Int {
        var i = start
        while (i < s.length && s[i].isWhitespace()) i++
        return i
    }

    private fun findMatchingBrace(s: String, openIndex: Int): Int {
        var depth = 0
        for (i in openIndex until s.length) {
            when (s[i]) {
                '{' -> depth++
                '}' -> {
                    depth--
                    if (depth == 0) return i
                }
            }
        }
        return -1
    }
}
