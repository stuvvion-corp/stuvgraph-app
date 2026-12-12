package org.stuvvion.stuvgraph.app.features.cms

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** Contratos de stuvgraph-api (`docs/API.md`). Envoltorio estilo JSON:API: `{data, meta?}`. */
@Serializable class Document<T>(val data: T, val meta: JsonObject? = null)
@Serializable class Resource<A>(val type: String, val id: String, val attributes: A)

@Serializable
class PanelSessionInfo(
    val subject: String,
    val organizationId: String,
    val role: String,
    val canManage: Boolean,
    val projectId: String? = null,
    val abilities: List<String> = emptyList(),
)

@Serializable
class ProjectInfo(val name: String, val slug: String, val defaultLocale: String, val locales: List<String>, val createdAt: String)

@Serializable
class ContentTypeInfo(
    val apiId: String,
    val name: String,
    val description: String? = null,
    /** COLLECTION | SINGLE | COMPONENT */
    val kind: String,
    /** Definición de campos tal cual la devuelve la API (tipos, validaciones, componentes, zonas dinámicas). */
    val fields: JsonElement? = null,
    val active: Boolean = true,
)

@Serializable
class EntryInfo(
    val contentType: String,
    val slug: String? = null,
    /** DRAFT | PUBLISHED | SCHEDULED | ARCHIVED */
    val status: String,
    val locale: String? = null,
    val values: JsonObject? = null,
    val version: Int,
    val publishAt: String? = null,
    val publishedAt: String? = null,
    val updatedAt: String,
)

@Serializable class PageMeta(val currentPage: Int, val perPage: Int, val total: Int, val lastPage: Int)

/** Título legible de una entrada: el primer campo de texto habitual que tenga valor. */
fun EntryInfo.displayTitle(): String {
    val v = values ?: return slug ?: "(sin título)"
    for (k in listOf("title", "name", "titulo", "nombre", "heading")) {
        val e = v[k] ?: continue
        val s = runCatching { (e as kotlinx.serialization.json.JsonPrimitive).content }.getOrNull()
        if (!s.isNullOrBlank()) return s
    }
    return slug ?: "(sin título)"
}
