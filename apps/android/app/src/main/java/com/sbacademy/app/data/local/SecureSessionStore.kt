package com.sbacademy.app.data.local

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.sbacademy.app.data.model.StudentUser
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Persists the student's Supabase auth session encrypted with an Android Keystore AES-256-GCM key.
 * Fails closed (returns null) if Keystore encryption/decryption is unavailable or corrupted.
 */
class SecureSessionStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Synchronized
    fun saveSession(auth: JSONObject, user: StudentUser) {
        val payload = JSONObject().apply {
            put("auth", auth)
            put(
                "user",
                JSONObject().apply {
                    put("id", user.id)
                    put("fullName", user.fullName)
                    put("email", user.email)
                    put("avatarUrl", user.avatarUrl ?: JSONObject.NULL)
                }
            )
        }
        val encrypted = encrypt(payload.toString()) ?: return
        prefs.edit().putString(KEY_SESSION, encrypted).apply()
    }

    @Synchronized
    fun updateAuth(nextAuth: JSONObject) {
        val current = loadSession() ?: return
        saveSession(nextAuth, current.second)
    }

    @Synchronized
    fun loadSession(): Pair<JSONObject, StudentUser>? {
        val raw = prefs.getString(KEY_SESSION, null) ?: return null
        val decrypted = decrypt(raw) ?: return null
        return runCatching {
            val root = JSONObject(decrypted)
            val auth = root.getJSONObject("auth")
            val userObj = root.getJSONObject("user")
            val user = StudentUser(
                id = userObj.getString("id"),
                fullName = userObj.getString("fullName"),
                email = userObj.getString("email"),
                avatarUrl = if (userObj.isNull("avatarUrl")) null else userObj.optString("avatarUrl").takeIf { it.isNotBlank() }
            )
            auth to user
        }.getOrNull()
    }

    @Synchronized
    fun clearSession() {
        prefs.edit().remove(KEY_SESSION).apply()
    }

    private fun getOrCreateKey(): SecretKey? = runCatching {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        (keyStore.getKey(KEY_ALIAS, null) as? SecretKey) ?: run {
            val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
            val spec = KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
            generator.init(spec)
            generator.generateKey()
        }
    }.getOrNull()

    private fun encrypt(plainText: String): String? = runCatching {
        val key = getOrCreateKey() ?: return null
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key)
        val iv = cipher.iv
        val cipherBytes = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
        val ivB64 = Base64.encodeToString(iv, Base64.NO_WRAP)
        val dataB64 = Base64.encodeToString(cipherBytes, Base64.NO_WRAP)
        "$ivB64:$dataB64"
    }.getOrNull()

    private fun decrypt(encoded: String): String? = runCatching {
        val parts = encoded.split(':', limit = 2)
        if (parts.size != 2) return null
        val key = getOrCreateKey() ?: return null
        val iv = Base64.decode(parts[0], Base64.NO_WRAP)
        val cipherBytes = Base64.decode(parts[1], Base64.NO_WRAP)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
        String(cipher.doFinal(cipherBytes), Charsets.UTF_8)
    }.getOrNull()

    private companion object {
        const val PREFS_NAME = "sb_academy_secure_session"
        const val KEY_SESSION = "encrypted_session"
        const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        const val KEY_ALIAS = "sb_academy_session_aes"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
    }
}
