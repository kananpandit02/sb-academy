package com.sbacademy.app.ui

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.sbacademy.app.data.local.BookmarkEntity
import com.sbacademy.app.data.local.PreferencesManager
import com.sbacademy.app.data.local.SavedAnswerEntity
import com.sbacademy.app.data.local.SbLocalDatabase
import com.sbacademy.app.data.model.AccessType
import com.sbacademy.app.data.model.AnnouncementItem
import com.sbacademy.app.data.model.ExamResultSummary
import com.sbacademy.app.data.model.LeaderboardTest
import com.sbacademy.app.data.model.PaymentSettings
import com.sbacademy.app.data.model.PaymentStatus
import com.sbacademy.app.data.model.PaymentSubmissionItem
import com.sbacademy.app.data.model.QuestionItem
import com.sbacademy.app.data.model.SeriesUnlockStatus
import com.sbacademy.app.data.model.StudentUser
import com.sbacademy.app.data.model.TestSeriesItem
import com.sbacademy.app.data.remote.GoogleAuthHelper
import com.sbacademy.app.data.remote.SupabaseClient
import com.sbacademy.app.data.repository.SampleData
import com.sbacademy.app.ui.theme.SbThemeMode
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class AppScreen {
    LOGIN, HOME, MY_TESTS, PAYMENTS, PROFILE,
    DETAIL, PAYMENT_QR, EXAM, RESULT, LEADERBOARD, ANNOUNCEMENTS, SUPPORT
}

data class SbUiState(
    val screen: AppScreen = AppScreen.HOME,
    val activeTab: AppScreen = AppScreen.HOME,
    val themeMode: SbThemeMode = SbThemeMode.AURORA_DARK,
    val language: String = "EN",
    val user: StudentUser = SampleData.defaultUser,
    val accessToken: String? = null,
    val isLiveConnected: Boolean = false,
    val accessFilter: AccessType = AccessType.FREE,
    val selectedCategory: String = "All",
    val searchQuery: String = "",
    val categories: List<String> = SampleData.categories,
    val seriesList: List<TestSeriesItem> = SampleData.series,
    val selectedSeriesId: String = "s-wbjee",
    val payments: List<PaymentSubmissionItem> = SampleData.payments,
    val paymentSettings: PaymentSettings = PaymentSettings(),
    val announcements: List<AnnouncementItem> = SampleData.announcements,
    val leaderboards: List<LeaderboardTest> = SampleData.leaderboards,
    val lbScope: String = "test",
    val lbTestIdx: Int = 0,
    // Streak & Daily Goal
    val streakDays: Int = 5,
    val dailyDone: Int = 1,
    val dailyGoal: Int = 2,
    // Exam state
    val currentAttemptId: String = "local-attempt-1",
    val currentExamTitle: String = "Algebra & Calculus Demo",
    val questions: List<QuestionItem> = SampleData.questions,
    val currentQuestionIdx: Int = 0,
    val answers: Map<String, Int> = emptyMap(),
    val markedForReview: Set<String> = emptySet(),
    val timerSecondsLeft: Int = 2700,
    val isOnline: Boolean = true,
    val fontSizeIdx: Int = 1,
    val bookmarkedIds: Set<String> = setOf("q2"),
    val lastResult: ExamResultSummary? = null,
    val toastMessage: String? = null,
    // In-app update state (powered by sb_v1_app_config)
    val updateVersionName: String? = null,
    val updateDownloadUrl: String? = null,
    val isForceUpdate: Boolean = false
)

class AppViewModel(app: Application) : AndroidViewModel(app) {
    private val prefs = PreferencesManager(app)
    private val localDao = SbLocalDatabase.getInstance(app).examLocalDao()
    private val supabase = SupabaseClient()

    private val _state = MutableStateFlow(
        SbUiState()
    )
    val state: StateFlow<SbUiState> = _state.asStateFlow()

    private var timerJob: Job? = null

    val googleEnabled = GoogleAuthHelper.isConfigured && supabase.isConfigured

