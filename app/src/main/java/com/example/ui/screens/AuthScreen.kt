package com.example.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Devices
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.StickyNote2
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import com.example.R
import com.example.auth.attemptAutoSignIn
import com.example.auth.completeOneTimeEmailLinkSignIn
import com.example.auth.createAccountWithEmail
import com.example.auth.getPendingSignInLinkEmail
import com.example.auth.onGoogleSignInClicked
import com.example.auth.sendOneTimeSignInLinkEmail
import com.example.auth.sendPasswordSetupEmail
import com.example.auth.signInWithEmailCredential
import com.example.ui.components.swarmTarget
import com.example.ui.theme.DueTodayLogoMark
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassBackdrop
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.theme.staggeredEntrance
import com.example.ui.theme.tickerContentTransform
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay

@Composable
fun AuthScreen(
    onAuthSuccess: () -> Unit,
    skipAutoSignIn: Boolean = false,
    pendingEmailLink: String? = null,
    onConsumeEmailLink: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }

    var isSigningIn by remember { mutableStateOf(false) }
    var isEmailBusy by remember { mutableStateOf(false) }
    var isCheckingAutoSignIn by remember { mutableStateOf(!skipAutoSignIn) }
    var showCancelSignIn by remember { mutableStateOf(false) }
    var autoSignInJob by remember { mutableStateOf<Job?>(null) }
    var activeSignInJob by remember { mutableStateOf<Job?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var infoMessage by remember { mutableStateOf<String?>(null) }

    var showEmailForm by remember { mutableStateOf(false) }
    var isCreateMode by remember { mutableStateOf(false) }
    var emailText by remember { mutableStateOf(getPendingSignInLinkEmail(context).orEmpty()) }
    var passwordText by remember { mutableStateOf("") }
    var displayNameText by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }

    LaunchedEffect(pendingEmailLink) {
        val link = pendingEmailLink?.trim().orEmpty()
        if (link.isEmpty()) return@LaunchedEffect
        val savedEmail = getPendingSignInLinkEmail(context)
        if (!savedEmail.isNullOrBlank()) {
            isEmailBusy = true
            errorMessage = null
            activeSignInJob = completeOneTimeEmailLinkSignIn(
                context = context,
                email = savedEmail,
                emailLink = link,
                scope = scope,
                onAuthSuccess = {
                    activeSignInJob = null
                    isEmailBusy = false
                    onConsumeEmailLink()
                    onAuthSuccess()
                },
                onAuthError = { msg ->
                    activeSignInJob = null
                    isEmailBusy = false
                    showEmailForm = true
                    errorMessage = msg
                    onConsumeEmailLink()
                }
            )
        } else {
            showEmailForm = true
            infoMessage = "Enter the email address where you received your one-time sign-in link."
        }
    }

    // Cancel any in-flight sign-in / auto-sign-in jobs if AuthScreen leaves composition.
    DisposableEffect(Unit) {
        onDispose {
            autoSignInJob?.cancel()
            activeSignInJob?.cancel()
        }
    }

    // If Firebase.auth.currentUser becomes available on foreground resume, enter immediately.
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME && Firebase.auth.currentUser != null) {
                isSigningIn = false
                isEmailBusy = false
                isCheckingAutoSignIn = false
                showCancelSignIn = false
                onAuthSuccess()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    // Live watchdog while signing in: immediately enter if Firebase.auth.currentUser is set,
    // and reveal a Cancel & Retry button after 4 seconds so the user is never trapped.
    LaunchedEffect(isSigningIn, isEmailBusy) {
        if (!isSigningIn && !isEmailBusy) {
            showCancelSignIn = false
            return@LaunchedEffect
        }
        showCancelSignIn = false
        val startedAt = System.currentTimeMillis()
        while (isSigningIn || isEmailBusy) {
            if (Firebase.auth.currentUser != null) {
                isSigningIn = false
                isEmailBusy = false
                showCancelSignIn = false
                onAuthSuccess()
                return@LaunchedEffect
            }
            if (!showCancelSignIn && System.currentTimeMillis() - startedAt >= 4_000L) {
                showCancelSignIn = true
            }
            delay(350L)
        }
    }

    // Silent auto sign-in for returning users (skipped immediately after explicit sign-out so
    // Credential Manager does not overlap with clearCredentialState or a fresh Google Sign-In tap).
    LaunchedEffect(skipAutoSignIn) {
        if (skipAutoSignIn) {
            autoSignInJob?.cancel()
            autoSignInJob = null
            isCheckingAutoSignIn = false
            return@LaunchedEffect
        }
        autoSignInJob = attemptAutoSignIn(
            context = context,
            credentialManager = credentialManager,
            onAuthSuccess = {
                isCheckingAutoSignIn = false
                onAuthSuccess()
            },
            onUnauthenticated = {
                isCheckingAutoSignIn = false
            },
            scope = scope
        )
    }

    LiquidGlassBackdrop(modifier = modifier.fillMaxSize()) {
    Scaffold(
        modifier = Modifier.fillMaxSize(),
        containerColor = Color.Transparent,
        contentWindowInsets = WindowInsets.safeDrawing,
        topBar = {
            Spacer(
                modifier = Modifier
                    .fillMaxWidth()
                    .windowInsetsTopHeight(
                        WindowInsets.statusBars.union(WindowInsets.displayCutout)
                    )
            )
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .consumeWindowInsets(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = 560.dp)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(20.dp)
            ) {
                // Hero Artwork Banner
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(196.dp)
                        .swarmTarget(id = "auth_hero_banner", cornerDp = 28f)
                        .staggeredEntrance(index = 0)
                        .clip(MaterialTheme.shapes.extraLarge)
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
                                        MaterialTheme.colorScheme.primary.copy(alpha = 0.78f)
                                    )
                                )
                            )
                    )
                    Row(
                        modifier = Modifier
                            .align(Alignment.BottomStart)
                            .padding(20.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        DueTodayLogoMark(
                            size = 38.dp,
                            tileColor = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.28f),
                            checkColor = MaterialTheme.colorScheme.onPrimary
                        )
                        Text(
                            text = stringResource(R.string.app_name),
                            style = MaterialTheme.typography.headlineLarge,
                            color = MaterialTheme.colorScheme.onPrimary
                        )
                    }
                }

                // Editorial Headline & Subtitle
                Column(
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.staggeredEntrance(index = 1)
                ) {
                    Text(
                        text = stringResource(R.string.auth_title),
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                    Text(
                        text = stringResource(R.string.auth_subtitle),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                // Cross-device sync highlights
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .swarmTarget(id = "auth_features_card", cornerDp = 26f)
                        .staggeredEntrance(index = 2)
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(26.dp),
                            style = GlassSurfaceStyle.CARD
                        )
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 18.dp, vertical = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        AuthFeatureRow(
                            icon = Icons.Outlined.Devices,
                            title = stringResource(R.string.auth_feature_devices_title),
                            body = stringResource(R.string.auth_feature_devices_body)
                        )
                        HorizontalDivider(
                            color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f)
                        )
                        AuthFeatureRow(
                            icon = Icons.Outlined.StickyNote2,
                            title = stringResource(R.string.auth_feature_notes_title),
                            body = stringResource(R.string.auth_feature_notes_body)
                        )
                        HorizontalDivider(
                            color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f)
                        )
                        AuthFeatureRow(
                            icon = Icons.Outlined.NotificationsActive,
                            title = stringResource(R.string.auth_feature_reminders_title),
                            body = stringResource(R.string.auth_feature_reminders_body)
                        )
                    }
                }

                // Error Banner (if sign-in fails)
                AnimatedVisibility(
                    visible = !errorMessage.isNullOrBlank(),
                    enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                    exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                ) {
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.errorContainer,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("auth_error_banner")
                    ) {
                        Text(
                            text = errorMessage.orEmpty(),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onErrorContainer,
                            modifier = Modifier.padding(14.dp)
                        )
                    }
                }

                // Info Banner (e.g. password setup email sent)
                AnimatedVisibility(
                    visible = !infoMessage.isNullOrBlank(),
                    enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                    exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                ) {
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.tertiaryContainer,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("auth_info_banner")
                    ) {
                        Text(
                            text = infoMessage.orEmpty(),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onTertiaryContainer,
                            modifier = Modifier.padding(14.dp)
                        )
                    }
                }

                // Primary Email or One-Time Link CTA (most students sign in with email first)
                val emailCtaInteraction = remember { MutableInteractionSource() }
                Button(
                    onClick = {
                        showEmailForm = !showEmailForm
                        errorMessage = null
                        infoMessage = null
                    },
                    enabled = !isSigningIn && !isEmailBusy,
                    interactionSource = emailCtaInteraction,
                    shape = MaterialTheme.shapes.medium,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(54.dp)
                        .swarmTarget(id = "auth_email_primary_cta", cornerDp = 16f)
                        .staggeredEntrance(index = 3)
                        .pressScale(emailCtaInteraction)
                        .testTag("auth_email_toggle_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Email,
                        contentDescription = null,
                        modifier = Modifier.size(19.dp)
                    )
                    Spacer(modifier = Modifier.width(10.dp))
                    Text(
                        text = stringResource(R.string.auth_email_primary_cta),
                        style = MaterialTheme.typography.titleMedium
                    )
                }

                // Expandable Email / One-Time Link Sign-In & Create Account Card
                AnimatedVisibility(
                    visible = showEmailForm,
                    enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                    exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .liquidGlassSurface(
                                shape = RoundedCornerShape(26.dp),
                                style = GlassSurfaceStyle.CARD
                            )
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                FilterChip(
                                    selected = !isCreateMode,
                                    onClick = {
                                        isCreateMode = false
                                        errorMessage = null
                                        infoMessage = null
                                    },
                                    label = { Text(stringResource(R.string.auth_email_mode_sign_in)) },
                                    modifier = Modifier.testTag("auth_email_mode_sign_in")
                                )
                                FilterChip(
                                    selected = isCreateMode,
                                    onClick = {
                                        isCreateMode = true
                                        errorMessage = null
                                        infoMessage = null
                                    },
                                    label = { Text(stringResource(R.string.auth_email_mode_sign_up)) },
                                    modifier = Modifier.testTag("auth_email_mode_sign_up")
                                )
                            }

                            Text(
                                text = stringResource(R.string.auth_email_school_hint),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            if (isCreateMode) {
                                OutlinedTextField(
                                    value = displayNameText,
                                    onValueChange = { displayNameText = it },
                                    label = { Text(stringResource(R.string.auth_email_name_label)) },
                                    placeholder = { Text(stringResource(R.string.auth_email_name_placeholder)) },
                                    singleLine = true,
                                    enabled = !isEmailBusy,
                                    keyboardOptions = KeyboardOptions(
                                        capitalization = KeyboardCapitalization.Words,
                                        imeAction = ImeAction.Next
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("auth_name_input")
                                )
                            }

                            OutlinedTextField(
                                value = emailText,
                                onValueChange = { emailText = it },
                                label = { Text(stringResource(R.string.auth_email_label)) },
                                placeholder = { Text(stringResource(R.string.auth_email_placeholder)) },
                                singleLine = true,
                                enabled = !isEmailBusy,
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Email,
                                    imeAction = ImeAction.Next
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("auth_email_input")
                            )

                            OutlinedTextField(
                                value = passwordText,
                                onValueChange = { passwordText = it },
                                label = { Text(stringResource(R.string.auth_password_label)) },
                                placeholder = { Text(stringResource(R.string.auth_password_placeholder)) },
                                singleLine = true,
                                enabled = !isEmailBusy,
                                visualTransformation = if (passwordVisible) {
                                    VisualTransformation.None
                                } else {
                                    PasswordVisualTransformation()
                                },
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Password,
                                    imeAction = ImeAction.Done
                                ),
                                trailingIcon = {
                                    IconButton(onClick = { passwordVisible = !passwordVisible }) {
                                        Icon(
                                            imageVector = if (passwordVisible) {
                                                Icons.Outlined.VisibilityOff
                                            } else {
                                                Icons.Outlined.Visibility
                                            },
                                            contentDescription = stringResource(R.string.auth_toggle_password_cd)
                                        )
                                    }
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("auth_password_input")
                            )

                            Button(
                                onClick = {
                                    autoSignInJob?.cancel()
                                    autoSignInJob = null
                                    activeSignInJob?.cancel()
                                    activeSignInJob = null
                                    isCheckingAutoSignIn = false
                                    errorMessage = null
                                    infoMessage = null
                                    isEmailBusy = true
                                    if (isCreateMode) {
                                        activeSignInJob = createAccountWithEmail(
                                            context = context,
                                            email = emailText,
                                            password = passwordText,
                                            displayName = displayNameText,
                                            scope = scope,
                                            onAuthSuccess = {
                                                activeSignInJob = null
                                                isEmailBusy = false
                                                onAuthSuccess()
                                            },
                                            onAuthError = { msg ->
                                                activeSignInJob = null
                                                isEmailBusy = false
                                                errorMessage = msg
                                            }
                                        )
                                    } else {
                                        activeSignInJob = signInWithEmailCredential(
                                            context = context,
                                            email = emailText,
                                            password = passwordText,
                                            scope = scope,
                                            onAuthSuccess = {
                                                activeSignInJob = null
                                                isEmailBusy = false
                                                onAuthSuccess()
                                            },
                                            onAuthError = { msg ->
                                                activeSignInJob = null
                                                isEmailBusy = false
                                                errorMessage = msg
                                            }
                                        )
                                    }
                                },
                                enabled = !isEmailBusy && !isSigningIn,
                                shape = MaterialTheme.shapes.medium,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("auth_email_submit_button")
                            ) {
                                if (isEmailBusy) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp,
                                        color = MaterialTheme.colorScheme.onPrimary
                                    )
                                    Spacer(modifier = Modifier.width(10.dp))
                                    Text(stringResource(R.string.auth_email_working))
                                } else {
                                    Text(
                                        text = stringResource(
                                            if (isCreateMode) {
                                                R.string.auth_email_submit_sign_up
                                            } else {
                                                R.string.auth_email_submit_sign_in
                                            }
                                        ),
                                        style = MaterialTheme.typography.titleSmall
                                    )
                                }
                            }

                            if (!isCreateMode) {
                                FilledTonalButton(
                                    onClick = {
                                        errorMessage = null
                                        infoMessage = null
                                        val targetEmail = emailText.trim()
                                        if (targetEmail.isBlank() || !targetEmail.contains("@")) {
                                            errorMessage = "Enter your email address above first."
                                            return@FilledTonalButton
                                        }
                                        isEmailBusy = true
                                        sendOneTimeSignInLinkEmail(
                                            context = context,
                                            email = targetEmail,
                                            scope = scope,
                                            onSuccess = {
                                                isEmailBusy = false
                                                infoMessage = context.getString(R.string.auth_email_link_sent, targetEmail)
                                            },
                                            onError = { msg ->
                                                isEmailBusy = false
                                                errorMessage = msg
                                            }
                                        )
                                    },
                                    enabled = !isEmailBusy && !isSigningIn,
                                    shape = MaterialTheme.shapes.medium,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                        .testTag("auth_email_one_time_link_button")
                                ) {
                                    Text(
                                        text = stringResource(R.string.auth_email_one_time_link_cta),
                                        style = MaterialTheme.typography.titleSmall
                                    )
                                }
                            }

                            TextButton(
                                onClick = {
                                    errorMessage = null
                                    infoMessage = null
                                    val targetEmail = emailText.trim()
                                    if (targetEmail.isBlank() || !targetEmail.contains("@")) {
                                        errorMessage = "Enter your Gmail or email address above first."
                                        return@TextButton
                                    }
                                    isEmailBusy = true
                                    sendPasswordSetupEmail(
                                        context = context,
                                        email = targetEmail,
                                        scope = scope,
                                        onSuccess = {
                                            isEmailBusy = false
                                            infoMessage = context.getString(R.string.auth_email_reset_sent, targetEmail)
                                        },
                                        onError = { msg ->
                                            isEmailBusy = false
                                            errorMessage = msg
                                        }
                                    )
                                },
                                enabled = !isEmailBusy && !isSigningIn,
                                modifier = Modifier
                                    .align(Alignment.Start)
                                    .testTag("auth_email_reset_button")
                            ) {
                                Text(stringResource(R.string.auth_email_reset_cta))
                            }
                        }
                    }
                }

                // Divider between Email / One-Time Link and Google Sign-In
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    HorizontalDivider(
                        modifier = Modifier.weight(1f),
                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
                    )
                    Text(
                        text = stringResource(R.string.auth_or_divider),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    HorizontalDivider(
                        modifier = Modifier.weight(1f),
                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
                    )
                }

                // Secondary Google Sign-In CTA (darker / outlined secondary style)
                val signInInteraction = remember { MutableInteractionSource() }
                OutlinedButton(
                    onClick = {
                        autoSignInJob?.cancel()
                        autoSignInJob = null
                        activeSignInJob?.cancel()
                        activeSignInJob = null
                        isCheckingAutoSignIn = false
                        errorMessage = null
                        infoMessage = null
                        isSigningIn = true
                        activeSignInJob = onGoogleSignInClicked(
                            context = context,
                            credentialManager = credentialManager,
                            onAuthSuccess = {
                                activeSignInJob = null
                                isSigningIn = false
                                onAuthSuccess()
                            },
                            onAuthError = { msg ->
                                activeSignInJob = null
                                isSigningIn = false
                                errorMessage = msg
                            },
                            scope = scope,
                            onAuthCancelled = {
                                activeSignInJob = null
                                isSigningIn = false
                            }
                        )
                    },
                    enabled = !isSigningIn && !isEmailBusy,
                    interactionSource = signInInteraction,
                    shape = MaterialTheme.shapes.medium,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.48f),
                        contentColor = MaterialTheme.colorScheme.onSurface
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp)
                        .swarmTarget(id = "auth_google_cta", cornerDp = 16f)
                        .pressScale(signInInteraction)
                        .testTag("auth_google_sign_in_button")
                ) {
                    AnimatedContent(
                        targetState = when {
                            isSigningIn -> 1
                            isCheckingAutoSignIn -> 2
                            else -> 0
                        },
                        transitionSpec = { tickerContentTransform() },
                        label = "auth_cta_content"
                    ) { state ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (state != 0) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = MaterialTheme.colorScheme.onSurface,
                                    strokeWidth = 2.dp
                                )
                                Spacer(modifier = Modifier.width(12.dp))
                                Text(
                                    text = if (state == 1) {
                                        stringResource(R.string.auth_signing_in)
                                    } else {
                                        stringResource(R.string.auth_checking_session)
                                    },
                                    style = MaterialTheme.typography.titleMedium
                                )
                            } else {
                                Surface(
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.surface,
                                    modifier = Modifier.size(24.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text(
                                            text = "G",
                                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                    }
                                }
                                Spacer(modifier = Modifier.width(10.dp))
                                Text(
                                    text = stringResource(R.string.auth_sign_in_google_cta),
                                    style = MaterialTheme.typography.titleSmall
                                )
                            }
                        }
                    }
                }

                // Escape hatch if Google or Email sign-in takes longer than 4 seconds
                AnimatedVisibility(
                    visible = showCancelSignIn && (isSigningIn || isEmailBusy),
                    enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                    exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                ) {
                    TextButton(
                        onClick = {
                            activeSignInJob?.cancel()
                            activeSignInJob = null
                            autoSignInJob?.cancel()
                            autoSignInJob = null
                            isSigningIn = false
                            isEmailBusy = false
                            showCancelSignIn = false
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("auth_cancel_sign_in_button")
                    ) {
                        Text(
                            text = stringResource(R.string.auth_cancel_sign_in),
                            style = MaterialTheme.typography.labelLarge
                        )
                    }
                }

                // Privacy reassurance row
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 4.dp)
                        .staggeredEntrance(index = 4),
                    verticalAlignment = Alignment.Top,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Lock,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier
                            .padding(top = 2.dp)
                            .size(16.dp)
                    )
                    Text(
                        text = stringResource(R.string.auth_privacy_note),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Spacer(modifier = Modifier.height(8.dp))
            }
        }
    }
    }
}

@Composable
private fun AuthFeatureRow(
    icon: ImageVector,
    title: String,
    body: String
) {
    Row(
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.primary,
            modifier = Modifier
                .padding(top = 2.dp)
                .size(20.dp)
        )
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = body,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
