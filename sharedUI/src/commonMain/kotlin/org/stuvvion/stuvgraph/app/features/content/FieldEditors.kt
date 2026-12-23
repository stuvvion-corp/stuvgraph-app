package org.stuvvion.stuvgraph.app.features.content

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put
import org.stuvvion.stuvgraph.app.features.cms.CmsApi
import org.stuvvion.stuvgraph.app.features.cms.ContentTypeInfo
import org.stuvvion.stuvgraph.app.features.cms.EntryDraft
import org.stuvvion.stuvgraph.app.features.cms.FieldDef
import org.stuvvion.stuvgraph.app.features.cms.displayTitle
import org.stuvvion.stuvgraph.app.features.media.MediaPickerDialog
import org.stuvvion.stuvgraph.app.features.media.MediaTile
import org.stuvvion.stuvgraph.app.ui.AppIcons
import org.stuvvion.stuvgraph.app.ui.GlassRow
import org.stuvvion.stuvgraph.app.ui.Picker
import org.stuvvion.stuvgraph.app.ui.StateBox
import org.stuvvion.stuvgraph.app.ui.dateTime
import org.stuvvion.stuvgraph.app.ui.rememberLoader

/** Lo que comparten todos los campos de un formulario. [components]: definición de cada grupo de campos por `apiId`. */
class FormContext(
    val cms: CmsApi, val components: Map<String, ContentTypeInfo>, val locale: String, val defaultLocale: String, val enabled: Boolean, val revision: Int,
)

private fun JsonElement?.string(): String = (this as? JsonPrimitive)?.contentOrNull.orEmpty()
private fun JsonElement?.items(): List<JsonElement> = (this as? JsonArray).orEmpty()
private fun List<JsonElement>.json(): JsonElement? = if (isEmpty()) null else JsonArray(this)

/** Editor de un campo según su tipo. [path] lo identifica dentro de la entrada; [onChange] con null lo deja sin valor. */
@Composable
fun FieldEditor(form: FormContext, owner: ContentTypeInfo, field: FieldDef, value: JsonElement?, path: String, onChange: (JsonElement?) -> Unit) {
    val text = { s: String -> onChange(if (s.isEmpty()) null else JsonPrimitive(s)) }
    // Los campos de un grupo guardan el control que Studio web usa para ellos; la API solo los conoce como texto o JSON.
    when (owner.widget(field.name)) {
        "image", "file" -> if (field.type == "JSON") return StudioMediaField(form, field, value, onChange)
        "select", "radio" -> if (field.type == "JSON") return Labeled(field) { OptionPicker(owner.options(field), value.string(), form.enabled, text) }
        "checkbox" -> if (field.type == "JSON") return Labeled(field) { Checklist(owner.options(field), value, form.enabled, onChange) }
        "textarea" -> return TextInput(form, field, value.string(), path, lines = 4, onChange = text)
        "date" -> if (field.type == "TEXT") return DateField(form, field, value.string(), text)
    }
    when (field.type) {
        "TEXT", "SLUG" -> TextInput(form, field, value.string(), path, onChange = text)
        "EMAIL" -> TextInput(form, field, value.string(), path, keyboard = KeyboardType.Email, onChange = text)
        "URL" -> TextInput(form, field, value.string(), path, keyboard = KeyboardType.Uri, onChange = text)
        "COLOR" -> TextInput(form, field, value.string(), path, hint = "#RRGGBB", onChange = text)
        "RICH_TEXT" -> Labeled(field) { HtmlEditor(value.string(), form.enabled, "$path@${form.revision}", text) }
        "MARKDOWN" -> TextInput(form, field, value.string(), path, lines = 8, onChange = text)
        "INTEGER" -> NumberInput(form, field, value, path, decimals = false, onChange)
        "NUMBER" -> NumberInput(form, field, value, path, decimals = true, onChange)
        "BOOLEAN" -> Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(field.title)
            Switch((value as? JsonPrimitive)?.booleanOrNull == true, { onChange(JsonPrimitive(it)) }, enabled = form.enabled)
        }
        "DATE" -> DateField(form, field, value.string(), text)
        "DATETIME" -> DateTimeField(form, field, value.string(), text)
        "ENUM" -> Labeled(field) { OptionPicker(owner.options(field), value.string(), form.enabled, text) }
        "MEDIA" -> MediaField(form, field, value, onChange)
        "LOCATION" -> LocationField(form, field, value, path, onChange)
        "REFERENCE" -> ReferenceField(form, field, value, onChange)
        "COMPONENT" -> ComponentField(form, field, value, path, onChange)
        "DYNAMIC_ZONE" -> ZoneField(form, field, value, path, onChange)
        else -> JsonField(form, field, value, path, onChange)
    }
}

