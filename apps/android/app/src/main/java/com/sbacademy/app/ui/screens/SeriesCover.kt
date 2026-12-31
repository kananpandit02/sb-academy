package com.sbacademy.app.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sbacademy.app.data.model.AccessType
import com.sbacademy.app.data.model.SeriesUnlockStatus
import com.sbacademy.app.data.model.TestSeriesItem

@Composable
internal fun SeriesCover(item: TestSeriesItem) {
    val paid = item.accessType == AccessType.PAID
    val colors = if (paid) listOf(Color(0xFF211952), Color(0xFF5945AD))
        else listOf(Color(0xFF102950), Color(0xFF086D73))
    val accent = if (paid) Color(0xFFFFDE89) else Color(0xFF8FF5DF)
    val caption = when {
        !paid -> "Free"
        item.unlockStatus == SeriesUnlockStatus.UNLOCKED -> "Unlocked"
        item.unlockStatus == SeriesUnlockStatus.PENDING -> "Verification pending"
        else -> "₹${item.priceInr}"
    }
    Box(Modifier.fillMaxWidth().background(Brush.linearGradient(colors))) {
        Canvas(Modifier.matchParentSize()) {
            val step = 20.dp.toPx()
            val grid = Color.White.copy(alpha = 0.07f)
            for (x in 0..(size.width / step).toInt())
                drawLine(grid, Offset(x * step, 0f), Offset(x * step, size.height))
            for (y in 0..(size.height / step).toInt())
                drawLine(grid, Offset(0f, y * step), Offset(size.width, y * step))
            val unit = minOf(size.width * 0.36f / 142, size.height / 130)
            fun point(x: Int, y: Int) = Offset(size.width - (142 - x) * unit, center.y + (y - 65) * unit)
            val axis = Color.White.copy(alpha = 0.44f)
            drawCircle(axis, 47 * unit, point(73,63), style = Stroke(unit))
            drawLine(axis, point(12,85), point(137,85), unit)
            drawLine(axis, point(73,5), point(73,123), unit)
            if (paid) {
                val vertices = listOf(point(23,100), point(77,13), point(121,100), point(23,100))
                vertices.zipWithNext().forEach { (a,b) -> drawLine(accent,a,b,2.5f * unit) }
                drawLine(accent,point(77,13),point(77,100),unit)
                drawCircle(Color.White,4 * unit,point(77,13))
            } else {
                val a = point(17,10)
                val b = point(73,206)
                val c = point(129,10)
                val curve = Path().apply { moveTo(a.x,a.y); quadraticBezierTo(b.x,b.y,c.x,c.y) }
                drawPath(curve,accent,style = Stroke(3 * unit))
                drawCircle(Color.White,4 * unit,point(73,108))
            }
        }
        Column(Modifier.align(Alignment.CenterStart).fillMaxWidth(0.64f).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("SΣB ACADEMY", color = accent, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp)
            Text(item.title, color = Color.White, fontSize = 19.sp, fontWeight = FontWeight.Bold)
            Text("${item.category} · $caption", color = Color.White, fontSize = 12.sp)
        }
    }
}
