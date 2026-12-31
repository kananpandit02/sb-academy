package com.sbacademy.app.ui

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.sbacademy.app.data.local.PreferencesManager
import com.sbacademy.app.data.local.SavedAnswerEntity
import com.sbacademy.app.data.local.SbLocalDatabase
import com.sbacademy.app.data.local.SecureSessionStore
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
import com.sbacademy.app.data.model.TestPaperItem
import com.sbacademy.app.data.remote.StudentSession
import com.sbacademy.app.data.remote.ApiFailure
import com.sbacademy.app.data.repository.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.isActive
import org.json.JSONObject
import org.json.JSONArray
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
    DETAIL, PAYMENT_QR, EXAM, RESULT, LEADERBOARD, ANNOUNCEMENTS, SUPPORT, VIDEOS
}

data class AcademyLesson(val id: String, val title: String, val group: String, val packages: List<String>)
data class VideoPackage(val count: Int, val days: Int, val owned: Boolean, val expiresAt: String)

data class SbUiState(
    val hiddenSections: Set<String> = emptySet(),
    val studyStreak: Int? = null,
    val boardOrigin: AppScreen = AppScreen.HOME,
    val supportPhone: String = "",
    val supportEmail: String = "",
    val lessons: List<AcademyLesson> = emptyList(),
    val videoPackages: Map<String, VideoPackage> = emptyMap(),
    val screen: AppScreen = AppScreen.LOGIN,
    val activeTab: AppScreen = AppScreen.HOME,
    val themeMode: SbThemeMode = SbThemeMode.AURORA_DARK,
    val language: String = "EN",
    val user: StudentUser = StudentUser("", "", ""),
    val papers: List<TestPaperItem> = emptyList(),
    val results: Map<String, ExamResultSummary> = emptyMap(),
    val tickets: List<String> = emptyList(),
    val loading: Boolean = false,
    val submitting: Boolean = false,
    val signingIn: Boolean = false,
    val showSplash: Boolean = true,
    val busyMessage: String? = null,
    val positive: Double = 4.0,
    val negative: Double = 1.0,
    val isLiveConnected: Boolean = false,
    val accessFilter: AccessType = AccessType.FREE,
    val selectedCategory: String = "All",
    val searchQuery: String = "",
    val categories: List<String> = emptyList(),
    val seriesList: List<TestSeriesItem> = emptyList(),
    val selectedSeriesId: String = "",
    val payments: List<PaymentSubmissionItem> = emptyList(),
    val paymentSettings: PaymentSettings = PaymentSettings(),
    val announcements: List<AnnouncementItem> = emptyList(),
    val leaderboards: List<LeaderboardTest> = emptyList(),

    val lbTestIdx: Int = 0,

    // Exam state
    val currentAttemptId: String = "",
    val currentExamTitle: String = "",
    val questions: List<QuestionItem> = emptyList(),
    val currentQuestionIdx: Int = 0,
    val answers: Map<String, Int> = emptyMap(),
    val markedForReview: Set<String> = emptySet(),

    val fontSizeIdx: Int = 1,
    val bookmarkedIds: Set<String> = emptySet(),
    val lastResult: ExamResultSummary? = null,
    val toastMessage: String? = null,
    // In-app update state (powered by sb_v1_app_config)
    val updateVersionName: String? = null,
    val updateDownloadUrl: String? = null,
    val isForceUpdate: Boolean = false,
    val latestVersionName: String? = null,
    val latestApkUrl: String? = null
)

class AppViewModel(app: Application) : AndroidViewModel(app) {
    private val prefs = PreferencesManager(app)
    private val sessionStore = SecureSessionStore(app)
    private val localDao = SbLocalDatabase.getInstance(app).examLocalDao()
    private val supabase = SupabaseClient()

    private val _state = MutableStateFlow(
        SbUiState()
    )
    val state: StateFlow<SbUiState> = _state.asStateFlow()

    private var timerJob: Job? = null

    val googleEnabled = GoogleAuthHelper.isConfigured && supabase.isConfigured

