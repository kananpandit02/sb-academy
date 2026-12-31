package com.sbacademy.app.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sbacademy.app.ui.theme.LocalSbPalette
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Zero-bloat animated Aurora SΣB logo using pure Compose Canvas & vector drawable.
 * Adds virtually 0 KB to APK size (no GIF / Lottie / video assets).
 */
@Composable
fun AnimatedAuroraLogo(
    size: Dp = 88.dp,
    modifier: Modifier = Modifier
) {
    val transition = rememberInfiniteTransition(label = "auroraLogo")
    val rotation by transition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 2800, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "ringRotation"
    )
    val pulse by transition.animateFloat(
        initialValue = 0.96f,
        targetValue = 1.04f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1200, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "logoPulse"
    )

    val ringBrush = Brush.sweepGradient(
        listOf(
            Color(0xFF2563EB),
            Color(0xFF06B6D4),
            Color(0xFF9333EA),
            Color(0xFFEC4899),
            Color(0xFF2563EB)
        )
    )

    Box(
        modifier = modifier.size(size + 18.dp),
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            rotate(degrees = rotation) {
                drawArc(
                    brush = ringBrush,
                    startAngle = 0f,
                    sweepAngle = 300f,
                    useCenter = false,
                    style = Stroke(width = 4.5.dp.toPx(), cap = StrokeCap.Round)
                )
            }
        }
        SbLogo(
            size = size,
            modifier = Modifier.scale(pulse)
        )
    }
}

/**
 * Pure Compose Canvas Aurora Math Globe (0 KB extra asset size, silky 60fps).
 * Matches the web landing page MathSky globe with orbiting rings & floating math symbols.
 */
@Composable
fun AuroraMathGlobe(
    size: Dp = 188.dp,
    modifier: Modifier = Modifier
) {
    val transition = rememberInfiniteTransition(label = "mathGlobe")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = (2f * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 9000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "globePhase"
    )
    val bob by transition.animateFloat(
        initialValue = -4f,
        targetValue = 4f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 2600, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "symbolBob"
    )

    Box(
        modifier = modifier.size(size),
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val w = this.size.width
            val h = this.size.height
            val cx = w / 2f
            val cy = h / 2f
            val r = w * 0.29f

            // Soft outer Aurora glow
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        Color(0xFF9333EA).copy(alpha = 0.42f),
                        Color(0xFF2563EB).copy(alpha = 0.20f),
                        Color.Transparent
                    ),
                    center = Offset(cx, cy),
                    radius = w * 0.48f
                ),
                radius = w * 0.48f,
                center = Offset(cx, cy)
            )

            // Back half of orbiting tilted rings
            rotate(degrees = -22f, pivot = Offset(cx, cy)) {
                drawOval(
                    brush = Brush.linearGradient(
                        listOf(
                            Color(0xFF38BDF8).copy(alpha = 0.55f),
                            Color(0xFFA855F7).copy(alpha = 0.65f),
                            Color(0xFFEC4899).copy(alpha = 0.55f)
                        )
                    ),
                    topLeft = Offset(cx - r * 1.52f, cy - r * 0.54f),
                    size = Size(r * 3.04f, r * 1.08f),
                    style = Stroke(width = 2.dp.toPx())
                )
                val dotX = cx + (r * 1.52f) * cos(phase)
                val dotY = cy + (r * 0.54f) * sin(phase)
                drawCircle(Color(0xFF67E8F9), radius = 4.5.dp.toPx(), center = Offset(dotX, dotY))
                drawCircle(Color.White, radius = 2.dp.toPx(), center = Offset(dotX, dotY))
            }

            rotate(degrees = 28f, pivot = Offset(cx, cy)) {
                drawOval(
                    color = Color(0xFFC084FC).copy(alpha = 0.35f),
                    topLeft = Offset(cx - r * 1.38f, cy - r * 0.48f),
                    size = Size(r * 2.76f, r * 0.96f),
                    style = Stroke(width = 1.4.dp.toPx())
                )
                val dotX2 = cx + (r * 1.38f) * cos(-phase + 1.8f)
                val dotY2 = cy + (r * 0.48f) * sin(-phase + 1.8f)
                drawCircle(Color(0xFFF472B6), radius = 3.8.dp.toPx(), center = Offset(dotX2, dotY2))
            }

            // Glowing Aurora Sphere
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        Color(0xFF93C5FD),
                        Color(0xFF6366F1),
                        Color(0xFF7E22CE),
                        Color(0xFF31105A)
                    ),
                    center = Offset(cx - r * 0.3f, cy - r * 0.32f),
                    radius = r * 1.35f
                ),
                radius = r,
                center = Offset(cx, cy)
            )

            // Wireframe latitude lines
            val latColor = Color.White.copy(alpha = 0.22f)
            listOf(-0.48f, 0f, 0.48f).forEach { factor ->
                val y = cy + r * factor
                val rx = kotlin.math.sqrt((1f - factor * factor).coerceAtLeast(0f)) * r
                drawOval(
                    color = latColor,
                    topLeft = Offset(cx - rx, y - rx * 0.26f),
                    size = Size(rx * 2f, rx * 0.52f),
                    style = Stroke(width = 1.dp.toPx())
                )
            }

            // Rotating longitude meridian arcs
            listOf(0f, 1.05f, 2.1f).forEach { offset ->
                val lonW = (r * cos(phase * 0.5f + offset)).let { kotlin.math.abs(it) }.coerceAtLeast(4f)
                drawOval(
                    color = latColor,
                    topLeft = Offset(cx - lonW, cy - r),
                    size = Size(lonW * 2f, r * 2f),
                    style = Stroke(width = 1.dp.toPx())
                )
            }

            // Crisp sphere rim highlight
            drawCircle(
                brush = Brush.linearGradient(
                    listOf(Color(0xFF67E8F9).copy(alpha = 0.7f), Color(0xFFEC4899).copy(alpha = 0.6f))
                ),
                radius = r,
                center = Offset(cx, cy),
                style = Stroke(width = 1.5.dp.toPx())
            )
        }

        // Subtle floating math symbols around the globe
        Text(
            "π",
            color = Color(0xFFE2E8F0).copy(alpha = 0.9f),
            fontSize = 16.sp,
            fontStyle = FontStyle.Italic,
            fontWeight = FontWeight.Medium,
            modifier = Modifier
                .align(Alignment.TopStart)
                .padding(start = size * 0.08f, top = (size * 0.16f) + bob.dp)
        )
        Text(
            "f(x)",
            color = Color(0xFFC4B5FD).copy(alpha = 0.9f),
            fontSize = 13.sp,
            fontStyle = FontStyle.Italic,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(end = size * 0.06f, top = (size * 0.12f) - bob.dp)
        )
        Text(
            "√x",
            color = Color(0xFF67E8F9).copy(alpha = 0.9f),
            fontSize = 14.sp,
            fontStyle = FontStyle.Italic,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = size * 0.08f, bottom = (size * 0.18f) + bob.dp)
        )
        Text(
            "∞",
            color = Color(0xFFF472B6).copy(alpha = 0.9f),
            fontSize = 17.sp,
            fontWeight = FontWeight.Medium,
            modifier = Modifier
                .align(Alignment.BottomStart)
                .padding(start = size * 0.12f, bottom = (size * 0.14f) - bob.dp)
        )
    }
}

