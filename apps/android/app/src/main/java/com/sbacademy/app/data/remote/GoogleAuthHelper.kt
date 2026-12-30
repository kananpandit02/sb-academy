package com.sbacademy.app.data.remote

import android.content.Context
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.sbacademy.app.BuildConfig
import com.sbacademy.app.data.model.StudentUser

data class GoogleSignInResult(
    val idToken: String,
    val user: StudentUser
)

/**
 * 1-Tap Google Sign-In via Android Credential Manager.
 * Automatically retrieves the student's Google name, email, and profile picture URL.
 */
object GoogleAuthHelper {
    val isConfigured: Boolean
        get() = BuildConfig.GOOGLE_WEB_CLIENT_ID.isNotBlank()

    suspend fun signIn(context: Context): Result<GoogleSignInResult> = runCatching {
        val clientId = BuildConfig.GOOGLE_WEB_CLIENT_ID
        require(clientId.isNotBlank()) { "GOOGLE_WEB_CLIENT_ID not configured yet" }

        val manager = CredentialManager.create(context)
        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(clientId)
            .setAutoSelectEnabled(true)
            .build()

        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()

        val response = manager.getCredential(context = context, request = request)
        val credential = response.credential
        if (credential is CustomCredential &&
            credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
        ) {
            val googleCred = GoogleIdTokenCredential.createFrom(credential.data)
            val user = StudentUser(
                id = googleCred.id,
                fullName = googleCred.displayName ?: googleCred.id.substringBefore("@"),
                email = googleCred.id,
                avatarUrl = googleCred.profilePictureUri?.toString()
            )
            GoogleSignInResult(idToken = googleCred.idToken, user = user)
        } else {
            error("Unexpected credential type returned from Google Sign-In")
        }
    }
}
