package org.stuvvion.stuvgraph.app.core

import io.ktor.client.engine.mock.MockRequestHandler
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.runTest
import org.stuvvion.stuvgraph.app.core.auth.AuthApi
import org.stuvvion.stuvgraph.app.core.auth.AuthTokens
import org.stuvvion.stuvgraph.app.core.auth.SessionManager
import org.stuvvion.stuvgraph.app.core.auth.SessionState
import org.stuvvion.stuvgraph.app.core.auth.TokenStore
import org.stuvvion.stuvgraph.app.core.storage.InMemorySecureStorage

class SessionManagerTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")
    private val ownerJwt = jwt("""{"sub":"c1","email":"ana@example.com","actor_type":"TENANT_USER","org_id":"o1","role":"OWNER"}""")
    private val tokens = """{"accessToken":"$ownerJwt","refreshToken":"r2","tokenType":"Bearer","expiresInSeconds":900}"""

    private fun manager(store: TokenStore, now: () -> Long = { 1_000L }, handler: MockRequestHandler) =
        SessionManager(AuthApi(testConfig, mockClient(handler), now), store, now)

    @Test
    fun signInUsesTheCustomerRealmOfManagement() = runTest {
        var path = ""
        val store = TokenStore(InMemorySecureStorage())
        val m = manager(store) { req -> path = req.url.toString(); respond(tokens, HttpStatusCode.OK, json) }
        m.signIn("ana@example.com", "secreto")
        assertEquals("http://localhost:8080/api/v1/tenant/auth/login", path)
        val user = assertIs<SessionState.SignedIn>(m.state.value).user
        assertEquals("ana@example.com", user.username)
        assertEquals("o1", user.organizationId)
        assertTrue(user.canManage)
        assertEquals(1_000L + 900_000L, store.load()!!.expiresAtMs)
    }

    @Test
    fun wrongPasswordGivesAGenericMessage() = runTest {
        val m = manager(TokenStore(InMemorySecureStorage())) { respond("""{"title":"Unauthorized"}""", HttpStatusCode.Unauthorized, json) }
        m.signIn("ana@example.com", "mal")
        assertEquals("Correo o contraseña incorrectos", assertIs<SessionState.SignedOut>(m.state.value).message)
    }

    @Test
    fun expiredTokenIsRefreshedOnRestoreAndRejectedRefreshSignsOut() = runTest {
        val store = TokenStore(InMemorySecureStorage()).apply { save(AuthTokens("old", "r1", expiresAtMs = 500L)) }
        manager(store) { respond(tokens, HttpStatusCode.OK, json) }.also { it.restore() }.let { assertIs<SessionState.SignedIn>(it.state.value) }

        val store2 = TokenStore(InMemorySecureStorage()).apply { save(AuthTokens("old", "r1", expiresAtMs = 500L)) }
        val m2 = manager(store2) { respond("{}", HttpStatusCode.Unauthorized, json) }
        m2.restore()
        assertIs<SessionState.SignedOut>(m2.state.value)
        assertNull(store2.load())
    }

    @Test
    fun ssoCodeIsExchangedAtStuvgraphApiAndHasNoRefresh() = runTest {
        var path = ""
        val store = TokenStore(InMemorySecureStorage())
        val m = manager(store) { req -> path = req.url.toString(); respond("""{"accessToken":"$ownerJwt","tokenType":"Bearer","expiresIn":28800}""", HttpStatusCode.OK, json) }
        m.signInWithCode("codigo-de-un-solo-uso-123")
        assertEquals("${testConfig.cmsBaseUrl}/api/v1/sso/exchange", path)
        assertIs<SessionState.SignedIn>(m.state.value)
        assertNull(store.load()!!.refreshToken)
        assertEquals(1_000L + 28_800_000L, store.load()!!.expiresAtMs)

        val bad = manager(TokenStore(InMemorySecureStorage())) { respond("""{"code":"invalid_code"}""", HttpStatusCode.Unauthorized, json) }
        bad.signInWithCode("caducado-0000000000000")
        assertTrue(assertIs<SessionState.SignedOut>(bad.state.value).message!!.contains("Manager"))
    }
}
