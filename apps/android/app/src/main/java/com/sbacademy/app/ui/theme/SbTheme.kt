package com.sbacademy.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color

enum class SbThemeMode(val label: String) {
    AURORA_DARK("Aurora Dark"),
    PEARL_LIGHT("Pearl Light"),
    AMOLED_BLACK("AMOLED Black"),
    EMERALD_FOCUS("Emerald Focus")
}

@Immutable
data class SbPalette(
    val mode: SbThemeMode,
    val bg: Color,
    val surface: Color,
    val surface2: Color,
    val border: Color,
    val text: Color,
    val muted: Color,
    val navBg: Color,
    val pillBg: Color,
    val pillText: Color,
    val gradStart: Color,
    val gradMid: Color,
    val gradEnd: Color,
    val success: Color = Color(0xFF34D399),
    val warning: Color = Color(0xFFFBBF24),
    val danger: Color = Color(0xFFF472B6),
    val isDark: Boolean = true
) {
    val gradient: Brush
        get() = Brush.linearGradient(listOf(gradStart, gradMid, gradEnd))
}

val AuroraDarkPalette = SbPalette(
    mode = SbThemeMode.AURORA_DARK,
    bg = Color(0xFF081120),
    surface = Color(0xFF111C33),
    surface2 = Color(0xFF172542),
    border = Color(0x24C4B5FD),
    text = Color(0xFFF8FAFF),
    muted = Color(0xFF9AA6C4),
    navBg = Color(0xFF0C172B),
    pillBg = Color(0x3D8B5CF6),
    pillText = Color(0xFFE9D5FF),
    gradStart = Color(0xFF2563EB),
    gradMid = Color(0xFF8B5CF6),
    gradEnd = Color(0xFFEC4899),
    isDark = true
)

val PearlLightPalette = SbPalette(
    mode = SbThemeMode.PEARL_LIGHT,
    bg = Color(0xFFF4F6FC),
    surface = Color(0xFFFFFFFF),
    surface2 = Color(0xFFEEF1FB),
    border = Color(0x18081120),
    text = Color(0xFF0B1222),
    muted = Color(0xFF5A647D),
    navBg = Color(0xFFFFFFFF),
    pillBg = Color(0x1F5334C8),
    pillText = Color(0xFF5334C8),
    gradStart = Color(0xFF2563EB),
    gradMid = Color(0xFF8B5CF6),
    gradEnd = Color(0xFFEC4899),
    isDark = false
)

val AmoledBlackPalette = SbPalette(
    mode = SbThemeMode.AMOLED_BLACK,
    bg = Color(0xFF000000),
    surface = Color(0xFF0A0B0F),
    surface2 = Color(0xFF141720),
    border = Color(0x29A5F3FC),
    text = Color(0xFFFFFFFF),
    muted = Color(0xFF94A3B8),
    navBg = Color(0xFF050608),
    pillBg = Color(0x383B82FF),
    pillText = Color(0xFF93C5FD),
    gradStart = Color(0xFF06B6D4),
    gradMid = Color(0xFF6366F1),
    gradEnd = Color(0xFFA855F7),
    isDark = true
)

val EmeraldFocusPalette = SbPalette(
    mode = SbThemeMode.EMERALD_FOCUS,
    bg = Color(0xFF071A19),
    surface = Color(0xFF0D2726),
    surface2 = Color(0xFF143735),
    border = Color(0x295EEAD4),
    text = Color(0xFFF0FDFA),
    muted = Color(0xFF8DBEB8),
    navBg = Color(0xFF09201F),
    pillBg = Color(0x3D14B8A6),
    pillText = Color(0xFF99F6E4),
    gradStart = Color(0xFF0D9488),
    gradMid = Color(0xFF10B981),
    gradEnd = Color(0xFF3B82F6),
    isDark = true
)

fun paletteFor(mode: SbThemeMode): SbPalette = when (mode) {
    SbThemeMode.AURORA_DARK -> AuroraDarkPalette
    SbThemeMode.PEARL_LIGHT -> PearlLightPalette
    SbThemeMode.AMOLED_BLACK -> AmoledBlackPalette
    SbThemeMode.EMERALD_FOCUS -> EmeraldFocusPalette
}

val LocalSbPalette = staticCompositionLocalOf { AuroraDarkPalette }

@Composable
fun SbAcademyTheme(
    mode: SbThemeMode,
    content: @Composable () -> Unit
) {
    val palette = paletteFor(mode)
    val colorScheme = if (palette.isDark) {
        darkColorScheme(
            primary = palette.gradMid,
            secondary = palette.gradStart,
            tertiary = palette.gradEnd,
            background = palette.bg,
            surface = palette.surface,
            onPrimary = Color.White,
            onBackground = palette.text,
            onSurface = palette.text
        )
    } else {
        lightColorScheme(
            primary = Color(0xFF5334C8),
            secondary = palette.gradStart,
            tertiary = palette.gradEnd,
            background = palette.bg,
            surface = palette.surface,
            onPrimary = Color.White,
            onBackground = palette.text,
            onSurface = palette.text
        )
    }

    CompositionLocalProvider(LocalSbPalette provides palette) {
        MaterialTheme(
            colorScheme = colorScheme,
            content = content
        )
    }
}
