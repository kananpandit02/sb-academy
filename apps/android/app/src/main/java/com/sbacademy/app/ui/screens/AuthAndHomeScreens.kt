package com.sbacademy.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Assignment
import androidx.compose.material.icons.outlined.HelpOutline
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.PlayCircle
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import com.sbacademy.app.ui.components.AnimatedAuroraLogo
import com.sbacademy.app.ui.components.AuroraMathGlobe
import com.sbacademy.app.ui.components.SbShimmerSeriesList
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sbacademy.app.data.model.AccessType
import com.sbacademy.app.data.model.SeriesUnlockStatus
import com.sbacademy.app.data.model.TestSeriesItem

import com.sbacademy.app.ui.AppScreen
import com.sbacademy.app.ui.AppViewModel
import com.sbacademy.app.ui.SbUiState
import com.sbacademy.app.ui.VideoPackage
import com.sbacademy.app.ui.theme.LocalSbPalette

private fun VideoPackage.summary(): String {
    val term = when {
        expiresAt.isNotBlank() -> "Access until " + expiresAt.take(10) + " (UTC)"
        owned || days == 0 -> "Lifetime access"
        else -> "$days days"
    }
    return "$count videos · $term"
}

@Composable
fun LoginScreen(vm: AppViewModel, signingIn: Boolean = false) {
    val p = LocalSbPalette.current
    val context = LocalContext.current
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    colors = listOf(p.gradStart.copy(alpha = 0.22f), p.bg),
                    center = androidx.compose.ui.geometry.Offset(900f, 180f),
                    radius = 950f
                )
            )
    ) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.SpaceBetween,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Column(
            modifier = Modifier.padding(top = 36.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            AuroraMathGlobe(size = 200.dp)
            Spacer(Modifier.height(8.dp))
            Text("SΣB Academy", color = p.text, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
            Spacer(Modifier.height(4.dp))
            Text("Beyond the Blackboard. Beyond Boundaries.", color = p.muted, fontSize = 13.sp, textAlign = TextAlign.Center)
            Spacer(Modifier.height(20.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("Free & Paid", "Live Timer", "Instant Result").forEach { tag ->
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(p.surface)
                            .border(1.dp, p.border, RoundedCornerShape(50))
                            .padding(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text(tag, color = p.text, fontSize = 12.sp)
                    }
                }
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(20.dp))
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text("Fast 1-Tap Access", color = p.text, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                Text(
                    if (vm.googleEnabled) "Sign in to load your tests, payments and scores." else "Sign-in is not configured.",
                    color = p.muted,
                    fontSize = 12.sp
                )
                Spacer(Modifier.height(4.dp))
                Button(
                    enabled = vm.googleEnabled && !signingIn,
                    onClick = { vm.signInWithGoogle(context) },
                    colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF1F2937)),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                ) {
                    if (signingIn) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.2.dp,
                            color = Color(0xFF5334C8)
                        )
                        Spacer(Modifier.width(10.dp))
                        Text("Signing in…", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    } else {
                        Text("Continue with Google", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    }
                }
            }
            Text("English • বাংলা • हिन्दी", color = p.muted, fontSize = 12.sp)
        }
    }
    }
}