@Composable
private fun Labeled(field: FieldDef, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(field.title + if (field.required) " *" else "", style = MaterialTheme.typography.labelLarge)
        field.description?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        content()
    }
}

@Composable
private fun TextInput(form: FormContext, field: FieldDef, value: String, path: String, lines: Int = 1, keyboard: KeyboardType = KeyboardType.Text, hint: String? = null, onChange: (String) -> Unit) {
    val help = listOfNotNull(field.description?.ifBlank { null }, hint, field.validation?.maxLength?.let { "${value.length} de $it caracteres" }).joinToString(". ")
    OutlinedTextField(
        value, onChange, label = { Text(field.title + if (field.required) " *" else "") }, singleLine = lines == 1, minLines = lines, enabled = form.enabled,
        keyboardOptions = KeyboardOptions(keyboardType = keyboard), modifier = Modifier.fillMaxWidth(), supportingText = if (help.isEmpty()) null else ({ Text(help) }),
    )
}

/** Conserva lo escrito mientras no sea un número: así se puede teclear «-» o «3,». Lo que no se entiende no se guarda como cero. */
@Composable
private fun NumberInput(form: FormContext, field: FieldDef, value: JsonElement?, path: String, decimals: Boolean, onChange: (JsonElement?) -> Unit) {
    var text by remember(path, form.revision) { mutableStateOf(value.string()) }
    fun parse(s: String): Number? = s.trim().replace(',', '.').let { if (decimals) it.toDoubleOrNull()?.takeIf { d -> d.isFinite() } else it.toLongOrNull() }
    OutlinedTextField(
        text, { text = it; onChange(if (it.isBlank()) null else parse(it)?.let { n -> JsonPrimitive(n) } ?: JsonPrimitive(it)) },
        label = { Text(field.title + if (field.required) " *" else "") }, singleLine = true, enabled = form.enabled, isError = text.isNotBlank() && parse(text) == null,
        keyboardOptions = KeyboardOptions(keyboardType = if (decimals) KeyboardType.Decimal else KeyboardType.Number), modifier = Modifier.fillMaxWidth(),
        supportingText = if (text.isNotBlank() && parse(text) == null) ({ Text(if (decimals) "Escribe un número" else "Escribe un número entero") }) else null,
    )
}

@Composable
private fun OptionPicker(options: List<Pair<String, String>>, value: String, enabled: Boolean, onChange: (String) -> Unit) {
    if (!enabled) return Text(options.firstOrNull { it.first == value }?.second ?: value.ifEmpty { "Sin elegir" })
    val selected = options.firstOrNull { it.first == value } ?: value.ifEmpty { null }?.let { it to it }
    Picker("Elegir", options, selected, { it.second }, { onChange(it?.first.orEmpty()) }, allowClear = "Ninguna")
}

@Composable
private fun Checklist(options: List<Pair<String, String>>, value: JsonElement?, enabled: Boolean, onChange: (JsonElement?) -> Unit) {
    val chosen = value.items().map { it.string() }
    options.forEach { (key, label) ->
        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(key in chosen, { on -> onChange((if (on) chosen + key else chosen - key).map { JsonPrimitive(it) }.json()) }, enabled = enabled)
            Text(label)
        }
    }
}

@Composable
private fun DateField(form: FormContext, field: FieldDef, value: String, onChange: (String) -> Unit) {
    var picking by remember { mutableStateOf(false) }
    Labeled(field) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(enabled = form.enabled, onClick = { picking = true }) { Text(value.ifEmpty { "Elegir fecha" }) }
            if (value.isNotEmpty() && form.enabled) TextButton(onClick = { onChange("") }) { Text("Quitar") }
        }
    }
    if (picking) DateDialog(value, onDismiss = { picking = false }) { picking = false; onChange(it) }
}

