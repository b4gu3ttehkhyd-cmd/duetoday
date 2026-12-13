package com.example.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.HelpOutline
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.security.UrlSecurityValidator
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassBackdrop
import com.example.ui.theme.directionalSlideTransition
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.theme.staggeredEntrance

private const val DEFAULT_CANVAS_HOST = "hkaa.instructure.com"

private fun buildCanvasSettingsUrl(rawDomain: String): String {
    val candidate = rawDomain.trim().ifBlank { DEFAULT_CANVAS_HOST }
    val baseUrl = UrlSecurityValidator.normalizeAndValidateCanvasBaseUrl(candidate)
        .getOrNull()
        ?: "https://$DEFAULT_CANVAS_HOST/"
    return "${baseUrl}profile/settings"
}

@Composable
fun ConnectScreen(
    initialSchoolHost: String,
    isSyncing: Boolean,
    errorMessage: String?,
    canDismiss: Boolean,
    onConnectToken: (domain: String, token: String) -> Unit,
    onConnectIcs: (icsUrl: String) -> Unit,
    onSkipToClasses: () -> Unit,
    onDismiss: () -> Unit
) {
    if (canDismiss) {
        BackHandler(onBack = onDismiss)
    }

    val context = LocalContext.current
    var selectedMethod by remember { mutableIntStateOf(0) } // 0 = Access Token, 1 = ICS Feed
    var schoolDomain by remember(initialSchoolHost) {
        mutableStateOf(initialSchoolHost.trim().ifBlank { DEFAULT_CANVAS_HOST })
    }
    var accessToken by remember { mutableStateOf("") }
    var showToken by remember { mutableStateOf(false) }
    var icsUrl by remember { mutableStateOf("") }
    var showHelpSteps by remember { mutableStateOf(true) }

    LiquidGlassBackdrop {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(
                    WindowInsets.statusBars
                        .union(WindowInsets.displayCutout)
                        .only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal)
                )
                .windowInsetsPadding(
                    WindowInsets.navigationBars
                        .union(WindowInsets.ime)
                        .only(WindowInsetsSides.Bottom)
                ),
            contentAlignment = Alignment.TopCenter
        ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = 580.dp)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp)
        ) {
            if (canDismiss) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier.testTag("connect_back_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                            contentDescription = stringResource(R.string.connect_cancel)
                        )
                    }
                    Text(
                        text = stringResource(R.string.connect_cancel),
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                }
            }

            // Editorial Hero Banner
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(176.dp)
                    .staggeredEntrance(index = 0)
                    .clip(MaterialTheme.shapes.large)
            ) {
                Image(
                    painter = painterResource(id = R.drawable.img_canvas_connect_hero_1795966533252),
                    contentDescription = stringResource(R.string.connect_hero_cd),
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(
                                    MaterialTheme.colorScheme.primary.copy(alpha = 0.08f),
                                    MaterialTheme.colorScheme.primary.copy(alpha = 0.55f)
                                )
                            )
                        )
                )
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(14.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.School,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = stringResource(R.string.connect_eyebrow),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }

            // Headline & Subtitle
            Column(
                verticalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.staggeredEntrance(index = 1)
            ) {
                Text(
                    text = stringResource(R.string.connect_title),
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground
                )
                Text(
                    text = stringResource(R.string.connect_subtitle),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            // Connection Mode Picker
            SingleChoiceSegmentedButtonRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .staggeredEntrance(index = 2)
            ) {
                SegmentedButton(
                    selected = selectedMethod == 0,
                    onClick = { selectedMethod = 0 },
                    shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
                    icon = {
                        Icon(
                            imageVector = Icons.Outlined.Key,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                    },
                    modifier = Modifier.testTag("connect_mode_token")
                ) {
                    Text(stringResource(R.string.connect_mode_token))
                }
                SegmentedButton(
                    selected = selectedMethod == 1,
                    onClick = { selectedMethod = 1 },
                    shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
                    icon = {
                        Icon(
                            imageVector = Icons.Outlined.CalendarMonth,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                    },
                    modifier = Modifier.testTag("connect_mode_ics")
                ) {
                    Text(stringResource(R.string.connect_mode_ics))
                }
            }

            // Form Surface
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .staggeredEntrance(index = 3)
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(26.dp),
                        style = GlassSurfaceStyle.CARD,
                        cornerRadiusDp = 26.dp,
                        elevation = 8.dp
                    )
            ) {
                Column(
                    modifier = Modifier
                        .padding(18.dp)
                        .animateContentSize(animationSpec = DueTodayMotion.spatialSpring()),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    AnimatedContent(
                        targetState = selectedMethod,
                        transitionSpec = directionalSlideTransition { oldMethod, newMethod ->
                            newMethod > oldMethod
                        },
                        label = "connect_method_fields"
                    ) { method ->
                        if (method == 0) {
                            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                                OutlinedTextField(
                                    value = schoolDomain,
                                    onValueChange = { schoolDomain = it },
                                    label = { Text(stringResource(R.string.connect_domain_label)) },
                                    placeholder = { Text(stringResource(R.string.connect_domain_placeholder)) },
                                    leadingIcon = {
                                        Icon(imageVector = Icons.Outlined.Link, contentDescription = null)
                                    },
                                    singleLine = true,
                                    enabled = !isSyncing,
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = KeyboardType.Uri,
                                        imeAction = ImeAction.Next
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("canvas_domain_input")
                                )

                                OutlinedTextField(
                                    value = accessToken,
                                    onValueChange = { accessToken = it },
                                    label = { Text(stringResource(R.string.connect_token_label)) },
                                    placeholder = { Text(stringResource(R.string.connect_token_placeholder)) },
                                    leadingIcon = {
                                        Icon(imageVector = Icons.Outlined.Key, contentDescription = null)
                                    },
                                    trailingIcon = {
                                        IconButton(onClick = { showToken = !showToken }) {
                                            Icon(
                                                imageVector = if (showToken) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                                contentDescription = stringResource(R.string.connect_toggle_token_visibility)
                                            )
                                        }
                                    },
                                    visualTransformation = if (showToken) {
                                        VisualTransformation.None
                                    } else {
                                        PasswordVisualTransformation()
                                    },
                                    singleLine = true,
                                    enabled = !isSyncing,
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = KeyboardType.Password,
                                        imeAction = ImeAction.Done
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("canvas_token_input")
                                )

                                FilledTonalButton(
                                    onClick = {
                                        val settingsUrl = buildCanvasSettingsUrl(schoolDomain)
                                        if (UrlSecurityValidator.isSafeExternalWebUrl(settingsUrl)) {
                                            runCatching {
                                                val intent = Intent(
                                                    Intent.ACTION_VIEW,
                                                    Uri.parse(settingsUrl)
                                                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                                context.startActivity(intent)
                                            }
                                        }
                                    },
                                    enabled = !isSyncing,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("open_canvas_settings_button")
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(stringResource(R.string.connect_open_canvas_settings))
                                }
                            }
                        } else {
                            OutlinedTextField(
                                value = icsUrl,
                                onValueChange = { icsUrl = it },
                                label = { Text(stringResource(R.string.connect_ics_label)) },
                                placeholder = { Text(stringResource(R.string.connect_ics_placeholder)) },
                                leadingIcon = {
                                    Icon(imageVector = Icons.Outlined.CalendarMonth, contentDescription = null)
                                },
                                minLines = 2,
                                maxLines = 4,
                                enabled = !isSyncing,
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Uri,
                                    imeAction = ImeAction.Done
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("canvas_ics_input")
                            )
                        }
                    }

                    AnimatedVisibility(
                        visible = !errorMessage.isNullOrBlank(),
                        enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                        exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                    ) {
                        Surface(
                            shape = MaterialTheme.shapes.small,
                            color = MaterialTheme.colorScheme.errorContainer,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = errorMessage.orEmpty(),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    }

                    val connectCtaInteraction = remember { MutableInteractionSource() }
                    Button(
                        onClick = {
                            if (selectedMethod == 0) {
                                onConnectToken(
                                    schoolDomain.trim().ifBlank { DEFAULT_CANVAS_HOST },
                                    accessToken
                                )
                            } else {
                                onConnectIcs(icsUrl)
                            }
                        },
                        enabled = !isSyncing,
                        interactionSource = connectCtaInteraction,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                            .pressScale(connectCtaInteraction)
                            .testTag("connect_submit_button")
                    ) {
                        if (isSyncing) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                strokeWidth = 2.5.dp,
                                color = MaterialTheme.colorScheme.onPrimary
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Text(stringResource(R.string.connect_syncing))
                        } else {
                            Text(stringResource(R.string.connect_button))
                        }
                    }

                    if (!canDismiss) {
                        TextButton(
                            onClick = onSkipToClasses,
                            enabled = !isSyncing,
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("connect_skip_to_classes_button")
                        ) {
                            Text(stringResource(R.string.connect_skip))
                        }
                    }
                }
            }

            // Expandable Step-by-Step Canvas Guide
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f),
                modifier = Modifier
                    .fillMaxWidth()
                    .staggeredEntrance(index = 4)
                    .clip(MaterialTheme.shapes.medium)
                    .clickable { showHelpSteps = !showHelpSteps }
                    .testTag("connect_help_toggle")
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.HelpOutline,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(20.dp)
                            )
                            Text(
                                text = stringResource(R.string.connect_help_title),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                        Icon(
                            imageVector = if (showHelpSteps) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    AnimatedVisibility(visible = showHelpSteps) {
                        Text(
                            text = if (selectedMethod == 0) {
                                stringResource(R.string.connect_help_token_steps)
                            } else {
                                stringResource(R.string.connect_help_ics_steps)
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 10.dp)
                        )
                    }
                }
            }

            // Privacy Note
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(horizontal = 4.dp, vertical = 4.dp)
            ) {
                Icon(
                    imageVector = Icons.Outlined.Lock,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.tertiary,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = stringResource(R.string.connect_privacy_note),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Spacer(modifier = Modifier.height(12.dp))
        }
    }
    }
}
