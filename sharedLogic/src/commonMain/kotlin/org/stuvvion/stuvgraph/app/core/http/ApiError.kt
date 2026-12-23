package org.stuvvion.stuvgraph.app.core.http

import io.ktor.client.plugins.HttpRequestTimeoutException
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Error del backend en cualquiera de los dos formatos del ecosistema:
 * stuvgraph-api `{code, message, errors?}` y Management `application/problem+json` `{title, detail}`.
 */
@Serializable
class Problem(
    val type: String? = null,
    val title: String? = null,
    val status: Int? = null,
    val detail: String? = null,
    val instance: String? = null,
    val code: String? = null,
    val message: String? = null,
    val errors: JsonElement? = null,
)

sealed class ApiError {
    abstract val message: String

    data class Network(override val message: String) : ApiError()
    data object Timeout : ApiError() { override val message: String = "Tiempo de espera agotado" }
    data class Unauthorized(override val message: String) : ApiError()
    data class Forbidden(override val message: String) : ApiError()
    data class NotFound(override val message: String) : ApiError()
    /** 409: `expectedVersion` desactualizada u otro conflicto. */
    data class Conflict(override val message: String) : ApiError()
    data class RateLimited(val retryAfterSeconds: Int?, override val message: String) : ApiError()
    data class Validation(override val message: String) : ApiError()
    /** 402: el plan de la organización no incluye el módulo (p. ej. IA). */
    data class PlanRequired(override val message: String) : ApiError()
    data class Server(val status: Int, override val message: String) : ApiError()
    data class Unknown(val status: Int?, override val message: String) : ApiError()
}

sealed class ApiResult<out T> {
    data class Success<T>(val value: T) : ApiResult<T>()
    data class Failure(val error: ApiError) : ApiResult<Nothing>()

    fun getOrNull(): T? = (this as? Success)?.value
}

val ApiJson: Json = Json {
    ignoreUnknownKeys = true
    isLenient = true
    explicitNulls = false
    coerceInputValues = true // enums desconocidos del backend caen al valor por defecto (UNKNOWN)
}

suspend fun HttpResponse.toApiError(): ApiError {
    val problem = runCatching { ApiJson.decodeFromString<Problem>(bodyAsText()) }.getOrNull()
    val code = status.value
    val fields = (problem?.errors as? JsonObject)?.entries?.joinToString("; ") { (k, v) -> "$k: ${(v as? JsonPrimitive)?.content ?: v}" }
    val base = problem?.message ?: problem?.detail ?: problem?.title ?: "HTTP $code"
    val msg = if (fields.isNullOrEmpty()) base else "$base ($fields)"
    return when {
        code == 401 -> ApiError.Unauthorized(msg)
        code == 403 -> ApiError.Forbidden(msg)
        code == 404 -> ApiError.NotFound(msg)
        code == 409 -> ApiError.Conflict(msg)
        code == 429 -> ApiError.RateLimited(headers[HttpHeaders.RetryAfter]?.toIntOrNull(), msg)
        code == 402 -> ApiError.PlanRequired(msg)
        code == 400 || code == 422 -> ApiError.Validation(msg)
        code in 500..599 -> ApiError.Server(code, msg)
        else -> ApiError.Unknown(code, msg)
    }
}

fun Throwable.toApiError(): ApiError = when (this) {
    is HttpRequestTimeoutException -> ApiError.Timeout
    else -> ApiError.Network(message ?: "Error de red")
}

/** Mensaje para la persona. Los rechazos por contenido o plan conservan el detalle de la API, que nombra el campo o el límite. */
fun ApiError.userMessage(): String = when (this) {
    is ApiError.Network -> "Sin conexión con el servidor"
    ApiError.Timeout -> "El servidor tardó demasiado en responder"
    is ApiError.Unauthorized -> "Sesión no válida. Inicia sesión nuevamente"
    is ApiError.Forbidden -> "No tienes permisos para esta operación"
    is ApiError.NotFound -> "No se encontró"
    is ApiError.Conflict -> if ("modified by someone else" in message) "Otra persona guardó cambios. Vuelve a abrir la entrada" else message
    is ApiError.RateLimited -> "Demasiadas solicitudes" + (retryAfterSeconds?.let { ". Reintenta en $it s" } ?: "")
    is ApiError.Validation, is ApiError.PlanRequired, is ApiError.Unknown -> message
    is ApiError.Server -> if (status == 503) "Este servicio no está disponible ahora" else "Error del servidor ($status)"
}
