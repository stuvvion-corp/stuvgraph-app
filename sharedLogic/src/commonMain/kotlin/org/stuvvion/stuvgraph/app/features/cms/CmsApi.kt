package org.stuvvion.stuvgraph.app.features.cms

import io.ktor.client.HttpClient
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.content.ByteArrayContent
import io.ktor.http.contentType
import io.ktor.http.encodeURLPathPart
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.stuvvion.stuvgraph.app.core.http.ApiError
import org.stuvvion.stuvgraph.app.core.http.ApiJson
import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.core.http.callApi
import org.stuvvion.stuvgraph.app.core.http.safeApiCall

@Serializable private class CreateProjectBody(val name: String, val defaultLocale: String, val locales: List<String>)
@Serializable private class SaveEntryBody(val slug: String?, val values: JsonObject, val seo: JsonObject?, val version: Int?)
@Serializable private class PublishBody(val at: String?)
@Serializable private class StatusBody(val status: String)
@Serializable private class PreviewBody(val locale: String?)
@Serializable private class StartUploadBody(val fileName: String, val mimeType: String, val size: Long, val folder: String?)
@Serializable private class UpdateMediaBody(val title: String?, val alt: Map<String, String>?, val folder: String?)

class EntryPage(val items: List<Resource<EntryInfo>>, val page: PageMeta?)
class MediaPage(val items: List<Resource<MediaInfo>>, val total: Int)

/**
 * Cliente tipado de stuvgraph-api para Compose y pruebas (la web usa la pasarela genérica).
 * [storage] sube archivos a la URL firmada de S3: va sin credenciales de la sesión.
 */
class CmsApi(private val http: HttpClient, private val storage: HttpClient) {
    suspend fun session(): ApiResult<Document<Resource<PanelSessionInfo>>> = http.callApi { get("api/v1/session") }

    suspend fun projects(): ApiResult<Document<List<Resource<ProjectInfo>>>> = http.callApi { get("api/v1/projects") }

    suspend fun createProject(name: String, defaultLocale: String, locales: List<String>): ApiResult<Document<Resource<ProjectInfo>>> =
        http.callApi {
            post("api/v1/projects") { contentType(ContentType.Application.Json); setBody(CreateProjectBody(name, defaultLocale, locales)) }
        }

    suspend fun contentTypes(): ApiResult<Document<List<Resource<ContentTypeInfo>>>> = http.callApi { get("api/v1/content-types") }

    /** Crea los tipos básicos que falten (posts, páginas, legales y categorías). Roles OWNER y ADMIN. */
    suspend fun bootstrap(): ApiResult<Document<List<Resource<ContentTypeInfo>>>> = http.callApi { post("api/v1/content-types/bootstrap") }

    suspend fun entries(type: String, page: Int = 1, size: Int = 25, search: String? = null, status: String? = null, locale: String? = null): ApiResult<EntryPage> =
        when (val r = http.callApi<JsonObject> {
            get("api/v1/entries/${type.encodeURLPathPart()}") {
                parameter("page[number]", page); parameter("page[size]", size); parameter("sort", "-updatedAt")
                if (!search.isNullOrBlank()) parameter("filter[search]", search)
                if (status != null) parameter("filter[status]", status)
                if (locale != null) header("X-Locale", locale)
            }
        }) {
            is ApiResult.Failure -> r
            is ApiResult.Success -> ApiResult.Success(
                EntryPage(
                    ApiJson.decodeFromJsonElement(r.value["data"]!!),
                    r.value["meta"]?.jsonObject?.get("page")?.let { ApiJson.decodeFromJsonElement<PageMeta>(it) },
                ),
            )
        }

    suspend fun entry(type: String, id: String, locale: String? = null): ApiResult<Document<Resource<EntryInfo>>> = http.callApi {
        get("api/v1/entries/${type.encodeURLPathPart()}/${id.encodeURLPathPart()}") { if (locale != null) header("X-Locale", locale) }
    }

    /** Crea un borrador. La API exige que la primera versión sea en el idioma principal. */
    suspend fun createEntry(type: String, slug: String?, values: JsonObject, seo: JsonObject?): ApiResult<Document<Resource<EntryInfo>>> =
        http.callApi { post(path(type)) { json(SaveEntryBody(slug, values, seo, null)) } }

    /** Reemplaza los valores de UN idioma. [version] es la que se abrió: si otra persona guardó después, la API responde 409. */
    suspend fun updateEntry(type: String, id: String, locale: String, slug: String?, values: JsonObject, seo: JsonObject?, version: Int): ApiResult<Document<Resource<EntryInfo>>> =
        http.callApi { patch(path(type, id)) { header("X-Locale", locale); json(SaveEntryBody(slug, values, seo, version)) } }

