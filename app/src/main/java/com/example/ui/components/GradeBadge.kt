package com.example.ui.components

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.util.CourseGradeDisplay
import com.example.ui.util.GradeTier

@Composable
fun GradeBadge(
    grade: CourseGradeDisplay,
    modifier: Modifier = Modifier,
    compact: Boolean = false
) {
    val containerColor = when (grade.tier) {
        GradeTier.HIGH -> MaterialTheme.colorScheme.tertiaryContainer
        GradeTier.GOOD -> MaterialTheme.colorScheme.primaryContainer
        GradeTier.MODERATE -> MaterialTheme.colorScheme.secondaryContainer
        GradeTier.NEEDS_WORK -> MaterialTheme.colorScheme.errorContainer
    }
    val contentColor = when (grade.tier) {
        GradeTier.HIGH -> MaterialTheme.colorScheme.onTertiaryContainer
        GradeTier.GOOD -> MaterialTheme.colorScheme.onPrimaryContainer
        GradeTier.MODERATE -> MaterialTheme.colorScheme.onSecondaryContainer
        GradeTier.NEEDS_WORK -> MaterialTheme.colorScheme.onErrorContainer
    }

    Surface(
        shape = androidx.compose.foundation.shape.CircleShape,
        color = containerColor.copy(alpha = 0.88f),
        border = androidx.compose.foundation.BorderStroke(
            width = 0.8.dp,
            color = contentColor.copy(alpha = 0.18f)
        ),
        modifier = modifier
    ) {
        Text(
            text = grade.label,
            style = MonoBadgeStyle,
            color = contentColor,
            modifier = Modifier.padding(
                horizontal = if (compact) 8.dp else 10.dp,
                vertical = if (compact) 2.5.dp else 4.dp
            )
        )
    }
}
