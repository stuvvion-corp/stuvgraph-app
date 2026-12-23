package org.stuvvion.stuvgraph.app.features.content

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.core.http.userMessage
import org.stuvvion.stuvgraph.app.features.cms.CmsApi
import org.stuvvion.stuvgraph.app.features.cms.CmsPermissions
import org.stuvvion.stuvgraph.app.features.cms.ContentTypeInfo
import org.stuvvion.stuvgraph.app.features.cms.EntryDraft
import org.stuvvion.stuvgraph.app.features.cms.EntryInfo
import org.stuvvion.stuvgraph.app.features.cms.ProjectInfo
import org.stuvvion.stuvgraph.app.features.cms.Resource
import org.stuvvion.stuvgraph.app.features.cms.displayTitle
import org.stuvvion.stuvgraph.app.ui.ConfirmDialog
import org.stuvvion.stuvgraph.app.ui.GlassCard
import org.stuvvion.stuvgraph.app.ui.GlassRow
import org.stuvvion.stuvgraph.app.ui.Screen
import org.stuvvion.stuvgraph.app.ui.SectionTitle
import org.stuvvion.stuvgraph.app.ui.StateBox
import org.stuvvion.stuvgraph.app.ui.StatusChip
import org.stuvvion.stuvgraph.app.ui.dateTime
import org.stuvvion.stuvgraph.app.ui.errorOrNull
import org.stuvvion.stuvgraph.app.ui.rememberLoader
import org.stuvvion.stuvgraph.app.ui.statusLabel

private val EMPTY = JsonObject(emptyMap())

/** Estado del editor: la entrada abierta en un idioma y los cambios sin guardar. */
@Stable
private class EditorState(private val cms: CmsApi, private val project: ProjectInfo, val type: ContentTypeInfo, private var id: String?) {
    var locale by mutableStateOf(project.defaultLocale); private set
    var entry by mutableStateOf<Resource<EntryInfo>?>(null); private set
    var components by mutableStateOf(emptyMap<String, ContentTypeInfo>()); private set
    var values by mutableStateOf(EMPTY)
    var slug by mutableStateOf("")
    var seo by mutableStateOf(EMPTY)
    var loading by mutableStateOf(true); private set
    var error by mutableStateOf<String?>(null); private set
    var busy by mutableStateOf(false); private set
    var message by mutableStateOf<String?>(null)
    /** Cambia al cargar otra versión u otro idioma: los campos olvidan el texto que tenían a medio escribir. */
    var revision by mutableStateOf(0); private set
    /** Valores del idioma principal, para saber qué está traducido. null si se edita el principal. */
    private var base: JsonObject? = null

    val isDefault: Boolean get() = locale == project.defaultLocale
    val fields get() = if (isDefault) type.fields else type.fields.filter { it.localized }
    val changed: Boolean get() = values != (entry?.attributes?.values ?: EMPTY) || slug != entry?.attributes?.slug.orEmpty() || seo != (entry?.attributes?.seo ?: EMPTY)

    suspend fun load(target: String = locale) {
        loading = true; error = null; message = null
        if (components.isEmpty()) when (val r = cms.contentTypes()) {
            is ApiResult.Failure -> { error = r.error.userMessage(); loading = false; return }
            is ApiResult.Success -> components = r.value.data.map { it.attributes }.associateBy { it.apiId }
        }
        // Una página única tiene como mucho una entrada: se abre la que exista.
        if (id == null && type.kind == "SINGLE") when (val r = cms.entries(type.apiId, size = 1)) {
            is ApiResult.Failure -> { error = r.error.userMessage(); loading = false; return }
            is ApiResult.Success -> id = r.value.items.firstOrNull()?.id
        }
        id?.let { open ->
            if (target != project.defaultLocale) when (val r = cms.entry(type.apiId, open, project.defaultLocale)) {
                is ApiResult.Failure -> { error = r.error.userMessage(); loading = false; return }
                is ApiResult.Success -> base = r.value.data.attributes.values ?: EMPTY
            } else base = null
            when (val r = cms.entry(type.apiId, open, target)) {
                is ApiResult.Failure -> { error = r.error.userMessage(); loading = false; return }
                is ApiResult.Success -> { locale = target; show(r.value.data) }
            }
        }
        loading = false
    }