    /** Publica ya, o programa si [at] (ISO-8601) es futuro. */
    suspend fun publish(type: String, id: String, at: String? = null): ApiResult<Document<Resource<EntryInfo>>> =
        http.callApi { post(path(type, id, "publish")) { json(PublishBody(at)) } }

    suspend fun changeStatus(type: String, id: String, status: String): ApiResult<Document<Resource<EntryInfo>>> =
        http.callApi { post(path(type, id, "status")) { json(StatusBody(status)) } }

    suspend fun deleteEntry(type: String, id: String): ApiResult<Unit> = safeApiCall({ }) { http.delete(path(type, id)) }

    suspend fun versions(type: String, id: String): ApiResult<Document<List<Resource<EntryVersion>>>> = http.callApi { get(path(type, id, "versions")) }

    /** Deja la entrada como borrador con el contenido de [version]. */
    suspend fun restore(type: String, id: String, version: Int): ApiResult<Document<Resource<EntryInfo>>> =
        http.callApi { post(path(type, id, "versions", version.toString(), "restore")) }

    suspend fun preview(type: String, id: String, locale: String?): ApiResult<Document<PreviewLink>> =
        http.callApi { post(path(type, id, "preview")) { json(PreviewBody(locale)) } }

    // ---- Medios
    suspend fun media(page: Int = 1, size: Int = 40, search: String? = null, folder: String? = null): ApiResult<MediaPage> =
        when (val r = http.callApi<Document<List<Resource<MediaInfo>>>> {
            get("api/v1/media") {
                parameter("page[number]", page); parameter("page[size]", size)
                if (!search.isNullOrBlank()) parameter("filter[search]", search)
                if (!folder.isNullOrBlank()) parameter("filter[folder]", folder)
            }
        }) {
            is ApiResult.Failure -> r
            is ApiResult.Success -> ApiResult.Success(MediaPage(r.value.data, r.value.meta?.get("page")?.jsonObject?.get("total")?.jsonPrimitive?.intOrNull ?: r.value.data.size))
        }

    suspend fun mediaFolders(): ApiResult<Document<List<String>>> = http.callApi { get("api/v1/media/folders") }
    suspend fun mediaItem(id: String): ApiResult<Document<Resource<MediaInfo>>> = http.callApi { get("api/v1/media/${id.encodeURLPathPart()}") }

    /** Sube un archivo: la API firma una URL, el archivo va directo a S3 y la API comprueba tamaño y tipo. */
    suspend fun uploadMedia(fileName: String, mimeType: String, bytes: ByteArray, folder: String? = null): ApiResult<Document<Resource<MediaInfo>>> {
        val started = when (val r = http.callApi<Document<Resource<MediaInfo>>> { post("api/v1/media/uploads") { json(StartUploadBody(fileName, mimeType, bytes.size.toLong(), folder)) } }) {
            is ApiResult.Failure -> return r
            is ApiResult.Success -> r.value
        }
        val ticket = started.meta?.get("upload")?.let { ApiJson.decodeFromJsonElement<UploadTicket>(it) }
            ?: return ApiResult.Failure(ApiError.Unknown(null, "La API no devolvió la dirección de subida"))
        val sent = safeApiCall({ }) {
            storage.request(ticket.url) {
                method = HttpMethod.parse(ticket.method)
                // Content-Type y Content-Length los pone el cuerpo; Ktor no permite fijarlos como cabecera.
                ticket.headers.filterKeys { k -> UNSAFE_HEADERS.none { it.equals(k, ignoreCase = true) } }.forEach { (k, v) -> header(k, v) }
                setBody(ByteArrayContent(bytes, ContentType.parse(mimeType)))
            }
        }
        if (sent is ApiResult.Failure) return ApiResult.Failure(ApiError.Unknown(null, "No se pudo subir el archivo"))
        return http.callApi { post("api/v1/media/${started.data.id.encodeURLPathPart()}/complete") }
    }

    suspend fun updateMedia(id: String, title: String?, alt: Map<String, String>?, folder: String?): ApiResult<Document<Resource<MediaInfo>>> =
        http.callApi { patch("api/v1/media/${id.encodeURLPathPart()}") { json(UpdateMediaBody(title, alt, folder)) } }

    suspend fun deleteMedia(id: String): ApiResult<Unit> = safeApiCall({ }) { http.delete("api/v1/media/${id.encodeURLPathPart()}") }

    private fun path(vararg parts: String): String = "api/v1/entries/" + parts.joinToString("/") { it.encodeURLPathPart() }
    private inline fun <reified T> HttpRequestBuilder.json(body: T) { contentType(ContentType.Application.Json); setBody(body) }

    private companion object { val UNSAFE_HEADERS = listOf(HttpHeaders.ContentType, HttpHeaders.ContentLength, HttpHeaders.Host) }
}
