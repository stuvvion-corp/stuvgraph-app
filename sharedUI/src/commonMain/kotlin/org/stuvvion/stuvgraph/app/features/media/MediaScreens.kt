package org.stuvvion.stuvgraph.app.features.media

import org.stuvvion.stuvgraph.app.ui.wideDialog
import org.stuvvion.stuvgraph.app.ui.WideDialogProperties
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import kotlinx.coroutines.launch
import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.core.http.userMessage
import org.stuvvion.stuvgraph.app.features.cms.CmsApi
import org.stuvvion.stuvgraph.app.features.cms.CmsPermissions
import org.stuvvion.stuvgraph.app.features.cms.EntryDraft
import org.stuvvion.stuvgraph.app.features.cms.MediaInfo
import org.stuvvion.stuvgraph.app.features.cms.Resource
import org.stuvvion.stuvgraph.app.features.content.Pages
import org.stuvvion.stuvgraph.app.platform.rememberFilePicker
import org.stuvvion.stuvgraph.app.ui.AppIcons
import org.stuvvion.stuvgraph.app.ui.ConfirmDialog
import org.stuvvion.stuvgraph.app.ui.FormDialog
import org.stuvvion.stuvgraph.app.ui.InfoRow
import org.stuvvion.stuvgraph.app.ui.Picker
import org.stuvvion.stuvgraph.app.ui.StateBox
import org.stuvvion.stuvgraph.app.ui.dateTime
import org.stuvvion.stuvgraph.app.ui.errorOrNull
import org.stuvvion.stuvgraph.app.ui.fileSize
import org.stuvvion.stuvgraph.app.ui.rememberLoader

private const val PAGE_SIZE = 40
private const val MAX_UPLOAD = 50L * 1024 * 1024 // límite de la API por defecto (MEDIA_MAX_BYTES)
private data class Query(val search: String? = null, val folder: String? = null, val page: Int = 1)

@Composable
fun MediaScreen(cms: CmsApi, defaultLocale: String, permissions: CmsPermissions) {
    var selected by remember { mutableStateOf<Resource<MediaInfo>?>(null) }
    var version by remember { mutableStateOf(0) }
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Medios", style = MaterialTheme.typography.headlineSmall)
        MediaGrid(cms, version, canUpload = permissions.can("media:upload"), onlyImages = false, modifier = Modifier.weight(1f)) { selected = it }
    }
    selected?.let { m -> MediaDialog(cms, m, defaultLocale, permissions, onDismiss = { selected = null }, onChanged = { selected = null; version++ }) }
}

/** Biblioteca del proyecto para elegir un archivo desde un campo; también permite subir uno nuevo. */
@Composable
fun MediaPickerDialog(cms: CmsApi, onlyImages: Boolean, onDismiss: () -> Unit, onPick: (Resource<MediaInfo>) -> Unit) = AlertDialog(modifier = Modifier.wideDialog(), properties = WideDialogProperties, 
    onDismissRequest = onDismiss, title = { Text("Elegir archivo") },
    text = { MediaGrid(cms, 0, canUpload = true, onlyImages, Modifier.height(460.dp), onPick) },
    confirmButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
)

