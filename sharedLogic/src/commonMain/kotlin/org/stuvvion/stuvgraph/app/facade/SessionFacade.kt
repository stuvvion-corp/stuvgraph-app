package org.stuvvion.stuvgraph.app.facade

import kotlin.js.JsExport
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.stuvvion.stuvgraph.app.core.auth.AuthException
import org.stuvvion.stuvgraph.app.core.auth.SessionState
import org.stuvvion.stuvgraph.app.di.AppContainer

/** status: UNKNOWN | SIGNING_IN | SIGNED_OUT | SIGNED_IN. role: rol en la organización (OWNER, ADMIN, EDITOR…). */
@JsExport
class SessionSnapshot(
    val status: String,
    val username: String?,
    val organizationId: String?,
    val role: String?,
    val canManage: Boolean,
    val message: String?,
)

/** API de sesión consumible desde Swift y JS (callbacks en lugar de Flow/suspend). */
@JsExport
class SessionFacade internal constructor(internal val container: AppContainer) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    /** Notifica el estado actual y cada cambio. Devuelve la función que cancela la suscripción. */
    fun observe(listener: (SessionSnapshot) -> Unit): () -> Unit {
        val job = scope.launch { container.session.state.collect { listener(it.toSnapshot()) } }
        return { job.cancel() }
    }

    fun start() { scope.launch { container.session.start() } }

    fun signIn(email: String, password: String) { scope.launch { container.session.signIn(email, password) } }

    /** Entrada desde Manager: canjea el `?code=` de studio.<dominio>/sso. */
    fun signInWithCode(code: String) { scope.launch { container.session.signInWithCode(code) } }

    fun signOut() { scope.launch { container.signOut() } }

    /** Proyecto activo (UUID) que se envía como `X-Project-Id`; null = el que elija la API (el más antiguo). */
    fun selectProject(projectId: String?) = container.projects.select(projectId)

    fun currentProject(): String? = container.projects.current.value

    /** Avisa de cada cambio de proyecto activo. Devuelve la función que cancela la suscripción. */
    fun observeProject(listener: (String?) -> Unit): () -> Unit {
        val job = scope.launch { container.projects.current.collect { listener(it) } }
        return { job.cancel() }
    }

    // ---- flujos públicos. `done` recibe null si todo fue bien o un mensaje para la persona ----------

    fun forgotPassword(email: String, done: (String?) -> Unit) = run(done) { container.auth.forgotPassword(email) }

    fun resetPassword(token: String, newPassword: String, done: (String?) -> Unit) =
        run(done) { container.auth.resetPassword(token, newPassword) }

    private fun run(done: (String?) -> Unit, block: suspend () -> Unit) {
        scope.launch {
            val error = try {
                block(); null
            } catch (e: CancellationException) {
                throw e
            } catch (e: AuthException) {
                publicMessage(e)
            } catch (e: Exception) {
                "Algo salió mal. Inténtalo de nuevo."
            }
            done(error)
        }
    }
}

private fun publicMessage(e: AuthException): String = when {
    e.status == 0 -> "No se puede conectar con el servidor. Revisa tu conexión."
    e.isRateLimited -> "Demasiados intentos. Espera un momento."
    e.status in 500..599 -> "El servicio no está disponible. Inténtalo más tarde."
    else -> e.message ?: "No se pudo completar la solicitud"
}

private fun SessionState.toSnapshot(): SessionSnapshot = when (this) {
    SessionState.Unknown -> SessionSnapshot("UNKNOWN", null, null, null, false, null)
    SessionState.SigningIn -> SessionSnapshot("SIGNING_IN", null, null, null, false, null)
    is SessionState.SignedOut -> SessionSnapshot("SIGNED_OUT", null, null, null, false, message)
    is SessionState.SignedIn -> SessionSnapshot("SIGNED_IN", user.username, user.organizationId, user.role, user.canManage, null)
}
