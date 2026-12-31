package com.sbacademy.app.data.remote

import android.content.ContentResolver
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.UUID

// Tokens stay bound to this sign-in session; refresh updates are persisted by the caller.
class StudentSession(
    private val api: SupabaseClient,
    auth: JSONObject,
    private val onRefreshed: ((JSONObject) -> Unit)? = null
) {
    val uid = auth.getJSONObject("user").getString("id")
    private var token = auth.getString("access_token")
    private var refresh = auth.getString("refresh_token")
    private var expires = auth.getLong("expires_at")
    private val json = "application/json".toMediaType()

    @Synchronized
    private fun bearer(): String {
        if (System.currentTimeMillis() / 1000 + 90 >= expires) {
            val request = base("auth/v1/token?grant_type=refresh_token")
                .post(JSONObject().put("refresh_token", refresh).toString().toRequestBody(json))
            val next = JSONObject(send(request))
            check(next.getJSONObject("user").getString("id") == uid)
            token = next.getString("access_token")
            refresh = next.getString("refresh_token")
            expires = next.getLong("expires_at")
            onRefreshed?.invoke(next)
        }
        return token
    }

    private fun base(path: String) = Request.Builder().url("${api.baseUrl}/$path").header("apikey", api.publishableKey)
    private fun authorized(path: String) = base(path).header("Authorization", "Bearer ${bearer()}")
    private fun send(request: Request.Builder): String =
        api.http.newCall(request.build()).execute().use {
            if (!it.isSuccessful) throw ApiFailure(it.code)
            it.body?.string().orEmpty()
        }

    suspend fun post(path: String, body: JSONObject): String = withContext(Dispatchers.IO) {
        send(authorized("rest/v1/$path").post(body.toString().toRequestBody(json)))
    }

    suspend fun bookmark(id: String, remove: Boolean) = withContext(Dispatchers.IO) {
        if (remove) send(authorized("rest/v1/sb_v1_question_bookmarks?student_id=eq.$uid&question_id=eq.$id").delete())
        else post("sb_v1_question_bookmarks", JSONObject().put("question_id", id).put("student_id", uid))
    }

    suspend fun upload(resolver: ContentResolver, uri: Uri): String = withContext(Dispatchers.IO) {
        require(uri.scheme == "content")
        val mime = resolver.getType(uri)
        val suffix = when (mime) {
            "image/jpeg" -> "jpg"
            "image/png" -> "png"
            "image/webp" -> "webp"
            else -> throw IllegalArgumentException()
        }
        val output = ByteArrayOutputStream()
        requireNotNull(resolver.openInputStream(uri)).use { stream ->
            val buffer = ByteArray(16384)
            while (true) {
                val n = stream.read(buffer)
                if (n < 0) break
                require(output.size() + n <= 5 * 1024 * 1024)
                output.write(buffer, 0, n)
            }
        }
        require(output.size() > 0)
        val path = "$uid/${UUID.randomUUID()}.$suffix"
        send(authorized("storage/v1/object/payment-proofs/$path")
            .post(output.toByteArray().toRequestBody(requireNotNull(mime).toMediaType())))
        path
    }

    suspend fun logout() = withContext(Dispatchers.IO) {
        send(authorized("auth/v1/logout?scope=local").post(ByteArray(0).toRequestBody()))
    }
}

class ApiFailure(val status: Int) : Exception()
