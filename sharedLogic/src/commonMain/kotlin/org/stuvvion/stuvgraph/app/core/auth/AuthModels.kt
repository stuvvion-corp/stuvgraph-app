package org.stuvvion.stuvgraph.app.core.auth

import kotlinx.serialization.Serializable

/** Tokens en memoria / almacenamiento seguro. toString oculta los valores para no filtrarlos en logs. */
@Serializable
class AuthTokens(
    val accessToken: String,
    val refreshToken: String?,
    val expiresAtMs: Long,
) {
    fun isExpired(nowMs: Long, skewMs: Long = 30_000): Boolean = nowMs + skewMs >= expiresAtMs
    override fun toString(): String = "AuthTokens(<redacted>)"
}

/** Fallo de autenticación. `status` 0 = sin red. */
class AuthException(val status: Int, message: String) : Exception(message) {
    val isRejected: Boolean get() = status == 400 || status == 401 || status == 403
    val isRateLimited: Boolean get() = status == 429
}

/** Persona del panel según su JWT de cliente (solo presentación; la API es quien decide permisos). */
class SessionUser(
    val username: String,
    val organizationId: String?,
    /** OWNER, ADMIN, EDITOR, MEMBER, VIEWER… */
    val role: String?,
) {
    val canManage: Boolean get() = role?.uppercase() in setOf("OWNER", "ADMIN")
}

sealed class SessionState {
    data object Unknown : SessionState()
    data object SigningIn : SessionState()
    class SignedOut(val message: String? = null) : SessionState()
    class SignedIn(val user: SessionUser) : SessionState()
}
