package org.stuvvion.stuvgraph.app.features.observability

import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.core.http.callApi
import org.stuvvion.stuvgraph.app.features.cms.Document
import org.stuvvion.stuvgraph.app.features.cms.Resource

@Serializable class TrafficOverview(val totals: TrafficTotals, val previous: PreviousTotals, val routes: List<RouteStats> = emptyList(), val consumers: List<ConsumerStats> = emptyList())
@Serializable class TrafficTotals(val requests: Long, val errors4xx: Long, val errors5xx: Long, val bytes: Long, val latencyMs: Latency)
@Serializable class PreviousTotals(val requests: Long)
@Serializable class Latency(val p50: Double, val p95: Double)
@Serializable class RouteStats(val method: String, val route: String, val requests: Long, val errors: Long, val p95: Double)
/** `credential`: nombre de la clave API, o null si ya se borró. */
@Serializable class ConsumerStats(val credential: String? = null, val requests: Long, val errors: Long)

@Serializable
class RequestLog(
    val id: Long, val requestId: String, val method: String, val route: String, val status: Int, val durationMs: Long,
    val credential: String? = null, val error: String? = null, val createdAt: String,
)

class RequestPage(val items: List<RequestLog>, val nextBeforeId: Long?)

/** Tráfico de la API del proyecto activo (roles OWNER y ADMIN). `period`: `1h`, `24h`, `7d` o `30d`; el plan limita cuánto se puede consultar. */
class ObservabilityApi(private val http: HttpClient) {
    suspend fun overview(period: String): ApiResult<Document<Resource<TrafficOverview>>> =
        http.callApi { get("$BASE/overview") { parameter("period", period) } }

    /** De más nueva a más antigua. [status]: `4xx`, `5xx` o null para todas. */
    suspend fun requests(period: String, status: String?, beforeId: Long? = null): ApiResult<RequestPage> =
        when (val r = http.callApi<Document<List<Resource<RequestLog>>>> {
            get("$BASE/logs") { parameter("period", period); parameter("status", status); parameter("beforeId", beforeId) }
        }) {
            is ApiResult.Failure -> r
            is ApiResult.Success -> ApiResult.Success(RequestPage(r.value.data.map { it.attributes }, r.value.meta?.get("nextBeforeId")?.jsonPrimitive?.longOrNull))
        }

    private companion object { const val BASE = "api/v1/observability" }
}