@Composable
private fun DateTimeField(form: FormContext, field: FieldDef, value: String, onChange: (String) -> Unit) {
    var picking by remember { mutableStateOf(false) }
    Labeled(field) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(enabled = form.enabled, onClick = { picking = true }) { Text(if (value.isEmpty()) "Elegir fecha y hora" else dateTime(value)) }
            if (value.isNotEmpty() && form.enabled) TextButton(onClick = { onChange("") }) { Text("Quitar") }
        }
    }
    if (picking) DateTimeDialog(field.title, value, onDismiss = { picking = false }) { picking = false; onChange(it) }
}

@Composable
private fun JsonField(form: FormContext, field: FieldDef, value: JsonElement?, path: String, onChange: (JsonElement?) -> Unit) {
    var text by remember(path, form.revision) { mutableStateOf(value?.takeIf { it !is JsonNull }?.let { PRETTY.encodeToString(JsonElement.serializer(), it) }.orEmpty()) }
    val parsed = runCatching { PRETTY.parseToJsonElement(text) }.getOrNull()
    OutlinedTextField(
        text, { s -> text = s; if (s.isBlank()) onChange(null) else runCatching { PRETTY.parseToJsonElement(s) }.getOrNull()?.let(onChange) },
        label = { Text("${field.title} (JSON)") }, minLines = 3, enabled = form.enabled, isError = text.isNotBlank() && parsed == null, modifier = Modifier.fillMaxWidth(),
        textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
        supportingText = if (text.isNotBlank() && parsed == null) ({ Text("JSON incompleto: se guarda el último valor correcto") }) else null,
    )
}
private val PRETTY = Json { prettyPrint = true }

@Composable
private fun LocationField(form: FormContext, field: FieldDef, value: JsonElement?, path: String, onChange: (JsonElement?) -> Unit) {
    val place = value as? JsonObject
    var lat by remember(path, form.revision) { mutableStateOf(place?.get("lat").string()) }
    var lng by remember(path, form.revision) { mutableStateOf(place?.get("lng").string()) }
    fun coordinate(s: String): JsonPrimitive = s.trim().replace(',', '.').toDoubleOrNull()?.let { JsonPrimitive(it) } ?: JsonPrimitive(s)
    fun send() = onChange(if (lat.isBlank() && lng.isBlank()) null else buildJsonObject { put("lat", coordinate(lat)); put("lng", coordinate(lng)) })
    Labeled(field) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(lat, { lat = it; send() }, label = { Text("Latitud") }, singleLine = true, enabled = form.enabled, modifier = Modifier.weight(1f))
            OutlinedTextField(lng, { lng = it; send() }, label = { Text("Longitud") }, singleLine = true, enabled = form.enabled, modifier = Modifier.weight(1f))
        }
    }
}

/** Campo MEDIA de la API: guarda el id del archivo, o una lista de ids si admite varios. */
@Composable
private fun MediaField(form: FormContext, field: FieldDef, value: JsonElement?, onChange: (JsonElement?) -> Unit) {
    var picking by remember { mutableStateOf(false) }
    val many = field.many || value is JsonArray
    val ids = if (value is JsonArray) value.map { it.string() } else listOfNotNull(value.string().ifEmpty { null })
    fun send(next: List<String>) = onChange(if (many) next.map { JsonPrimitive(it) }.json() else next.firstOrNull()?.let { JsonPrimitive(it) })
    Labeled(field) {
        ids.forEach { id ->
            val item = rememberLoader(id) { form.cms.mediaItem(id) }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                item.data?.data?.attributes?.let { MediaTile(it, Modifier.size(64.dp)) }
                Text(item.data?.data?.attributes?.name ?: item.error ?: "Cargando…", Modifier.weight(1f))
                if (form.enabled) TextButton(onClick = { send(ids - id) }) { Text("Quitar") }
            }
        }
        if (form.enabled && (many || ids.isEmpty())) OutlinedButton(onClick = { picking = true }) { Text("Elegir archivo") }
    }
    if (picking) MediaPickerDialog(form.cms, onlyImages = false, onDismiss = { picking = false }) { m -> picking = false; send((if (many) ids else emptyList()) + m.id) }
}

