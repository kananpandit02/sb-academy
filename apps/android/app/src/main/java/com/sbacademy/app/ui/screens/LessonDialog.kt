package com.sbacademy.app.ui.screens

import android.annotation.SuppressLint
import android.view.View
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PlayArrow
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
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil.compose.AsyncImage
import com.sbacademy.app.ui.AcademyLesson
import com.sbacademy.app.ui.theme.LocalSbPalette

@SuppressLint("SetJavaScriptEnabled")
@Composable
internal fun LessonDialog(
    lessons: List<AcademyLesson>,
    language: String,
    initialLesson: AcademyLesson = lessons.first(),
    close: () -> Unit
) {
    var selected by remember(initialLesson) { mutableStateOf(initialLesson) }
    val current = selected.takeIf { it in lessons } ?: lessons.first()
    val p = LocalSbPalette.current
    var fullscreenView by remember { mutableStateOf<View?>(null) }
    var fullscreenCallback by remember { mutableStateOf<WebChromeClient.CustomViewCallback?>(null) }

    Dialog(
        onDismissRequest = {
            fullscreenCallback?.onCustomViewHidden()
            close()
        },
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnBackPress = true)
    ) {
        Surface(
            modifier = Modifier.fillMaxSize(),
            color = p.bg
        ) {
            if (fullscreenView != null) {
                Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
                    AndroidView(
                        modifier = Modifier.fillMaxSize(),
                        factory = { fullscreenView!! }
                    )
                }
            } else {
                Column(modifier = Modifier.fillMaxSize()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(p.surface)
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            when (language) {
                                "বাংলা" -> "ভিডিও ক্লাস"
                                "हिन्दी" -> "वीडियो क्लास"
                                else -> "Video Player"
                            },
                            color = p.text,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp
                        )
                        IconButton(onClick = close) {
                            Icon(Icons.Filled.Close, contentDescription = "Close", tint = p.text)
                        }
                    }

                    key(current.id) {
                        AndroidView(
                            modifier = Modifier
                                .fillMaxWidth()
                                .aspectRatio(16f / 9f)
                                .background(Color.Black),
                            factory = { context ->
                                WebView(context).apply {
                                    isLongClickable = false
                                    setOnLongClickListener { true }
                                    setDownloadListener(null)
                                    settings.javaScriptEnabled = true
                                    settings.domStorageEnabled = true
                                    settings.mediaPlaybackRequiresUserGesture = false
                                    settings.loadsImagesAutomatically = true
                                    settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                                    settings.allowFileAccess = false
                                    settings.allowContentAccess = false
                                    layoutParams = FrameLayout.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT,
                                        ViewGroup.LayoutParams.MATCH_PARENT
                                    )
                                    webChromeClient = object : WebChromeClient() {
                                        override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                                            fullscreenView = view
                                            fullscreenCallback = callback
                                        }

                                        override fun onHideCustomView() {
                                            fullscreenView = null
                                            fullscreenCallback?.onCustomViewHidden()
                                            fullscreenCallback = null
                                        }
                                    }
                                    webViewClient = object : WebViewClient() {
                                        override fun shouldOverrideUrlLoading(
                                            view: WebView,
                                            request: WebResourceRequest
                                        ): Boolean {
                                            val host = request.url.host.orEmpty()
                                            if (!request.isForMainFrame) return false
                                            // Keep playback strictly inside the app; block external YouTube redirects.
                                            return !(host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com"))
                                        }
                                    }
                                    val html = """<!DOCTYPE html><html><head>
                                        <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
                                        <style>html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden}
                                        iframe{border:0;width:100%;height:100%}</style></head><body>
                                        <iframe src="https://www.youtube.com/embed/${current.id}?playsinline=1&rel=0&modestbranding=1&fs=1"
                                        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                                        allowfullscreen></iframe></body></html>"""
                                    loadDataWithBaseURL(
                                        "https://sb-academy-official.netlify.app/",
                                        html,
                                        "text/html",
                                        "UTF-8",
                                        null
                                    )
                                }
                            },
                            onReset = null,
                            onRelease = { it.destroy() }
                        )
                    }

                    LazyColumn(
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(current.group, color = p.pillText, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                Text(current.title, color = p.text, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, lineHeight = 22.sp)
                            }
                        }

                        if (lessons.size > 1) {
                            item {
                                HorizontalDivider(color = p.border, modifier = Modifier.padding(vertical = 4.dp))
                                Text(
                                    when (language) {
                                        "বাংলা" -> "পরবর্তী ভিডিও"
                                        "हिन्दी" -> "अगले वीडियो"
                                        else -> "Up Next"
                                    },
                                    color = p.text,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp
                                )
                            }

                            items(lessons.filter { it.id != current.id }, key = { "${it.id}_${it.group}" }) { item ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(p.surface)
                                        .border(1.dp, p.border, RoundedCornerShape(14.dp))
                                        .clickable { selected = item }
                                        .padding(8.dp),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .width(110.dp)
                                            .height(64.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(Color.Black),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        AsyncImage(
                                            model = "https://img.youtube.com/vi/${item.id}/hqdefault.jpg",
                                            contentDescription = item.title,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.fillMaxSize()
                                        )
                                        Box(
                                            modifier = Modifier
                                                .size(28.dp)
                                                .clip(CircleShape)
                                                .background(Color(0xCC0A0F24)),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(Icons.Filled.PlayArrow, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                                        }
                                    }
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text(item.title, color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                        Text(item.group, color = p.muted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
