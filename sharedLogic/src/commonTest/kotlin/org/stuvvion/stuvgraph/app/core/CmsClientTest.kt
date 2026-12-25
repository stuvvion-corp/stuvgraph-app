package org.stuvvion.stuvgraph.app.core

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandler
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.TextContent
import io.ktor.http.headersOf
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.stuvvion.stuvgraph.app.core.auth.AuthApi
import org.stuvvion.stuvgraph.app.core.auth.AuthTokens
import org.stuvvion.stuvgraph.app.core.auth.SessionManager
import org.stuvvion.stuvgraph.app.core.auth.TokenStore
import org.stuvvion.stuvgraph.app.core.http.ApiError
import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.core.http.createCmsHttpClient
import org.stuvvion.stuvgraph.app.core.http.currentRoute
import org.stuvvion.stuvgraph.app.core.project.ProjectSelection
import org.stuvvion.stuvgraph.app.core.storage.InMemorySecureStorage
import org.stuvvion.stuvgraph.app.features.cms.CmsApi
import org.stuvvion.stuvgraph.app.features.cms.Document
import org.stuvvion.stuvgraph.app.features.cms.EntryInfo
import org.stuvvion.stuvgraph.app.features.cms.MediaInfo
import org.stuvvion.stuvgraph.app.features.cms.Resource
import org.stuvvion.stuvgraph.app.features.cms.displayTitle

class CmsClientTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")
    private val projectId = "0b9f6a1e-2c55-4c43-9a51-6f0f8a1b2c3d"

    private fun setup(storageHandler: MockRequestHandler = { error("no uploads") }, handler: MockRequestHandler): Pair<CmsApi, ProjectSelection> {
        val storage = InMemorySecureStorage()
        val store = TokenStore(storage).apply { save(AuthTokens("access-1", "r1", Long.MAX_VALUE)) }
        val session = SessionManager(AuthApi(testConfig, mockClient { error("no auth calls") }), store)
        val projects = ProjectSelection(storage)
        return CmsApi(createCmsHttpClient(testConfig, session, projects, MockEngine(handler)), HttpClient(MockEngine(storageHandler))) to projects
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
    fun versionedBaseUsesTheCurrentRoutes() {
        assertEquals("/v2/settings", currentRoute("/v2/api/v1/settings"))
        assertEquals("https://cms.stuvvion.com/v2/sso/exchange", currentRoute("https://cms.stuvvion.com/v2/api/v1/sso/exchange"))
        assertEquals("/api/v1/settings", currentRoute("/api/v1/settings"))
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

    @Test
    fun savesOneLocaleWithItsVersion() = runTest {
        var sent = ""
        val (api, _) = setup { req ->
            sent = "${req.method.value} ${req.url.encodedPath} ${req.headers["X-Locale"]} ${(req.body as TextContent).text}"
            respond("""{"data":{"type":"post","id":"e1","attributes":{"contentType":"post","status":"DRAFT","version":4,"updatedAt":"2026-12-12T10:00:00Z"}}}""", HttpStatusCode.OK, json)
        }
        val saved = assertIs<ApiResult.Success<Document<Resource<EntryInfo>>>>(api.updateEntry("post", "e1", "en", null, buildJsonObject { put("title", "Hello") }, null, 3))
        assertEquals("""PATCH /api/v1/entries/post/e1 en {"values":{"title":"Hello"},"version":3}""", sent)
        assertEquals(4, saved.value.data.attributes.version)
    }

    @Test
    fun uploadsToTheSignedUrlWithoutTheSessionToken() = runTest {
        val media = { status: String -> """{"type":"media","id":"m1","attributes":{"fileName":"a.png","mimeType":"image/png","size":3,"url":"https://x/a.png","status":"$status","createdAt":"2026-12-12T10:00:00Z"}}""" }
        var upload: HttpRequestData? = null
        val calls = mutableListOf<String>()
        val (api, _) = setup(storageHandler = { req -> upload = req; respond("", HttpStatusCode.OK) }) { req ->
            calls += req.url.encodedPath
            val meta = if (req.url.encodedPath.endsWith("/uploads")) ""","meta":{"upload":{"method":"PUT","url":"https://bucket.test/k?sig=1","headers":{"Content-Type":"image/png","x-amz-server-side-encryption":"AES256"}}}""" else ""
            respond("""{"data":${media(if (meta.isEmpty()) "ready" else "pending")}$meta}""", HttpStatusCode.OK, json)
        }
        val done = assertIs<ApiResult.Success<Document<Resource<MediaInfo>>>>(api.uploadMedia("a.png", "image/png", byteArrayOf(1, 2, 3)))
        assertEquals("ready", done.value.data.attributes.status)
        assertEquals(listOf("/api/v1/media/uploads", "/api/v1/media/m1/complete"), calls)
        assertEquals("PUT", upload!!.method.value)
        assertEquals("AES256", upload!!.headers["x-amz-server-side-encryption"])
        assertEquals("image/png", upload!!.body.contentType.toString())
        assertNull(upload!!.headers[HttpHeaders.Authorization], "the session token never leaves stuvgraph-api")
    }
}
