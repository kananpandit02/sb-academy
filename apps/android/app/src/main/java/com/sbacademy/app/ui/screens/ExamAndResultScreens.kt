package com.sbacademy.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.sbacademy.app.data.model.ExamResultSummary
import com.sbacademy.app.ui.AppScreen
import com.sbacademy.app.ui.AppViewModel
import com.sbacademy.app.ui.SbUiState
import com.sbacademy.app.ui.components.SbLogo
import com.sbacademy.app.ui.theme.LocalSbPalette

@Composable
fun ExamScreen(state: SbUiState, vm: AppViewModel) {
    val p = LocalSbPalette.current
    val q = state.questions[state.currentQuestionIdx]
    val chosen = state.answers[q.id]
    val isMarked = q.id in state.markedForReview
    val isBookmarked = q.id in state.bookmarkedIds
    var paletteOpen by remember { mutableStateOf(false) }

    val fontSize = listOf(13.sp, 15.sp, 18.sp)[state.fontSizeIdx.coerceIn(0, 2)]
    val fontLabel = listOf("A-", "A", "A+")[state.fontSizeIdx.coerceIn(0, 2)]
    val timerText = "%02d:%02d".format(state.timerSecondsLeft / 60, state.timerSecondsLeft % 60)

    Column(modifier = Modifier.fillMaxSize().background(p.bg)) {
        // Exam Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(60.dp)
                .background(p.navBg)
                .padding(horizontal = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(state.currentExamTitle, color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Q ${state.currentQuestionIdx + 1}/${state.questions.size}", color = p.muted, fontSize = 11.sp)
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(if (state.isOnline) p.success.copy(alpha = 0.16f) else p.warning.copy(alpha = 0.16f))
                            .clickable { vm.toggleOnlineSim() }
                            .padding(horizontal = 6.dp, vertical = 2.dp)
                    ) {
                        Text(
                            if (state.isOnline) "● Synced" else "● Offline",
                            color = if (state.isOnline) p.success else p.warning,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(p.surface2)
                        .clickable { vm.cycleFontSize() }
                        .padding(horizontal = 8.dp, vertical = 6.dp)
                ) {
                    Text(fontLabel, color = p.text, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(p.danger.copy(alpha = 0.16f))
                        .padding(horizontal = 8.dp, vertical = 6.dp)
                ) {
                    Text(timerText, color = p.danger, fontSize = 12.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
                }
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(p.surface2)
                        .clickable { paletteOpen = !paletteOpen },
                    contentAlignment = Alignment.Center
                ) {
                    Text("⋮⋮", color = p.text, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
            }
        }
        HorizontalDivider(color = p.border)

        // Question & Options
        LazyColumn(
            modifier = Modifier.weight(1f).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .background(p.surface)
                        .border(1.dp, p.border, RoundedCornerShape(20.dp))
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Single Choice (+4 / −1)", color = p.muted, fontSize = 11.sp)
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(
                                if (isBookmarked) "★ Saved" else "☆ Save",
                                color = if (isBookmarked) p.warning else p.muted,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.clickable { vm.toggleBookmark(q.id) }
                            )
                            Text("🔒", fontSize = 12.sp)
                        }
                    }
                    Text(q.prompt, color = p.text, fontSize = fontSize, fontWeight = FontWeight.SemiBold, lineHeight = fontSize * 1.45f)
                }
            }

            itemsIndexed(q.options) { idx, opt ->
                val letter = listOf("A", "B", "C", "D").getOrElse(idx) { "${idx + 1}" }
                val active = chosen == idx
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(if (active) p.pillBg else p.surface)
                        .border(1.2.dp, if (active) p.gradMid else p.border, RoundedCornerShape(16.dp))
                        .clickable { vm.selectAnswer(q.id, idx) }
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(30.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .then(if (active) Modifier.background(p.gradient) else Modifier.background(p.surface2)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(letter, color = if (active) Color.White else p.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                    Text(opt, color = p.text, fontSize = fontSize, fontWeight = FontWeight.Medium)
                }
            }
        }

        // Palette Sheet
        if (paletteOpen) {
            Surface(color = p.surface, shadowElevation = 14.dp, shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)) {
                Column(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Question Palette", color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Text("Close ✕", color = p.muted, fontSize = 12.sp, modifier = Modifier.clickable { paletteOpen = false })
                    }
                    LazyVerticalGrid(
                        columns = GridCells.Fixed(5),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.height(72.dp)
                    ) {
                        itemsIndexed(state.questions) { idx, item ->
                            val ans = item.id in state.answers
                            val mk = item.id in state.markedForReview
                            val bg = when {
                                mk -> p.warning
                                ans -> p.success
                                else -> p.surface2
                            }
                            Box(
                                modifier = Modifier
                                    .height(38.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(bg)
                                    .clickable {
                                        vm.goToQuestion(idx)
                                        paletteOpen = false
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                Text("${idx + 1}", color = if (mk || ans) Color.White else p.text, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(p.gradient)
                            .clickable {
                                paletteOpen = false
                                vm.submitExam()
                            }
                            .padding(vertical = 12.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("Submit Exam", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }
            }
        }

        // Bottom Exam Bar
        HorizontalDivider(color = p.border)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(64.dp)
                .background(p.navBg)
                .padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.surface2)
                    .clickable { vm.goToQuestion(state.currentQuestionIdx - 1) }
                    .padding(horizontal = 14.dp, vertical = 10.dp)
            ) {
                Text("Prev", color = p.text, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (isMarked) p.warning.copy(alpha = 0.2f) else p.surface2)
                    .clickable { vm.toggleMarkForReview(q.id) }
                    .padding(horizontal = 12.dp, vertical = 10.dp)
            ) {
                Text(if (isMarked) "Marked ★" else "Review", color = if (isMarked) p.warning else p.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
            val isLast = state.currentQuestionIdx == state.questions.lastIndex
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.gradient)
                    .clickable {
                        if (isLast) vm.submitExam() else vm.goToQuestion(state.currentQuestionIdx + 1)
                    }
                    .padding(vertical = 10.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(if (isLast) "Submit Exam" else "Save & Next", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
fun ResultScreen(state: SbUiState, vm: AppViewModel) {
    val p = LocalSbPalette.current
    val r = state.lastResult ?: ExamResultSummary("WBJEE Mock #1", correct = 4, wrong = 1, skipped = 0, total = 5, timeUsed = "08:14")
    var showSolutions by remember { mutableStateOf(false) }
    var shareOpen by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(Modifier.height(2.dp)) }

        // Hero Score Card
        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(22.dp))
                    .background(p.gradient)
                    .padding(18.dp)
            ) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .clip(RoundedCornerShape(50))
                        .background(Color.White.copy(alpha = 0.22f))
                        .padding(horizontal = 10.dp, vertical = 4.dp)
                ) {
                    Text(r.percentileLabel, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                }
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text("Final Score • Rank #${r.rank}", color = Color.White.copy(alpha = 0.85f), fontSize = 12.sp)
                    Text("${r.score} / ${r.maxScore}", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 32.sp)
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(Color.White.copy(alpha = 0.16f))
                            .padding(horizontal = 14.dp, vertical = 5.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text("Accuracy ${r.accuracyPercent}%", color = Color.White, fontSize = 12.sp)
                        Text("•", color = Color.White)
                        Text("Time ${r.timeUsed}", color = Color.White, fontSize = 12.sp)
                    }
                }
            }
        }

        // Breakdown
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                MiniMetricCard("${r.correct}", "Correct", p.success, Modifier.weight(1f))
                MiniMetricCard("${r.wrong}", "Wrong", p.danger, Modifier.weight(1f))
                MiniMetricCard("${r.skipped}", "Skipped", p.text, Modifier.weight(1f))
            }
        }

        // Topic Accuracy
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
                Text("Topic-wise Accuracy", color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                listOf("Calculus" to 90, "Matrices" to 100, "Limits" to 65, "Quadratics" to 80).forEach { (topic, pct) ->
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(topic, color = p.text, fontSize = 12.sp)
                            Text("$pct%", color = p.text, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                        Box(modifier = Modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(p.surface2)) {
                            Box(modifier = Modifier.fillMaxWidth(pct / 100f).height(6.dp).clip(CircleShape).background(p.gradient))
                        }
                    }
                }
            }
        }

        // Action Buttons
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.gradient)
                        .clickable { showSolutions = !showSolutions }
                        .padding(vertical = 12.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(if (showSolutions) "Hide Solutions" else "Review Solutions", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.surface)
                        .border(1.dp, p.border, RoundedCornerShape(14.dp))
                        .clickable { shareOpen = true }
                        .padding(vertical = 12.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text("📤 Share Card", color = p.text, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
            }
        }

        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(14.dp))
                    .clickable { vm.navigate(AppScreen.LEADERBOARD) }
                    .padding(vertical = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("🏆 View Test Leaderboard (Rank #${r.rank})", color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
        }

        if (showSolutions) {
            itemsIndexed(state.questions) { idx, q ->
                val saved = q.id in state.bookmarkedIds
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(p.surface)
                        .border(1.dp, p.border, RoundedCornerShape(16.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Q${idx + 1}. ${q.prompt}", color = p.text, fontWeight = FontWeight.Bold, fontSize = 12.sp, modifier = Modifier.weight(1f))
                        Text(
                            if (saved) "★" else "☆",
                            color = if (saved) p.warning else p.muted,
                            fontSize = 16.sp,
                            modifier = Modifier.clickable { vm.toggleBookmark(q.id) }
                        )
                    }
                    Text("Correct: ${q.options[q.correctIndex]}", color = p.success, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Text(q.explanation, color = p.muted, fontSize = 12.sp)
                }
            }
        }

        item { Spacer(Modifier.height(10.dp)) }
    }

    if (shareOpen) {
        Dialog(onDismissRequest = { shareOpen = false }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(24.dp))
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(p.gradient)
                        .padding(22.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    SbLogo(size = 46.dp, modifier = Modifier.border(2.dp, Color.White.copy(alpha = 0.3f), RoundedCornerShape(14.dp)))
                    Text("SΣB Academy Result Card", color = Color.White.copy(alpha = 0.85f), fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                    Text("${r.accuracyPercent}% Accuracy", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
                    Text("Score ${r.score}/${r.maxScore} • Rank #${r.rank} • ${r.percentileLabel}", color = Color.White.copy(alpha = 0.9f), fontSize = 12.sp)
                }
                Row(modifier = Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(12.dp))
                            .background(p.gradient)
                            .clickable {
                                shareOpen = false
                                vm.showToast("Score card ready to share on WhatsApp!")
                            }
                            .padding(vertical = 10.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("Share WhatsApp", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .background(p.surface2)
                            .clickable { shareOpen = false }
                            .padding(horizontal = 16.dp, vertical = 10.dp)
                    ) {
                        Text("Close", color = p.text, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun MiniMetricCard(value: String, label: String, color: Color, modifier: Modifier = Modifier) {
    val p = LocalSbPalette.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(p.surface)
            .border(1.dp, p.border, RoundedCornerShape(16.dp))
            .padding(vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(value, color = color, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
        Text(label, color = p.muted, fontSize = 11.sp, textAlign = TextAlign.Center)
    }
}
