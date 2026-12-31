package com.sbacademy.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.outlined.PlayCircle
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.sbacademy.app.ui.AcademyLesson
import com.sbacademy.app.ui.SbUiState
import com.sbacademy.app.ui.theme.LocalSbPalette

@Composable
fun VideoLibraryScreen(state: SbUiState) {
    val p = LocalSbPalette.current
    val lessons = state.lessons
    var selectedClass by remember { mutableStateOf("All") }
    var searchQuery by remember { mutableStateOf("") }
    var activeLesson by remember { mutableStateOf<AcademyLesson?>(null) }

    val classes = remember(lessons) {
        listOf("All") + lessons.map { it.gradeName() }.filter { it.isNotBlank() }.distinct()
    }
    if (selectedClass !in classes) selectedClass = "All"

    val filtered = remember(lessons, selectedClass, searchQuery) {
        lessons.filter { lesson ->
            val matchClass = selectedClass == "All" || lesson.gradeName() == selectedClass
            val q = searchQuery.trim()
            val matchQuery = q.isEmpty() ||
                lesson.title.contains(q, ignoreCase = true) ||
                lesson.group.contains(q, ignoreCase = true)
            matchClass && matchQuery
        }
    }

    activeLesson?.let { playing ->
        val related = lessons.filter { it.gradeName() == playing.gradeName() }
        LessonDialog(
            lessons = related.ifEmpty { lessons },
            initialLesson = playing,
            language = state.language,
            close = { activeLesson = null }
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Video Classes", color = p.text, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                Text(
                    "${lessons.size} published ${if (lessons.size == 1) "lesson" else "lessons"} • Tap any video to play inside the app",
                    color = p.muted,
                    fontSize = 12.sp
                )
            }
        }

        item {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                placeholder = { Text("Search topic, class, or chapter…", color = p.muted, fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, tint = p.muted) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            )
        }

        if (classes.size > 1) {
            item {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    classes.forEach { cls ->
                        val active = cls == selectedClass
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .then(if (active) Modifier.background(p.gradient) else Modifier.background(p.surface))
                                .border(1.dp, if (active) Color.Transparent else p.border, RoundedCornerShape(12.dp))
                                .clickable { selectedClass = cls }
                                .padding(horizontal = 14.dp, vertical = 8.dp)
                        ) {
                            Text(
                                cls,
                                color = if (active) Color.White else p.text,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }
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
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icons.Outlined.PlayCircle, contentDescription = null, tint = p.muted, modifier = Modifier.size(34.dp))
                        Text("No videos found", color = p.text, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text("Published video classes will appear here automatically.", color = p.muted, fontSize = 12.sp)
                    }
                }
            }
        } else {
            items(filtered, key = { "${it.id}_${it.group}" }) { lesson ->
                VideoMaterialCard(lesson = lesson, onClick = { activeLesson = lesson })
            }
        }

        item { Spacer(Modifier.height(12.dp)) }
    }
}

@Composable
private fun VideoMaterialCard(lesson: AcademyLesson, onClick: () -> Unit) {
    val p = LocalSbPalette.current
    val parts = remember(lesson.group) { lesson.group.split(" › ").map { it.trim() }.filter { it.isNotEmpty() } }
    val className = parts.getOrElse(0) { "General" }
    val topicLine = parts.drop(1).joinToString(" • ").ifBlank { className }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(p.surface)
            .border(1.dp, p.border, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .padding(10.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .width(136.dp)
                .height(82.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(Color(0xFF0E162B)),
            contentAlignment = Alignment.Center
        ) {
            AsyncImage(
                model = "https://img.youtube.com/vi/${lesson.id}/hqdefault.jpg",
                contentDescription = lesson.title,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(CircleShape)
                    .background(Color(0xCC0A0F24)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    Icons.Filled.PlayArrow,
                    contentDescription = "Play",
                    tint = Color.White,
                    modifier = Modifier.size(20.dp)
                )
            }
        }

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .background(p.accent.copy(alpha = 0.16f))
                    .padding(horizontal = 7.dp, vertical = 2.dp)
            ) {
                Text(className, color = p.accent, fontWeight = FontWeight.Bold, fontSize = 10.sp)
            }
            Text(
                lesson.title,
                color = p.text,
                fontWeight = FontWeight.Bold,
                fontSize = 13.5.sp,
                lineHeight = 18.sp,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                topicLine,
                color = p.muted,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

private fun AcademyLesson.gradeName(): String =
    group.substringBefore(" › ").trim().ifBlank { "General" }
