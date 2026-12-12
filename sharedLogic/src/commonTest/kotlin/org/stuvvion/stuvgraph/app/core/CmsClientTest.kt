package org.stuvvion.stuvgraph.app.core

import io.ktor.client.engine.mock.MockEngine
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
import org.stuvvion.stuvgraph.app.core.auth.TokenStore
import org.stuvvion.stuvgraph.app.core.http.ApiError
import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.core.http.createCmsHttpClient
import org.stuvvion.stuvgraph.app.core.project.ProjectSelection
import org.stuvvion.stuvgraph.app.core.storage.InMemorySecureStorage
import org.stuvvion.stuvgraph.app.features.cms.CmsApi
import org.stuvvion.stuvgraph.app.features.cms.displayTitle

class CmsClientTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")
    private val projectId = "0b9f6a1e-2c55-4c43-9a51-6f0f8a1b2c3d"

    private fun setup(handler: io.ktor.client.engine.mock.MockRequestHandler): Pair<CmsApi, ProjectSelection> {
        val storage = InMemorySecureStorage()
        val store = TokenStore(storage).apply { save(AuthTokens("access-1", "r1", Long.MAX_VALUE)) }
        val session = SessionManager(AuthApi(testConfig, mockClient { error("no auth calls") }), store)
        val projects = ProjectSelection(storage)
        return CmsApi(createCmsHttpClient(testConfig, session, projects, MockEngine(handler))) to projects
    }

    @Test
    fun sendsBearerAndActiveProjectToStuvgraphApi() = runTest {
        val seen = mutableListOf<Triple<String, String?, String?>>()
        val (api, projects) = setup { req ->
            seen += Triple(req.url.toString(), req.headers[HttpHeaders.Authorization], req.headers["X-Project-Id"])
            respond("""{"data":[{"type":"project","id":"$projectId","attributes":{"name":"Web","slug":"web","defaultLocale":"es","locales":["es","en"],"createdAt":"2026-12-12T10:00:00Z"}}]}""", HttpStatusCode.OK, json)
        }
        val first = assertIs<ApiResult.Success<*>>(api.projects())
        assertTrue(first.value.toString().isNotEmpty())
        projects.select(projectId)
        api.projects()
        projects.select("not-a-uuid")
        api.projects()
        assertEquals("http://localhost:8090/api/v1/projects", seen[0].first)
        assertEquals("Bearer access-1", seen[0].second)
        assertNull(seen[0].third)
        assertEquals(projectId, seen[1].third)
        assertNull(seen[2].third, "invalid ids are never sent")
    }

    @Test
    fun parsesEntriesPageAndStuvgraphErrors() = runTest {
        val (api, _) = setup { req ->
            if (req.url.encodedPath.endsWith("/post")) respond(
                """{"data":[{"type":"post","id":"e1","attributes":{"contentType":"post","slug":"hola","status":"DRAFT","locale":"es","values":{"title":"Hola mundo"},"version":3,"updatedAt":"2026-12-12T10:00:00Z"}}],"meta":{"page":{"currentPage":1,"perPage":25,"total":1,"lastPage":1}}}""",
                HttpStatusCode.OK, json,
            ) else respond("""{"code":"validation_failed","message":"invalid input","errors":{"es.title":"required"}}""", HttpStatusCode.UnprocessableEntity, json)
        }
        val page = assertIs<ApiResult.Success<org.stuvvion.stuvgraph.app.features.cms.EntryPage>>(api.entries("post", search = "hola"))
        assertEquals("Hola mundo", page.value.items.single().attributes.displayTitle())
        assertEquals(1, page.value.page!!.total)
        val failure = assertIs<ApiResult.Failure>(api.entries("page"))
        val error = assertIs<ApiError.Validation>(failure.error)
        assertEquals("invalid input (es.title: required)", error.message)
    }
}