/** Imagen o archivo de un grupo de campos: Studio web guarda una copia de sus datos dentro del contenido. */
@Composable
private fun StudioMediaField(form: FormContext, field: FieldDef, value: JsonElement?, onChange: (JsonElement?) -> Unit) {
    var picking by remember { mutableStateOf(false) }
    val saved = value as? JsonObject
    Labeled(field) {
        if (saved != null) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            MediaTile(saved["original_url"].string(), saved["mime_type"].string(), Modifier.size(64.dp))
            Text(saved["name"].string().ifEmpty { saved["file_name"].string() }, Modifier.weight(1f))
            if (form.enabled) TextButton(onClick = { onChange(null) }) { Text("Quitar") }
        }
        if (form.enabled) OutlinedButton(onClick = { picking = true }) { Text(if (saved == null) "Elegir archivo" else "Cambiar") }
    }
    if (picking) MediaPickerDialog(form.cms, onlyImages = field.title.isNotEmpty() && saved?.get("mime_type").string().startsWith("image/"), onDismiss = { picking = false }) { m ->
        picking = false; onChange(EntryDraft.mediaValue(m.id, m.attributes, form.defaultLocale))
    }
}

@Composable
private fun ReferenceField(form: FormContext, field: FieldDef, value: JsonElement?, onChange: (JsonElement?) -> Unit) {
    var picking by remember { mutableStateOf(false) }
    val ids = if (value is JsonArray) value.map { it.string() } else listOfNotNull(value.string().ifEmpty { null })
    val targets = field.references.orEmpty().mapNotNull { form.components[it] }
    fun send(next: List<String>) = onChange(if (field.many) next.map { JsonPrimitive(it) }.json() else next.firstOrNull()?.let { JsonPrimitive(it) })
    Labeled(field) {
        ids.forEach { id ->
            // El id no dice de qué tipo es: se busca en los tipos permitidos.
            val entry = rememberLoader(id) { targets.firstNotNullOfOrNull { t -> form.cms.entry(t.apiId, id).takeIf { it.getOrNull() != null } } }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(entry.data?.data?.attributes?.displayTitle() ?: if (entry.loading) "Cargando…" else "Entrada no disponible", Modifier.weight(1f))
                if (form.enabled) TextButton(onClick = { send(ids - id) }) { Text("Quitar") }
            }
        }
        if (form.enabled) OutlinedButton(onClick = { picking = true }) { Text(if (field.many || ids.isEmpty()) "Elegir entrada" else "Cambiar") }
    }
    if (picking) EntryPickerDialog(form.cms, targets, onDismiss = { picking = false }) { id -> picking = false; send(if (field.many) (ids + id).distinct() else listOf(id)) }
}

@Composable
private fun EntryPickerDialog(cms: CmsApi, types: List<ContentTypeInfo>, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    var type by remember { mutableStateOf(types.firstOrNull()) }
    var search by remember { mutableStateOf("") }
    val page = rememberLoader(type?.apiId to search) { type?.let { cms.entries(it.apiId, size = 30, search = search.trim()) } }
    ListDialog("Elegir entrada", onDismiss, header = {
        if (types.size > 1) Picker("Tipo", types, type, { it.name }, { type = it })
        OutlinedTextField(search, { search = it }, label = { Text("Buscar") }, singleLine = true, modifier = Modifier.fillMaxWidth())
    }) {
        StateBox(page.loading, page.error, empty = page.data?.items?.isEmpty() == true, onRetry = { page.reload() }) {
            page.data?.items.orEmpty().forEach { e -> GlassRow(e.attributes.displayTitle(), e.attributes.slug, onClick = { onPick(e.id) }) }
        }
    }
}

/** Grupo de campos anidado, o lista de grupos si se repite. */
@Composable
private fun ComponentField(form: FormContext, field: FieldDef, value: JsonElement?, path: String, onChange: (JsonElement?) -> Unit) {
    val component = form.components[field.component] ?: return JsonField(form, field, value, path, onChange)
    if (field.repeatable) Labeled(field) {
        Blocks(form, value.items(), path, title = { i, _ -> "${i + 1}" }, component = { component }, onChange = { onChange(it.json()) })
        if (form.enabled) OutlinedButton(onClick = { onChange(JsonArray(value.items() + JsonObject(emptyMap()))) }) { Text("Agregar") }
    } else Labeled(field) {
        if (value is JsonObject) {
            Frame { Fields(form, component, value, path, onChange) }
            if (form.enabled) TextButton(onClick = { onChange(null) }) { Text("Quitar") }
        } else if (form.enabled) OutlinedButton(onClick = { onChange(JsonObject(emptyMap())) }) { Text("Agregar") }
    }
}