    init {
        if (supabase.isConfigured) viewModelScope.launch {
            supabase.getRows("sb_v1_categories", "select=name&is_active=eq.true&order=sort_order,name")
                .mapCatching { body ->
                    val rows = org.json.JSONArray(body)
                    List(rows.length()) { rows.getJSONObject(it).getString("name") }
                }.onSuccess { names ->
                    _state.update { it.copy(categories = (listOf("All") + names).distinct(), isLiveConnected = true) }
                }
        }
        viewModelScope.launch {
            prefs.themeMode.collect { mode ->
                _state.update { it.copy(themeMode = mode) }
            }
        }
        viewModelScope.launch {
            prefs.language.collect { lang ->
                _state.update { it.copy(language = lang) }
            }
        }
        viewModelScope.launch {
            prefs.fontSizeIdx.collect { idx ->
                _state.update { it.copy(fontSizeIdx = idx) }
            }
        }
        viewModelScope.launch {
            val saved = localDao.getBookmarkedIds().toSet()
            if (saved.isNotEmpty()) {
                _state.update { it.copy(bookmarkedIds = saved) }
            }
        }
    }

    fun navigate(screen: AppScreen) {
        if (screen != AppScreen.EXAM) stopTimer()
        _state.update { cur ->
            val tab = if (screen in listOf(AppScreen.HOME, AppScreen.MY_TESTS, AppScreen.PAYMENTS, AppScreen.PROFILE)) {
                screen
            } else {
                cur.activeTab
            }
            cur.copy(screen = screen, activeTab = tab)
        }
    }

    fun showToast(msg: String) {
        _state.update { it.copy(toastMessage = msg) }
    }

    fun clearToast() {
        _state.update { it.copy(toastMessage = null) }
    }

    fun setTheme(mode: SbThemeMode) {
        viewModelScope.launch { prefs.setTheme(mode) }
        showToast("Theme: ${mode.label}")
    }

    fun setLanguage(lang: String) {
        viewModelScope.launch { prefs.setLanguage(lang) }
        showToast("Language: $lang")
    }

    fun cycleFontSize() {
        val next = (_state.value.fontSizeIdx + 1) % 3
        viewModelScope.launch { prefs.setFontSizeIdx(next) }
    }

    fun setCategory(cat: String) = _state.update { it.copy(selectedCategory = cat) }
    fun setAccessFilter(type: AccessType) = _state.update { it.copy(accessFilter = type) }
    fun setSearch(q: String) = _state.update { it.copy(searchQuery = q) }
    fun setLeaderboardScope(scope: String) = _state.update { it.copy(lbScope = scope) }
    fun setLeaderboardTestIdx(idx: Int) = _state.update { it.copy(lbTestIdx = idx) }
    fun toggleOnlineSim() {
        _state.update { it.copy(isOnline = !it.isOnline) }
        showToast(if (_state.value.isOnline) "Synced with server" else "Offline mode — answers saved locally")
    }

    fun openSeriesDetail(seriesId: String) {
        _state.update { it.copy(selectedSeriesId = seriesId, screen = AppScreen.DETAIL) }
    }

    fun openPaymentScreen(seriesId: String) {
        _state.update { it.copy(selectedSeriesId = seriesId, screen = AppScreen.PAYMENT_QR) }
    }

    fun openAnnouncements() {
        _state.update { cur ->
            cur.copy(
                announcements = cur.announcements.map { it.copy(unread = false) },
                screen = AppScreen.ANNOUNCEMENTS
            )
        }
    }

    fun signInWithGoogle(context: Context) {
        if (!googleEnabled) {
            _state.update {
                it.copy(
                    user = SampleData.defaultUser,
                    screen = AppScreen.HOME,
                    activeTab = AppScreen.HOME
                )
            }
            showToast("Signed in (preview mode). Add live keys in local.properties for real Google OAuth.")
            return
        }
        viewModelScope.launch {
            GoogleAuthHelper.signIn(context)
                .onSuccess { result ->
                    val tokenRes = supabase.signInWithGoogleIdToken(result.idToken)
                    val access = tokenRes.getOrNull()?.optString("access_token")
                    if (access.isNullOrBlank()) {
                        showToast("Supabase sign-in failed. Please try again.")
                        return@launch
                    }
                    _state.update {
                        it.copy(
                            user = result.user,
                            accessToken = access,
                            screen = AppScreen.HOME,
                            activeTab = AppScreen.HOME
                        )
                    }
                    showToast("Welcome, ${result.user.fullName}!")
                }
                .onFailure { err ->
                    showToast("Google Sign-In failed: ${err.localizedMessage ?: "Try again"}")
                }
        }
    }

