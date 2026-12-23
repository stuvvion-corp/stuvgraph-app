package org.stuvvion.stuvgraph.app.core

import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.runTest
import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.features.cms.Document
import org.stuvvion.stuvgraph.app.features.cms.Resource
import org.stuvvion.stuvgraph.app.features.observability.ObservabilityApi
import org.stuvvion.stuvgraph.app.features.observability.RequestPage
import org.stuvvion.stuvgraph.app.features.observability.TrafficOverview

class ObservabilityApiTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")

    @Test
    fun readsTheOverviewOfThePeriod() = runTest {
        var url = ""
        val api = ObservabilityApi(mockClient { request ->
            url = request.url.toString()
            respond(
                """{"data":{"type":"observability-overview","id":"7d","attributes":{"period":"7d","from":"2026-12-15T00:00:00Z","retentionDays":90,"totals":{"requests":100,"errors4xx":4,"errors5xx":1,"errorRate":1.0,"bytes":2097152,"latencyMs":{"avg":15.2,"p50":12.0,"p95":90.5,"p99":120.0}},"previous":{"requests":80,"errors5xx":0,"errorRate":0.0},"series":[],"routes":[{"method":"GET","route":"/api/v1/entries/{type}","requests":90,"errors":1,"errorRate":1.11,"avgMs":14.0,"p95":88.0}],"consumers":[{"credential":null,"requests":10,"errors":0}]}}}""",
                HttpStatusCode.OK, json,
            )
        })
        val overview = assertIs<ApiResult.Success<Document<Resource<TrafficOverview>>>>(api.overview("7d")).value.data.attributes
        assertTrue(url.endsWith("api/v1/observability/overview?period=7d"), url)
        assertEquals(100, overview.totals.requests)
        assertEquals(90.5, overview.totals.latencyMs.p95)
        assertNull(overview.consumers.single().credential)
    }

    @Test
    fun pagesBackwardsAndOnlySendsTheFiltersInUse() = runTest {
        val urls = mutableListOf<String>()
        val api = ObservabilityApi(mockClient { request ->
            urls += request.url.toString()
            val next = if (urls.size == 1) "9" else "null"
            respond(
                """{"data":[{"type":"request-log","id":"9","attributes":{"id":9,"requestId":"r9","method":"GET","route":"/x/{id}","path":"/x/1","status":500,"durationMs":12,"bytes":3,"createdAt":"2026-12-22T15:00:00Z"}}],"meta":{"nextBeforeId":$next}}""",
                HttpStatusCode.OK, json,
            )
        })
        val first = assertIs<ApiResult.Success<RequestPage>>(api.requests("24h", "5xx")).value
        assertEquals(9, first.nextBeforeId)
        assertEquals(500, first.items.single().status)
        val last = assertIs<ApiResult.Success<RequestPage>>(api.requests("24h", null, first.nextBeforeId)).value
        assertNull(last.nextBeforeId)
        assertTrue("status=5xx" in urls[0], urls[0])
        assertFalse("beforeId" in urls[0], urls[0])
        assertTrue("beforeId=9" in urls[1], urls[1])
        assertFalse("status" in urls[1], urls[1])
    }
}
