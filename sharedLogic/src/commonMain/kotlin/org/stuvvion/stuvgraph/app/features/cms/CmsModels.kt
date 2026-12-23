package org.stuvvion.stuvgraph.app.features.cms

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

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
    val fields: List<FieldDef> = emptyList(),
    val active: Boolean = true,
    /** Metadatos del editor: `fields.<nombre>.ui` indica el control que usa Studio web para ese campo. */
    val meta: JsonObject = JsonObject(emptyMap()),
    val sortOrder: Int = 0,
) {
    /** Control de Studio web para [field] (`image`, `select`, `checkbox`…), o null si el campo se edita según su tipo. */
    fun widget(field: String): String? = fieldMeta(field)?.get("ui")?.text()

    /** Opciones de una lista: las de la validación o las guardadas por Studio web (`{label, value}` o texto). */
    fun options(field: FieldDef): List<Pair<String, String>> {
        field.validation?.options?.let { list -> return list.map { it to it } }
        val saved = fieldMeta(field.name)?.get("options") as? JsonArray ?: return emptyList()
        return saved.mapNotNull { o ->
            if (o is JsonObject) o["value"]?.text()?.let { v -> v to (o["label"]?.text() ?: v) } else o.text()?.let { it to it }
        }
    }

    private fun fieldMeta(field: String): JsonObject? = (meta["fields"] as? JsonObject)?.get(field) as? JsonObject
}

/** Definición de un campo. [type]: TEXT, RICH_TEXT, … ver `docs/API.md` de stuvgraph-api. */
@Serializable
class FieldDef(
    val name: String,
    val label: String = "",
    val type: String,
    val required: Boolean = false,
    /** Se guarda por idioma. Los demás campos solo existen en el idioma principal. */
    val localized: Boolean = false,
    val description: String? = null,
    val validation: FieldRules? = null,
    val references: List<String>? = null,
    val many: Boolean = false,
    val component: String? = null,
    val components: List<String>? = null,
    val repeatable: Boolean = false,
) {
    val title: String get() = label.ifBlank { name }
}

@Serializable
class FieldRules(val minLength: Int? = null, val maxLength: Int? = null, val min: Double? = null, val max: Double? = null, val options: List<String>? = null)

@Serializable
class EntryInfo(
    val contentType: String,
    val slug: String? = null,
    /** DRAFT | IN_REVIEW | PUBLISHED | SCHEDULED | ARCHIVED */
    val status: String,
    val locale: String? = null,
    val values: JsonObject? = null,
    val seo: JsonObject? = null,
    val version: Int,
    val publishAt: String? = null,
    val publishedAt: String? = null,
    val updatedAt: String,
)

@Serializable class PageMeta(val currentPage: Int, val perPage: Int, val total: Int, val lastPage: Int)

@Serializable
class EntryVersion(val version: Int, val status: String, val author: String? = null, val createdAt: String)

@Serializable
class PreviewLink(val token: String, val url: String? = null, val expiresAt: String)

@Serializable
class MediaInfo(
    val fileName: String,
    val mimeType: String,
    val size: Long,
    val folder: String = "",
    val title: String? = null,
    val alt: Map<String, String> = emptyMap(),
    /** Dirección pública estable. */
    val url: String,
    /** pending | ready */
    val status: String,
    val createdAt: String,
) {
    val isImage: Boolean get() = mimeType.startsWith("image/") && mimeType != "image/svg+xml"
    val name: String get() = title?.takeIf { it.isNotBlank() } ?: fileName
}

@Serializable class UploadTicket(val method: String = "PUT", val url: String, val headers: Map<String, String> = emptyMap())

internal fun JsonElement.text(): String? = (this as? JsonPrimitive)?.contentOrNull

/** Título legible de una entrada: el primer campo de texto habitual que tenga valor. */
fun EntryInfo.displayTitle(): String {
    val v = values ?: return slug ?: "(sin título)"
    return listOf("title", "name", "titulo", "nombre", "heading").firstNotNullOfOrNull { k -> v[k]?.text()?.takeIf { it.isNotBlank() } } ?: slug ?: "(sin título)"
}