@Composable
private fun StudyLink(label: String, icon: ImageVector, tint: Color, modifier: Modifier, action: () -> Unit) {
    val p = LocalSbPalette.current
    val shape = RoundedCornerShape(16.dp)
    Row(
        modifier.clip(shape).background(p.surface).border(1.dp, p.border, shape)
            .clickable(onClick = action).padding(10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(icon, contentDescription = null, tint = Color.White,
            modifier = Modifier.background(tint, RoundedCornerShape(12.dp)).padding(8.dp).size(20.dp))
        Text(label, color = p.text, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun StudyLinks(state: SbUiState, vm: AppViewModel) {
    val videosOpen = androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    val available = state.lessons
    if (videosOpen.value && available.isNotEmpty()) {
        LessonDialog(available, state.language) { videosOpen.value = false }
    }
    val labels = when (state.language) {
        "বাংলা" -> listOf("আমার পরীক্ষা", "লিডারবোর্ড", "নোটিশ")
        "हिन्दी" -> listOf("मेरे टेस्ट", "लीडरबोर्ड", "सूचना")
        else -> listOf("My tests", "Leaderboard", "Notices")
    }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StudyLink(labels[0], Icons.Outlined.Assignment, Color(0xFF4338A8), Modifier.weight(1f)) {
                vm.navigate(AppScreen.MY_TESTS)
            }
            if ("leaderboard" !in state.hiddenSections) StudyLink(labels[1], Icons.Outlined.EmojiEvents, Color(0xFFA35307), Modifier.weight(1f)) {
                vm.navigate(AppScreen.LEADERBOARD)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if ("announcements_banner" !in state.hiddenSections) StudyLink(labels[2], Icons.Outlined.Notifications, Color(0xFF087469), Modifier.weight(1f)) {
                vm.navigate(AppScreen.ANNOUNCEMENTS)
            }
            if (available.isNotEmpty()) {
                StudyLink("YouTube", Icons.Outlined.PlayCircle, Color(0xFFBF2344), Modifier.weight(1f)) {
                    videosOpen.value = true
                }
            } else if ("support_faq" !in state.hiddenSections) {
                StudyLink("Help", Icons.Outlined.HelpOutline, Color(0xFF4338A8), Modifier.weight(1f)) {
                    vm.navigate(AppScreen.SUPPORT)
                }
            }
        }
    }
}

@Composable
fun HomeScreen(state: SbUiState, vm: AppViewModel) {
    val p = LocalSbPalette.current
    val modes = listOfNotNull(
        if ("free_tests" !in state.hiddenSections) AccessType.FREE to "Free Tests" else null,
        if ("paid_series" !in state.hiddenSections) AccessType.PAID to "Paid Series" else null
    )
    val current = modes.find { it.first == state.accessFilter }?.first ?: modes.firstOrNull()?.first
    val filtered = state.seriesList.filter { s ->
        val matchAccess = s.accessType == current
        val matchCat = state.selectedCategory == "All" || state.selectedCategory == s.category || state.selectedCategory in s.tags
        val query = state.searchQuery.trim()
        val matchSearch = query.isEmpty() || s.title.contains(query, ignoreCase = true) ||
            s.category.contains(query, ignoreCase = true) || s.tags.any { it.contains(query, ignoreCase = true) }
        matchAccess && matchCat && matchSearch
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(Modifier.height(2.dp)) }

        item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(p.gradient).padding(18.dp)) {
                Text("Welcome, ${state.user.fullName.substringBefore(" ")}", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 19.sp)
                if ("daily_streak" !in state.hiddenSections) state.studyStreak?.let { days ->
                    Text(when (state.language) {
                        "বাংলা" -> "একটানা $days দিন অনুশীলন"
                        "हिन्दी" -> "लगातार $days दिन अभ्यास"
                        else -> "$days day streak"
                    }, color = Color.White, fontSize = 13.sp)
                }
                Text(when {
                    state.loading -> "Refreshing…"
                    !state.isLiveConnected -> "Could not sync • Tap to retry"
                    else -> "${state.results.size} tests completed • Refresh"
                }, color = Color.White, modifier = Modifier.clickable { vm.refresh() }.padding(vertical = 10.dp))
            }
        }

        item { StudyLinks(state, vm) }
        if (current == null) return@LazyColumn

        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(when (state.language) {
                    "বাংলা" -> "টেস্ট সিরিজ ও প্যাকেজ"
                    "हिन्दी" -> "टेस्ट सीरीज़ और पैकेज"
                    else -> "Test series & packages"
                }, color = p.text, fontWeight = FontWeight.Bold, fontSize = 17.sp, modifier = Modifier.weight(1f))
                Text(filtered.size.toString(), color = p.muted, fontWeight = FontWeight.Bold)
            }
        }

        // Search
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(14.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(Icons.Outlined.Search, contentDescription = null, tint = p.muted, modifier = Modifier.size(18.dp))
                BasicTextField(
                    value = state.searchQuery,
                    onValueChange = vm::setSearch,
                    singleLine = true,
                    textStyle = TextStyle(color = p.text, fontSize = 13.sp),
                    cursorBrush = SolidColor(p.gradMid),
                    modifier = Modifier.fillMaxWidth(),
                    decorationBox = { inner ->
                        if (state.searchQuery.isEmpty()) Text("Search test series...", color = p.muted, fontSize = 13.sp)
                        inner()
                    }
                )
            }
        }

        // Dynamic Category Chips
        item {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                state.categories.forEach { cat ->
                    val active = state.selectedCategory == cat
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .then(
                                if (active) Modifier.background(p.gradient)
                                else Modifier.background(p.surface).border(1.dp, p.border, RoundedCornerShape(50))
                            )
                            .clickable { vm.setCategory(cat) }
                            .padding(horizontal = 14.dp, vertical = 7.dp)
                    ) {
                        Text(
                            cat,
                            color = if (active) Color.White else p.muted,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }

        // Free / Paid Segmented Toggle
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(14.dp))
                    .padding(4.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                modes.forEach { (type, label) ->
                    val active = current == type
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .then(if (active) Modifier.background(p.gradient) else Modifier)
                            .clickable { vm.setAccessFilter(type) }
                            .padding(vertical = 10.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(label, color = if (active) Color.White else p.muted, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }
            }
        }

        if (state.searchQuery.isNotEmpty() || state.selectedCategory != "All") {
            item {
                androidx.compose.material3.TextButton(onClick = {
                    vm.setSearch("")
                    vm.setCategory("All")
                }) {
                    Text(when (state.language) {
                        "বাংলা" -> "ফিল্টার মুছুন"
                        "हिन्दी" -> "फ़िल्टर हटाएँ"
                        else -> "Clear filters"
                    }, color = p.text)
                }
            }
        }
        if (state.loading && filtered.isEmpty()) {
            item { SbShimmerSeriesList() }
        } else if (filtered.isEmpty()) {
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(p.surface)
                        .border(1.dp, p.border, RoundedCornerShape(18.dp))
                        .padding(24.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        "No ${current.name.lowercase()} test series found for \"${state.selectedCategory}\".",
                        color = p.muted,
                        fontSize = 12.sp
                    )
                }
            }
        } else {
            items(filtered, key = { it.id }) { item ->
                TestSeriesCard(
                    item = item,
                    onOpenDetail = { vm.openSeriesDetail(item.id) },
                    onUnlock = { vm.openPaymentScreen(item.id) },
                    videoPackage = state.videoPackages[item.id],
                    onViewStatus = { vm.navigate(AppScreen.PAYMENTS) }
                )
            }
        }

        item { Spacer(Modifier.height(8.dp)) }
    }
}