@Composable
private fun MediaGrid(cms: CmsApi, version: Int, canUpload: Boolean, onlyImages: Boolean, modifier: Modifier, onPick: (Resource<MediaInfo>) -> Unit) {
    val scope = rememberCoroutineScope()
    var text by remember { mutableStateOf("") }
    var query by remember { mutableStateOf(Query()) }
    var uploading by remember { mutableStateOf<String?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    val folders = rememberLoader(version) { cms.mediaFolders() }
    val page = rememberLoader(query to version) { cms.media(query.page, PAGE_SIZE, query.search, query.folder) }
    val upload = rememberFilePicker(EntryDraft.uploadExtensions) { file ->
        val mime = EntryDraft.mimeType(file.name)
        when {
            uploading != null -> Unit
            mime == null -> message = "Ese tipo de archivo no se admite. Usa imágenes, PDF, texto, video o audio."
            file.bytes.size > MAX_UPLOAD -> message = "El archivo supera los 50 MB."
            file.bytes.isEmpty() -> message = "El archivo está vacío."
            else -> scope.launch {
                uploading = file.name; message = null
                when (val r = cms.uploadMedia(file.name, mime, file.bytes, query.folder)) {
                    is ApiResult.Success -> { message = "Subido: ${file.name}"; page.reload(); folders.reload() }
                    is ApiResult.Failure -> message = r.error.userMessage()
                }
                uploading = null
            }
        }
    }
    val items = page.data?.items.orEmpty().filter { it.attributes.status.equals("ready", ignoreCase = true) && (!onlyImages || it.attributes.isImage) }

    LazyVerticalGrid(GridCells.Adaptive(132.dp), modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item(span = { GridItemSpan(maxLineSpan) }) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (canUpload) Button(enabled = uploading == null, onClick = upload) { Text("Subir archivo") }
                uploading?.let { Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) { CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp); Text("Subiendo $it") } }
                message?.let { Text(it) }
                OutlinedTextField(text, { text = it }, label = { Text("Buscar") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { query = query.copy(search = text.trim().ifBlank { null }, page = 1) }))
                val names = folders.data?.data.orEmpty().filter { it.isNotBlank() }
                if (names.isNotEmpty()) Picker("Todas las carpetas", names, query.folder, { it }, { query = query.copy(folder = it, page = 1) }, allowClear = "Todas las carpetas")
                StateBox(page.loading, page.error, empty = items.isEmpty(), emptyText = "No hay archivos aquí.", onRetry = { page.reload() }) {}
            }
        }
        items(items, key = { it.id }) { m ->
            Column(Modifier.clip(RoundedCornerShape(10.dp)).clickable { onPick(m) }, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                MediaTile(m.attributes, Modifier.fillMaxWidth().aspectRatio(1f))
                Text(m.attributes.name, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        item(span = { GridItemSpan(maxLineSpan) }) { Pages(query.page, ((page.data?.total ?: 0) + PAGE_SIZE - 1) / PAGE_SIZE) { query = query.copy(page = it) } }
    }
}

@Composable
fun MediaTile(media: MediaInfo, modifier: Modifier = Modifier) = MediaTile(media.url, media.mimeType, modifier)

@Composable
fun MediaTile(url: String, mimeType: String, modifier: Modifier = Modifier) {
    Box(modifier.clip(RoundedCornerShape(10.dp)).background(MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
        Icon(if (mimeType.startsWith("image/")) AppIcons.Media else AppIcons.File, null, Modifier.size(24.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        if (mimeType.startsWith("image/") && mimeType != "image/svg+xml") AsyncImage(url, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
    }
}

@Composable
private fun MediaDialog(cms: CmsApi, media: Resource<MediaInfo>, locale: String, permissions: CmsPermissions, onDismiss: () -> Unit, onChanged: () -> Unit) {
    val m = media.attributes
    val uri = LocalUriHandler.current
    var title by remember { mutableStateOf(m.title.orEmpty()) }
    var alt by remember { mutableStateOf(m.alt[locale].orEmpty()) }
    var folder by remember { mutableStateOf(m.folder) }
    var deleting by remember { mutableStateOf(false) }
    val canEdit = permissions.can("media:update")
    FormDialog(m.fileName, "Guardar", canEdit, onDismiss, submit = {
        // La API solo cambia lo que recibe: los textos alternativos de otros idiomas se envían para conservarlos.
        cms.updateMedia(media.id, title.trim(), m.alt + (locale to alt.trim()), folder.trim().trim('/')).errorOrNull().also { if (it == null) onChanged() }
    }) {
        if (m.isImage) MediaTile(m, Modifier.fillMaxWidth().height(180.dp))
        InfoRow("Tamaño", fileSize(m.size)); InfoRow("Tipo", m.mimeType); InfoRow("Subido", dateTime(m.createdAt))
        OutlinedTextField(title, { title = it }, label = { Text("Título") }, singleLine = true, enabled = canEdit, modifier = Modifier.fillMaxWidth())
        if (m.mimeType.startsWith("image/")) OutlinedTextField(alt, { alt = it }, label = { Text("Texto alternativo (${locale.uppercase()})") }, enabled = canEdit, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(folder, { folder = it }, label = { Text("Carpeta") }, singleLine = true, enabled = canEdit, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { uri.openUri(m.url) }) { Text("Abrir") }
            if (permissions.can("media:delete")) TextButton(onClick = { deleting = true }) { Text("Eliminar", color = MaterialTheme.colorScheme.error) }
        }
    }
    if (deleting) ConfirmDialog("Eliminar archivo", "Las páginas que usan «${m.name}» dejarán de mostrarlo.", "Eliminar", onDismiss = { deleting = false }) {
        cms.deleteMedia(media.id).errorOrNull().also { if (it == null) onChanged() }
    }
}
