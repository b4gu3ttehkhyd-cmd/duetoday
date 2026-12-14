package com.example

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.IntentCompat
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.EventNote
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.StickyNote2
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.Today
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.EventNote
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.StickyNote2
import androidx.compose.material.icons.outlined.SystemUpdate
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.Today
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Snackbar
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.ai.GeminiStudyAssistant
import com.example.ai.ScheduleScreenshotExtractor
import com.example.ai.ScreenAssistService
import com.example.ai.ScreenAssistStateHolder
import com.example.ai.StudyContextBuilder
import com.example.ai.configureAppCheck
import com.example.auth.GoogleWorkspaceAuthHelper
import com.example.auth.signOutGoogle
import com.example.data.cloud.CloudSyncRepository
import com.example.data.local.AcademicItemEntity
import com.example.data.local.DueTodayDatabase
import com.example.data.local.PersonalNoteEntity
import com.example.data.repository.CanvasRepository
import com.example.data.security.SecureCredentialsStore
import com.example.data.workspace.GoogleWorkspaceSyncManager
import com.example.ui.AppTab
import com.example.ui.AppUpdateUiState
import com.example.ui.CourseVisibilityTab
import com.example.ui.GeminiStudyUiState
import com.example.ui.MainUiState
import com.example.ui.MainViewModel
import com.example.ui.ScreenshotImportUiState
import com.example.ui.components.AddEditClassSheet
import com.example.ui.components.AddEditNoteSheet
import com.example.ui.components.AdminAiAccessDialog
import com.example.ui.components.AllAnnouncementsSheet
import com.example.ui.components.AnnouncementDetailSheet
import com.example.ui.components.AssignmentDetailSheet
import com.example.ui.components.CourseVisibilitySheet
import com.example.ui.components.LiquidGlassBottomNav
import com.example.ui.components.LiquidGlassNavItem
import com.example.ui.components.LiquidGlassNavRail
import com.example.ui.components.ScheduleImportSheet
import com.example.ui.screens.AccountCoursesScreen
import com.example.ui.screens.AuthScreen
import com.example.ui.screens.ClassScheduleScreen
import com.example.ui.screens.ConnectScreen
import com.example.ui.screens.FocusScreen
import com.example.ui.screens.GeminiStudyScreen
import com.example.ui.screens.NotesScreen
import com.example.ui.screens.ScheduleScreen
import com.example.ui.screens.TodayScreen
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.DueTodayTheme
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassBackdrop
import com.example.ui.theme.LiquidGlassFab
import com.example.ui.theme.LocalTabEntranceKey
import com.example.ui.theme.elegantTabTransition
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.theme.tickerContentTransform
import kotlin.math.abs
import kotlin.math.absoluteValue
import com.example.ui.widgets.WidgetStudioScreen
import com.example.widgets.WidgetRenderer
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map

