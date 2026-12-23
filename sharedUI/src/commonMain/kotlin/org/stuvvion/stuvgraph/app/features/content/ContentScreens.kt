package org.stuvvion.stuvgraph.app.features.content

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import org.stuvvion.stuvgraph.app.features.cms.CmsApi
import org.stuvvion.stuvgraph.app.features.cms.CmsPermissions
import org.stuvvion.stuvgraph.app.features.cms.ContentTypeInfo
import org.stuvvion.stuvgraph.app.features.cms.displayTitle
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

/** Tipos de contenido del proyecto. Los modelos (campos y grupos de campos) se diseñan en Studio web. */
@Composable
fun ContentScreen(cms: CmsApi, project: String, permissions: CmsPermissions, onOpen: (ContentTypeInfo) -> Unit) {
    val types = rememberLoader(Unit) { cms.contentTypes() }
    val scope = rememberCoroutineScope()
    var message by remember { mutableStateOf<String?>(null) }
    val list = types.data?.data.orEmpty().map { it.attributes }.filter { it.kind != "COMPONENT" && it.active }.sortedBy { it.sortOrder }
    Screen("Contenido", project) {
        StateBox(types.loading, types.error, onRetry = { types.reload() }) {
            if (list.isEmpty()) {
                Text("Este proyecto aún no tiene tipos de contenido.")
                if (permissions.canManage) Button(onClick = { scope.launch { message = cms.bootstrap().errorOrNull(); types.reload() } }) { Text("Crear los tipos básicos") }
                message?.let { Text(it) }
            }
            listOf("COLLECTION" to "Colecciones", "SINGLE" to "Páginas únicas").forEach { (kind, title) ->
                val group = list.filter { it.kind == kind }
                if (group.isNotEmpty()) {
                    SectionTitle(title)
                    GlassCard(Modifier.fillMaxWidth()) { group.forEach { t -> GlassRow(t.name, t.description?.ifBlank { null }, onClick = { onOpen(t) }) } }
                }
            }
        }
    }
}

private val STATUSES = listOf("PUBLISHED", "DRAFT", "IN_REVIEW", "SCHEDULED", "ARCHIVED")
private data class Query(val search: String? = null, val status: String? = null, val page: Int = 1)

@Composable
fun EntriesScreen(cms: CmsApi, type: ContentTypeInfo, permissions: CmsPermissions, onOpen: (String?) -> Unit) {
    var text by remember { mutableStateOf("") }
    var query by remember { mutableStateOf(Query()) }
    val page = rememberLoader(query) { cms.entries(type.apiId, query.page, search = query.search, status = query.status) }
    fun search() { query = query.copy(search = text.trim().ifBlank { null }, page = 1) }
    val total = page.data?.page?.total
    Screen(type.name, total?.let { if (it == 1) "1 entrada" else "$it entradas" }, actions = {
        if (permissions.can("entries:create")) Button(onClick = { onOpen(null) }) { Text("Nueva entrada") }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(text, { text = it }, label = { Text("Buscar") }, singleLine = true, modifier = Modifier.weight(1f),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { search() }))
            OutlinedButton(onClick = ::search) { Text("Buscar") }
        }
        if (permissions.can("drafts:read")) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            STATUSES.forEach { s -> FilterChip(selected = query.status == s, onClick = { query = query.copy(status = if (query.status == s) null else s, page = 1) }, label = { Text(statusLabel(s)) }) }
        }
    }) {
        val data = page.data
        StateBox(page.loading, page.error, empty = data?.items?.isEmpty() == true, emptyText = if (query.search == null && query.status == null) "Aún no hay entradas." else "Ninguna entrada coincide.", onRetry = { page.reload() }) {
            GlassCard(Modifier.fillMaxWidth()) {
                data?.items.orEmpty().forEach { e ->
                    GlassRow(e.attributes.displayTitle(), listOfNotNull(e.attributes.slug?.let { "/$it" }, dateTime(e.attributes.updatedAt)).joinToString(" · "), trailing = { StatusChip(e.attributes.status) }, onClick = { onOpen(e.id) })
                }
            }
            Pages(query.page, data?.page?.lastPage ?: 1) { query = query.copy(page = it) }
        }
    }
}

@Composable
internal fun Pages(page: Int, last: Int, onPage: (Int) -> Unit) {
    if (last > 1) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        TextButton(enabled = page > 1, onClick = { onPage(page - 1) }) { Text("Anterior") }
        Text("Página $page de $last")
        TextButton(enabled = page < last, onClick = { onPage(page + 1) }) { Text("Siguiente") }
    }
}
