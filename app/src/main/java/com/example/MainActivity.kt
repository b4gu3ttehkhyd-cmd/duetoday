package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.EventNote
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Today
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.EventNote
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Today
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.ui.AppTab
import com.example.ui.MainUiState
import com.example.ui.MainViewModel
import com.example.ui.components.AddEditClassSheet
import com.example.ui.components.AssignmentDetailSheet
import com.example.ui.screens.AccountCoursesScreen
import com.example.ui.screens.ClassScheduleScreen
import com.example.ui.screens.ConnectScreen
import com.example.ui.screens.ScheduleScreen
import com.example.ui.screens.TodayScreen
import com.example.ui.theme.DueTodayTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            DueTodayTheme {
                DueTodayApp()
            }
        }
    }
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
        tab = AppTab.ACCOUNT,
        labelRes = R.string.nav_courses,
        selectedIcon = Icons.Filled.School,
        unselectedIcon = Icons.Outlined.School,
        testTag = "nav_tab_account"
    )
)

@Composable
fun DueTodayApp(
    viewModel: MainViewModel = viewModel()
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(uiState.snackbarMessage) {
        val msg = uiState.snackbarMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            viewModel.clearSnackbar()
        }
    }

    if (uiState.shouldShowConnectScreen) {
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
        return
    }

    // Secondary tabs return to Today on system back
    if (uiState.selectedTab != AppTab.TODAY) {
        BackHandler {
            viewModel.selectTab(AppTab.TODAY)
        }
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val useNavigationRail = maxWidth >= 600.dp

        Scaffold(
            modifier = Modifier.fillMaxSize(),
            containerColor = MaterialTheme.colorScheme.background,
            contentWindowInsets = WindowInsets.safeDrawing,
            snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
            bottomBar = {
                if (!useNavigationRail) {
                    NavigationBar(
                        containerColor = MaterialTheme.colorScheme.surface
                    ) {
                        appDestinations.forEach { dest ->
                            val selected = uiState.selectedTab == dest.tab
                            NavigationBarItem(
                                selected = selected,
                                onClick = { viewModel.selectTab(dest.tab) },
                                icon = {
                                    Icon(
                                        imageVector = if (selected) dest.selectedIcon else dest.unselectedIcon,
                                        contentDescription = stringResource(dest.labelRes)
                                    )
                                },
                                label = { Text(stringResource(dest.labelRes)) },
                                modifier = Modifier.testTag(dest.testTag)
                            )
                        }
                    }
                }
            },
            floatingActionButton = {
                if (uiState.selectedTab == AppTab.CLASSES) {
                    ExtendedFloatingActionButton(
                        onClick = { viewModel.openAddClassSheet() },
                        icon = {
                            Icon(
                                imageVector = Icons.Outlined.Add,
                                contentDescription = null
                            )
                        },
                        text = { Text(stringResource(R.string.classes_add_fab)) },
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                        modifier = Modifier.testTag("classes_add_fab")
                    )
                }
            }
        ) { innerPadding ->
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
            ) {
                if (useNavigationRail) {
                    NavigationRail(
                        containerColor = MaterialTheme.colorScheme.surface,
                        modifier = Modifier.fillMaxHeight()
                    ) {
                        appDestinations.forEach { dest ->
                            val selected = uiState.selectedTab == dest.tab
                            NavigationRailItem(
                                selected = selected,
                                onClick = { viewModel.selectTab(dest.tab) },
                                icon = {
                                    Icon(
                                        imageVector = if (selected) dest.selectedIcon else dest.unselectedIcon,
                                        contentDescription = stringResource(dest.labelRes)
                                    )
                                },
                                label = { Text(stringResource(dest.labelRes)) },
                                modifier = Modifier.testTag(dest.testTag)
                            )
                        }
                    }
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight(),
                    contentAlignment = Alignment.TopCenter
                ) {
                    MainTabContent(
                        uiState = uiState,
                        viewModel = viewModel,
                        modifier = Modifier
                            .fillMaxSize()
                            .widthIn(max = 840.dp)
                    )
                }
            }
        }
    }

    // Assignment Detail Bottom Sheet
    uiState.selectedDetailItem?.let { item ->
        AssignmentDetailSheet(
            item = item,
            onDismiss = { viewModel.closeItemDetail() },
            onToggleComplete = { viewModel.toggleItemCompleted(item) }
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
            onDelete = { session -> viewModel.deleteClassSession(session) }
        )
    }
}

@Composable
private fun MainTabContent(
    uiState: MainUiState,
    viewModel: MainViewModel,
    modifier: Modifier = Modifier
) {
    Crossfade(
        targetState = uiState.selectedTab,
        label = "main_tab_crossfade",
        modifier = modifier
    ) { tab ->
        when (tab) {
            AppTab.TODAY -> TodayScreen(
                uiState = uiState,
                onSyncNow = { viewModel.syncCanvas() },
                onOpenConnect = { viewModel.openConnectScreen() },
                onItemClick = { viewModel.openItemDetail(it) },
                onToggleComplete = { viewModel.toggleItemCompleted(it) },
                onOpenScheduleTab = { viewModel.selectTab(AppTab.DUE_DATES) },
                onOpenClassesTab = { viewModel.selectTab(AppTab.CLASSES) },
                onAddClassClick = {
                    viewModel.selectClassDay(com.example.ui.util.DueDateFormatter.currentIsoDayOfWeek())
                    viewModel.openAddClassSheet()
                },
                onEditClassClick = { viewModel.openEditClassSheet(it) }
            )

            AppTab.CLASSES -> ClassScheduleScreen(
                uiState = uiState,
                onSelectDay = { viewModel.selectClassDay(it) },
                onAddClassClick = { viewModel.openAddClassSheet() },
                onEditClassClick = { viewModel.openEditClassSheet(it) },
                onToggleReminders = { viewModel.setClassRemindersEnabled(it) },
                onUpdateMorningSummary = { enabled, hour, minute ->
                    viewModel.setMorningSummary(enabled, hour, minute)
                },
                onSendTestReminder = { viewModel.sendTestClassReminder() }
            )

            AppTab.DUE_DATES -> ScheduleScreen(
                uiState = uiState,
                onSearchChange = { viewModel.updateSearchQuery(it) },
                onSelectCourse = { viewModel.selectCourseFilter(it) },
                onSelectStatus = { viewModel.selectStatusFilter(it) },
                onItemClick = { viewModel.openItemDetail(it) },
                onToggleComplete = { viewModel.toggleItemCompleted(it) },
                onOpenConnect = { viewModel.openConnectScreen() }
            )

            AppTab.ACCOUNT -> AccountCoursesScreen(
                uiState = uiState,
                onSyncNow = { viewModel.syncCanvas() },
                onUpdateLink = { viewModel.openConnectScreen() },
                onDisconnect = { viewModel.disconnectCanvas() },
                onCourseClick = { viewModel.openCourseInDueDates(it) },
                onToggleShowCompleted = { viewModel.setShowCompletedInToday(it) }
            )
        }
    }
}