    private fun show(e: Resource<EntryInfo>) {
        id = e.id; entry = e
        values = e.attributes.values ?: EMPTY; slug = e.attributes.slug.orEmpty(); seo = e.attributes.seo ?: EMPTY
        revision++
    }

    /** Guarda y devuelve si salió bien. Una entrada nueva sin dirección toma la del título. */
    suspend fun save(): Boolean = run("Cambios guardados") {
        val open = entry
        val data = EntryDraft.payload(type, values, base)
        val address = slug.trim().ifBlank { null }
        val search = EntryDraft.clean(seo)
        if (open == null) cms.createEntry(type.apiId, address ?: EntryDraft.slug(title()).ifBlank { null }, data, search.takeIf { it.isNotEmpty() })
        else cms.updateEntry(type.apiId, open.id, locale, address, data, search.takeIf { seo != (open.attributes.seo ?: EMPTY) }, open.attributes.version)
    }

    suspend fun publish(at: String? = null): Boolean = saved { run(if (at == null) "Publicada" else "Programada para el ${dateTime(at)}") { cms.publish(type.apiId, it, at) } }
    suspend fun changeStatus(status: String): Boolean = saved { run("Estado: ${statusLabel(status).lowercase()}") { cms.changeStatus(type.apiId, it, status) } }
    suspend fun restore(version: Int): String? = cms.restore(type.apiId, entry!!.id, version).errorOrNull().also { if (it == null) { load(); message = "Versión $version recuperada como borrador" } }

    /** Publicar o cambiar de estado siempre actúa sobre lo que se ve en pantalla: primero se guarda. */
    private suspend fun saved(action: suspend (String) -> Boolean): Boolean = (entry != null && !changed || save()) && action(entry!!.id)

    private suspend fun run(done: String, request: suspend () -> ApiResult<org.stuvvion.stuvgraph.app.features.cms.Document<Resource<EntryInfo>>>): Boolean {
        busy = true; message = null
        val r = request()
        if (r is ApiResult.Success) {
            // La respuesta de publicar viene en el idioma principal: en otro idioma se vuelve a leer.
            if (r.value.data.attributes.locale == locale) show(r.value.data) else load()
        }
        busy = false
        message = if (r is ApiResult.Failure) r.error.userMessage() else done
        return r is ApiResult.Success
    }

    private fun title(): String = EntryInfo(type.apiId, status = "DRAFT", values = values, version = 0, updatedAt = "").displayTitle().takeIf { it != "(sin título)" }.orEmpty()
}

