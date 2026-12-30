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
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import com.sbacademy.app.data.repository.SampleData
import com.sbacademy.app.ui.AppScreen
import com.sbacademy.app.ui.AppViewModel
import com.sbacademy.app.ui.SbUiState
import com.sbacademy.app.ui.theme.LocalSbPalette

@Composable
fun LoginScreen(vm: AppViewModel) {
    val p = LocalSbPalette.current
    val context = LocalContext.current
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bg)
            .padding(24.dp),
        verticalArrangement = Arrangement.SpaceBetween,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Column(
            modifier = Modifier.padding(top = 64.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(28.dp))
                    .background(p.gradient)
                    .padding(4.dp)
            ) {
                com.sbacademy.app.ui.components.SbLogo(size = 86.dp)
            }
            Spacer(Modifier.height(20.dp))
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
                    if (vm.googleEnabled) "Sign in with Google. Tests and payments are in demo mode."
                    else "Google sign-in is unavailable. Explore sample tests without making real payments.",
                    color = p.muted,
                    fontSize = 12.sp
                )
                Spacer(Modifier.height(4.dp))
                Button(
                    onClick = { vm.signInWithGoogle(context) },
                    colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF1F2937)),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                ) {
                    Text(if (vm.googleEnabled) "Continue with Google" else "Explore demo", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
            }
            Text("English • বাংলা • हिन्दी", color = p.muted, fontSize = 12.sp)
        }
    }
}

@Composable
fun HomeScreen(state: SbUiState, vm: AppViewModel) {
    val p = LocalSbPalette.current
    val filtered = state.seriesList.filter { s ->
        val matchAccess = s.accessType == state.accessFilter
        val matchCat = state.selectedCategory == "All" || state.selectedCategory in s.tags
        val matchSearch = state.searchQuery.isBlank() || s.title.contains(state.searchQuery, ignoreCase = true)
        matchAccess && matchCat && matchSearch
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(Modifier.height(2.dp)) }

        // Streak & Goal Banner
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(p.gradient)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            "Welcome back, ${state.user.fullName.substringBefore(" ")} 👋",
                            color = Color.White.copy(alpha = 0.88f),
                            fontSize = 12.sp
                        )
                        Text(
                            "🔥 ${state.streakDays}-Day Streak • ${state.dailyDone}/${state.dailyGoal} Today",
                            color = Color.White,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 15.sp
                        )
                    }
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color.White)
                            .clickable { vm.startExam("Daily Practice Mini Test", 30) }
                            .padding(horizontal = 14.dp, vertical = 8.dp)
                    ) {
                        Text("Start", color = Color(0xFF5334C8), fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                    }
                }
                val pct = (state.dailyDone.toFloat() / state.dailyGoal.coerceAtLeast(1)).coerceIn(0f, 1f)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(6.dp)
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.25f))
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(pct)
                            .height(6.dp)
                            .clip(CircleShape)
                            .background(Color.White)
                    )
                }
            }
        }

        // Resume ongoing test
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(14.dp))
                    .clickable { vm.startExam("Calculus Mock #2", 18) }
                    .padding(horizontal = 14.dp, vertical = 11.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(modifier = Modifier.size(8.dp).clip(CircleShape).background(p.success))
                    Text("Resume: Calculus Mock #2", color = p.text, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                }
                Text("18:20 →", color = p.pillText, fontWeight = FontWeight.Bold, fontSize = 12.sp)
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
                listOf(AccessType.FREE to "Free Tests", AccessType.PAID to "Paid Series").forEach { (type, label) ->
                    val active = state.accessFilter == type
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

        if (filtered.isEmpty()) {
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
                        "No ${state.accessFilter.name.lowercase()} test series found for \"${state.selectedCategory}\".",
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
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            val (badgeText, badgeBg, badgeFg) = when {
                item.accessType == AccessType.FREE -> Triple("FREE", p.success.copy(alpha = 0.16f), p.success)
                item.unlockStatus == SeriesUnlockStatus.UNLOCKED -> Triple("UNLOCKED", Color(0xFF14B8A6).copy(alpha = 0.16f), Color(0xFF2DD4BF))
                item.unlockStatus == SeriesUnlockStatus.PENDING -> Triple("PENDING", p.warning.copy(alpha = 0.16f), p.warning)
                else -> Triple("₹${item.priceInr}", p.danger.copy(alpha = 0.16f), p.danger)
            }
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(badgeBg)
                    .padding(horizontal = 9.dp, vertical = 3.dp)
            ) {
                Text(badgeText, color = badgeFg, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
            item.tags.forEach { t ->
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(p.surface2)
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Text(t, color = p.muted, fontSize = 11.sp)
                }
            }
        }

        Text(item.title, color = p.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
        Text(
            "${item.testsCount} Tests • ${item.durationMinutes} min each" +
                if (item.accessType == AccessType.PAID && item.unlockStatus != SeriesUnlockStatus.UNLOCKED && item.hasFreeDemo) " • 1 Free Demo" else "",
            color = p.muted,
            fontSize = 12.sp
        )

        if (item.accessType == AccessType.FREE || item.unlockStatus == SeriesUnlockStatus.UNLOCKED) {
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
            Text("View syllabus", color = p.muted, fontSize = 12.sp, fontWeight = FontWeight.Medium)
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
                StatCard("Attempted", "7", Modifier.weight(1f))
                StatCard("Avg. Accuracy", "82%", Modifier.weight(1f))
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
    val series = state.seriesList.find { it.id == state.selectedSeriesId } ?: state.seriesList.first()
    val locked = series.accessType == AccessType.PAID && series.unlockStatus != SeriesUnlockStatus.UNLOCKED
    val tests = SampleData.testsForSeries(series)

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
                            append("${test.questionsCount} Qs • ${test.durationMinutes} min")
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
                                .clickable { vm.navigate(AppScreen.RESULT) }
                                .padding(horizontal = 12.dp, vertical = 7.dp)
                        ) { Text("Result", color = p.text, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                        canOpen -> SmallGradButton("Start") { vm.startExam(test.title, test.durationMinutes) }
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