@Composable
fun TestSeriesCard(
    item: TestSeriesItem,
    videoPackage: VideoPackage? = null,
    onOpenDetail: () -> Unit,
    onUnlock: () -> Unit,
    onViewStatus: () -> Unit
) {
    val p = LocalSbPalette.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(p.surface)
            .border(1.dp, p.border, RoundedCornerShape(20.dp))
            .clickable { onOpenDetail() }
    ) {
        SeriesCover(item)
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val extraTags = item.tags.filterNot { it == item.category }
        if (extraTags.isNotEmpty()) {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                extraTags.forEach { tag ->
                    Text(tag, Modifier.background(p.surface2, RoundedCornerShape(6.dp)).padding(horizontal = 8.dp, vertical = 4.dp),
                        color = p.muted, fontSize = 11.sp)
                }
            }
        }
        videoPackage?.let { Text(it.summary(), color = p.text, fontSize = 13.sp) }
        if (item.testsCount > 0 || videoPackage == null) Text(
            "${item.testsCount} Tests • ${item.durationMinutes} min each" +
                if (item.accessType == AccessType.PAID && item.unlockStatus != SeriesUnlockStatus.UNLOCKED && item.hasFreeDemo) " • Free demo" else "",
            color = p.muted,
            fontSize = 12.sp
        )

        if (item.testsCount > 0 && (item.accessType == AccessType.FREE || item.unlockStatus == SeriesUnlockStatus.UNLOCKED)) {
            val pct = (item.completedCount.toFloat() / item.testsCount.coerceAtLeast(1)).coerceIn(0f, 1f)
            Box(modifier = Modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(p.surface2)) {
                Box(modifier = Modifier.fillMaxWidth(pct).height(6.dp).clip(CircleShape).background(p.gradient))
            }
            Text("${item.completedCount}/${item.testsCount} tests completed", color = p.muted, fontSize = 11.sp)
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("View details →", color = p.text, fontSize = 12.sp, fontWeight = FontWeight.Medium,
                modifier = Modifier.weight(1f).padding(vertical = 10.dp))
            when {
                item.accessType == AccessType.FREE -> SmallGradButton("Open →", onOpenDetail)
                item.unlockStatus == SeriesUnlockStatus.UNLOCKED -> SmallGradButton("Continue →", onOpenDetail)
                item.unlockStatus == SeriesUnlockStatus.PENDING -> Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .background(p.warning.copy(alpha = 0.16f))
                        .clickable { onViewStatus() }
                        .padding(horizontal = 12.dp, vertical = 7.dp)
                ) {
                    Text("View Status", color = p.warning, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
                else -> SmallGradButton("Unlock ₹${item.priceInr}", onUnlock)
            }
        }
        }
    }
}

@Composable
private fun SmallGradButton(label: String, onClick: () -> Unit) {
    val p = LocalSbPalette.current
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(12.dp))
            .background(p.gradient)
            .clickable { onClick() }
            .padding(horizontal = 14.dp, vertical = 8.dp)
    ) {
        Text(label, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp)
    }
}

