package org.stuvvion.stuvgraph.app.core.auth

import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.content.TextContent
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.Serializable
import org.stuvvion.stuvgraph.app.core.http.currentRoute
import org.stuvvion.stuvgraph.app.core.config.EnvironmentConfig
import org.stuvvion.stuvgraph.app.core.http.toApiError
import org.stuvvion.stuvgraph.app.core.time.nowMillis

@Serializable private class CredentialsBody(val email: String, val password: String)
@Serializable private class RefreshBody(val refreshToken: String)
@Serializable private class EmailBody(val email: String)
@Serializable private class ResetBody(val token: String, val newPassword: String)
@Serializable private class CodeBody(val code: String)

/** Sesión de Studio emitida por stuvgraph-api al canjear el código de Manager (sin refresh). */
@Serializable
private class SsoAnswer(val accessToken: String, val expiresIn: Long)

/** Respuesta de token del portal de clientes de Management (`expiresInSeconds`; se acepta `expiresIn`). */
@Serializable
private class TokenAnswer(
    val accessToken: String,
    val refreshToken: String,
    val expiresIn: Long? = null,
    val expiresInSeconds: Long? = null,
)

/**
 * Autenticación contra Management, mismo realm que el portal de clientes de manager: `/api/v1/tenant/auth/...`.
 * El JWT resultante (issuer `stuvvion-management-tenant`, `org_id`, `role`) es el que acepta stuvgraph-api.
 * Cualquier fallo se lanza como [AuthException]; el backend responde de forma genérica (sin enumerar usuarios).
 */
class AuthApi(
    private val config: EnvironmentConfig,
    private val http: HttpClient,
    private val now: () -> Long = ::nowMillis,
) {
    private fun url(suffix: String) = "${config.managementBaseUrl}/api/v1/tenant/auth/$suffix"

    suspend fun login(email: String, password: String): AuthTokens {
        val r = send(url("login"), CredentialsBody(email.trim(), password)).body<TokenAnswer>()
        return tokens(r)
    }

    suspend fun refresh(refreshToken: String): AuthTokens = tokens(send(url("refresh"), RefreshBody(refreshToken)).body<TokenAnswer>())

    /** Revoca la sesión en el servidor. Mejor esfuerzo: las credenciales locales se borran igualmente. */
    suspend fun logout(accessToken: String) {
        send(url("logout"), null, accessToken)
    }

    suspend fun forgotPassword(email: String) {
        send(url("forgot-password"), EmailBody(email.trim()))
    }

    suspend fun resetPassword(token: String, newPassword: String) {
        send(url("reset-password"), ResetBody(token.trim(), newPassword))
    }

    /**
     * Entrada desde Manager ("Abrir" StuvGraph o "Entrar con Stuvvion"): stuvgraph-api canjea el código de un solo uso en
     * Management y devuelve una sesión de Studio. No hay refresh: al caducar se vuelve a entrar por Manager.
     */
    suspend fun exchangeSsoCode(code: String): AuthTokens {
        val r = send(currentRoute("${config.cmsBaseUrl}/api/v1/sso/exchange"), CodeBody(code.trim())).body<SsoAnswer>()
        return AuthTokens(r.accessToken, null, now() + r.expiresIn * 1000)
    }

    private fun tokens(r: TokenAnswer): AuthTokens =
        AuthTokens(r.accessToken, r.refreshToken, now() + (r.expiresInSeconds ?: r.expiresIn ?: 300) * 1000)

    private suspend fun send(url: String, payload: Any?, bearer: String? = null): HttpResponse {
        val response = try {
            http.post(url) {
                contentType(ContentType.Application.Json)
                if (bearer != null) bearerAuth(bearer)
                when (payload) {
                    null -> setBody(TextContent("{}", ContentType.Application.Json))
                    is CredentialsBody -> setBody(payload)
                    is RefreshBody -> setBody(payload)
                    is EmailBody -> setBody(payload)
                    is ResetBody -> setBody(payload)
                    is CodeBody -> setBody(payload)
                    else -> error("unsupported payload")
                }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            throw AuthException(0, e.toApiError().message)
        }
        if (!response.status.isSuccess()) throw AuthException(response.status.value, response.toApiError().message)
        return response
    }
}
