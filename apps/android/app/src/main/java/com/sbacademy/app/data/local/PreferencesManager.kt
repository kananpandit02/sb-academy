package com.sbacademy.app.data.local

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.sbacademy.app.ui.theme.SbThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.sbDataStore by preferencesDataStore(name = "sb_academy_prefs")

class PreferencesManager(private val context: Context) {
    private object Keys {
        val THEME = stringPreferencesKey("theme_mode")
        val LANGUAGE = stringPreferencesKey("app_language")
        val FONT_SIZE_IDX = intPreferencesKey("exam_font_size_idx")
    }

    val themeMode: Flow<SbThemeMode> = context.sbDataStore.data.map { prefs ->
        val saved = prefs[Keys.THEME] ?: SbThemeMode.AURORA_DARK.name
        runCatching { SbThemeMode.valueOf(saved) }.getOrDefault(SbThemeMode.AURORA_DARK)
    }

    val language: Flow<String> = context.sbDataStore.data.map { prefs ->
        prefs[Keys.LANGUAGE] ?: "EN"
    }

    val fontSizeIdx: Flow<Int> = context.sbDataStore.data.map { prefs ->
        prefs[Keys.FONT_SIZE_IDX] ?: 1
    }

    suspend fun setTheme(mode: SbThemeMode) {
        context.sbDataStore.edit { it[Keys.THEME] = mode.name }
    }

    suspend fun setLanguage(lang: String) {
        context.sbDataStore.edit { it[Keys.LANGUAGE] = lang }
    }

    suspend fun setFontSizeIdx(idx: Int) {
        context.sbDataStore.edit { it[Keys.FONT_SIZE_IDX] = idx.coerceIn(0, 2) }
    }
}
