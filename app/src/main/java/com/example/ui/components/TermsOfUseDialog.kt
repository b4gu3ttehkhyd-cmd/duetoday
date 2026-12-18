package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.OpenInBrowser
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.Box
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.dueTodayRubberBandOverscroll
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.originAwareDialogEntrance

private data class TermsSection(
    val heading: String,
    val body: String
)

private val DUE_TODAY_TERMS_SECTIONS = listOf(
    TermsSection(
        heading = "1. Independent Student Project & Completely Free Planner",
        body = "DueToday (duetodays.com) is a completely free, independent academic planner built by Jeffrey, a Grade 10 student at Hong Kong Adventist Academy. DueToday is not affiliated with, endorsed by, or officially operated by Hong Kong Adventist Academy or Instructure Canvas. All web and Android planner features (Canvas deadline/grade sync, timetables, local screenshot scanner, focus timer, study notes, and the free Gemini prompt handoff) are provided free with zero ads, no paid AI packs, and no paid subscriptions."
    ),
    TermsSection(
        heading = "2. Acceptable Student Use",
        body = "You may use DueToday to organize your own classes, Canvas deadlines, grades, focus sessions, and personal study notes. You agree to connect only your own Canvas account and access token, and not to attempt to access another student’s data, abuse the sync proxy, or disrupt service for others."
    ),
    TermsSection(
        heading = "3. Official Deadlines & Academic Responsibility",
        body = "DueToday is a convenience planner provided “as is” without warranties of uninterrupted availability. Always double-check critical exam times, assignment instructions, and official grades directly in Canvas LMS or with your teachers. DueToday only reads Canvas data and never submits coursework on your behalf."
    ),
    TermsSection(
        heading = "4. Your Canvas Token & Shared Devices",
        body = "You are responsible for safeguarding your own Canvas Access Token. On shared or school computers, use Session-Only Mode and sign out when finished. You may revoke your token anytime in Canvas under Profile → Settings → Approved Integrations."
    ),
    TermsSection(
        heading = "5. Privacy, Browser Storage, Accessibility & Changes",
        body = "You own the notes, schedule entries, and planner content you store in DueToday. See our Privacy & Security Policy for details on data storage, essential browser storage/service worker caching (with zero advertising or tracking cookies), and how to export or permanently delete your account anytime inside Account settings. You can also review our Accessibility Statement. We may update these terms as the app evolves; continued use of DueToday after updates means you accept the revised terms."
    )
)

/**
 * In-app themed Terms of Use dialog matching web/js/terms-content.js so tapping
 * Terms of Use on Android opens instantly in-place without leaving the app or losing scroll state.
 */
@Composable
fun TermsOfUseDialog(
    onDismiss: () -> Unit,
    onOpenInBrowser: () -> Unit
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            dismissOnBackPress = true,
            dismissOnClickOutside = true
        )
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 20.dp)
                .widthIn(max = 640.dp)
                .heightIn(max = 720.dp)
                .originAwareDialogEntrance("terms_of_use_trigger")
                .liquidGlassSurface(
                    shape = RoundedCornerShape(26.dp),
                    style = GlassSurfaceStyle.SHEET,
                    cornerRadiusDp = 26.dp,
                    elevation = 12.dp
                )
                .testTag("terms_of_use_dialog")
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 20.dp, end = 12.dp, top = 16.dp, bottom = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Top
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Description,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(15.dp)
                            )
                            Text(
                                text = "LEGAL & TERMS",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                        Text(
                            text = "Terms of Use",
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.semantics { heading() }
                        )
                        Text(
                            text = "Plain-language Terms of Use for DueToday (duetodays.com), a free independent HKAA student planner.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier.testTag("terms_of_use_close_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Close,
                            contentDescription = "Close Terms of Use"
                        )
                    }
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

                val scrollState = rememberScrollState()
                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .fillMaxWidth()
                        .dueTodayRubberBandOverscroll(orientation = Orientation.Vertical)
                        .verticalScroll(scrollState)
                        .padding(horizontal = 20.dp, vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant
                        ) {
                            Text(
                                text = "Updated December 18, 2026",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.tertiaryContainer
                        ) {
                            Text(
                                text = "Independent Student Project",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onTertiaryContainer,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }

                    DUE_TODAY_TERMS_SECTIONS.forEach { section ->
                        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Text(
                                text = section.heading,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = section.body,
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    Text(
                        text = "Support: duetodaysupport@gmail.com",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary
                    )
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedButton(onClick = onOpenInBrowser) {
                        Icon(
                            imageVector = Icons.Outlined.OpenInBrowser,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Open Page")
                    }
                    Button(onClick = onDismiss) {
                        Text("Done")
                    }
                }
            }
        }
    }
}