@Composable
fun EntryEditorScreen(
    cms: CmsApi, project: ProjectInfo, type: ContentTypeInfo, id: String?, permissions: CmsPermissions, onUnsaved: (Boolean) -> Unit, onDeleted: () -> Unit,
) {
    val state = remember(type.apiId, id) { EditorState(cms, project, type, id) }
    val scope = rememberCoroutineScope()
    val uri = LocalUriHandler.current
    var scheduling by remember { mutableStateOf(false) }
    var history by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var switching by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(state) { state.load() }
    LaunchedEffect(state.changed, state.loading) { onUnsaved(!state.loading && state.changed) }
    DisposableEffect(state) { onDispose { onUnsaved(false) } }

    val entry = state.entry
    val canSave = permissions.can(if (entry == null) "entries:create" else "entries:update")
    val canPublish = permissions.can("entries:publish")
    Screen(if (entry == null) "Nueva entrada" else entry.attributes.displayTitle(), type.name) {
        StateBox(state.loading, state.error, onRetry = { scope.launch { state.load() } }) {
            if (entry != null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                StatusChip(entry.attributes.status)
                Text(
                    entry.attributes.publishAt?.let { "Se publica el ${dateTime(it)}" } ?: "Actualizada el ${dateTime(entry.attributes.updatedAt)}",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            if (project.locales.size > 1 && entry != null && type.fields.any { it.localized }) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (listOf(project.defaultLocale) + (project.locales - project.defaultLocale)).forEach { l ->
                    FilterChip(selected = l == state.locale, label = { Text(l.uppercase()) }, onClick = {
                        if (l != state.locale) if (state.changed) switching = l else scope.launch { state.load(l) }
                    })
                }
            }
            if (!state.isDefault) Text("Aquí solo aparecen los campos traducibles. Lo que no traduzcas se muestra en ${project.defaultLocale.uppercase()}.", style = MaterialTheme.typography.bodySmall)

            val form = FormContext(cms, state.components, state.locale, project.defaultLocale, enabled = canSave && !state.busy, revision = state.revision)
            GlassCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    state.fields.forEach { f -> FieldEditor(form, type, f, state.values[f.name], f.name) { v -> state.values = state.values.with(f.name, v) } }
                    OutlinedTextField(state.slug, { state.slug = it }, label = { Text("Dirección (slug)") }, singleLine = true, enabled = form.enabled, modifier = Modifier.fillMaxWidth(),
                        supportingText = { Text(if (entry == null) "Si la dejas vacía, se crea a partir del título." else "Minúsculas y guiones. Cambiarla cambia la dirección en tu sitio.") })
                }
            }
            SeoFields(state.seo, form.enabled) { state.seo = it }

            if (entry?.attributes?.status == "PUBLISHED" && state.changed) Text("Esta entrada está publicada: al guardar, los cambios se ven de inmediato.", style = MaterialTheme.typography.bodySmall)
            state.message?.let { Text(it) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (canSave) OutlinedButton(enabled = !state.busy && (state.changed || entry == null), onClick = { scope.launch { state.save() } }) { Text("Guardar") }
                if (canPublish && canSave && entry?.attributes?.status != "PUBLISHED") Button(enabled = !state.busy, onClick = { scope.launch { state.publish() } }) { Text("Publicar") }
                if (entry != null) Actions(entry.attributes.status, permissions, enabled = !state.busy) { action ->
                    when (action) {
                        Action.Schedule -> scheduling = true
                        Action.Review -> scope.launch { state.changeStatus("IN_REVIEW") }
                        Action.Draft -> scope.launch { state.changeStatus("DRAFT") }
                        Action.Archive -> scope.launch { state.changeStatus("ARCHIVED") }
                        Action.Preview -> scope.launch {
                            when (val r = cms.preview(type.apiId, entry.id, state.locale)) {
                                is ApiResult.Failure -> state.message = r.error.userMessage()
                                is ApiResult.Success -> r.value.data.url?.let(uri::openUri) ?: run { state.message = "Falta la dirección de vista previa de tu sitio. Se configura en Studio web, en Ajustes, General." }
                            }
                        }
                        Action.History -> history = true
                        Action.Delete -> deleting = true
                    }
                }
            }
        }
    }

    if (scheduling) DateTimeDialog("Programar publicación", null, onDismiss = { scheduling = false }) { at -> scheduling = false; scope.launch { state.publish(at) } }
    if (history && entry != null) HistoryDialog(cms, type, entry, canRestore = permissions.can("entries:update"), onDismiss = { history = false }) { v -> state.restore(v) }
    if (deleting && entry != null) ConfirmDialog("Eliminar entrada", "«${entry.attributes.displayTitle()}» deja de estar disponible en tu sitio y en la API.", "Eliminar", onDismiss = { deleting = false }) {
        cms.deleteEntry(type.apiId, entry.id).errorOrNull().also { if (it == null) onDeleted() }
    }
    switching?.let { l ->
        ConfirmDialog("Cambios sin guardar", "Si cambias de idioma ahora, se pierden los cambios de ${state.locale.uppercase()}.", "Cambiar sin guardar", onDismiss = { switching = null }) { state.load(l); state.error }
    }
}

