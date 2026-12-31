package com.sbacademy.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.imePadding
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sbacademy.app.data.model.LeaderboardEntry
import com.sbacademy.app.data.repository.SampleData
import com.sbacademy.app.ui.AppScreen
import com.sbacademy.app.ui.AppViewModel
import com.sbacademy.app.ui.SbUiState
import com.sbacademy.app.ui.components.UserAvatar
import com.sbacademy.app.ui.theme.LocalSbPalette
import com.sbacademy.app.ui.theme.SbThemeMode

@Composable
fun LeaderboardScreen(state: SbUiState, vm: AppViewModel) {
    val p = LocalSbPalette.current
    val lb = state.leaderboards.getOrNull(state.lbTestIdx) ?: run {
        Text("No leaderboard released yet.", color = p.text, modifier = Modifier.padding(20.dp))
        return
    }

    Column(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.weight(1f).padding(horizontal = 14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item { Spacer(Modifier.height(2.dp)) }


            // Test-specific chips
            item {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    state.leaderboards.forEachIndexed { idx, t ->
                        val active = state.lbTestIdx == idx
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .then(
                                    if (active) Modifier.background(p.gradient)
                                    else Modifier.background(p.surface).border(1.dp, p.border, RoundedCornerShape(50))
                                )
                                .clickable { vm.setLeaderboardTestIdx(idx) }
                                .padding(horizontal = 12.dp, vertical = 7.dp)
                        ) {
                            Text(t.name, color = if (active) Color.White else p.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }

            // Top 3 Podium
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(22.dp))
                        .background(p.gradient)
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        "${lb.name} • Top 100 • ${lb.participants} shown",
                        color = Color.White.copy(alpha = 0.88f),
                        fontSize = 12.sp,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth()
                    )
                if (lb.entries.size >= 3) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PodiumTile(lb.entries[1], "🥈 #2", false, Modifier.weight(1f))
                    PodiumTile(lb.entries[0], "👑 #1", true, Modifier.weight(1.08f))
                    PodiumTile(lb.entries[2], "🥉 #3", false, Modifier.weight(1f))
                }
                }
            }

            // Ranked List
            items(lb.entries.drop(if (lb.entries.size >= 3) 3 else 0), key = { it.rank }) { entry ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(p.surface)
                        .border(1.dp, p.border, RoundedCornerShape(16.dp))
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("#${entry.rank}", color = p.muted, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        Box(
                            modifier = Modifier.size(34.dp).clip(CircleShape).background(p.surface2),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(entry.initials, color = p.text, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                        Column {
                            Text(entry.name, color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text("${entry.timeLabel} • ${entry.accuracyLabel}", color = p.muted, fontSize = 11.sp)
                        }
                    }
                    Text(entry.scoreLabel, color = p.text, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                }
            }

            item {
                Text(
                    "Ranked by score first, then faster completion time (tie-breaker).",
                    color = p.muted,
                    fontSize = 11.sp,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)
                )
            }
        }

        // Pinned Your Rank Bar
        HorizontalDivider(color = p.border)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(p.pillBg)
                .padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(if (lb.yourRank > 0) "#${lb.yourRank}" else "—", color = p.pillText, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
                UserAvatar(user = state.user, size = 34.dp)
                Column {
                    Text("You (${state.user.fullName})", color = p.text, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Text("Accuracy ${lb.yourAccuracy}", color = p.muted, fontSize = 11.sp)
                }
            }
            Text(lb.yourScore, color = p.pillText, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
        }
    }
}

@Composable
private fun PodiumTile(entry: LeaderboardEntry, badge: String, isFirst: Boolean, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(Color.White.copy(alpha = if (isFirst) 0.25f else 0.14f))
            .then(if (isFirst) Modifier.border(1.5.dp, Color(0xFFFCD34D), RoundedCornerShape(16.dp)) else Modifier)
            .padding(vertical = if (isFirst) 12.dp else 9.dp, horizontal = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(badge, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 11.sp)
        Box(
            modifier = Modifier
                .size(if (isFirst) 42.dp else 34.dp)
                .clip(CircleShape)
                .background(if (isFirst) Color(0xFFFCD34D) else Color.White.copy(alpha = 0.25f)),
            contentAlignment = Alignment.Center
        ) {
            Text(entry.initials, color = if (isFirst) Color(0xFF081120) else Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
        }
        Text(entry.name, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(entry.scoreLabel, color = if (isFirst) Color(0xFFFEF08A) else Color.White.copy(alpha = 0.9f), fontWeight = FontWeight.ExtraBold, fontSize = 11.sp)
    }
}

@Composable
fun AnnouncementsScreen(state: SbUiState) {
    val p = LocalSbPalette.current
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item { Spacer(Modifier.height(2.dp)) }
        if (state.announcements.isEmpty()) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 36.dp)
                        .clip(RoundedCornerShape(20.dp))
                        .background(p.surface)
                        .border(1.dp, p.border, RoundedCornerShape(20.dp))
                        .padding(horizontal = 24.dp, vertical = 28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text("🔔", fontSize = 28.sp)
                    Text("No announcements yet", color = p.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Text(
                        "Check back later for new test series, exam dates, and updates from SΣB Academy.",
                        color = p.muted,
                        fontSize = 12.sp,
                        textAlign = TextAlign.Center
                    )
                }
            }
        }
        items(state.announcements, key = { it.id }) { a ->
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(18.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(18.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(a.title, color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.weight(1f))
                    Text(a.timeLabel, color = p.muted, fontSize = 11.sp)
                }
                Text(a.body, color = p.muted, fontSize = 12.sp)
            }
        }
        item { Spacer(Modifier.height(10.dp)) }
    }
}