    fun signOut() {
        stopTimer()
        _state.update { it.copy(screen = AppScreen.LOGIN, accessToken = null) }
    }

    fun submitPaymentProof(seriesId: String, utr: String, screenshotLabel: String) {
        val cleanUtr = utr.trim()
        if (cleanUtr.length < 6) {
            showToast("Enter a valid UTR / Reference number")
            return
        }
        if (_state.value.payments.any { it.utrNumber.equals(cleanUtr, ignoreCase = true) && it.status != PaymentStatus.REJECTED }) {
            showToast("This UTR number has already been submitted")
            return
        }
        val target = _state.value.seriesList.find { it.id == seriesId } ?: return
        val newItem = PaymentSubmissionItem(
            id = "pay-${System.currentTimeMillis()}",
            seriesId = seriesId,
            seriesTitle = target.title,
            amountInr = target.priceInr,
            utrNumber = cleanUtr,
            dateLabel = "Just now",
            status = PaymentStatus.PENDING,
            adminNote = if (screenshotLabel.isNotBlank()) "Proof ($screenshotLabel) waiting for Admin verification." else "Waiting for Admin verification."
        )
        _state.update { cur ->
            cur.copy(
                payments = listOf(newItem) + cur.payments,
                seriesList = cur.seriesList.map {
                    if (it.id == seriesId) it.copy(unlockStatus = SeriesUnlockStatus.PENDING) else it
                },
                activeTab = AppScreen.PAYMENTS,
                screen = AppScreen.PAYMENTS
            )
        }
        showToast("Proof submitted! Status: Pending Verification")
    }

    fun startExam(title: String, durationMinutes: Int = 45) {
        val attemptId = "attempt-${System.currentTimeMillis()}"
        _state.update {
            it.copy(
                currentAttemptId = attemptId,
                currentExamTitle = title,
                currentQuestionIdx = 0,
                answers = emptyMap(),
                markedForReview = emptySet(),
                timerSecondsLeft = durationMinutes * 60,
                screen = AppScreen.EXAM
            )
        }
        startTimer()
    }

    private fun startTimer() {
        stopTimer()
        timerJob = viewModelScope.launch {
            while (_state.value.screen == AppScreen.EXAM && _state.value.timerSecondsLeft > 0) {
                delay(1000)
                _state.update { it.copy(timerSecondsLeft = (it.timerSecondsLeft - 1).coerceAtLeast(0)) }
            }
        }
    }

    private fun stopTimer() {
        timerJob?.cancel()
        timerJob = null
    }

    fun selectAnswer(questionId: String, optionIndex: Int) {
        val attemptId = _state.value.currentAttemptId
        _state.update { it.copy(answers = it.answers + (questionId to optionIndex)) }
        viewModelScope.launch {
            localDao.upsertAnswer(
                SavedAnswerEntity(
                    attemptId = attemptId,
                    questionId = questionId,
                    selectedIndex = optionIndex,
                    markedForReview = questionId in _state.value.markedForReview,
                    synced = _state.value.isOnline
                )
            )
        }
    }

    fun toggleMarkForReview(questionId: String) {
        _state.update { cur ->
            val next = if (questionId in cur.markedForReview) cur.markedForReview - questionId else cur.markedForReview + questionId
            cur.copy(markedForReview = next)
        }
    }

    fun goToQuestion(idx: Int) {
        _state.update { it.copy(currentQuestionIdx = idx.coerceIn(0, it.questions.lastIndex)) }
    }