internal fun JsonObject.with(name: String, value: JsonElement?): JsonObject = JsonObject(if (value == null) this - name else this + (name to value))

private enum class Action(val label: String) {
    Schedule("Programar publicación"), Review("Enviar a revisión"), Draft("Volver a borrador"), Archive("Archivar"), Preview("Vista previa"), History("Historial"), Delete("Eliminar")
}

@Composable
private fun Actions(status: String, permissions: CmsPermissions, enabled: Boolean, onPick: (Action) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val available = Action.entries.filter { a ->
        when (a) {
            Action.Schedule -> permissions.can("entries:publish") && status != "PUBLISHED"
            Action.Review -> permissions.can("entries:update") && status == "DRAFT"
            Action.Draft -> permissions.can("entries:update") && status != "DRAFT"
            Action.Archive -> permissions.can("entries:update") && status != "ARCHIVED"
            Action.Preview, Action.History -> permissions.can("drafts:read")
            Action.Delete -> permissions.can("entries:delete")
        }
    }
    if (available.isNotEmpty()) Box {
        OutlinedButton(enabled = enabled, onClick = { open = true }) { Text("Más") }
        DropdownMenu(open, { open = false }) {
            available.forEach { a -> DropdownMenuItem(text = { Text(a.label, color = if (a == Action.Delete) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface) }, onClick = { open = false; onPick(a) }) }
        }
    }
}

@Composable
private fun SeoFields(seo: JsonObject, enabled: Boolean, onChange: (JsonObject) -> Unit) {
    fun text(key: String) = (seo[key] as? JsonPrimitive)?.contentOrNull.orEmpty()
    fun set(key: String, value: String) = onChange(seo.with(key, value.ifEmpty { null }?.let { JsonPrimitive(it) }))
    SectionTitle("Buscadores")
    GlassCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedTextField(text("title"), { set("title", it) }, label = { Text("Título para buscadores") }, singleLine = true, enabled = enabled, modifier = Modifier.fillMaxWidth(), supportingText = { Text("${text("title").length} de 60 caracteres") })
            OutlinedTextField(text("description"), { set("description", it) }, label = { Text("Descripción") }, minLines = 2, enabled = enabled, modifier = Modifier.fillMaxWidth(), supportingText = { Text("${text("description").length} de 160 caracteres") })
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Ocultar en buscadores")
                Switch((seo["noindex"] as? JsonPrimitive)?.booleanOrNull == true, { onChange(seo.with("noindex", if (it) JsonPrimitive(true) else null)) }, enabled = enabled)
            }
        }
    }
}

@Composable
private fun HistoryDialog(cms: CmsApi, type: ContentTypeInfo, entry: Resource<EntryInfo>, canRestore: Boolean, onDismiss: () -> Unit, onRestore: suspend (Int) -> String?) {
    val versions = rememberLoader(entry.id) { cms.versions(type.apiId, entry.id) }
    var restoring by remember { mutableStateOf<Int?>(null) }
    ListDialog("Historial", onDismiss) {
        StateBox(versions.loading, versions.error, onRetry = { versions.reload() }) {
            versions.data?.data.orEmpty().map { it.attributes }.sortedByDescending { it.version }.forEach { v ->
                GlassRow("Versión ${v.version}", dateTime(v.createdAt), trailing = { StatusChip(v.status) }, onClick = if (canRestore && v.version != entry.attributes.version) ({ restoring = v.version }) else null)
            }
        }
    }
    restoring?.let { v ->
        ConfirmDialog("Recuperar la versión $v", "La entrada vuelve a borrador con ese contenido y deja de estar publicada hasta que la publiques de nuevo.", "Recuperar", onDismiss = { restoring = null }) {
            onRestore(v).also { if (it == null) onDismiss() }
        }
    }
}
