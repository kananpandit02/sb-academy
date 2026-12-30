package com.sbacademy.app.data.remote

import com.sbacademy.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Lightweight Supabase REST / Auth / Storage client using OkHttp.
 * Reads credentials from BuildConfig (local.properties or GitHub Actions secrets).
 */
class SupabaseClient {
    val baseUrl: String = BuildConfig.SUPABASE_URL.trimEnd('/')
    val publishableKey: String = BuildConfig.SUPABASE_PUBLISHABLE_KEY

    val isConfigured: Boolean
        get() = baseUrl.startsWith("http") && publishableKey.isNotBlank()

    internal val http = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .build()

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    suspend fun signInWithGoogleIdToken(idToken: String): Result<JSONObject> =
        withContext(Dispatchers.IO) {
            if (!isConfigured) return@withContext Result.failure(IllegalStateException("Supabase not configured"))
            runCatching {
                val payload = JSONObject()
                    .put("provider", "google")
                    .put("id_token", idToken)
                    .toString()
                val req = Request.Builder()
                    .url("$baseUrl/auth/v1/token?grant_type=id_token")
                    .addHeader("apikey", publishableKey)
                    .addHeader("Content-Type", "application/json")
                    .post(payload.toRequestBody(jsonMedia))
                    .build()
                http.newCall(req).execute().use { res ->
                    val body = res.body?.string().orEmpty()
                    if (!res.isSuccessful) error("Supabase Auth HTTP ${res.code}: $body")
                    JSONObject(body)
                }
            }
        }

    suspend fun callRpc(functionName: String, params: JSONObject, accessToken: String?): Result<String> =
        withContext(Dispatchers.IO) {
            if (!isConfigured) return@withContext Result.failure(IllegalStateException("Supabase not configured"))
            runCatching {
                val builder = Request.Builder()
                    .url("$baseUrl/rest/v1/rpc/$functionName")
                    .addHeader("apikey", publishableKey)
                    .addHeader("Content-Type", "application/json")
                    .post(params.toString().toRequestBody(jsonMedia))
                if (!accessToken.isNullOrBlank()) {
                    builder.addHeader("Authorization", "Bearer $accessToken")
                }
                http.newCall(builder.build()).execute().use { res ->
                    val body = res.body?.string().orEmpty()
                    if (!res.isSuccessful) error("RPC $functionName HTTP ${res.code}: $body")
                    body
                }
            }
        }

    suspend fun getRows(table: String, query: String = "select=*", accessToken: String? = null): Result<String> =
        withContext(Dispatchers.IO) {
            if (!isConfigured) return@withContext Result.failure(IllegalStateException("Supabase not configured"))
            runCatching {
                val builder = Request.Builder()
                    .url("$baseUrl/rest/v1/$table?$query")
                    .addHeader("apikey", publishableKey)
                    .get()
                if (!accessToken.isNullOrBlank()) {
                    builder.addHeader("Authorization", "Bearer $accessToken")
                }
                http.newCall(builder.build()).execute().use { res ->
                    val body = res.body?.string().orEmpty()
                    if (!res.isSuccessful) error("GET $table HTTP ${res.code}: $body")
                    body
                }
            }
        }

    suspend fun fetchAppConfig(): Result<JSONObject?> =
        getRows(table = "sb_v1_app_config", query = "select=min_version_code,latest_version_name,apk_download_url,support_whatsapp,support_email&limit=1")
            .mapCatching { body ->
                val arr = org.json.JSONArray(body)
                if (arr.length() > 0) arr.getJSONObject(0) else null
            }

    object Tables {
        const val CATEGORIES = "sb_v1_categories"
        const val TEST_SERIES = "sb_v1_test_series"
        const val TESTS = "sb_v1_tests"
        const val QUESTIONS = "sb_v1_questions"
        const val PAYMENT_SETTINGS = "sb_v1_payment_settings"
        const val PAYMENT_SUBMISSIONS = "sb_v1_payment_submissions"
        const val ENTITLEMENTS = "sb_v1_student_entitlements"
        const val ATTEMPTS = "sb_v1_attempts"
        const val BOOKMARKS = "sb_v1_question_bookmarks"
        const val SUPPORT_TICKETS = "sb_v1_support_tickets"
        const val ANNOUNCEMENTS = "sb_v1_announcements"
        const val APP_CONFIG = "sb_v1_app_config"
    }
}