/** Zona dinámica: bloques de distintos grupos de campos, en el orden en que se muestran en el sitio. */
@Composable
private fun ZoneField(form: FormContext, field: FieldDef, value: JsonElement?, path: String, onChange: (JsonElement?) -> Unit) {
    var adding by remember { mutableStateOf(false) }
    val allowed = field.components.orEmpty().mapNotNull { form.components[it] }
    fun of(block: JsonElement) = form.components[(block as? JsonObject)?.get("__component").string()]
    Labeled(field) {
        Blocks(form, value.items(), path, title = { _, b -> of(b)?.name ?: "Bloque" }, component = ::of, onChange = { onChange(it.json()) })
        if (form.enabled && allowed.isNotEmpty()) Box {
            OutlinedButton(onClick = { adding = true }) { Text("Agregar bloque") }
            DropdownMenu(adding, { adding = false }) {
                allowed.forEach { c ->
                    DropdownMenuItem(text = { Text(c.name) }, onClick = { adding = false; onChange(JsonArray(value.items() + buildJsonObject { put("__component", c.apiId) })) })
                }
            }
        }
    }
}

@Composable
private fun Blocks(
    form: FormContext, blocks: List<JsonElement>, path: String, title: (Int, JsonElement) -> String, component: (JsonElement) -> ContentTypeInfo?, onChange: (List<JsonElement>) -> Unit,
) {
    // Mover o quitar bloques cambia de sitio lo que se está escribiendo: los campos vuelven a leer su valor.
    var layout by remember { mutableStateOf(0) }
    val inner = FormContext(form.cms, form.components, form.locale, form.defaultLocale, form.enabled, form.revision * 1000 + layout)
    fun rearrange(next: List<JsonElement>) { layout++; onChange(next) }
    blocks.forEachIndexed { i, block ->
        var open by remember(path, i, layout) { mutableStateOf(blocks.size == 1 || (block as? JsonObject)?.keys.orEmpty().none { it != "__component" }) }
        Frame {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = { open = !open }, modifier = Modifier.weight(1f)) {
                    Text(title(i, block) + summary(block), Modifier.weight(1f), fontWeight = FontWeight.SemiBold, maxLines = 1)
                    Icon(if (open) AppIcons.Up else AppIcons.Down, if (open) "Cerrar" else "Abrir", Modifier.size(18.dp))
                }
            }
            if (open) {
                val def = component(block)
                if (def == null || block !is JsonObject) Text("Este bloque usa un grupo de campos que ya no existe.")
                else Fields(inner, def, block, "$path[$i]") { v -> onChange(blocks.toMutableList().also { it[i] = v }) }
                if (form.enabled) Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    MoveButton(AppIcons.Up, "Subir", i > 0) { rearrange(blocks.toMutableList().also { it.add(i - 1, it.removeAt(i)) }) }
                    MoveButton(AppIcons.Down, "Bajar", i < blocks.lastIndex) { rearrange(blocks.toMutableList().also { it.add(i + 1, it.removeAt(i)) }) }
                    MoveButton(AppIcons.Delete, "Quitar", true) { rearrange(blocks.filterIndexed { n, _ -> n != i }) }
                }
            }
        }
    }
}

/** Primer texto del bloque, para reconocerlo sin abrirlo. */
private fun summary(block: JsonElement): String =
    (block as? JsonObject)?.entries?.firstNotNullOfOrNull { (k, v) -> v.takeIf { k != "__component" && it is JsonPrimitive && it.isString }?.string()?.takeIf { it.isNotBlank() && !it.startsWith("<") } }?.let { " · ${it.take(60)}" }.orEmpty()

@Composable
private fun MoveButton(icon: ImageVector, label: String, enabled: Boolean, onClick: () -> Unit) = IconButton(onClick, enabled = enabled) { Icon(icon, label, Modifier.size(18.dp)) }

@Composable
private fun Fields(form: FormContext, component: ContentTypeInfo, value: JsonObject, path: String, onChange: (JsonObject) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        component.fields.forEach { f -> FieldEditor(form, component, f, value[f.name], "$path.${f.name}") { v -> onChange(value.with(f.name, v)) } }
    }
}

@Composable
private fun Frame(content: @Composable ColumnScope.() -> Unit) = Column(
    Modifier.fillMaxWidth().border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(10.dp)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp), content = content,
)