class MainActivity : ComponentActivity() {
    private var pendingSharedImages by mutableStateOf<List<Uri>>(emptyList())
    private var pendingWidgetTab by mutableStateOf<AppTab?>(null)
    private var pendingWidgetQuickAction by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Configure Firebase App Check with launch intent before any UI or ViewModel creation.
        val firebaseReady = configureAppCheck(this, intent)
        extractSharedImageUris(intent)?.let { uris ->
            pendingSharedImages = uris
        }
        extractWidgetLaunchDirective(intent)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        )
        setContent {
            DueTodayTheme {
                val isLightSurface = com.example.ui.theme.LocalAppThemeConfig.current.isLightSurface
                LaunchedEffect(isLightSurface) {
                    val barStyle = if (isLightSurface) {
                        SystemBarStyle.light(
                            android.graphics.Color.TRANSPARENT,
                            android.graphics.Color.TRANSPARENT
                        )
                    } else {
                        SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                    }
                    enableEdgeToEdge(
                        statusBarStyle = barStyle,
                        navigationBarStyle = barStyle
                    )
                }
                DueTodayAuthGate(
                    firebaseReady = firebaseReady,
                    sharedImageUris = pendingSharedImages,
                    onConsumeSharedImages = { pendingSharedImages = emptyList() },
                    widgetLaunchTab = pendingWidgetTab,
                    widgetQuickAction = pendingWidgetQuickAction,
                    onConsumeWidgetDirective = {
                        pendingWidgetTab = null
                        pendingWidgetQuickAction = null
                    }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        extractSharedImageUris(intent)?.let { uris ->
            pendingSharedImages = uris
        }
        extractWidgetLaunchDirective(intent)
    }

    private fun extractWidgetLaunchDirective(intent: Intent?) {
        if (intent == null) return
        val tabName = intent.getStringExtra(WidgetRenderer.EXTRA_WIDGET_LAUNCH_TAB)
        if (!tabName.isNullOrBlank()) {
            pendingWidgetTab = runCatching { AppTab.valueOf(tabName) }.getOrNull()
            intent.removeExtra(WidgetRenderer.EXTRA_WIDGET_LAUNCH_TAB)
        }
        val quickAction = intent.getStringExtra(WidgetRenderer.EXTRA_WIDGET_QUICK_ACTION)
        if (!quickAction.isNullOrBlank()) {
            pendingWidgetQuickAction = quickAction
            intent.removeExtra(WidgetRenderer.EXTRA_WIDGET_QUICK_ACTION)
        }
    }

    private fun extractSharedImageUris(intent: Intent?): List<Uri>? {
        if (intent == null) return null
        val type = intent.type.orEmpty()
        if (!type.startsWith("image/")) return null
        return when (intent.action) {
            Intent.ACTION_SEND -> {
                IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
                    ?.let { listOf(it) }
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
                    ?.filterNotNull()
                    ?.take(5)
                    ?.takeIf { it.isNotEmpty() }
            }
            else -> null
        }
    }
}

private sealed interface PendingMarkDoneTarget {
    val displayTitle: String

    data class Item(val item: AcademicItemEntity) : PendingMarkDoneTarget {
        override val displayTitle: String get() = item.title
    }

    data class Note(val note: PersonalNoteEntity) : PendingMarkDoneTarget {
        override val displayTitle: String get() = note.title
    }
}

private enum class FabMode {
    GEMINI,
    ADD_CLASS,
    ADD_NOTE,
    NONE
}

private data class NavDestination(
    val tab: AppTab,
    val labelRes: Int,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    val testTag: String
)

private val appDestinations = listOf(
    NavDestination(
        tab = AppTab.TODAY,
        labelRes = R.string.nav_today,
        selectedIcon = Icons.Filled.Today,
        unselectedIcon = Icons.Outlined.Today,
        testTag = "nav_tab_today"
    ),
    NavDestination(
        tab = AppTab.CLASSES,
        labelRes = R.string.nav_classes,
        selectedIcon = Icons.Filled.CalendarMonth,
        unselectedIcon = Icons.Outlined.CalendarMonth,
        testTag = "nav_tab_classes"
    ),
    NavDestination(
        tab = AppTab.DUE_DATES,
        labelRes = R.string.nav_upcoming,
        selectedIcon = Icons.Filled.EventNote,
        unselectedIcon = Icons.Outlined.EventNote,
        testTag = "nav_tab_due_dates"
    ),
    NavDestination(
        tab = AppTab.FOCUS,
        labelRes = R.string.nav_focus,
        selectedIcon = Icons.Filled.Timer,
        unselectedIcon = Icons.Outlined.Timer,
        testTag = "nav_tab_focus"
    ),
    NavDestination(
        tab = AppTab.NOTES,
        labelRes = R.string.nav_notes,
        selectedIcon = Icons.Filled.StickyNote2,
        unselectedIcon = Icons.Outlined.StickyNote2,
        testTag = "nav_tab_notes"
    ),
    NavDestination(
        tab = AppTab.ACCOUNT,
        labelRes = R.string.nav_courses,
        selectedIcon = Icons.Filled.School,
        unselectedIcon = Icons.Outlined.School,
        testTag = "nav_tab_account"
    )
)

@Composable
fun DueTodayAuthGate(
    firebaseReady: Boolean = true,
    sharedImageUris: List<Uri> = emptyList(),
    onConsumeSharedImages: () -> Unit = {},
    widgetLaunchTab: AppTab? = null,
    widgetQuickAction: String? = null,
    onConsumeWidgetDirective: () -> Unit = {}
) {
    val activityContext = LocalContext.current
    val appContext = activityContext.applicationContext
    val isFirebaseInitialized = remember(firebaseReady) {
        firebaseReady && FirebaseApp.getApps(appContext).isNotEmpty()
    }
    if (!isFirebaseInitialized) {
        FirebaseConfigMissingScreen()
        return
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    val authScope = rememberCoroutineScope()
    val credentialManager = remember(appContext) { CredentialManager.create(appContext) }

    var currentUser by remember { mutableStateOf(Firebase.auth.currentUser) }
    var justSignedOut by remember { mutableStateOf(false) }
    var isSigningOut by remember { mutableStateOf(false) }
    var authSessionGeneration by remember { mutableStateOf(0) }
    var hadAuthenticatedSession by remember { mutableStateOf(Firebase.auth.currentUser != null) }

    // Keep AuthStateListener attached for the entire composition (even across ON_STOP when
    // Credential Manager opens the Google account picker) so sign-in events are never missed.
    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
            val liveUser = firebaseAuth.currentUser
            currentUser = liveUser
            if (liveUser != null && !isSigningOut) {
                justSignedOut = false
            }
        }
        Firebase.auth.addAuthStateListener(listener)
        onDispose { Firebase.auth.removeAuthStateListener(listener) }
    }

    // Re-sync with Firebase.auth.currentUser whenever the Activity returns to the foreground.
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                val liveUser = Firebase.auth.currentUser
                if (liveUser?.uid != currentUser?.uid) {
                    currentUser = liveUser
                }
                if (liveUser != null && !isSigningOut) {
                    justSignedOut = false
                }
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    if (isSigningOut) {
        Surface(
            modifier = Modifier.fillMaxSize(),
            color = MaterialTheme.colorScheme.background
        ) {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    androidx.compose.material3.CircularProgressIndicator()
                    Text(
                        text = stringResource(R.string.auth_signing_out),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
        return
    }

    val user = currentUser
    if (user == null) {
        // Dispose any previous session's MainViewModel once DueTodayApp has left composition,
        // matching a clean cold-start state without requiring a force stop.
        LaunchedEffect(hadAuthenticatedSession) {
            if (hadAuthenticatedSession) {
                hadAuthenticatedSession = false
                (activityContext as? ComponentActivity)?.viewModelStore?.clear()
            }
        }
        AuthScreen(
            skipAutoSignIn = justSignedOut,
            onAuthSuccess = {
                justSignedOut = false
                isSigningOut = false
                currentUser = Firebase.auth.currentUser
            }
        )
        return
    }

    LaunchedEffect(user.uid) {
        hadAuthenticatedSession = true
    }

    val sessionKey = "${user.uid}_$authSessionGeneration"

    key(sessionKey) {
        val factory = remember(sessionKey) {
            viewModelFactory {
                initializer {
                    val databaseId = appContext.getString(R.string.firestore_database_id)
                    val firestore = FirebaseFirestore.getInstance(databaseId)
                    val cloudSync = CloudSyncRepository(db = firestore, databaseId = databaseId)
                    val database = DueTodayDatabase.getInstance(appContext)
                    val credentialsStore = SecureCredentialsStore(appContext)
                    val repo = CanvasRepository(
                        context = appContext,
                        database = database,
                        credentialsStore = credentialsStore,
                        cloudSync = cloudSync,
                        signedInUserId = user.uid,
                        signedInDisplayName = user.displayName.orEmpty(),
                        signedInEmail = user.email.orEmpty()
                    )
                    val workspaceSyncManager = GoogleWorkspaceSyncManager(
                        database = database,
                        credentialsStore = credentialsStore
                    )
                    MainViewModel(
                        appContext = appContext,
                        signedInEmail = user.email.orEmpty(),
                        signedInDisplayName = user.displayName.orEmpty(),
                        repository = repo,
                        credentialsStore = credentialsStore,
                        workspaceSyncManager = workspaceSyncManager,
                        scheduleExtractor = ScheduleScreenshotExtractor(appContext),
                        studyAssistant = GeminiStudyAssistant(appContext)
                    )
                }
            }
        }
        val mainViewModel: MainViewModel = viewModel(key = sessionKey, factory = factory)

        // Auto-sync Canvas and track event-only online/offline presence on foreground/background transitions
        DisposableEffect(lifecycleOwner, mainViewModel) {
            val observer = LifecycleEventObserver { _, event ->
                when (event) {
                    Lifecycle.Event.ON_START -> mainViewModel.setPresenceOnline(true)
                    Lifecycle.Event.ON_RESUME -> mainViewModel.onAppResumed()
                    Lifecycle.Event.ON_STOP -> mainViewModel.setPresenceOnline(false)
                    else -> Unit
                }
            }
            lifecycleOwner.lifecycle.addObserver(observer)
            onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
        }

        DueTodayApp(
            sharedImageUris = sharedImageUris,
            onConsumeSharedImages = onConsumeSharedImages,
            widgetLaunchTab = widgetLaunchTab,
            widgetQuickAction = widgetQuickAction,
            onConsumeWidgetDirective = onConsumeWidgetDirective,
            onSignOut = {
                signOutGoogle(
                    credentialManager = credentialManager,
                    scope = authScope,
                    onSignOutStarted = {
                        isSigningOut = true
                        justSignedOut = true
                        authSessionGeneration += 1
                    },
                    onBeforeSignOut = { mainViewModel.prepareForSignOut() },
                    onSignOutComplete = {
                        currentUser = Firebase.auth.currentUser
                        isSigningOut = false
                    }
                )
            },
            viewModel = mainViewModel
        )
    }
}

@Composable
fun DueTodayApp(
    sharedImageUris: List<Uri> = emptyList(),
    onConsumeSharedImages: () -> Unit = {},
    widgetLaunchTab: AppTab? = null,
    widgetQuickAction: String? = null,
    onConsumeWidgetDirective: () -> Unit = {},
    onSignOut: () -> Unit = {},
    viewModel: MainViewModel
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val focusState by viewModel.focusState.collectAsStateWithLifecycle()
    val isFocusRunning = focusState.isRunning
    var showWidgetStudio by rememberSaveable { mutableStateOf(false) }
    val importState by viewModel.screenshotImportState.collectAsStateWithLifecycle()
    val geminiState by viewModel.geminiState.collectAsStateWithLifecycle()
    val appUpdateState by viewModel.appUpdateState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }
    val context = LocalContext.current
    val browserErrorMsg = stringResource(R.string.account_update_browser_error)

    val launchUpdateDownload: (String) -> Unit = { downloadUrl ->
        viewModel.dismissAppUpdateDialog()
        launchExternalUpdateDownload(
            context = context,
            url = downloadUrl,
            onError = { viewModel.onAppUpdateBrowserLaunchFailed(browserErrorMsg) }
        )
    }

    val workspaceConsentLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartIntentSenderForResult()
    ) { activityResult ->
        if (activityResult.resultCode == Activity.RESULT_OK) {
            val token = GoogleWorkspaceAuthHelper.extractTokenFromConsentResult(context, activityResult.data)
            if (!token.isNullOrBlank()) {
                viewModel.syncToGoogleWorkspaceWithToken(token)
            } else {
                viewModel.onWorkspaceAuthorizationError("Google Calendar & Tasks permission did not return a token.")
            }
        }
    }

    val launchWorkspaceSyncOrConnect: () -> Unit = {
        GoogleWorkspaceAuthHelper.authorizeOrLaunchConsent(
            context = context,
            consentLauncher = workspaceConsentLauncher,
            onAccessTokenReady = { token -> viewModel.syncToGoogleWorkspaceWithToken(token) },
            onError = { msg -> viewModel.onWorkspaceAuthorizationError(msg) }
        )
    }

    LaunchedEffect(sharedImageUris) {
        if (sharedImageUris.isNotEmpty()) {
            viewModel.importScheduleFromScreenshots(sharedImageUris)
            onConsumeSharedImages()
        }
    }

    LaunchedEffect(widgetLaunchTab, widgetQuickAction) {
        if (widgetLaunchTab != null || widgetQuickAction != null) {
            widgetLaunchTab?.let { viewModel.selectTab(it) }
            when (widgetQuickAction) {
                WidgetRenderer.QUICK_ACTION_ADD_NOTE -> viewModel.openAddNoteSheet()
                WidgetRenderer.QUICK_ACTION_WIDGET_STUDIO -> showWidgetStudio = true
            }
            onConsumeWidgetDirective()
        }
    }

    // Zero-permission Android Photo Picker supporting 1 or multiple schedule screenshots
    val schedulePhotoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickMultipleVisualMedia(maxItems = 5)
    ) { uris ->
        if (uris.isNotEmpty()) {
            viewModel.importScheduleFromScreenshots(uris)
        }
    }

    val launchSchedulePhotoPicker: () -> Unit = {
        schedulePhotoPicker.launch(
            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
        )
    }

    // Zero-permission Android Photo Picker for attaching homework/worksheet images to Gemini
    val geminiPhotoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickMultipleVisualMedia(maxItems = 5)
    ) { uris ->
        if (uris.isNotEmpty()) {
            viewModel.attachGeminiFiles(uris)
        }
    }

    val launchGeminiPhotoPicker: () -> Unit = {
        geminiPhotoPicker.launch(
            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
        )
    }

    // Zero-permission Storage Access Framework picker for PDFs, notes, code, and audio files
    val geminiFilePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        if (uris.isNotEmpty()) {
            viewModel.attachGeminiFiles(uris)
        }
    }

    val launchGeminiFilePicker: () -> Unit = {
        if (!geminiState.aiAccessStatus.hasPaidOrAdminAccess) {
            viewModel.openGeminiHelper(openTopUp = true)
        } else {
            geminiFilePicker.launch(
                arrayOf(
                    "application/pdf",
                    "multipart/related",
                    "message/rfc822",
                    "application/x-mimearchive",
                    "text/*",
                    "image/*",
                    "audio/*",
                    "application/json",
                    "application/xml",
                    "application/octet-stream"
                )
            )
        }
    }

    val screenAssistState by ScreenAssistStateHolder.state.collectAsStateWithLifecycle()
    var showOverlayPermissionDialog by remember { mutableStateOf(false) }

    LaunchedEffect(
        uiState.courses,
        uiState.allItems,
        uiState.announcements,
        uiState.allClassSessions,
        uiState.activeNotesCount
    ) {
        ScreenAssistStateHolder.latestWorkspaceContext =
            StudyContextBuilder.buildWorkspaceSnapshot(uiState)
    }

    LaunchedEffect(geminiState.aiAccessStatus, geminiState.aiSubscription) {
        ScreenAssistStateHolder.latestAiAccessStatus = geminiState.aiAccessStatus
        ScreenAssistStateHolder.latestAiSubscription = geminiState.aiSubscription
    }

    val mediaProjectionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val data = result.data
        if (result.resultCode == Activity.RESULT_OK && data != null) {
            ScreenAssistService.start(context, result.resultCode, data)
        }
    }

    val launchMediaProjectionRequest: () -> Unit = {
        val manager =
            context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        mediaProjectionLauncher.launch(manager.createScreenCaptureIntent())
    }

    val overlaySettingsLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) {
        launchMediaProjectionRequest()
    }

    val toggleLiveScreenAssist: () -> Unit = {
        if (screenAssistState.isRunning) {
            ScreenAssistService.stop(context)
        } else if (!geminiState.aiAccessStatus.canUseCircleToSearch) {
            viewModel.openGeminiHelper(openTopUp = true)
        } else if (!Settings.canDrawOverlays(context)) {
            showOverlayPermissionDialog = true
        } else {
            launchMediaProjectionRequest()
        }
    }

    var pendingMarkDoneConfirm by remember { mutableStateOf<PendingMarkDoneTarget?>(null) }

    val onRequestToggleItem: (AcademicItemEntity) -> Unit = { item ->
        if (item.isDone) {
            viewModel.toggleItemCompleted(item)
        } else {
            pendingMarkDoneConfirm = PendingMarkDoneTarget.Item(item)
        }
    }

    val onRequestToggleNote: (PersonalNoteEntity) -> Unit = { note ->
        if (note.isCompleted) {
            viewModel.toggleNoteCompleted(note)
        } else {
            pendingMarkDoneConfirm = PendingMarkDoneTarget.Note(note)
        }
    }

    LaunchedEffect(uiState.snackbarMessage, uiState.snackbarEventId) {
        val msg = uiState.snackbarMessage
        val actionLabel = uiState.snackbarActionLabel
        if (!msg.isNullOrBlank()) {
            snackbarHostState.currentSnackbarData?.dismiss()
            val result = snackbarHostState.showSnackbar(
                message = msg,
                actionLabel = actionLabel,
                duration = if (!actionLabel.isNullOrBlank()) SnackbarDuration.Long else SnackbarDuration.Short
            )
            if (result == SnackbarResult.ActionPerformed && !actionLabel.isNullOrBlank()) {
                viewModel.performUndo()
            } else {
                viewModel.clearSnackbar()
            }
        }
    }

    AnimatedContent(
        targetState = uiState.shouldShowConnectScreen,
        transitionSpec = {
            if (targetState) {
                (fadeIn(tween(380, easing = DueTodayMotion.EaseElegant)) +
                    slideInVertically(tween(420, easing = DueTodayMotion.EaseElegant)) { it / 16 })
                    .togetherWith(fadeOut(tween(260, easing = DueTodayMotion.EaseInOutStandard)))
            } else {
                fadeIn(tween(400, easing = DueTodayMotion.EaseElegant))
                    .togetherWith(
                        fadeOut(tween(260, easing = DueTodayMotion.EaseInOutStandard)) +
                            slideOutVertically(tween(280, easing = DueTodayMotion.EaseInOutStandard)) { it / 16 }
                    )
            }.using(SizeTransform(clip = false))
        },
        label = "connect_gate_transition"
    ) { showConnect ->
        if (showConnect) {
            ConnectScreen(
                initialSchoolHost = uiState.account.schoolHost,
                isSyncing = uiState.isSyncing,
                errorMessage = uiState.connectError,
                canDismiss = uiState.canDismissConnectScreen,
                onConnectToken = { domain, token -> viewModel.connectWithToken(domain, token) },
                onConnectIcs = { icsUrl -> viewModel.connectWithIcs(icsUrl) },
                onSkipToClasses = { viewModel.skipOnboardingToClasses() },
                onDismiss = { viewModel.dismissConnectScreen() }
            )
        } else {
            // Secondary tabs return to Today on system back
            if (uiState.selectedTab != AppTab.TODAY) {
                BackHandler {
                    viewModel.selectTab(AppTab.TODAY)
                }
            }

            LiquidGlassBackdrop {
                BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
                    val useNavigationRail = maxWidth >= 600.dp
                    val fabMode = when (uiState.selectedTab) {
                        AppTab.TODAY, AppTab.DUE_DATES -> FabMode.GEMINI
                        AppTab.CLASSES -> FabMode.ADD_CLASS
                        AppTab.NOTES -> FabMode.ADD_NOTE
                        else -> FabMode.NONE
                    }

                    val tabOrder = remember { appDestinations.map { it.tab } }
                    val initialTabIndex = remember { tabOrder.indexOf(uiState.selectedTab).coerceAtLeast(0) }
                    val pagerState = rememberPagerState(
                        initialPage = initialTabIndex,
                        pageCount = { tabOrder.size }
                    )
                    val tabEntranceVersions = remember {
                        mutableStateListOf<Int>().apply {
                            repeat(tabOrder.size) { idx ->
                                add(if (idx == initialTabIndex) 1 else 0)
                            }
                        }
                    }
                    val jumpProgress = remember { Animatable(1f) }
                    var jumpDirection by remember { mutableIntStateOf(1) }
                    var jumpTargetPage by remember { mutableIntStateOf(-1) }
                    var isNavSliderDragging by remember { mutableStateOf(false) }
                    var isProgrammaticTabScroll by remember { mutableStateOf(false) }
                    val latestSelectedTab by rememberUpdatedState(uiState.selectedTab)

                    // Sync ViewModel when user swipes horizontally between main tabs on screen
                    LaunchedEffect(pagerState) {
                        snapshotFlow { pagerState.settledPage }.collect { page ->
                            val targetTab = tabOrder.getOrNull(page)
                            if (
                                targetTab != null &&
                                !isNavSliderDragging &&
                                !isProgrammaticTabScroll &&
                                targetTab != latestSelectedTab
                            ) {
                                viewModel.selectTab(targetTab)
                            }
                        }
                    }

                    // Sync pager when selectedTab changes via bottom nav slider, tap, or deep links
                    LaunchedEffect(uiState.selectedTab) {
                        val targetIndex = tabOrder.indexOf(uiState.selectedTab).coerceAtLeast(0)
                        val currentPage = pagerState.currentPage
                        if (currentPage != targetIndex || pagerState.settledPage != targetIndex) {
                            isProgrammaticTabScroll = true
                            val delta = targetIndex - currentPage
                            tabEntranceVersions[targetIndex] = tabEntranceVersions[targetIndex] + 1
                            try {
                                if (abs(delta) > 1 && !isNavSliderDragging) {
                                    // Non-adjacent tap (e.g. Today -> Account): Web-style directional glide
                                    // straight into the destination instead of scrolling past middle tabs
                                    jumpDirection = if (delta > 0) 1 else -1
                                    jumpTargetPage = targetIndex
                                    jumpProgress.snapTo(0f)
                                    pagerState.scrollToPage(targetIndex)
                                    jumpProgress.animateTo(
                                        targetValue = 1f,
                                        animationSpec = tween(
                                            durationMillis = 480,
                                            easing = DueTodayMotion.EaseElegant
                                        )
                                    )
                                    jumpTargetPage = -1
                                } else {
                                    // Adjacent tap or live slider scrub: smooth editorial EaseElegant glide
                                    jumpTargetPage = -1
                                    if (jumpProgress.value < 1f) jumpProgress.snapTo(1f)
                                    pagerState.animateScrollToPage(
                                        page = targetIndex,
                                        animationSpec = tween(
                                            durationMillis = if (isNavSliderDragging) 360 else 440,
                                            easing = DueTodayMotion.EaseElegant
                                        )
                                    )
                                }
                            } finally {
                                isProgrammaticTabScroll = false
                            }
                        }
                    }

                    val liveSwipeFraction = if (
                        !isNavSliderDragging &&
                        !isProgrammaticTabScroll &&
                        pagerState.isScrollInProgress
                    ) {
                        pagerState.currentPage + pagerState.currentPageOffsetFraction
                    } else {
                        null
                    }

                    val navItems = remember(isFocusRunning) {
                        appDestinations.map { dest ->
                            LiquidGlassNavItem(
                                id = dest.tab,
                                labelRes = dest.labelRes,
                                selectedIcon = dest.selectedIcon,
                                unselectedIcon = dest.unselectedIcon,
                                testTag = dest.testTag,
                                showBadge = dest.tab == AppTab.FOCUS && isFocusRunning
                            )
                        }
                    }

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
                        },
                        snackbarHost = {
                            SnackbarHost(hostState = snackbarHostState) { data ->
                                Snackbar(
                                    snackbarData = data,
                                    shape = RoundedCornerShape(24.dp),
                                    containerColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                                    contentColor = MaterialTheme.colorScheme.onSurface,
                                    actionColor = MaterialTheme.colorScheme.primary
                                )
                            }
                        },
                    bottomBar = {
                        if (!useNavigationRail) {
                            LiquidGlassBottomNav(
                                items = navItems,
                                selectedId = uiState.selectedTab,
                                onSelect = { tab -> viewModel.selectTab(tab) },
                                externalPageFraction = liveSwipeFraction,
                                onDraggingChange = { isNavSliderDragging = it }
                            )
                        }
                    },
                    floatingActionButton = {
                        AnimatedContent(
                            targetState = fabMode,
                            transitionSpec = { tickerContentTransform() },
                            label = "main_fab_transition"
                        ) { mode ->
                            when (mode) {
                                FabMode.GEMINI -> {
                                    LiquidGlassFab(
                                        onClick = { viewModel.openGeminiHelper() },
                                        icon = {
                                            Icon(
                                                imageVector = Icons.Outlined.AutoAwesome,
                                                contentDescription = null
                                            )
                                        },
                                        label = stringResource(R.string.gemini_fab_label),
                                        modifier = Modifier.testTag("ask_gemini_fab")
                                    )
                                }

                                FabMode.ADD_CLASS -> {
                                    LiquidGlassFab(
                                        onClick = { viewModel.openAddClassSheet() },
                                        icon = {
                                            Icon(
                                                imageVector = Icons.Outlined.Add,
                                                contentDescription = null
                                            )
                                        },
                                        label = stringResource(R.string.classes_add_fab),
                                        modifier = Modifier.testTag("classes_add_fab")
                                    )
                                }

                                FabMode.ADD_NOTE -> {
                                    LiquidGlassFab(
                                        onClick = { viewModel.openAddNoteSheet() },
                                        icon = {
                                            Icon(
                                                imageVector = Icons.Outlined.Add,
                                                contentDescription = null
                                            )
                                        },
                                        label = stringResource(R.string.notes_add_fab),
                                        modifier = Modifier.testTag("notes_add_fab")
                                    )
                                }

                                FabMode.NONE -> Unit
                            }
                        }
                    }
                ) { innerPadding ->
                    Row(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding)
                            .consumeWindowInsets(innerPadding)
                    ) {
                        if (useNavigationRail) {
                            LiquidGlassNavRail(
                                items = navItems,
                                selectedId = uiState.selectedTab,
                                onSelect = { tab -> viewModel.selectTab(tab) },
                                externalPageFraction = liveSwipeFraction,
                                onDraggingChange = { isNavSliderDragging = it }
                            )
                        }

                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight(),
                            contentAlignment = Alignment.TopCenter
                        ) {
                            MainTabContent(
                                pagerState = pagerState,
                                tabOrder = tabOrder,
                                tabEntranceVersions = tabEntranceVersions,
                                jumpProgress = { jumpProgress.value },
                                jumpDirection = jumpDirection,
                                jumpTargetPage = jumpTargetPage,
                                uiState = uiState,
                                geminiState = geminiState,
                                appUpdateState = appUpdateState,
                                viewModel = viewModel,
                                onLaunchScheduleImport = launchSchedulePhotoPicker,
                                onConnectOrSyncWorkspace = launchWorkspaceSyncOrConnect,
                                onOpenUpdateDownload = launchUpdateDownload,
                                onOpenWidgetStudio = { showWidgetStudio = true },
                                onSignOut = onSignOut,
                                onRequestToggleItem = onRequestToggleItem,
                                onRequestToggleNote = onRequestToggleNote,
                                modifier = Modifier
                                    .fillMaxSize()
                                    .widthIn(max = 840.dp)
                            )
                        }
                    }
                }
            }
            }
        }
    }

    // Assignment Detail Bottom Sheet
    uiState.selectedDetailItem?.let { item ->
        val canRefreshSub = uiState.account.mode == com.example.data.security.ConnectionMode.CANVAS_API &&
            (item.id.startsWith("asgn_", ignoreCase = true) || item.id.startsWith("assign_", ignoreCase = true)) &&
            item.courseId.toLongOrNull() != null
        AssignmentDetailSheet(
            item = item,
            onDismiss = { viewModel.closeItemDetail() },
            onToggleComplete = { onRequestToggleItem(item) },
            onAskGemini = { viewModel.openGeminiForAssignment(item) },
            onStartFocus = { viewModel.startFocusForItem(item) },
            isRefreshingSubmission = uiState.isLoadingSubmissionDetail,
            canRefreshSubmission = canRefreshSub,
            onRefreshSubmission = { viewModel.refreshSelectedItemSubmission() }
        )
    }

    // All Canvas Announcements Bottom Sheet
    if (uiState.showAllAnnouncementsSheet) {
        AllAnnouncementsSheet(
            announcements = uiState.announcements,
            unreadCount = uiState.unreadAnnouncementsCount,
            onDismiss = { viewModel.closeAllAnnouncementsSheet() },
            onAnnouncementClick = { viewModel.openAnnouncementDetail(it) },
            onMarkAllRead = { viewModel.markAllAnnouncementsRead() }
        )
    }

    // Single Canvas Announcement Detail Bottom Sheet
    uiState.selectedDetailAnnouncement?.let { announcement ->
        AnnouncementDetailSheet(
            announcement = announcement,
            onDismiss = { viewModel.closeAnnouncementDetail() },
            onToggleRead = { viewModel.toggleAnnouncementRead(announcement) },
            onAskGemini = { viewModel.openGeminiForAnnouncement(announcement) }
        )
    }

    // Show / Hide Classes in Due All Checklist & Counted Grades Bottom Sheet
    if (uiState.showCourseVisibilitySheet) {
        CourseVisibilitySheet(
            options = uiState.courseVisibilityOptions,
            selectedTab = uiState.courseVisibilityTab,
            onSelectTab = { viewModel.selectCourseVisibilityTab(it) },
            onToggleCourse = { viewModel.toggleCourseVisibleInDueAll(it) },
            onShowAll = { viewModel.showAllCoursesInDueAll() },
            onToggleCourseGrade = { viewModel.toggleCourseCountedInGrades(it) },
            onIncludeAllGrades = { viewModel.includeAllCoursesInGrades() },
            onDismiss = { viewModel.closeCourseVisibilitySheet() }
        )
    }

    // Mark Done Confirmation Dialog (prevents accidental misclicks)
    pendingMarkDoneConfirm?.let { target ->
        AlertDialog(
            onDismissRequest = { pendingMarkDoneConfirm = null },
            title = { Text(stringResource(R.string.confirm_mark_done_title)) },
            text = {
                Text(
                    stringResource(
                        R.string.confirm_mark_done_body,
                        target.displayTitle.ifBlank { "this item" }
                    )
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        when (target) {
                            is PendingMarkDoneTarget.Item -> viewModel.toggleItemCompleted(target.item)
                            is PendingMarkDoneTarget.Note -> viewModel.toggleNoteCompleted(target.note)
                        }
                        pendingMarkDoneConfirm = null
                    },
                    modifier = Modifier.testTag("confirm_mark_done_button")
                ) {
                    Text(stringResource(R.string.detail_mark_done))
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { pendingMarkDoneConfirm = null },
                    modifier = Modifier.testTag("cancel_mark_done_button")
                ) {
                    Text(stringResource(R.string.courses_cancel))
                }
            }
        )
    }

    // Play-style Update Available Prompt Dialog
    val pendingDialogUpdate = appUpdateState.availableUpdate
    if (appUpdateState.showPromptDialog && pendingDialogUpdate != null) {
        val versionLabel = if (pendingDialogUpdate.shortSha.isNotBlank()) {
            "v${pendingDialogUpdate.versionName} (${pendingDialogUpdate.shortSha})"
        } else {
            "v${pendingDialogUpdate.versionName}"
        }
        val bodyText = if (pendingDialogUpdate.formattedSize.isNotBlank()) {
            stringResource(
                R.string.app_update_dialog_body_with_size,
                versionLabel,
                pendingDialogUpdate.formattedSize
            )
        } else {
            stringResource(R.string.app_update_dialog_body, versionLabel)
        }
        AlertDialog(
            onDismissRequest = { viewModel.dismissAppUpdateDialog() },
            icon = {
                Icon(
                    imageVector = Icons.Outlined.SystemUpdate,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary
                )
            },
            title = { Text(stringResource(R.string.app_update_dialog_title)) },
            text = { Text(bodyText) },
            confirmButton = {
                Button(
                    onClick = { launchUpdateDownload(pendingDialogUpdate.downloadUrl) },
                    modifier = Modifier.testTag("app_update_dialog_confirm")
                ) {
                    Text(stringResource(R.string.app_update_cta))
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { viewModel.dismissAppUpdateDialog() },
                    modifier = Modifier.testTag("app_update_dialog_dismiss")
                ) {
                    Text(stringResource(R.string.app_update_later))
                }
            }
        )
    }

    // Add / Edit Class Session Bottom Sheet
    if (uiState.showAddEditClassSheet) {
        AddEditClassSheet(
            editingSession = uiState.editingClassSession,
            defaultDayIso = uiState.selectedClassDayIso,
            syncedCourses = uiState.courses,
            onDismiss = { viewModel.closeAddEditClassSheet() },
            onSave = { id, name, code, loc, inst, days, start, end, color, remOn, lead ->
                viewModel.saveClassSession(
                    editingSessionId = id,
                    className = name,
                    courseCode = code,
                    location = loc,
                    instructor = inst,
                    daysOfWeek = days,
                    startMinuteOfDay = start,
                    endMinuteOfDay = end,
                    colorIndex = color,
                    reminderEnabled = remOn,
                    reminderMinutesBefore = lead
                )
            },
            onDelete = { session -> viewModel.deleteClassSession(session) },
            onImportFromScreenshot = launchSchedulePhotoPicker
        )
    }

    // Add / Edit Personal Note & Reminder Sheet
    if (uiState.showAddEditNoteSheet) {
        AddEditNoteSheet(
            editingNote = uiState.editingNote,
            onDismiss = { viewModel.closeAddEditNoteSheet() },
            onSave = { id, title, body, remindAtMillis, isPinned, colorIndex ->
                viewModel.savePersonalNote(
                    editingNoteId = id,
                    title = title,
                    body = body,
                    remindAtMillis = remindAtMillis,
                    isPinned = isPinned,
                    colorIndex = colorIndex
                )
            },
            onDelete = { note -> viewModel.deletePersonalNote(note) }
        )
    }

    // Alma / HKAA Screenshot Schedule Import & Review Sheet
    if (importState !is ScreenshotImportUiState.Idle) {
        ScheduleImportSheet(
            state = importState,
            hasExistingClasses = uiState.allClassSessions.isNotEmpty(),
            onDismiss = { viewModel.dismissScreenshotImport() },
            onPickOtherScreenshots = launchSchedulePhotoPicker,
            onRetry = { viewModel.retryScreenshotImport() },
            onToggleDraftSelected = { viewModel.toggleDraftSelected(it) },
            onUpdateDraft = { viewModel.updateImportDraft(it) },
            onSetReplaceExisting = { viewModel.setImportReplaceExisting(it) },
            onSetReminderSettings = { enabled, mins ->
                viewModel.setImportReminderSettings(enabled, mins)
            },
            onConfirmImport = { viewModel.confirmImportDrafts() }
        )
    }

    // Full-screen Gemini Study Helper Overlay (automatically synced with live coursework)
    AnimatedVisibility(
        visible = geminiState.isOpen,
        enter = fadeIn(tween(400, easing = DueTodayMotion.EaseElegant)) +
            slideInVertically(tween(440, easing = DueTodayMotion.EaseElegant)) { it / 12 },
        exit = fadeOut(tween(260, easing = DueTodayMotion.EaseInOutStandard)) +
            slideOutVertically(tween(300, easing = DueTodayMotion.EaseInOutStandard)) { it / 12 }
    ) {
        BackHandler {
            viewModel.closeGeminiHelper()
        }
        GeminiStudyScreen(
            mainUiState = uiState,
            geminiState = geminiState,
            screenAssistState = screenAssistState,
            onDismiss = { viewModel.closeGeminiHelper() },
            onSendPrompt = { viewModel.sendGeminiMessage(it) },
            onPickImages = launchGeminiPhotoPicker,
            onPickFiles = launchGeminiFilePicker,
            onDropUris = { uris, onFinished -> viewModel.attachGeminiFiles(uris, onFinished) },
            onRemovePendingAttachment = { viewModel.removeGeminiPendingAttachment(it) },
            onRetryLast = { viewModel.retryLastGeminiMessage() },
            onClearChat = { viewModel.clearGeminiChat() },
            onSelectSavedChat = { viewModel.openSavedGeminiChat(it) },
            onRenameSavedChat = { id, title -> viewModel.renameSavedGeminiChat(id, title) },
            onDeleteSavedChat = { viewModel.deleteSavedGeminiChat(it) },
            onSaveReplyAsNote = { viewModel.saveGeminiReplyAsNote(it) },
            onRefreshSync = { viewModel.syncCanvas(silentOnSuccess = false) },
            onSyncWorkspace = launchWorkspaceSyncOrConnect,
            onOpenConnect = {
                viewModel.closeGeminiHelper()
                viewModel.openConnectScreen()
            },
            onToggleLiveScreen = toggleLiveScreenAssist,
            onScanLiveScreenNow = { ScreenAssistService.scanNow(context) },
            onCancelLiveScreenSolve = { ScreenAssistService.cancelSolve(context) },
            onCircleLiveScreenArea = { ScreenAssistService.openCirclePicker(context) },
            onVerifyReceiptAndUnlock = { option, note, phone, uri ->
                viewModel.verifyReceiptAndUnlock(option, note, phone, uri)
            },
            onClearReceiptScanError = { viewModel.clearReceiptScanFeedback() },
            onSubmitAiPaymentRequest = { option, note, phone, uri, paidWithCash ->
                viewModel.submitAiPaymentRequest(option, note, phone, uri, paidWithCash)
            },
            onClaimCircleTrial = { viewModel.claimCircleToSearchTrial() },
            onConsumeOpenToTopUp = { viewModel.consumeGeminiTopUpFlag() },
            onOpenAdminAiDialog = { viewModel.openAdminAiDialog() },
            onSelectModel = { viewModel.selectAiModel(it) },
            onSelectSourceMode = { viewModel.selectAiSourceMode(it) }
        )
    }

    // Full-screen Samsung One UI Widget Studio Overlay
    AnimatedVisibility(
        visible = showWidgetStudio,
        enter = fadeIn(tween(340, easing = DueTodayMotion.EaseElegant)) +
            slideInVertically(tween(380, easing = DueTodayMotion.EaseElegant)) { it / 14 },
        exit = fadeOut(tween(240, easing = DueTodayMotion.EaseInOutStandard)) +
            slideOutVertically(tween(260, easing = DueTodayMotion.EaseInOutStandard)) { it / 14 }
    ) {
        BackHandler {
            showWidgetStudio = false
        }
        WidgetStudioScreen(
            uiState = uiState,
            focusState = focusState,
            onExcludedGradeCoursesChange = { viewModel.setExcludedGradeCourseIds(it) },
            onDismiss = { showWidgetStudio = false }
        )
    }

    if (geminiState.showAdminAiDialog && geminiState.aiAccessStatus.isAdmin) {
        AdminAiAccessDialog(
            requests = geminiState.adminAiRequests,
            presenceUsers = geminiState.adminPresenceUsers,
            isLoading = geminiState.adminAiLoading,
            isPresenceLoading = geminiState.adminPresenceLoading,
            busyStudentUid = geminiState.adminAiBusyUid,
            errorMessage = geminiState.adminAiError,
            presenceErrorMessage = geminiState.adminPresenceError,
            needsEmailVerification = geminiState.adminNeedsEmailVerification,
            verificationEmailSent = geminiState.adminVerificationEmailSent,
            isSendingVerificationEmail = geminiState.adminSendingVerificationEmail,
            onSendVerificationEmail = { viewModel.sendAdminVerificationEmail() },
            onRefresh = { viewModel.refreshAdminPanel() },
            onMarkReviewed = { item -> viewModel.markStudentPaymentReviewed(item) },
            onApprovePlan = { item, plan -> viewModel.approveStudentAiAccess(item, plan) },
            onApproveTopUp = { item -> viewModel.approveStudentAiTopUp(item) },
            onResetUsage = { item -> viewModel.resetStudentAiUsage(item) },
            onRevokeAccess = { item -> viewModel.revokeStudentAiAccess(item) },
            onDeleteRequest = { item -> viewModel.deleteStudentAiRequest(item) },
            onClearRejectedRequests = { viewModel.deleteAllRejectedAiRequests() },
            onDismiss = { viewModel.closeAdminAiDialog() }
        )
    }

    if (showOverlayPermissionDialog) {
        AlertDialog(
            onDismissRequest = { showOverlayPermissionDialog = false },
            title = { Text(stringResource(R.string.gemini_live_screen_overlay_title)) },
            text = { Text(stringResource(R.string.gemini_live_screen_overlay_body)) },
            confirmButton = {
                Button(
                    onClick = {
                        showOverlayPermissionDialog = false
                        val intent = Intent(
                            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:${context.packageName}")
                        )
                        overlaySettingsLauncher.launch(intent)
                    }
                ) {
                    Text(stringResource(R.string.gemini_live_screen_overlay_settings))
                }
            },
            dismissButton = {
                TextButton(
                    onClick = {
                        showOverlayPermissionDialog = false
                        launchMediaProjectionRequest()
                    }
                ) {
                    Text(stringResource(R.string.gemini_live_screen_overlay_continue))
                }
            }
        )
    }
}

