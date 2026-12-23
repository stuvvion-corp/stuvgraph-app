package org.stuvvion.stuvgraph.app.features.content

import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp

private enum class Format(val label: String, val open: String, val close: String) {
    Heading("Título", "<h2>", "</h2>"), Paragraph("Párrafo", "<p>", "</p>"), Bold("Negrita", "<strong>", "</strong>"), Italic("Cursiva", "<em>", "</em>"),
    Items("Lista", "<ul><li>", "</li></ul>"), Link("Enlace", "<a href=\"https://\">", "</a>"),
}

/**
 * Texto enriquecido. Se edita el HTML tal cual para no perder lo que se creó en Studio web (tablas, imágenes, estilos);
 * los botones ponen el formato y, mientras no se edita, se ve el resultado. [key] cambia al cargar otra versión.
 */
@Composable
internal fun HtmlEditor(value: String, enabled: Boolean, key: String, onChange: (String) -> Unit) {
    var editing by remember(key) { mutableStateOf(value.isEmpty()) }
    var field by remember(key) { mutableStateOf(TextFieldValue(value)) }
    if (!editing || !enabled) {
        SelectionContainer(Modifier.fillMaxWidth().border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(8.dp)).padding(16.dp)) {
            Text(remember(value) { htmlPreview(value) }, style = MaterialTheme.typography.bodyMedium)
        }
        if (enabled) OutlinedButton(onClick = { editing = true }) { Text("Editar texto") }
        return
    }
    fun apply(f: Format) {
        val s = field.selection
        val next = field.text.replaceRange(s.min, s.max, f.open + field.text.substring(s.min, s.max) + f.close)
        field = TextFieldValue(next, TextRange(s.max + f.open.length)); onChange(next)
    }
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(4.dp)) { Format.entries.forEach { f -> TextButton(onClick = { apply(f) }) { Text(f.label) } } }
    OutlinedTextField(field, { if (it.text != field.text) onChange(it.text); field = it }, minLines = 6, modifier = Modifier.fillMaxWidth().heightIn(max = 480.dp), supportingText = { Text("Selecciona un texto y toca un botón para darle formato.") })
    if (field.text.isNotBlank()) OutlinedButton(onClick = { editing = false }) { Text("Ver resultado") }
}
