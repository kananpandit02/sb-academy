package com.sbacademy.app.ui.screens

import android.annotation.SuppressLint
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.sbacademy.app.ui.theme.LocalSbPalette

import com.sbacademy.app.ui.AcademyLesson

@SuppressLint("SetJavaScriptEnabled")
@Composable
internal fun LessonDialog(lessons: List<AcademyLesson>, language: String, close: () -> Unit) {
    var selected by remember { mutableStateOf(lessons.first()) }
    val current = selected.takeIf { it in lessons } ?: lessons.first()
    val uri = LocalUriHandler.current
    val p = LocalSbPalette.current
    Dialog(onDismissRequest = close, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxWidth().padding(12.dp), shape = RoundedCornerShape(18.dp), color = p.surface) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(12.dp)) {
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    lessons.distinctBy { it.group }.forEach { first ->
                        FilterChip(selected = first.group == current.group, onClick = { selected = first },
                            label = { Text(first.group) })
                    }
                }
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    lessons.filter { it.group == current.group }.forEach { lesson ->
                        FilterChip(selected = lesson == current, onClick = { selected = lesson },
                            label = { Text(lesson.title) })
                    }
                }
                key(current.id) {
                    AndroidView(
                        modifier = Modifier.fillMaxWidth().heightIn(min = 200.dp).aspectRatio(16f / 9f),
                        factory = { context ->
                            WebView(context).apply {
                                settings.javaScriptEnabled = true
                                settings.domStorageEnabled = true
                                settings.allowFileAccess = false
                                settings.allowContentAccess = false
                                webViewClient = object : WebViewClient() {
                                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                                        if (!request.isForMainFrame) return false
                                        if (request.url.scheme == "https" && request.hasGesture()) {
                                            runCatching { uri.openUri(request.url.toString()) }
                                        }
                                        return true
                                    }
                                }
                                // The repository accepts only 11-character YouTube IDs.
                                val html = """<meta name="viewport" content="width=device-width,initial-scale=1">
                                    <body style="margin:0;background:black"><iframe style="border:0;width:100%;height:100%"
                                    src="https://www.youtube-nocookie.com/embed/${current.id}"
                                    allow="encrypted-media; picture-in-picture"></iframe></body>"""
                                loadDataWithBaseURL("https://${context.packageName}/", html, "text/html", "UTF-8", null)
                            }
                        },
                        onReset = null,
                        onRelease = { it.destroy() }
                    )
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    TextButton(onClick = { runCatching { uri.openUri("https://www.youtube.com/watch?v=${current.id}") } }) {
                        Text("YouTube ↗", color = p.text)
                    }
                    TextButton(onClick = close) {
                        Text(when (language) {
                            "বাংলা" -> "বন্ধ করুন"
                            "हिन्दी" -> "बंद करें"
                            else -> "Close"
                        }, color = p.text)
                    }
                }
            }
        }
    }
}