    fun toggleBookmark(questionId: String) {
        val currentlySaved = questionId in _state.value.bookmarkedIds
        _state.update { cur ->
            val next = if (currentlySaved) cur.bookmarkedIds - questionId else cur.bookmarkedIds + questionId
            cur.copy(bookmarkedIds = next)
        }
        viewModelScope.launch {
            if (currentlySaved) localDao.removeBookmark(questionId)
            else localDao.addBookmark(BookmarkEntity(questionId))
        }
        showToast(if (currentlySaved) "Removed from Saved" else "Saved to Mistake Notebook ★")
    }

    fun submitExam() {
        stopTimer()
        val cur = _state.value
        var correct = 0
        var wrong = 0
        var skipped = 0
        cur.questions.forEach { q ->
            val chosen = cur.answers[q.id]
            when {
                chosen == null -> skipped++
                chosen == q.correctIndex -> correct++
                else -> wrong++
            }
        }
        val elapsed = (45 * 60 - cur.timerSecondsLeft).coerceAtLeast(1)
        val timeLabel = "%02d:%02d".format(elapsed / 60, elapsed % 60)
        _state.update {
            it.copy(
                lastResult = ExamResultSummary(
                    testTitle = cur.currentExamTitle,
                    correct = correct,
                    wrong = wrong,
                    skipped = skipped,
                    total = cur.questions.size,
                    timeUsed = timeLabel
                ),
                dailyDone = (cur.dailyDone + 1).coerceAtMost(cur.dailyGoal),
                screen = AppScreen.RESULT
            )
        }
        showToast("Exam submitted & scored!")
    }

    fun submitSupportTicket(category: String, message: String) {
        if (message.trim().isEmpty()) {
            showToast("Please describe your issue first")
            return
        }
        showToast("Ticket sent ($category)! Admin will reply soon.")
    }

    fun dismissUpdateDialog() {
        if (!_state.value.isForceUpdate) {
            _state.update { it.copy(updateVersionName = null, updateDownloadUrl = null) }
        }
    }

    fun shareApp(context: Context) {
        val version = _state.value.updateVersionName ?: com.sbacademy.app.BuildConfig.VERSION_NAME
        val downloadUrl = _state.value.updateDownloadUrl
            ?.takeIf { it.isNotBlank() }
            ?: "https://github.com/kananpandit02/sb-academy/releases/latest"
        val text = buildString {
            appendLine("🚀 Download SΣB Academy v$version")
            appendLine("Beyond the Blackboard. Beyond Boundaries.")
            appendLine()
            appendLine("Direct APK Download:")
            append(downloadUrl)
        }
        val intent = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(android.content.Intent.EXTRA_SUBJECT, "SΣB Academy v$version — Direct APK Download")
            putExtra(android.content.Intent.EXTRA_TEXT, text)
        }
        context.startActivity(android.content.Intent.createChooser(intent, "Share SΣB Academy App"))
    }

    fun checkForUpdate(manualCheck: Boolean = false) {
        viewModelScope.launch {
            if (!supabase.isConfigured) {
                if (manualCheck) showToast("You are on the latest version (v1.0.0)")
                return@launch
            }
            supabase.fetchAppConfig()
                .onSuccess { cfg ->
                    if (cfg == null) {
                        if (manualCheck) showToast("You are on the latest version (v1.0.0)")
                        return@onSuccess
                    }
                    val minCode = cfg.optInt("min_version_code", 1)
                    val latestName = cfg.optString("latest_version_name", "1.0.0")
                    val apkUrl = if (cfg.isNull("apk_download_url")) "" else cfg.optString("apk_download_url")
                    val currentCode = com.sbacademy.app.BuildConfig.VERSION_CODE
                    if (minCode > currentCode && apkUrl.isNotBlank()) {
                        _state.update {
                            it.copy(
                                updateVersionName = latestName,
                                updateDownloadUrl = apkUrl,
                                isForceUpdate = true
                            )
                        }
                    } else if (manualCheck) {
                        showToast("You are on the latest version (v$latestName)")
                    }
                }
                .onFailure {
                    if (manualCheck) showToast("Could not check updates right now. Please try again.")
                }
        }
    }
}
