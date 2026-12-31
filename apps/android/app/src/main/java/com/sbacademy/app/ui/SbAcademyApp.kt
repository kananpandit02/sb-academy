package com.sbacademy.app.ui

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.view.WindowManager
import androidx.activity.compose.BackHandler
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import com.sbacademy.app.ui.screens.VideoLibraryScreen
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.sbacademy.app.data.model.PaymentStatus
import com.sbacademy.app.ui.components.FloatingGlassBottomNav
import com.sbacademy.app.ui.components.SbLoadingOverlay
import com.sbacademy.app.ui.components.SbSideDrawerContent
import com.sbacademy.app.ui.components.SbSplashScreen
import com.sbacademy.app.ui.components.SbTopBar
import com.sbacademy.app.ui.screens.AnnouncementsScreen
import com.sbacademy.app.ui.screens.ExamScreen
import com.sbacademy.app.ui.screens.HomeScreen
import com.sbacademy.app.ui.screens.LeaderboardScreen
import com.sbacademy.app.ui.screens.LoginScreen
import com.sbacademy.app.ui.screens.MyTestsScreen
import com.sbacademy.app.ui.screens.PaymentQrScreen
import com.sbacademy.app.ui.screens.PaymentsStatusScreen
import com.sbacademy.app.ui.screens.ProfileScreen
import com.sbacademy.app.ui.screens.ResultScreen
import com.sbacademy.app.ui.screens.SeriesDetailScreen
import com.sbacademy.app.ui.screens.SupportScreen
import com.sbacademy.app.ui.theme.LocalSbPalette
import com.sbacademy.app.ui.theme.SbAcademyTheme
import kotlinx.coroutines.launch

