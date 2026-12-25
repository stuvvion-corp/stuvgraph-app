package org.stuvvion.stuvgraph.app.core.http

import io.ktor.client.HttpClient
import io.ktor.client.HttpClientConfig
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.call.body
import io.ktor.client.plugins.DefaultRequest
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.api.createClientPlugin
import io.ktor.client.plugins.auth.Auth
import io.ktor.client.plugins.auth.providers.BearerTokens
import io.ktor.client.plugins.auth.providers.bearer
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.logging.LogLevel
import io.ktor.client.plugins.logging.Logger
import io.ktor.client.plugins.logging.Logging
import io.ktor.client.statement.HttpResponse
import io.ktor.http.HttpHeaders
import io.ktor.http.encodedPath
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.CancellationException
import org.stuvvion.stuvgraph.app.core.auth.SessionManager
import org.stuvvion.stuvgraph.app.core.auth.b64url
import org.stuvvion.stuvgraph.app.core.config.EnvironmentConfig
import org.stuvvion.stuvgraph.app.core.platform.secureRandomBytes
import org.stuvvion.stuvgraph.app.core.project.ProjectSelection

private val CorrelationId = createClientPlugin("CorrelationId") {
    onRequest { request, _ ->
        // Formato válido para el backend: [A-Za-z0-9._-]{1,64}
        request.headers.append("X-Correlation-Id", b64url(secureRandomBytes(12)))
    }
}

private val VersionedBase = Regex("(/v\\d+)/api/v1/")

/** Con una base versionada (`…/v2`) la ruta vigente es `/v2/{recurso}`: el gateway antepone `/api/v1`. */
internal fun currentRoute(path: String): String = path.replaceFirst(VersionedBase, "$1/")

private val CurrentRoutes = createClientPlugin("CurrentRoutes") {
    onRequest { request, _ -> request.url.encodedPath = currentRoute(request.url.encodedPath) }
}

private fun HttpClientConfig<*>.configureCommon(config: EnvironmentConfig) {
    expectSuccess = false
    install(ContentNegotiation) { json(ApiJson) }
    install(HttpTimeout) {
        connectTimeoutMillis = 10_000
        requestTimeoutMillis = 30_000
    }
    if (!config.isProd) {
        // Solo URL/estado; nunca cuerpos ni Authorization (los cuerpos del endpoint de token contienen secretos).
        install(Logging) {
            logger = object : Logger { override fun log(message: String) { println("[http] $message") } }
            level = LogLevel.INFO
            sanitizeHeader { it.equals(HttpHeaders.Authorization, ignoreCase = true) }
        }
    }
}

/** Client without Bearer: public authentication endpoints (login, refresh, recovery). */
fun createAuthHttpClient(config: EnvironmentConfig): HttpClient = HttpClient { configureCommon(config) }

/**
 * Cliente de stuvgraph-api: base URL por ambiente, Bearer (JWT de Management) con refresh ante 401
 * y `X-Project-Id` del proyecto activo.
 */
fun createCmsHttpClient(config: EnvironmentConfig, session: SessionManager, projects: ProjectSelection, engine: HttpClientEngine? = null): HttpClient =
    if (engine != null) HttpClient(engine) { configureCms(config, session, projects) } else HttpClient { configureCms(config, session, projects) }

private fun HttpClientConfig<*>.configureCms(config: EnvironmentConfig, session: SessionManager, projects: ProjectSelection) {
    configureCommon(config)
    install(DefaultRequest) {
        url(config.cmsBaseUrl + "/")
        headers.append(HttpHeaders.Accept, "application/json")
    }
    install(CorrelationId)
    install(CurrentRoutes)
    install(createClientPlugin("ProjectHeader") {
        onRequest { request, _ ->
            projects.current.value?.let { if (!request.headers.contains("X-Project-Id")) request.headers.append("X-Project-Id", it) }
        }
    })
    install(Auth) {
        bearer {
            loadTokens { session.currentTokens()?.let { BearerTokens(it.accessToken, it.refreshToken) } }
            refreshTokens {
                session.refreshAfterUnauthorized(oldTokens?.accessToken)
                    ?.let { BearerTokens(it.accessToken, it.refreshToken) }
            }
            sendWithoutRequest { true }
        }
    }
}

/** Subida a la URL firmada de S3: sin sesión y sin registro, porque la propia URL autoriza la subida. */
fun createStorageHttpClient(): HttpClient = HttpClient {
    expectSuccess = false
    install(HttpTimeout) {
        connectTimeoutMillis = 10_000
        requestTimeoutMillis = 600_000
    }
}

suspend fun <T> safeApiCall(decode: suspend (HttpResponse) -> T, request: suspend () -> HttpResponse): ApiResult<T> =
    try {
        val response = request()
        if (response.status.isSuccess()) ApiResult.Success(decode(response)) else ApiResult.Failure(response.toApiError())
    } catch (e: CancellationException) {
        throw e
    } catch (e: Throwable) {
        ApiResult.Failure(e.toApiError())
    }

/** Uso: `client.callApi<ProjectList> { get("api/v1/projects") }` (rutas relativas, sin "/" inicial). */
suspend inline fun <reified T> HttpClient.callApi(crossinline request: suspend HttpClient.() -> HttpResponse): ApiResult<T> =
    safeApiCall({ it.body<T>() }) { request() }