@Composable
fun MyTestsScreen(state: SbUiState, vm: AppViewModel) {
    val p = LocalSbPalette.current
    val activeSeries = state.seriesList.filter { it.accessType == AccessType.FREE || it.unlockStatus == SeriesUnlockStatus.UNLOCKED }
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(Modifier.height(2.dp)) }
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("Completed tests", state.results.size.toString(), Modifier.weight(1f))
                StatCard("Active series", activeSeries.size.toString(), Modifier.weight(1f))
            }
        }
        item {
            Text("YOUR ACTIVE SERIES", color = p.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        }
        items(activeSeries, key = { it.id }) { s ->
            TestSeriesCard(
                item = s,
                onOpenDetail = { vm.openSeriesDetail(s.id) },
                onUnlock = { vm.openPaymentScreen(s.id) },
                videoPackage = state.videoPackages[s.id],
                onViewStatus = { vm.navigate(AppScreen.PAYMENTS) }
            )
        }
        item { Spacer(Modifier.height(8.dp)) }
    }
}

@Composable
private fun StatCard(label: String, value: String, modifier: Modifier = Modifier) {
    val p = LocalSbPalette.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(18.dp))
            .background(p.surface)
            .border(1.dp, p.border, RoundedCornerShape(18.dp))
            .padding(14.dp)
    ) {
        Text(label, color = p.muted, fontSize = 12.sp)
        Text(value, color = p.text, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
    }
}

@Composable
fun SeriesDetailScreen(state: SbUiState, vm: AppViewModel) {
    val p = LocalSbPalette.current
    val series = state.seriesList.find { it.id == state.selectedSeriesId } ?: return
    val locked = series.accessType == AccessType.PAID && series.unlockStatus != SeriesUnlockStatus.UNLOCKED
    val lessons = state.lessons.filter { series.id in it.packages }
    val showLessons = androidx.compose.runtime.remember(series.id) { androidx.compose.runtime.mutableStateOf(false) }
    if (showLessons.value && lessons.isNotEmpty()) {
        LessonDialog(lessons, state.language) { showLessons.value = false }
    }
    val tests = state.papers.filter { it.seriesId == series.id }

    Column(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.weight(1f).padding(horizontal = 14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item { Spacer(Modifier.height(2.dp)) }
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .background(p.gradient)
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(series.tags.joinToString(" • "), color = Color.White.copy(alpha = 0.85f), fontSize = 12.sp)
                    Text(series.title, color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
                    Text(series.description, color = Color.White.copy(alpha = 0.9f), fontSize = 12.sp)
                    state.videoPackages[series.id]?.let { Text(it.summary(), color = Color.White) }
                    if (lessons.isNotEmpty()) Button(onClick = { showLessons.value = true }) { Text("Watch lessons") }
                }
            }
            item {
                Text("TESTS INCLUDED (${series.testsCount})", color = p.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
            items(tests, key = { it.id }) { test ->
                val canOpen = !locked || test.isFreeDemo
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
                    Column(modifier = Modifier.weight(1f)) {
                        Text(test.title, color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        val meta = buildString {
                        append("${test.durationMinutes} min")
                            if (test.isFreeDemo && locked) append(" • Free Demo")
                            if (test.isCompleted) append(" • Done")
                        }
                        Text(meta, color = if (test.isFreeDemo && locked) p.success else p.muted, fontSize = 11.sp)
                    }
                    when {
                        test.isCompleted -> Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.surface2)
                                .clickable { vm.showResult(test.id) }
                                .padding(horizontal = 12.dp, vertical = 7.dp)
                        ) { Text("Result", color = p.text, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                        canOpen -> SmallGradButton("Start") { vm.startExam(test) }
                        else -> Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.surface2)
                                .padding(horizontal = 10.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(Icons.Outlined.Lock, contentDescription = null, tint = p.muted, modifier = Modifier.size(14.dp))
                            Text("Locked", color = p.muted, fontSize = 12.sp)
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(10.dp)) }
        }

        if (locked) {
            Surface(color = p.navBg, shadowElevation = 10.dp) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("Full Series Price", color = p.muted, fontSize = 11.sp)
                        Text("₹${series.priceInr}", color = p.text, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(14.dp))
                            .then(
                                if (series.unlockStatus == SeriesUnlockStatus.PENDING)
                                    Modifier.background(p.warning.copy(alpha = 0.2f))
                                else Modifier.background(p.gradient)
                            )
                            .clickable {
                                if (series.unlockStatus == SeriesUnlockStatus.PENDING) vm.navigate(AppScreen.PAYMENTS)
                                else vm.openPaymentScreen(series.id)
                            }
                            .padding(vertical = 12.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            if (series.unlockStatus == SeriesUnlockStatus.PENDING) "Verification Pending →" else "Unlock via UPI QR",
                            color = if (series.unlockStatus == SeriesUnlockStatus.PENDING) p.warning else Color.White,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp
                        )
                    }
                }
            }
        }
    }
}