@Composable
private fun MainTabContent(
    pagerState: PagerState,
    tabOrder: List<AppTab>,
    tabEntranceVersions: List<Int>,
    jumpProgress: () -> Float,
    jumpDirection: Int,
    jumpTargetPage: Int,
    uiState: MainUiState,
    geminiState: GeminiStudyUiState,
    appUpdateState: AppUpdateUiState,
    viewModel: MainViewModel,
    onLaunchScheduleImport: () -> Unit,
    onConnectOrSyncWorkspace: () -> Unit,
    onOpenUpdateDownload: (String) -> Unit,
    onOpenWidgetStudio: () -> Unit,
    onSignOut: () -> Unit,
    onRequestToggleItem: (AcademicItemEntity) -> Unit,
    onRequestToggleNote: (PersonalNoteEntity) -> Unit,
    modifier: Modifier = Modifier
) {
    val todayListState = rememberSaveable(saver = LazyListState.Saver) { LazyListState() }
    val classesListState = rememberSaveable(saver = LazyListState.Saver) { LazyListState() }
    val dueDatesListState = rememberSaveable(saver = LazyListState.Saver) { LazyListState() }
    val focusListState = rememberSaveable(saver = LazyListState.Saver) { LazyListState() }
    val notesListState = rememberSaveable(saver = LazyListState.Saver) { LazyListState() }
    val accountListState = rememberSaveable(saver = LazyListState.Saver) { LazyListState() }

    HorizontalPager(
        state = pagerState,
        beyondViewportPageCount = 1,
        modifier = modifier
    ) { page ->
        val entranceKey = tabEntranceVersions.getOrElse(page) { 0 }
        CompositionLocalProvider(LocalTabEntranceKey provides entranceKey) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .graphicsLayer {
                        val pageOffset = (pagerState.currentPage - page) + pagerState.currentPageOffsetFraction
                        val absOffset = pageOffset.absoluteValue.coerceIn(0f, 1f)
                        val jp = jumpProgress()
                        if (jumpTargetPage == page && jp < 0.999f) {
                            alpha = jp
                            translationX = (1f - jp) * jumpDirection * 28.dp.toPx()
                            translationY = (1f - jp) * 12.dp.toPx()
                            val s = 0.984f + 0.016f * jp
                            scaleX = s
                            scaleY = s
                        } else if (absOffset > 0.001f) {
                            val eased = 1f - (1f - absOffset) * (1f - absOffset)
                            alpha = 1f - eased * 0.72f
                            val s = 1f - eased * 0.045f
                            scaleX = s
                            scaleY = s
                            translationY = eased * 20.dp.toPx()
                            translationX = pageOffset * size.width * 0.14f
                        }
                    }
            ) {
                when (tabOrder[page]) {
            AppTab.TODAY -> TodayScreen(
                uiState = uiState,
                appUpdateState = appUpdateState,
                onOpenUpdateDownload = onOpenUpdateDownload,
                onDismissUpdateBanner = { viewModel.dismissAppUpdateBanner() },
                onSyncNow = { viewModel.syncCanvas() },
                onOpenConnect = { viewModel.openConnectScreen() },
                onItemClick = { viewModel.openItemDetail(it) },
                onToggleComplete = onRequestToggleItem,
                onOpenScheduleTab = { viewModel.selectTab(AppTab.DUE_DATES) },
                onOpenClassesTab = { viewModel.selectTab(AppTab.CLASSES) },
                onAddClassClick = {
                    viewModel.selectClassDay(com.example.ui.util.DueDateFormatter.currentIsoDayOfWeek())
                    viewModel.openAddClassSheet()
                },
                onImportScheduleScreenshotClick = onLaunchScheduleImport,
                onEditClassClick = { viewModel.openEditClassSheet(it) },
                onOpenNotesTab = { viewModel.selectTab(AppTab.NOTES) },
                onAddNoteClick = { viewModel.openAddNoteSheet() },
                onEditNoteClick = { viewModel.openEditNoteSheet(it) },
                onToggleNoteComplete = onRequestToggleNote,
                onToggleNotePin = { viewModel.toggleNotePinned(it) },
                onCourseClick = { viewModel.openCourseInDueDates(it) },
                onOpenAccountTab = { viewModel.selectTab(AppTab.ACCOUNT) },
                onOpenGemini = { viewModel.openGeminiHelper() },
                onAnnouncementClick = { viewModel.openAnnouncementDetail(it) },
                onOpenAllAnnouncements = { viewModel.openAllAnnouncementsSheet() },
                onOpenWidgetStudio = onOpenWidgetStudio,
                listState = todayListState
            )

            AppTab.CLASSES -> ClassScheduleScreen(
                uiState = uiState,
                onSelectDay = { viewModel.selectClassDay(it) },
                onAddClassClick = { viewModel.openAddClassSheet() },
                onImportFromScreenshotClick = onLaunchScheduleImport,
                onEditClassClick = { viewModel.openEditClassSheet(it) },
                onToggleReminders = { viewModel.setClassRemindersEnabled(it) },
                onUpdateMorningSummary = { enabled, hour, minute ->
                    viewModel.setMorningSummary(enabled, hour, minute)
                },
                onSendTestReminder = { viewModel.sendTestClassReminder() },
                listState = classesListState
            )

            AppTab.DUE_DATES -> ScheduleScreen(
                uiState = uiState,
                onSearchChange = { viewModel.updateSearchQuery(it) },
                onSelectCourse = { viewModel.selectCourseFilter(it) },
                onSelectStatus = { viewModel.selectStatusFilter(it) },
                onSelectAttention = { viewModel.selectDueAttentionFilter(it) },
                onOpenCourseVisibility = { viewModel.openCourseVisibilitySheet() },
                onToggleCourseVisibleInAll = { viewModel.toggleCourseVisibleInDueAll(it) },
                onItemClick = { viewModel.openItemDetail(it) },
                onToggleComplete = onRequestToggleItem,
                onOpenConnect = { viewModel.openConnectScreen() },
                onSyncNow = { viewModel.syncCanvas() },
                listState = dueDatesListState
            )

            AppTab.FOCUS -> {
                val focusState by viewModel.focusState.collectAsStateWithLifecycle()
                FocusScreen(
                    uiState = uiState,
                    focusState = focusState,
                    onSelectMode = { viewModel.selectFocusMode(it) },
                    onStartOrResume = { viewModel.startOrResumeFocusTimer() },
                    onPause = { viewModel.pauseFocusTimer() },
                    onReset = { viewModel.resetFocusTimer() },
                    onSkipPhase = { viewModel.skipFocusPhase() },
                    onSelectPresetMinutes = { viewModel.setFocusPresetMinutes(it) },
                    onAdjustMinutes = { viewModel.adjustFocusMinutes(it) },
                    onLinkItem = { viewModel.linkFocusItem(it) },
                    onLinkNote = { viewModel.linkFocusNote(it) },
                    onSetCustomGoal = { viewModel.setCustomFocusGoal(it) },
                    onClearGoal = { viewModel.clearFocusGoal() },
                    onToggleSound = { viewModel.setFocusSoundEnabled(it) },
                    onToggleAutoBreak = { viewModel.setFocusAutoStartBreak(it) },
                    listState = focusListState
                )
            }

            AppTab.NOTES -> NotesScreen(
                uiState = uiState,
                onSelectFilter = { viewModel.selectNotesFilter(it) },
                onAddNoteClick = { viewModel.openAddNoteSheet() },
                onEditNoteClick = { viewModel.openEditNoteSheet(it) },
                onToggleComplete = onRequestToggleNote,
                onTogglePin = { viewModel.toggleNotePinned(it) },
                listState = notesListState
            )

            AppTab.ACCOUNT -> AccountCoursesScreen(
                uiState = uiState,
                geminiState = geminiState,
                appUpdateState = appUpdateState,
                onCheckForUpdates = { viewModel.checkForAppUpdates(manual = true) },
                onOpenUpdateDownload = onOpenUpdateDownload,
                onSyncNow = { viewModel.syncCanvas() },
                onSyncCloudNow = { viewModel.syncCloudNow() },
                onConnectOrSyncWorkspace = onConnectOrSyncWorkspace,
                onDisconnectWorkspace = { viewModel.disconnectGoogleWorkspaceSync() },
                onSignOut = onSignOut,
                onUpdateLink = { viewModel.openConnectScreen() },
                onDisconnect = { viewModel.disconnectCanvas() },
                onCourseClick = { viewModel.openCourseInDueDates(it) },
                onToggleShowCompleted = { viewModel.setShowCompletedInToday(it) },
                onUpdateAssignmentReminders = { enabled, leadHours ->
                    viewModel.setAssignmentReminderSettings(enabled, leadHours)
                },
                onOpenGeminiHelper = { viewModel.openGeminiHelper() },
                onOpenTopUp = { viewModel.openGeminiHelper(openTopUp = true) },
                onOpenAdminAiDialog = { viewModel.openAdminAiDialog() },
                onOpenWidgetStudio = onOpenWidgetStudio,
                onOpenCourseVisibility = { viewModel.openCourseVisibilitySheet(CourseVisibilityTab.DUE_DATES) },
                onOpenGradeVisibility = { viewModel.openCourseVisibilitySheet(CourseVisibilityTab.GRADES) },
                listState = accountListState
            )
                }
            }
        }
    }
}

private fun launchExternalUpdateDownload(
    context: android.content.Context,
    url: String,
    onError: () -> Unit
) {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    runCatching {
        context.startActivity(intent)
    }.onFailure {
        onError()
    }
}

@Composable
private fun FirebaseConfigMissingScreen() {
    Scaffold(
        modifier = Modifier.fillMaxSize(),
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets.safeDrawing
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(24.dp),
            contentAlignment = Alignment.Center
        ) {
            Surface(
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 520.dp)
                    .testTag("firebase_missing_card")
            ) {
                Column(
                    modifier = Modifier.padding(22.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = stringResource(R.string.firebase_missing_eyebrow),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.secondary
                    )
                    Text(
                        text = stringResource(R.string.firebase_missing_title),
                        style = MaterialTheme.typography.headlineSmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = stringResource(R.string.firebase_missing_body),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = stringResource(R.string.firebase_missing_steps),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.padding(14.dp)
                        )
                    }
                }
            }
        }
    }
}