@Composable
fun ProfileScreen(state: SbUiState, vm: AppViewModel) {
    val p = LocalSbPalette.current
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(Modifier.height(2.dp)) }

        // User Card (Google photo + Verified badge)
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(20.dp))
                    .padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                UserAvatar(user = state.user, size = 50.dp)
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(state.user.fullName, color = p.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Text(state.user.email, color = p.muted, fontSize = 12.sp)
                    Box(
                        modifier = Modifier
                            .padding(top = 2.dp)
                            .clip(RoundedCornerShape(50))
                            .background(p.success.copy(alpha = 0.16f))
                            .padding(horizontal = 8.dp, vertical = 2.dp)
                    ) {
                        Text("Google Verified", color = p.success, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        // 4-Theme Switcher
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(18.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(18.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Color Theme", color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(SbThemeMode.AURORA_DARK, SbThemeMode.PEARL_LIGHT).forEach { mode ->
                        ThemeButton(mode, state.themeMode == mode, Modifier.weight(1f)) { vm.setTheme(mode) }
                    }
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(SbThemeMode.AMOLED_BLACK, SbThemeMode.EMERALD_FOCUS).forEach { mode ->
                        ThemeButton(mode, state.themeMode == mode, Modifier.weight(1f)) { vm.setTheme(mode) }
                    }
                }
            }
        }

        // Language
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(18.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(18.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("App Language", color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("EN", "বাংলা", "हिन्दी").forEach { lang ->
                        val active = state.language == lang
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(12.dp))
                                .then(if (active) Modifier.background(p.gradient) else Modifier.border(1.dp, p.border, RoundedCornerShape(12.dp)))
                                .clickable { vm.setLanguage(lang) }
                                .padding(vertical = 9.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(lang, color = if (active) Color.White else p.muted, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        // Saved Notebook & Quick Links
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(16.dp))
                    .padding(14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("★ Saved / Mistake Notebook", color = p.text, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(p.warning.copy(alpha = 0.16f))
                        .padding(horizontal = 9.dp, vertical = 3.dp)
                ) {
                    Text("${state.bookmarkedIds.size} Saved", color = p.warning, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        item { ProfileNavRow("📊 Latest result") { vm.navigate(AppScreen.RESULT) } }
        if ("leaderboard" !in state.hiddenSections) item { ProfileNavRow("🏆 Test Leaderboard") { vm.navigate(AppScreen.LEADERBOARD) } }
        item { ProfileNavRow("💳 Payment History") { vm.navigate(AppScreen.PAYMENTS) } }
        if ("support_faq" !in state.hiddenSections) item { ProfileNavRow("❓ Help & Support / FAQ") { vm.navigate(AppScreen.SUPPORT) } }
        item {
            val ctx = androidx.compose.ui.platform.LocalContext.current
            ProfileNavRow("📤 Share App (Direct APK Link)") { vm.shareApp(ctx) }
        }
        item { ProfileNavRow("🔄 Check for Update (v${com.sbacademy.app.BuildConfig.VERSION_NAME})") { vm.checkForUpdate(manualCheck = true) } }

        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(p.danger.copy(alpha = 0.16f))
                    .clickable { vm.signOut() }
                    .padding(vertical = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("Sign Out", color = p.danger, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
        }
        item { Spacer(Modifier.height(10.dp)) }
    }
}

@Composable
private fun ThemeButton(mode: SbThemeMode, active: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val p = LocalSbPalette.current
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .then(if (active) Modifier.background(p.gradient) else Modifier.border(1.dp, p.border, RoundedCornerShape(12.dp)))
            .clickable { onClick() }
            .padding(vertical = 10.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(mode.label, color = if (active) Color.White else p.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun ProfileNavRow(label: String, onClick: () -> Unit) {
    val p = LocalSbPalette.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(p.surface)
            .border(1.dp, p.border, RoundedCornerShape(16.dp))
            .clickable { onClick() }
            .padding(14.dp),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, color = p.text, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
        Text("→", color = p.muted, fontSize = 13.sp)
    }
}

@Composable
fun SupportScreen(vm: AppViewModel) {
    val state by vm.state.collectAsState()
    val links = androidx.compose.ui.platform.LocalUriHandler.current
    fun openContact(url: String) {
        try {
            links.openUri(url)
        } catch (_: IllegalArgumentException) {
            vm.showToast("No app available. Please use the support form below.")
        }
    }
    val p = LocalSbPalette.current
    var openFaq by remember { mutableIntStateOf(0) }
    var category by rememberSaveable { mutableStateOf("Payment Issue") }
    var message by rememberSaveable { mutableStateOf("") }
    val ready = message.isNotBlank() && message.length <= 2000 && state.busyMessage == null

    LazyColumn(
        modifier = Modifier.fillMaxSize().imePadding().padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(Modifier.height(2.dp)) }
        items(state.tickets.size) { i ->
            Text(state.tickets[i], color = p.text, modifier = Modifier.padding(10.dp))
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (state.supportPhone.isNotEmpty()) Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(18.dp))
                        .background(p.surface)
                        .border(1.dp, p.border, RoundedCornerShape(18.dp))
                        .clickable { openContact("https://wa.me/${state.supportPhone}") }
                        .padding(14.dp)
                ) {
                    Text("💬", fontSize = 18.sp)
                    Text("WhatsApp Help", color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text("+${state.supportPhone}", color = p.muted, fontSize = 11.sp)
                }
                if (state.supportEmail.isNotEmpty()) Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(18.dp))
                        .background(p.surface)
                        .border(1.dp, p.border, RoundedCornerShape(18.dp))
                        .clickable { openContact("mailto:${state.supportEmail}") }
                        .padding(14.dp)
                ) {
                    Text("📧", fontSize = 18.sp)
                    Text("Email Support", color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text(state.supportEmail, color = p.muted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }

        item {
            Text("FREQUENTLY ASKED QUESTIONS", color = p.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        }

        SampleData.faqs.forEachIndexed { idx, faq ->
            item(key = "faq-$idx") {
                val isOpen = openFaq == idx
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(p.surface)
                        .border(1.dp, p.border, RoundedCornerShape(16.dp))
                        .clickable { openFaq = if (isOpen) -1 else idx }
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(faq.question, color = p.text, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, modifier = Modifier.weight(1f))
                        Text(if (isOpen) "−" else "+", color = p.muted, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    }
                    if (isOpen) {
                        HorizontalDivider(color = p.border)
                        Text(faq.answer, color = p.muted, fontSize = 12.sp)
                    }
                }
            }
        }

        // Report Issue Form
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(20.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Report an Issue / Ask Help", color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Payment Issue", "Exam Bug", "Wrong Question", "Other").forEach { c ->
                        val active = category == c
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .then(if (active) Modifier.background(p.gradient) else Modifier.border(1.dp, p.border, RoundedCornerShape(50)))
                                .clickable { category = c }
                                .padding(horizontal = 10.dp, vertical = 6.dp)
                        ) {
                            Text(c, color = if (active) Color.White else p.muted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
                OutlinedTextField(
                    value = message,
                    onValueChange = { message = it },
                    enabled = state.busyMessage == null,
                    label = { Text("Message") },
                    supportingText = { Text("${message.length}/2000", color = if (message.length > 2000) p.danger else p.muted) },
                    isError = message.length > 2000,
                    maxLines = 6,
                    placeholder = { Text("Write your issue briefly...", color = p.muted, fontSize = 12.sp) },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 2,
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedTextColor = p.text,
                        unfocusedTextColor = p.text,
                        focusedBorderColor = p.gradMid,
                        unfocusedBorderColor = p.border
                    )
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .then(if (ready) Modifier.background(p.gradient) else Modifier.background(p.surface2))
                        .clickable(enabled = ready) {
                            vm.submitSupportTicket(category, message) { message = "" }
                        }
                        .padding(vertical = 11.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text("Send to Support", color = if (ready) Color.White else p.muted, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
            }
        }
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(16.dp))
                    .clickable { openContact("mailto:kananpandit02@gmail.com") }
                    .padding(14.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text("👨‍💻 Contact Developer — Kanan Pandit", color = p.text, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                Text("kananpandit02@gmail.com • SΣB Academy v1.0.0", color = p.muted, fontSize = 11.sp)
            }
        }
        item { Spacer(Modifier.height(10.dp)) }
    }
}
