package com.example.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.security.UrlSecurityValidator
import com.example.ui.components.swarmTarget
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassBackdrop
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.theme.rememberReducedMotionEnabled
import com.example.ui.theme.staggeredEntrance

private const val DEFAULT_CANVAS_HOST = "hkaa.instructure.com"
private const val TOTAL_GUIDE_STEPS = 4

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
    initialSessionOnly: Boolean = false,
    onConnectToken: (domain: String, token: String, sessionOnly: Boolean) -> Unit,
    onSkipToClasses: () -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val reducedMotion = rememberReducedMotionEnabled()

    var schoolDomain by remember(initialSchoolHost) {
        mutableStateOf(initialSchoolHost.trim().ifBlank { DEFAULT_CANVAS_HOST })
    }
    var accessToken by remember { mutableStateOf("") }
    var showToken by remember { mutableStateOf(false) }
    var sessionOnly by remember(initialSessionOnly) { mutableStateOf(initialSessionOnly) }
    var guidedMode by rememberSaveable(canDismiss) { mutableStateOf(!canDismiss) }
    var stepIndex by rememberSaveable { mutableIntStateOf(0) }
    var showHostEditor by rememberSaveable { mutableStateOf(false) }

    if (guidedMode && stepIndex > 0) {
        BackHandler { stepIndex = (stepIndex - 1).coerceAtLeast(0) }
    } else if (canDismiss) {
        BackHandler(onBack = onDismiss)
    }

    val openCanvasSettings: () -> Unit = {
        val settingsUrl = buildCanvasSettingsUrl(schoolDomain)
        if (UrlSecurityValidator.isSafeExternalWebUrl(settingsUrl)) {
            runCatching {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(settingsUrl))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
            }
        }
    }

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
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                // Top Bar with Back (when dismissible) & Quick/Guided switcher
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (canDismiss) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(
                                onClick = onDismiss,
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("connect_back_button")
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
                    } else {
                        Spacer(modifier = Modifier.width(4.dp))
                    }

                    TextButton(
                        onClick = { guidedMode = !guidedMode },
                        enabled = !isSyncing,
                        modifier = Modifier.testTag("connect_toggle_mode_button")
                    ) {
                        Text(
                            text = if (guidedMode) {
                                stringResource(R.string.connect_switch_quick_form)
                            } else {
                                stringResource(R.string.connect_switch_guided_setup)
                            }
                        )
                    }
                }

                // Editorial Hero Banner
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(148.dp)
                        .swarmTarget(id = "connect_hero_banner", cornerDp = 24f)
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
                                        MaterialTheme.colorScheme.primary.copy(alpha = 0.5f)
                                    )
                                )
                            )
                    )
                }

                // Headline & Subtitle
                Column(
                    verticalArrangement = Arrangement.spacedBy(4.dp),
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

                // Main Liquid Glass Card: Guided 4-step wizard OR quick form
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .swarmTarget(id = "connect_form_card", cornerDp = 26f)
                        .staggeredEntrance(index = 2)
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(26.dp),
                            style = GlassSurfaceStyle.CARD,
                            cornerRadiusDp = 26.dp,
                            elevation = 2.dp
                        )
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(18.dp)
                            .animateContentSize(animationSpec = DueTodayMotion.spatialSpring()),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        if (guidedMode) {
                            // Step progress indicators
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                repeat(TOTAL_GUIDE_STEPS) { idx ->
                                    val isCurrent = idx == stepIndex
                                    val isDone = idx < stepIndex
                                    Surface(
                                        onClick = { if (!isSyncing) stepIndex = idx },
                                        shape = CircleShape,
                                        color = when {
                                            isCurrent -> MaterialTheme.colorScheme.primary
                                            isDone -> MaterialTheme.colorScheme.tertiaryContainer
                                            else -> MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f)
                                        },
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(32.dp)
                                            .testTag("connect_guide_step_pill_$idx")
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxSize(),
                                            horizontalArrangement = Arrangement.Center,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            if (isDone) {
                                                Icon(
                                                    imageVector = Icons.Outlined.Check,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.onTertiaryContainer,
                                                    modifier = Modifier.size(14.dp)
                                                )
                                            } else {
                                                Text(
                                                    text = "${idx + 1}",
                                                    style = MonoBadgeStyle.copy(fontWeight = FontWeight.Bold),
                                                    color = if (isCurrent) {
                                                        MaterialTheme.colorScheme.onPrimary
                                                    } else {
                                                        MaterialTheme.colorScheme.onSurfaceVariant
                                                    }
                                                )
                                            }
                                        }
                                    }
                                }
                            }

                            AnimatedContent(
                                targetState = stepIndex,
                                transitionSpec = {
                                    if (reducedMotion) {
                                        fadeIn(tween(120)).togetherWith(fadeOut(tween(100)))
                                    } else {
                                        val forward = targetState >= initialState
                                        val enter = slideInHorizontally(
                                            tween(260, easing = DueTodayMotion.EaseOutExpo)
                                        ) { w -> if (forward) w / 6 else -w / 6 } +
                                            fadeIn(tween(240, easing = DueTodayMotion.EaseOutExpo))
                                        val exit = slideOutHorizontally(
                                            tween(160, easing = DueTodayMotion.EaseInOutStandard)
                                        ) { w -> if (forward) -w / 8 else w / 8 } +
                                            fadeOut(tween(140, easing = DueTodayMotion.EaseInOutStandard))
                                        enter.togetherWith(exit).using(SizeTransform(clip = false))
                                    }
                                },
                                label = "canvas_guided_step"
                            ) { step ->
                                val hostDisplay = schoolDomain.trim().ifBlank { DEFAULT_CANVAS_HOST }
                                when (step) {
                                    0 -> Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                        Text(
                                            text = stringResource(R.string.connect_guide_step_eyebrow, 1, TOTAL_GUIDE_STEPS),
                                            style = MonoBadgeStyle,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                        Text(
                                            text = stringResource(R.string.connect_guide_step1_title),
                                            style = MaterialTheme.typography.titleLarge,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = stringResource(R.string.connect_guide_step1_body),
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Surface(
                                            shape = RoundedCornerShape(14.dp),
                                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Text(
                                                text = "$hostDisplay → Account → Settings",
                                                style = MonoBadgeStyle,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
                                            )
                                        }
                                        FilledTonalButton(
                                            onClick = openCanvasSettings,
                                            enabled = !isSyncing,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(48.dp)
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
                                        TextButton(
                                            onClick = { showHostEditor = !showHostEditor },
                                            modifier = Modifier.testTag("connect_toggle_host_editor")
                                        ) {
                                            Text(
                                                text = if (showHostEditor) {
                                                    stringResource(R.string.connect_hide_school_url)
                                                } else {
                                                    stringResource(R.string.connect_use_different_url)
                                                }
                                            )
                                        }
                                        AnimatedVisibility(visible = showHostEditor) {
                                            OutlinedTextField(
                                                value = schoolDomain,
                                                onValueChange = { schoolDomain = it },
                                                label = { Text(stringResource(R.string.connect_domain_label)) },
                                                placeholder = { Text(stringResource(R.string.connect_domain_placeholder)) },
                                                leadingIcon = { Icon(Icons.Outlined.Link, contentDescription = null) },
                                                singleLine = true,
                                                enabled = !isSyncing,
                                                keyboardOptions = KeyboardOptions(
                                                    keyboardType = KeyboardType.Uri,
                                                    imeAction = ImeAction.Done
                                                ),
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .testTag("canvas_domain_input")
                                            )
                                        }
                                    }

                                    1 -> Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                        Text(
                                            text = stringResource(R.string.connect_guide_step_eyebrow, 2, TOTAL_GUIDE_STEPS),
                                            style = MonoBadgeStyle,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                        Text(
                                            text = stringResource(R.string.connect_guide_step2_title),
                                            style = MaterialTheme.typography.titleLarge,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = stringResource(R.string.connect_guide_step2_body),
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Surface(
                                            shape = RoundedCornerShape(14.dp),
                                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Text(
                                                text = "Settings → Scroll down → Approved Integrations",
                                                style = MonoBadgeStyle,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
                                            )
                                        }
                                    }

                                    2 -> Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                        Text(
                                            text = stringResource(R.string.connect_guide_step_eyebrow, 3, TOTAL_GUIDE_STEPS),
                                            style = MonoBadgeStyle,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                        Text(
                                            text = stringResource(R.string.connect_guide_step3_title),
                                            style = MaterialTheme.typography.titleLarge,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = stringResource(R.string.connect_guide_step3_body),
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Surface(
                                            shape = RoundedCornerShape(14.dp),
                                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Text(
                                                text = "+ New Access Token → Purpose: DueToday → Generate Token → Copy",
                                                style = MonoBadgeStyle,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
                                            )
                                        }
                                    }

                                    else -> Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                        Text(
                                            text = stringResource(R.string.connect_guide_step_eyebrow, 4, TOTAL_GUIDE_STEPS),
                                            style = MonoBadgeStyle,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                        Text(
                                            text = stringResource(R.string.connect_guide_step4_title),
                                            style = MaterialTheme.typography.titleLarge,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        OutlinedTextField(
                                            value = accessToken,
                                            onValueChange = { accessToken = it },
                                            label = { Text(stringResource(R.string.connect_token_label)) },
                                            placeholder = { Text(stringResource(R.string.connect_token_placeholder)) },
                                            leadingIcon = { Icon(Icons.Outlined.Key, contentDescription = null) },
                                            trailingIcon = {
                                                IconButton(
                                                    onClick = { showToken = !showToken },
                                                    modifier = Modifier.minimumInteractiveComponentSize()
                                                ) {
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
                                        SessionOnlyToggleRow(
                                            checked = sessionOnly,
                                            enabled = !isSyncing,
                                            onCheckedChange = { sessionOnly = it }
                                        )
                                    }
                                }
                            }

                            // Error Banner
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

                            // Step Footer Navigation (Back / Next or Connect)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                if (stepIndex > 0) {
                                    OutlinedButton(
                                        onClick = { stepIndex = (stepIndex - 1).coerceAtLeast(0) },
                                        enabled = !isSyncing,
                                        modifier = Modifier
                                            .height(48.dp)
                                            .testTag("connect_guide_back_button")
                                    ) {
                                        Icon(
                                            imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                                            contentDescription = null,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(stringResource(R.string.connect_guide_back))
                                    }
                                }

                                if (stepIndex < TOTAL_GUIDE_STEPS - 1) {
                                    val nextInteraction = remember { MutableInteractionSource() }
                                    Button(
                                        onClick = { stepIndex = (stepIndex + 1).coerceAtMost(TOTAL_GUIDE_STEPS - 1) },
                                        enabled = !isSyncing,
                                        interactionSource = nextInteraction,
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(48.dp)
                                            .pressScale(nextInteraction)
                                            .testTag("connect_guide_next_button")
                                    ) {
                                        Text(stringResource(R.string.connect_guide_next))
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Icon(
                                            imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                                            contentDescription = null,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                } else {
                                    val connectCtaInteraction = remember { MutableInteractionSource() }
                                    Button(
                                        onClick = {
                                            onConnectToken(
                                                schoolDomain.trim().ifBlank { DEFAULT_CANVAS_HOST },
                                                accessToken,
                                                sessionOnly
                                            )
                                        },
                                        enabled = !isSyncing,
                                        interactionSource = connectCtaInteraction,
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(50.dp)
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
                        } else {
                            // Quick Form Mode (for returning / power users)
                            OutlinedTextField(
                                value = schoolDomain,
                                onValueChange = { schoolDomain = it },
                                label = { Text(stringResource(R.string.connect_domain_label)) },
                                placeholder = { Text(stringResource(R.string.connect_domain_placeholder)) },
                                leadingIcon = { Icon(Icons.Outlined.Link, contentDescription = null) },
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
                                leadingIcon = { Icon(Icons.Outlined.Key, contentDescription = null) },
                                trailingIcon = {
                                    IconButton(
                                        onClick = { showToken = !showToken },
                                        modifier = Modifier.minimumInteractiveComponentSize()
                                    ) {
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

                            SessionOnlyToggleRow(
                                checked = sessionOnly,
                                enabled = !isSyncing,
                                onCheckedChange = { sessionOnly = it }
                            )

                            FilledTonalButton(
                                onClick = openCanvasSettings,
                                enabled = !isSyncing,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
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
                                    onConnectToken(
                                        schoolDomain.trim().ifBlank { DEFAULT_CANVAS_HOST },
                                        accessToken,
                                        sessionOnly
                                    )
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
                }

                // Plain On-Device Privacy Callout (always visible)
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.58f),
                    modifier = Modifier
                        .fillMaxWidth()
                        .staggeredEntrance(index = 3)
                ) {
                    Row(
                        verticalAlignment = Alignment.Top,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.padding(14.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Shield,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.tertiary,
                            modifier = Modifier
                                .padding(top = 2.dp)
                                .size(18.dp)
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = stringResource(R.string.connect_privacy_heading),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = stringResource(R.string.connect_privacy_device_only),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))
            }
        }
    }
}

@Composable
private fun SessionOnlyToggleRow(
    checked: Boolean,
    enabled: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(enabled = enabled) { onCheckedChange(!checked) }
            .testTag("connect_session_only_row")
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Checkbox(
                checked = checked,
                onCheckedChange = if (enabled) onCheckedChange else null
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = stringResource(R.string.connect_session_only_title),
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = stringResource(R.string.connect_session_only_body),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Icon(
                imageVector = Icons.Outlined.Lock,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(16.dp)
            )
        }
    }
}