@Composable
fun SbAcademyApp(vm: AppViewModel = viewModel()) {
    val state by vm.state.collectAsState()
    val owner = LocalLifecycleOwner.current
    LaunchedEffect(owner, state.user.id) {
        if (state.user.id.isNotBlank()) {
            owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { vm.trackPresence() }
        }
    }
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var exitExamDialogOpen by remember { mutableStateOf(false) }
    var devDialogOpen by remember { mutableStateOf(false) }

    // Proper Android hardware/gesture Back button handling (no accidental app exit!)
    val shouldHandleBack = drawerState.isOpen ||
        devDialogOpen ||
        !state.updateVersionName.isNullOrBlank() ||
        state.screen !in listOf(AppScreen.HOME, AppScreen.LOGIN)

    BackHandler(enabled = shouldHandleBack) {
        when {
            drawerState.isOpen -> scope.launch { drawerState.close() }
            devDialogOpen -> devDialogOpen = false
            !state.updateVersionName.isNullOrBlank() -> vm.dismissUpdateDialog()
            state.screen == AppScreen.EXAM -> exitExamDialogOpen = true
            state.screen == AppScreen.PAYMENT_QR -> vm.navigate(AppScreen.DETAIL)
            state.screen == AppScreen.LEADERBOARD -> vm.navigate(state.boardOrigin)
            state.screen in listOf(
                AppScreen.DETAIL, AppScreen.RESULT, AppScreen.ANNOUNCEMENTS, AppScreen.SUPPORT
            ) -> vm.navigate(state.activeTab)
            state.screen in listOf(
                AppScreen.MY_TESTS, AppScreen.PAYMENTS, AppScreen.PROFILE
            ) -> vm.navigate(AppScreen.HOME)
        }
    }

    // Toast feedback
    LaunchedEffect(state.toastMessage) {
        val msg = state.toastMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            vm.clearToast()
        }
    }

    // Exam Focus Security: FLAG_SECURE (screenshot block) + KEEP_SCREEN_ON
    DisposableEffect(state.screen) {
        val window = (context as? Activity)?.window
        if (state.screen == AppScreen.EXAM) {
            window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window?.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        onDispose {
            window?.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    SbAcademyTheme(mode = state.themeMode) {
        val p = LocalSbPalette.current
        val unreadAnnouncements = state.announcements.count { it.unread }
        val hasPendingPayment = state.payments.any { it.status == PaymentStatus.PENDING }

        ModalNavigationDrawer(
            drawerState = drawerState,
            gesturesEnabled = state.screen !in listOf(AppScreen.LOGIN, AppScreen.EXAM),
            drawerContent = {
                SbSideDrawerContent(
                    hiddenSections = state.hiddenSections,
                    user = state.user,
                    onNavigate = { target ->
                        scope.launch { drawerState.close() }
                        vm.navigate(target)
                    },
                    onFilterAccess = { access ->
                        scope.launch { drawerState.close() }
                        vm.setAccessFilter(access)
                        vm.navigate(AppScreen.HOME)
                    },
                    onShareApp = {
                        scope.launch { drawerState.close() }
                        vm.shareApp(context)
                    },
                    onContactDeveloper = {
                        scope.launch { drawerState.close() }
                        devDialogOpen = true
                    },
                    onCheckForUpdate = {
                        scope.launch { drawerState.close() }
                        vm.checkForUpdate(manualCheck = true)
                    },
                    onSignOut = {
                        scope.launch { drawerState.close() }
                        vm.signOut()
                    }
                )
            }
        ) {
            Scaffold(
                containerColor = p.bg,
                snackbarHost = { SnackbarHost(snackbarHostState) },
                modifier = Modifier
                    .fillMaxSize()
                    .background(p.bg)
                    .statusBarsPadding()
                    .navigationBarsPadding()
            ) { innerPadding ->
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                        .background(p.bg)
                ) {
                    val showTopBar = state.screen !in listOf(AppScreen.LOGIN, AppScreen.EXAM)
                    val showBack = state.screen in listOf(
                        AppScreen.DETAIL, AppScreen.PAYMENT_QR, AppScreen.RESULT,
                        AppScreen.LEADERBOARD, AppScreen.ANNOUNCEMENTS, AppScreen.SUPPORT, AppScreen.VIDEOS
                    )
                    val topTitle = when (state.screen) {
                        AppScreen.HOME -> "SΣB Academy"
                        AppScreen.MY_TESTS -> "My Tests"
                        AppScreen.PAYMENTS -> "Payments & Status"
                        AppScreen.PROFILE -> "Profile"
                        AppScreen.DETAIL -> state.seriesList.find { it.id == state.selectedSeriesId }?.category?.plus(" Series") ?: "Series"
                        AppScreen.PAYMENT_QR -> "Pay via UPI QR"
                        AppScreen.RESULT -> "Result & Analytics"
                        AppScreen.LEADERBOARD -> "Leaderboard"
                        AppScreen.ANNOUNCEMENTS -> "Announcements"
                        AppScreen.SUPPORT -> "Help & Support"
                        AppScreen.VIDEOS -> "Video Classes"
                        else -> "SΣB Academy"
                    }

                    if (showTopBar) {
                        SbTopBar(
                            title = topTitle,
                            user = state.user,
                            unreadCount = unreadAnnouncements,
                            showAnnouncements = "announcements_banner" !in state.hiddenSections,
                            showBack = showBack,
                            onBack = {
                                val dest = when (state.screen) {
                                    AppScreen.PAYMENT_QR -> AppScreen.DETAIL
                                    AppScreen.LEADERBOARD -> state.boardOrigin
                                    else -> state.activeTab
                                }
                                vm.navigate(dest)
                            },
                            onOpenDrawer = { scope.launch { drawerState.open() } },
                            onOpenAnnouncements = { vm.openAnnouncements() },
                            onOpenProfile = { vm.navigate(AppScreen.PROFILE) }
                        )
                    }

                    Box(modifier = Modifier.weight(1f)) {
                        AnimatedContent(
                            targetState = state.screen,
                            transitionSpec = {
                                (fadeIn(tween(200)) + slideInVertically(tween(220)) { it / 32 })
                                    .togetherWith(fadeOut(tween(130)))
                            },
                            label = "screenTransition"
                        ) { targetScreen ->
                            when (targetScreen) {
                                AppScreen.LOGIN -> LoginScreen(vm, signingIn = state.signingIn)
                                AppScreen.HOME -> HomeScreen(state, vm)
                                AppScreen.MY_TESTS -> MyTestsScreen(state, vm)
                                AppScreen.PAYMENTS -> PaymentsStatusScreen(state, vm)
                                AppScreen.PROFILE -> ProfileScreen(state, vm)
                                AppScreen.DETAIL -> SeriesDetailScreen(state, vm)
                                AppScreen.PAYMENT_QR -> PaymentQrScreen(state, vm)
                                AppScreen.EXAM -> ExamScreen(state, vm)
                                AppScreen.RESULT -> ResultScreen(state, vm)
                                AppScreen.LEADERBOARD -> LeaderboardScreen(state, vm)
                                AppScreen.ANNOUNCEMENTS -> AnnouncementsScreen(state)
                                AppScreen.SUPPORT -> SupportScreen(vm)
                                AppScreen.VIDEOS -> VideoLibraryScreen(state)
                            }
                        }
                    }

                    val showBottomNav = state.screen !in listOf(AppScreen.LOGIN, AppScreen.EXAM, AppScreen.PAYMENT_QR)
                    if (showBottomNav) {
                        FloatingGlassBottomNav(
                            activeTab = state.activeTab,
                            currentScreen = state.screen,
                            hasPendingPayment = hasPendingPayment,
                            onSelect = { vm.navigate(it) }
                        )
                    }
                }
            }

            // Dedicated Contact Developer Dialog
            if (devDialogOpen) {
                AlertDialog(
                    onDismissRequest = { devDialogOpen = false },
                    title = { Text("Contact Developer") },
                    text = {
                        Text(
                            "Kanan Pandit\nApp & Web Developer • SΣB Academy v${com.sbacademy.app.BuildConfig.VERSION_NAME}\n\nEmail: kananpandit02@gmail.com\n\nFor bugs, technical issues, or app updates, reach out directly."
                        )
                    },
                    confirmButton = {
                        TextButton(onClick = {
                            devDialogOpen = false
                            val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:kananpandit02@gmail.com?subject=SB%20Academy%20App"))
                            runCatching { context.startActivity(intent) }
                                .onFailure {
                                    clipboard.setText(AnnotatedString("kananpandit02@gmail.com"))
                                    vm.showToast("Email copied: kananpandit02@gmail.com")
                                }
                        }) { Text("Email Developer") }
                    },
                    dismissButton = {
                        TextButton(onClick = {
                            clipboard.setText(AnnotatedString("kananpandit02@gmail.com"))
                            vm.showToast("Email copied: kananpandit02@gmail.com")
                            devDialogOpen = false
                        }) { Text("Copy Email") }
                    }
                )
            }

            // Confirm Exit Exam Dialog (prevents accidental back-press loss)
            if (exitExamDialogOpen) {
                AlertDialog(
                    onDismissRequest = { exitExamDialogOpen = false },
                    title = { Text("Leave Exam?") },
                    text = { Text("Your selected answers are saved locally on this device. Are you sure you want to leave?") },
                    confirmButton = {
                        TextButton(onClick = {
                            exitExamDialogOpen = false
                            vm.navigate(state.activeTab)
                        }) { Text("Leave") }
                    },
                    dismissButton = {
                        TextButton(onClick = { exitExamDialogOpen = false }) { Text("Stay") }
                    }
                )
            }

            // In-App Update Popup (from sb_v1_app_config)
            val updateVersion = state.updateVersionName
            if (!updateVersion.isNullOrBlank()) {
                AlertDialog(
                    onDismissRequest = { vm.dismissUpdateDialog() },
                    title = { Text("New Update Available (v$updateVersion)") },
                    text = {
                        Text(
                            if (state.isForceUpdate) "A required update is available. Please install the latest APK to continue."
                            else "A newer version of SΣB Academy is ready with improvements."
                        )
                    },
                    confirmButton = {
                        TextButton(onClick = {
                            val url = state.updateDownloadUrl
                            if (!url.isNullOrBlank()) {
                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                            }
                            vm.dismissUpdateDialog()
                        }) {
                            Text("Download Update")
                        }
                    },
                    dismissButton = if (!state.isForceUpdate) {
                        { TextButton(onClick = { vm.dismissUpdateDialog() }) { Text("Later") } }
                    } else null
                )
            }

            // Global smooth loading overlay (Google Sign-In, Exam start/submit, Payment upload)
            val busyMsg = state.busyMessage
            if (!busyMsg.isNullOrBlank()) {
                SbLoadingOverlay(message = busyMsg)
            }

            // Animated Aurora Splash Screen on launch
            if (state.showSplash) {
                SbSplashScreen()
            }
        }
    }
}
