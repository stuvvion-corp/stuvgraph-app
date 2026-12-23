package org.stuvvion.stuvgraph.app.features.projects

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import org.stuvvion.stuvgraph.app.features.cms.CmsApi
import org.stuvvion.stuvgraph.app.features.cms.ProjectInfo
import org.stuvvion.stuvgraph.app.features.cms.Resource
import org.stuvvion.stuvgraph.app.ui.FormDialog
import org.stuvvion.stuvgraph.app.ui.GlassCard
import org.stuvvion.stuvgraph.app.ui.GlassRow
import org.stuvvion.stuvgraph.app.ui.Screen
import org.stuvvion.stuvgraph.app.ui.errorOrNull

private val LOCALE = Regex("[a-z]{2}(-[A-Z]{2})?")

@Composable
fun ProjectsScreen(cms: CmsApi, projects: List<Resource<ProjectInfo>>, active: String?, canCreate: Boolean, onSelect: (String) -> Unit, onChanged: () -> Unit) {
    var creating by remember { mutableStateOf(false) }
    Screen("Proyectos", "Cada proyecto tiene su contenido, sus medios y sus claves API", actions = { if (canCreate) Button(onClick = { creating = true }) { Text("Nuevo proyecto") } }) {
        if (projects.isEmpty()) Text(if (canCreate) "Crea tu primer proyecto para empezar." else "Tu organización aún no tiene proyectos. Pide a un administrador que cree uno.")
        else GlassCard(Modifier.fillMaxWidth()) {
            projects.forEach { p ->
                GlassRow(p.attributes.name, "${p.attributes.slug} · ${p.attributes.locales.joinToString { it.uppercase() }}",
                    trailing = { if (p.id == active) Text("Abierto", color = MaterialTheme.colorScheme.primary) }, onClick = { onSelect(p.id) })
            }
        }
    }
    if (creating) {
        var name by remember { mutableStateOf("") }
        var main by remember { mutableStateOf("es") }
        var others by remember { mutableStateOf("") }
        val extra = others.split(',').map { it.trim() }.filter { it.isNotEmpty() }
        FormDialog("Nuevo proyecto", "Crear", name.isNotBlank() && (extra + main.trim()).all(LOCALE::matches), onDismiss = { creating = false }, submit = {
            cms.createProject(name.trim(), main.trim(), (listOf(main.trim()) + extra).distinct()).errorOrNull().also { if (it == null) onChanged() }
        }) {
            OutlinedTextField(name, { name = it }, label = { Text("Nombre") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(main, { main = it }, label = { Text("Idioma principal") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(others, { others = it }, label = { Text("Otros idiomas (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth(), supportingText = { Text("Códigos separados por comas, por ejemplo: en, pt") })
        }
    }
}
