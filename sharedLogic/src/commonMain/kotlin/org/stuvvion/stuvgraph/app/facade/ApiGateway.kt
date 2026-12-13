package org.stuvvion.stuvgraph.app.facade

import io.ktor.client.request.header
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpMethod
import io.ktor.http.content.TextContent
import io.ktor.http.isSuccess
import kotlin.js.JsExport
import kotlinx.coroutines.CancellationException
import org.stuvvion.stuvgraph.app.core.http.toApiError
import org.stuvvion.stuvgraph.app.di.AppContainer

/** status 0 = fallo de red/timeout. `errorMessage` viene del error del backend (`message` + `errors`) o del cliente. */
@JsExport
class ApiResponse(val status: Int, val body: String, val errorMessage: String?)

/**
 * Núcleo de la pasarela autenticada hacia stuvgraph-api (Bearer + refresh + correlation id + `X-Project-Id`).
 * La envuelven Web (Promise) e iOS (callback). `locale` → cabecera `X-Locale` (edición por idioma).
 */
internal class ApiGatewayCore(private val container: AppContainer) {
    suspend fun execute(method: String, path: String, body: String?, locale: String? = null): ApiResponse = try {
        val response = container.cmsClient.request(path.trimStart('/')) {
            this.method = HttpMethod.parse(method.uppercase())
            if (!locale.isNullOrBlank()) header("X-Locale", locale)
            if (body != null) setBody(TextContent(body, ContentType.Application.Json))
        }
        if (response.status.isSuccess()) ApiResponse(response.status.value, response.bodyAsText(), null)
        else { val text = runCatching { response.bodyAsText() }.getOrDefault(""); ApiResponse(response.status.value, text, response.toApiError().message) }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Throwable) {
        ApiResponse(0, "", e.toApiError().message)
    }
}