@Composable
fun SbSplashScreen() {
    val p = LocalSbPalette.current
    val transition = rememberInfiniteTransition(label = "splashBar")
    val progressX by transition.animateFloat(
        initialValue = -0.6f,
        targetValue = 1.2f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1300, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "barOffset"
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bg),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            AuroraMathGlobe(size = 180.dp)
            Text("SΣB Academy", color = p.text, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
            Text("Beyond the Blackboard. Beyond Boundaries.", color = p.muted, fontSize = 12.sp)
            Spacer(Modifier.height(6.dp))
            Box(
                modifier = Modifier
                    .width(160.dp)
                    .height(5.dp)
                    .clip(CircleShape)
                    .background(p.surface2)
            ) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val barW = size.width * 0.45f
                    val startX = progressX * size.width
                    drawRect(
                        brush = Brush.horizontalGradient(
                            listOf(Color(0xFF2563EB), Color(0xFF8B5CF6), Color(0xFFEC4899)),
                            startX = startX,
                            endX = startX + barW
                        ),
                        topLeft = Offset(startX, 0f),
                        size = Size(barW, size.height)
                    )
                }
            }
            Text("Loading your workspace…", color = p.muted, fontSize = 11.sp)
        }
    }
}

@Composable
fun SbLoadingOverlay(message: String) {
    val p = LocalSbPalette.current
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.58f)),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .clip(RoundedCornerShape(24.dp))
                .background(p.surface)
                .border(1.dp, p.border, RoundedCornerShape(24.dp))
                .padding(horizontal = 28.dp, vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            AnimatedAuroraLogo(size = 56.dp)
            Text(message, color = p.text, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
fun SbShimmerSeriesList() {
    val p = LocalSbPalette.current
    val transition = rememberInfiniteTransition(label = "shimmer")
    val shift by transition.animateFloat(
        initialValue = -300f,
        targetValue = 900f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1200, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "shimmerShift"
    )
    val brush = Brush.linearGradient(
        colors = listOf(p.surface2, p.gradMid.copy(alpha = 0.22f), p.surface2),
        start = Offset(shift, 0f),
        end = Offset(shift + 300f, 0f)
    )

    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        repeat(3) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(20.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(Modifier.width(56.dp).height(18.dp).clip(CircleShape).background(brush))
                    Box(Modifier.width(72.dp).height(18.dp).clip(CircleShape).background(brush))
                }
                Box(Modifier.fillMaxWidth(0.75f).height(16.dp).clip(RoundedCornerShape(6.dp)).background(brush))
                Box(Modifier.fillMaxWidth(0.45f).height(12.dp).clip(RoundedCornerShape(6.dp)).background(brush))
                Box(Modifier.fillMaxWidth().height(8.dp).clip(CircleShape).background(brush))
            }
        }
    }
}
