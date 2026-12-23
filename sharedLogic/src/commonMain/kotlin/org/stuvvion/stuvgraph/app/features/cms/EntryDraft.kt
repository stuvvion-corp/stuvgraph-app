package org.stuvvion.stuvgraph.app.features.cms

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Reglas del editor de entradas, sin interfaz: qué se envía a la API al guardar un idioma. */
object EntryDraft {
    /**
     * Valores que se guardan. En el idioma principal, todos los que tienen contenido. En los demás, solo los campos traducibles
     * que difieren del principal: la API rechaza los otros, y un campo igual (o vacío) se omite para que siga al idioma principal.
     */
    fun payload(type: ContentTypeInfo, values: JsonObject, default: JsonObject?): JsonObject {
        val filled = clean(values)
        if (default == null) return filled
        val base = clean(default)
        val translatable = type.fields.filter { it.localized }.map { it.name }.toSet()
        return JsonObject(filled.filter { (k, v) -> k in translatable && v != base[k] })
    }

    /** Quita los valores vacíos, también dentro de componentes y bloques: para la API, vacío es «sin valor». */
    fun clean(values: JsonObject): JsonObject = JsonObject(
        values.mapValues { (_, v) -> cleanNested(v) }.filterValues { it !is JsonNull && !(it is JsonPrimitive && it.isString && it.content.isEmpty()) },
    )

    private fun cleanNested(v: JsonElement): JsonElement = when (v) {
        is JsonObject -> clean(v)
        is JsonArray -> JsonArray(v.map(::cleanNested))
        else -> v
    }

    /** El mismo criterio que Studio web: minúsculas sin tildes, palabras separadas por guiones, 190 caracteres. */
    fun slug(text: String): String = buildString {
        text.lowercase().forEach { c -> append(ACCENTS.indexOf(c).let { if (it >= 0) PLAIN[it] else c }) }
    }.replace(Regex("[^a-z0-9]+"), "-").trim('-').take(190).trimEnd('-')

    /** Referencia a un archivo tal como la guarda Studio web en los campos de imagen y archivo de un grupo de campos. */
    fun mediaValue(id: String, m: MediaInfo, locale: String): JsonObject = buildJsonObject {
        put("id", id); put("folder_id", m.folder.ifEmpty { null }); put("name", m.title?.ifBlank { null } ?: m.fileName.substringBeforeLast('.')); put("file_name", m.fileName)
        put("mime_type", m.mimeType); put("size", m.size)
        put("custom_properties", buildJsonObject { put("alt", m.alt[locale] ?: m.alt.values.firstOrNull().orEmpty()); put("title", m.title.orEmpty()); put("caption", ""); put("description", "") })
        listOf("original_url", "thumb_url", "large_url", "webp_url").forEach { put(it, m.url) }
        put("created_at", m.createdAt)
    }

    /** Tipo MIME de los archivos que admite la API; null si no los admite. */
    fun mimeType(fileName: String): String? = MIME[fileName.substringAfterLast('.', "").lowercase()]

    val uploadExtensions: List<String> get() = MIME.keys.toList()

    private const val ACCENTS = "áàäâãåéèëêíìïîóòöôõúùüûñç"
    private const val PLAIN = "aaaaaaeeeeiiiiooooouuuunc"
    private val MIME = mapOf(
        "jpg" to "image/jpeg", "jpeg" to "image/jpeg", "png" to "image/png", "gif" to "image/gif", "webp" to "image/webp", "avif" to "image/avif", "svg" to "image/svg+xml",
        "pdf" to "application/pdf", "txt" to "text/plain", "csv" to "text/csv", "json" to "application/json",
        "mp4" to "video/mp4", "webm" to "video/webm", "mp3" to "audio/mpeg", "ogg" to "audio/ogg", "wav" to "audio/wav",
    )
}
