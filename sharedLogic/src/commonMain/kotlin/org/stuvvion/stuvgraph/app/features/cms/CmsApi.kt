package org.stuvvion.stuvgraph.app.features.cms

import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.encodeURLPathPart
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import org.stuvvion.stuvgraph.app.core.http.ApiJson
import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.core.http.callApi

@Serializable private class CreateProjectBody(val name: String, val defaultLocale: String, val locales: List<String>)

class EntryPage(val items: List<Resource<EntryInfo>>, val page: PageMeta?)

/** Cliente tipado de stuvgraph-api para Compose y pruebas (la web e iOS usan la pasarela genérica). */
class CmsApi(private val http: HttpClient) {
    suspend fun session(): ApiResult<Document<Resource<PanelSessionInfo>>> = http.callApi { get("api/v1/session") }

    suspend fun projects(): ApiResult<Document<List<Resource<ProjectInfo>>>> = http.callApi { get("api/v1/projects") }

    suspend fun createProject(name: String, defaultLocale: String, locales: List<String>): ApiResult<Document<Resource<ProjectInfo>>> =
        http.callApi {
            post("api/v1/projects") { contentType(ContentType.Application.Json); setBody(CreateProjectBody(name, defaultLocale, locales)) }
        }

    suspend fun contentTypes(): ApiResult<Document<List<Resource<ContentTypeInfo>>>> = http.callApi { get("api/v1/content-types") }

    suspend fun entries(type: String, page: Int = 1, size: Int = 25, search: String? = null, locale: String? = null): ApiResult<EntryPage> =
        when (val r = http.callApi<JsonObject> {
            get("api/v1/entries/${type.encodeURLPathPart()}") {
                parameter("page[number]", page); parameter("page[size]", size); parameter("sort", "-updatedAt")
                if (!search.isNullOrBlank()) parameter("filter[search]", search)
                if (locale != null) headers.append("X-Locale", locale)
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
        get("api/v1/entries/${type.encodeURLPathPart()}/${id.encodeURLPathPart()}") { if (locale != null) headers.append("X-Locale", locale) }
    }
}