    init {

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
            restoreSavedSession()
            delay(850L)
            _state.update { it.copy(showSplash = false) }
        }
        // Silently check sb_v1_app_config on launch so old APKs get notified automatically.
        checkForUpdate(manualCheck = false)

    }

    fun trackClick(eventKey: String) {
        val active = session ?: return
        val clean = eventKey.trim().lowercase().take(80)
        if (clean.isEmpty()) return
        viewModelScope.launch {
            runCatching {
                active.post(
                    "rpc/sb_v1_track_click",
                    JSONObject().put("p_event_key", clean).put("p_platform", "android")
                )
            }
        }
    }

    fun navigate(screen: AppScreen) {
        if (screen == AppScreen.LOGIN) return signOut()
        if (session == null) return
        if (screen == AppScreen.ANNOUNCEMENTS) return openAnnouncements()
        if (screen == AppScreen.LEADERBOARD) loadBoard()
        if (screen in listOf(AppScreen.HOME, AppScreen.PAYMENTS, AppScreen.MY_TESTS, AppScreen.SUPPORT)) refresh()
        if (screen != AppScreen.EXAM) stopTimer()
        _state.update { cur ->
            val tab = if (screen in listOf(AppScreen.HOME, AppScreen.MY_TESTS, AppScreen.PAYMENTS, AppScreen.PROFILE)) {
                screen
            } else {
                cur.activeTab
            }
            val origin = when {
                screen != AppScreen.LEADERBOARD || cur.screen == AppScreen.LEADERBOARD -> cur.boardOrigin
                cur.screen == AppScreen.RESULT -> AppScreen.RESULT
                else -> cur.activeTab
            }
            cur.copy(screen = screen, activeTab = tab, boardOrigin = origin)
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


    fun openSeriesDetail(seriesId: String) {
        trackClick("open_series")
        _state.update { it.copy(selectedSeriesId = seriesId, screen = AppScreen.DETAIL) }
    }

    fun openPaymentScreen(seriesId: String) {
        if (state.value.paymentSettings.upiId.isBlank() || !state.value.isLiveConnected || state.value.seriesList.none { it.id == seriesId && it.priceInr > 0 && it.unlockStatus == SeriesUnlockStatus.LOCKED }) return showToast("Payments are not configured. Contact support.")
        trackClick("open_payment")
        _state.update { it.copy(selectedSeriesId = seriesId, screen = AppScreen.PAYMENT_QR) }
    }

    fun openAnnouncements() {
        trackClick("open_announcements")
        _state.update { cur ->
            cur.copy(
                announcements = cur.announcements.map { it.copy(unread = false) },
                screen = AppScreen.ANNOUNCEMENTS
            )
        }
    }

    private var session: StudentSession? = null
    private val countdown = MutableStateFlow(0)
    val seconds = countdown.asStateFlow()
    private val running = mutableSetOf<String>()
    private var currentTest = ""
    private var boardJob: Job? = null

    private fun request(key: String, action: suspend (StudentSession) -> Unit) {
        val active = session ?: return
        if (!running.add(key)) return
        val label = when (key) {
            "start" -> "Opening your exam…"
            "submit" -> "Submitting & scoring…"
            "proof" -> "Uploading payment proof…"
            "ticket" -> "Sending support request…"
            else -> null
        }
        if (label != null) _state.update { it.copy(busyMessage = label) }
        viewModelScope.launch {
            try {
                action(active)
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                if (active === session) showToast(when {
                    e is ApiFailure && e.status == 401 -> "Session expired. Sign out and sign in again."
                    e is ApiFailure && e.status == 409 -> "Duplicate entry. Refresh and check payment history."
                    key == "proof" && e is IllegalArgumentException -> "Choose a JPG, PNG or WebP up to 5 MB."
                    key == "start" -> "Cannot open test. Check the schedule, access and your connection."
                    key == "submit" -> "Submission not confirmed. Retry before expiry or check My Tests."
                    else -> "Could not complete request. Check your connection and retry."
                })
            } finally {
                running.remove(key)
                if (label != null) _state.update { it.copy(busyMessage = null) }
            }
        }
    }

    fun signInWithGoogle(context: Context) {
        if (!googleEnabled || !running.add("login")) return
        _state.update { it.copy(signingIn = true, busyMessage = "Signing in with Google…") }
        viewModelScope.launch {
            try {
                val google = GoogleAuthHelper.signIn(context).getOrThrow()
                _state.update { it.copy(busyMessage = "Connecting to SΣB Academy…") }
                val auth = supabase.signInWithGoogleIdToken(google.idToken).getOrThrow()
                val active = StudentSession(supabase, auth) { sessionStore.updateAuth(it) }
                if (!allowed(active)) {
                    showToast("Student access is restricted. Contact the academy.")
                    runCatching { active.logout() }
                    return@launch
                }
                val resolvedUser = google.user.copy(id = active.uid)
                sessionStore.saveSession(auth, resolvedUser)
                session = active
                _state.update { it.copy(user = resolvedUser, screen = AppScreen.HOME, loading = true) }
                refresh()
            } catch (e: Exception) {
                showToast("Google sign-in did not complete. Please retry.")
            } finally {
                running.remove("login")
                _state.update { it.copy(signingIn = false, busyMessage = null) }
            }
        }
    }

    private suspend fun allowed(active: StudentSession): Boolean =
        active.post("rpc/sb_v1_presence", JSONObject()).trim().toBooleanStrict()

    // Called only while the activity is visible. Network failures do not end an exam.
    suspend fun trackPresence() {
        val active = session ?: return
        while (session === active) {
            val access = try {
                allowed(active)
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                null
            }
            if (session !== active) return
            if (access == false) {
                signOut()
                showToast("Student access is restricted. Contact the academy.")
                return
            }
            delay(90_000L)
        }
    }

    private suspend fun restoreSavedSession() {
        val saved = withContext(Dispatchers.IO) { sessionStore.loadSession() } ?: return
        val (auth, savedUser) = saved
        val active = runCatching {
            StudentSession(supabase, auth) { sessionStore.updateAuth(it) }
        }.getOrNull() ?: run {
            sessionStore.clearSession()
            return
        }
        val access = try {
            allowed(active)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (e: ApiFailure) {
            if (e.status == 401 || e.status == 403) {
                sessionStore.clearSession()
                return
            }
            null
        } catch (_: Exception) {
            null
        }
        if (access == false) {
            sessionStore.clearSession()
            runCatching { active.logout() }
            showToast("Student access is restricted. Contact the academy.")
            return
        }
        session = active
        _state.update { it.copy(user = savedUser.copy(id = active.uid), screen = AppScreen.HOME, loading = true) }
        refresh()
    }

    fun signOut() {
        val old = session
        session = null
        sessionStore.clearSession()
        stopTimer()
        boardJob?.cancel()
        _state.update { SbUiState(themeMode = it.themeMode, fontSizeIdx = it.fontSizeIdx, language = it.language) }
        if (old != null) viewModelScope.launch { runCatching { old.logout() } }
    }

    private var refreshJob: Job? = null
    fun refresh() {
        val active = session ?: return
        refreshJob?.cancel()
        refreshJob = viewModelScope.launch {
            launch {
                val display = runCatching {
                    JSONObject(active.post("rpc/sb_student_display", JSONObject()))
                }.getOrNull()
                if (display != null && isActive && session === active) {
                    val phone = display.value("support_whatsapp").filter { it in '0'..'9' }
                    val email = display.value("support_email").trim()
                    _state.update { it.copy(
                        hiddenSections = display.optJSONArray("hidden")?.strings().orEmpty().toSet(),
                        studyStreak = display.optInt("streak"),
                        supportPhone = phone.takeIf { number -> number.matches(Regex("[1-9][0-9]{7,14}")) }.orEmpty(),
                        supportEmail = email.takeIf { address -> android.util.Patterns.EMAIL_ADDRESS.matcher(address).matches() }.orEmpty()
                    ) }
                }
            }
            launch {
                val videos = runCatching {
                    val raw = active.post("rpc/sb_video_home", JSONObject())
                    withContext(Dispatchers.Default) {
                        val validId = Regex("[A-Za-z0-9_-]{11}")
                        val home = JSONObject(raw)
                        val access = home.rows("access").associateBy { it.getString("package_id") }
                        val offers = home.rows("catalog").associate { item ->
                            val id = item.getString("id")
                            id to VideoPackage(item.getInt("count"), item.getInt("days"), id in access,
                                access[id]?.value("expires_at").orEmpty())
                        }
                        val lessons = home.rows("videos").filter { validId.matches(it.optString("id")) }.flatMap { video ->
                            video.rows("placements").map { path ->
                                val group = listOf("grade", "category", "chapter").joinToString(" › ") { path.getString(it) }
                                AcademyLesson(video.getString("id"), video.getString("title"), group, video.getJSONArray("packages").strings())
                            }
                        }.distinct()
                        lessons to offers
                    }
                }.getOrNull()
                if (isActive && session === active) _state.update {
                    it.copy(lessons = videos?.first.orEmpty(), videoPackages = videos?.second.orEmpty())
                }
            }
            _state.update { it.copy(loading = true) }
            val data = runCatching {
                val json = active.post("rpc/sb_v1_student_home", JSONObject())
                withContext(Dispatchers.Default) { StudentHome(JSONObject(json)) }
            }
            if (!isActive || session !== active) return@launch
            data.onSuccess { h ->
                _state.update { it.copy(loading = false, isLiveConnected = true,
                    categories = h.categories, seriesList = h.series, papers = h.papers, results = h.results,
                    payments = h.payments, paymentSettings = h.settings, announcements = h.notices,
                    leaderboards = h.boards, tickets = h.tickets, bookmarkedIds = h.bookmarks,
                    selectedCategory = it.selectedCategory.takeIf { c -> c in h.categories } ?: "All") }
                if (state.value.screen == AppScreen.LEADERBOARD) loadBoard()
            }.onFailure {
                _state.update { it.copy(isLiveConnected = false, loading = false) }
                showToast("Refresh failed. Tap Refresh to retry.")
            }
        }
    }

    fun submitPaymentProof(seriesId: String, utr: String, uri: android.net.Uri?) {
        if (uri == null || !utr.matches(Regex("[0-9]{12}"))) return showToast("Attach proof and enter a 12-digit UTR")
        val target = state.value.seriesList.find { it.id == seriesId } ?: return
        if (state.value.paymentSettings.upiId.isBlank() || target.unlockStatus != SeriesUnlockStatus.LOCKED) return
        request("proof") { active ->
            showToast("Uploading proof…")
            val path = active.upload(getApplication<Application>().contentResolver, uri)
            if (active !== session) return@request
            active.post("sb_v1_payment_submissions", JSONObject().put("student_id", active.uid)
                .put("series_id", seriesId).put("amount_inr", target.priceInr)
                .put("utr_number", utr).put("screenshot_path", path))
            if (active === session) {
                navigate(AppScreen.PAYMENTS)
                showToast("Submitted for verification")
            }
        }
    }

    fun startExam(test: TestPaperItem) {
        trackClick("start_exam")
        request("start") { active ->
            val before = android.os.SystemClock.elapsedRealtime()
            val body = active.post("rpc/sb_v1_start_attempt", JSONObject().put("p_test_id", test.id))
            val data = withContext(Dispatchers.Default) { JSONObject(body) }
            val id = data.getString("attempt_id")
            val saved = localDao.getAnswersForAttempt(id)
            val questions = withContext(Dispatchers.Default) {
                data.rows("questions").map {
                    QuestionItem(it.getString("id"), it.getString("topic"), it.getString("prompt"),
                        it.getJSONArray("options").strings(), -1, "")
                }
            }
            require(questions.isNotEmpty())
            if (session !== active || state.value.screen != AppScreen.DETAIL || state.value.selectedSeriesId != test.seriesId) return@request
            currentTest = test.id
            val deadline = before + data.getLong("seconds_left") * 1000L
            _state.update { it.copy(currentAttemptId = id, currentExamTitle = test.title,
                questions = questions, currentQuestionIdx = 0, positive = data.getDouble("positive_marks"),
                negative = data.getDouble("negative_marks"), submitting = false, lastResult = null,
                answers = saved.mapNotNull { a -> a.selectedIndex?.let { a.questionId to it } }.toMap(),
                markedForReview = saved.filter { a -> a.markedForReview }.map { a -> a.questionId }.toSet(),
                screen = AppScreen.EXAM) }
            stopTimer()
            timerJob = viewModelScope.launch {
                while (isActive && state.value.screen == AppScreen.EXAM) {
                    val left = ((deadline - android.os.SystemClock.elapsedRealtime() + 999) / 1000).toInt().coerceAtLeast(0)
                    countdown.value = left
                    // Reserve network time. The database enforces the actual deadline.
                    if (left <= 4 && !state.value.submitting) submitExam()
                    if (left == 0) break
                    delay(1000)
                }
            }
        }
    }

    private fun stopTimer() { timerJob?.cancel() }

    private fun persist(id: String) {
        val cur = state.value
        viewModelScope.launch {
            runCatching { localDao.upsertAnswer(SavedAnswerEntity(cur.currentAttemptId, id,
                cur.answers[id], id in cur.markedForReview)) }
                .onFailure { showToast("Could not save your answer on this phone.") }
        }
    }

    fun selectAnswer(questionId: String, optionIndex: Int) {
        if (state.value.submitting || countdown.value == 0) return
        _state.update { it.copy(answers = it.answers + (questionId to optionIndex)) }
        persist(questionId)
    }

    fun toggleMarkForReview(questionId: String) {
        _state.update { cur ->
            val next = if (questionId in cur.markedForReview) cur.markedForReview - questionId else cur.markedForReview + questionId
            cur.copy(markedForReview = next)
        }
        persist(questionId)
    }

    fun goToQuestion(idx: Int) {
        _state.update { it.copy(currentQuestionIdx = idx.coerceIn(0, it.questions.lastIndex)) }
    }

    fun toggleBookmark(questionId: String) {
        request("bookmark-$questionId") { active ->
            val remove = questionId in state.value.bookmarkedIds
            active.bookmark(questionId, remove)
            if (active === session) _state.update {
                it.copy(bookmarkedIds = if (remove) it.bookmarkedIds - questionId else it.bookmarkedIds + questionId)
            }
        }
    }

    fun submitExam() {
        val cur = state.value
        if (cur.submitting || cur.screen != AppScreen.EXAM) return
        request("submit") { active ->
            _state.update { it.copy(submitting = true) }
            try {
                val body = active.post("rpc/sb_v1_submit_attempt", JSONObject()
                    .put("p_attempt_id", cur.currentAttemptId).put("p_answers", JSONObject(cur.answers)))
                if (session !== active || state.value.currentAttemptId != cur.currentAttemptId) return@request
                val result = resultOf(JSONObject(body), cur.currentExamTitle, cur.positive)
                stopTimer()
                _state.update { it.copy(lastResult = result, results = it.results + (currentTest to result),
                    screen = if (it.screen == AppScreen.EXAM) AppScreen.RESULT else it.screen) }
                refresh()
                showToast("Submission confirmed")
            } finally {
                if (session === active) _state.update { it.copy(submitting = false) }
            }
        }
    }

    fun showResult(id: String) {
        val result = state.value.results[id] ?: return
        currentTest = id
        _state.update { it.copy(lastResult = result, screen = AppScreen.RESULT, questions = emptyList()) }
    }

    private fun loadBoard() {
        val idx = state.value.leaderboards.indexOfFirst { it.testId == currentTest }.coerceAtLeast(0)
        setLeaderboardTestIdx(idx)
    }

    fun setLeaderboardTestIdx(idx: Int) {
        val active = session ?: return
        val board = state.value.leaderboards.getOrNull(idx) ?: return
        boardJob?.cancel()
        _state.update { it.copy(lbTestIdx = idx) }
        boardJob = viewModelScope.launch {
            runCatching {
                val body = active.post("rpc/sb_v1_get_test_leaderboard", JSONObject().put("p_test_id", board.testId).put("p_limit", 100))
                withContext(Dispatchers.Default) { board.withScores(JSONArray(body), active.uid) }
            }.onSuccess { updated ->
                if (active === session) _state.update { cur -> cur.copy(leaderboards = cur.leaderboards.map {
                    if (it.testId == updated.testId) updated else it
                }) }
            }.onFailure { if (isActive) showToast("Could not load scores. Tap the test to retry.") }
        }
    }

    fun submitSupportTicket(category: String, message: String, sent: () -> Unit) {
        if (message.isBlank()) return showToast("Describe your issue first")
        if (message.length > 2000) return showToast("Use up to 2,000 characters.")
        request("ticket") { active ->
            active.post("sb_v1_support_tickets", JSONObject().put("student_id", active.uid)
                .put("category", category).put("message", message.trim()))
            if (session === active) {
                sent()
                refresh()
                showToast("Ticket submitted")
            }
        }
    }


    fun dismissUpdateDialog() {
        if (!_state.value.isForceUpdate) {
            _state.update { it.copy(updateVersionName = null, updateDownloadUrl = null) }
        }
    }

    fun shareApp(context: Context) {
        trackClick("share_app")
        val version = _state.value.updateVersionName
            ?: _state.value.latestVersionName
            ?: com.sbacademy.app.BuildConfig.VERSION_NAME
        val downloadUrl = (_state.value.updateDownloadUrl ?: _state.value.latestApkUrl)
            ?.takeIf { it.isNotBlank() }
            ?: "https://github.com/kananpandit02/sb-academy/releases/latest/download/SB-Academy.apk"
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
        val currentVersionName = com.sbacademy.app.BuildConfig.VERSION_NAME
        viewModelScope.launch {
            if (!supabase.isConfigured) {
                if (manualCheck) showToast("You are on the latest version (v$currentVersionName)")
                return@launch
            }
            supabase.fetchAppConfig()
                .onSuccess { cfg ->
                    if (cfg == null) {
                        if (manualCheck) showToast("You are on the latest version (v$currentVersionName)")
                        return@onSuccess
                    }
                    val minCode = cfg.optInt("min_version_code", 1)
                    val latestName = cfg.optString("latest_version_name", currentVersionName)
                    val apkUrl = if (cfg.isNull("apk_download_url")) "" else cfg.optString("apk_download_url")
                    val currentCode = com.sbacademy.app.BuildConfig.VERSION_CODE
                    _state.update {
                        it.copy(
                            latestVersionName = latestName.takeIf { v -> v.isNotBlank() } ?: currentVersionName,
                            latestApkUrl = apkUrl.takeIf { u -> u.isNotBlank() }
                        )
                    }
                    if (minCode > currentCode && apkUrl.isNotBlank()) {
                        _state.update {
                            it.copy(
                                updateVersionName = latestName,
                                updateDownloadUrl = apkUrl,
                                isForceUpdate = true
                            )
                        }
                    } else if (isNewerVersion(latestName, currentVersionName) && apkUrl.isNotBlank()) {
                        _state.update {
                            it.copy(
                                updateVersionName = latestName,
                                updateDownloadUrl = apkUrl,
                                isForceUpdate = false
                            )
                        }
                    } else if (manualCheck) {
                        showToast("You are on the latest version (v$currentVersionName)")
                    }
                }
                .onFailure {
                    if (manualCheck) showToast("Could not check updates right now. Please try again.")
                }
        }
    }

    private fun isNewerVersion(latest: String, current: String): Boolean {
        val latestParts = latest.trim().removePrefix("v").split('.').map { it.toIntOrNull() ?: 0 }
        val currentParts = current.trim().removePrefix("v").split('.').map { it.toIntOrNull() ?: 0 }
        val maxLen = maxOf(latestParts.size, currentParts.size)
        for (i in 0 until maxLen) {
            val l = latestParts.getOrElse(i) { 0 }
            val c = currentParts.getOrElse(i) { 0 }
            if (l > c) return true
            if (l < c) return false
        }
        return false
    }
}
