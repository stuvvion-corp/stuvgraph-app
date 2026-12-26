package org.stuvvion.stuvgraph.app.navigation

import androidx.compose.runtime.produceState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.TextButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import org.stuvvion.stuvgraph.app.core.auth.SessionUser
import org.stuvvion.stuvgraph.app.di.AppContainer
import org.stuvvion.stuvgraph.app.features.cms.CmsPermissions
import org.stuvvion.stuvgraph.app.features.cms.ContentTypeInfo
import org.stuvvion.stuvgraph.app.features.content.ContentScreen
import org.stuvvion.stuvgraph.app.features.content.EntriesScreen
import org.stuvvion.stuvgraph.app.features.content.EntryEditorScreen
import org.stuvvion.stuvgraph.app.features.media.MediaScreen
import org.stuvvion.stuvgraph.app.features.observability.ObservabilityScreen
import org.stuvvion.stuvgraph.app.features.projects.ProjectsScreen
import org.stuvvion.stuvgraph.app.features.settings.SettingsScreen
import org.stuvvion.stuvgraph.app.ui.AppIcons
import org.stuvvion.stuvgraph.app.ui.ConfirmDialog
import org.stuvvion.stuvgraph.app.ui.StateBox
import org.stuvvion.stuvgraph.app.ui.rememberLoader

private enum class Route(val title: String, val icon: ImageVector) {
    Content("Contenido", AppIcons.Content), Media("Medios", AppIcons.Media), Projects("Proyectos", AppIcons.Projects),
    Observability("Observabilidad", AppIcons.Observability), Settings("Ajustes", AppIcons.Settings),
}

private val PRIMARY = setOf(Route.Content.name, Route.Media.name, Route.Projects.name)

/** Lo que está abierto dentro de Contenido: la lista de un tipo o el editor de una entrada (`id` null = nueva). */
private sealed interface Detail {
    class Entries(val type: ContentTypeInfo) : Detail
    class Editor(val type: ContentTypeInfo, val id: String?) : Detail
}

@Composable
fun AppNavigation(user: SessionUser, container: AppContainer, appearance: String, onAppearance: (String) -> Unit, onSignOut: () -> Unit) {
    val cms = container.cms
    val active by container.projects.current.collectAsState()
    val projects = rememberLoader(user.username) { cms.projects() }
    val session = rememberLoader(user.username) { cms.session() }
    val list = projects.data?.data
    val current = list?.firstOrNull { it.id == active }
    // Sin proyecto elegido (o con uno que ya no existe) se abre el primero, para que toda la app hable del mismo.
    LaunchedEffect(list, current) { if (list != null && current == null) container.projects.select(list.firstOrNull()?.id) }

    val info = session.data?.data?.attributes
    if (list == null || info == null || (list.isNotEmpty() && current == null)) {
        val error = projects.error ?: session.error
        Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            if (error == null) CircularProgressIndicator()
            else {
                StateBox(loading = false, error = error, onRetry = { projects.reload(); session.reload() }) {}
                TextButton(onClick = onSignOut) { Text("Cerrar sesión") }
            }
        }
        return
    }
    val permissions = remember(info) { CmsPermissions(info.abilities, info.canManage) }
    var route by remember { mutableStateOf<Route?>(if (list.isEmpty()) Route.Projects else Route.Content) } // null = pantalla «Más»
    var detail by remember { mutableStateOf<Detail?>(null) }
    var unsaved by remember { mutableStateOf(false) }
    var leaving by remember { mutableStateOf<(() -> Unit)?>(null) }
    /** Salir del editor con cambios sin guardar pide confirmación, sea con «Volver» o con el menú. */
    fun leave(action: () -> Unit) { if (unsaved) leaving = action else action() }

    val team by produceState<String?>(null, user.username) { value = container.organizationName() }
    AdaptiveShell(
        items = Route.entries.filter {
            when (it) {
                Route.Content, Route.Media -> current != null
                Route.Observability -> current != null && permissions.can("observability:read")
                else -> true
            }
        }.map { NavItem(it.name, it.title, it.icon) },
        primary = PRIMARY, current = route?.name, onSelect = { leave { detail = null; route = it?.let(Route::valueOf) } },
        onBack = when (val d = detail) {
            null -> null
            is Detail.Entries -> ({ detail = null })
            is Detail.Editor -> ({ leave { detail = if (d.type.kind == "SINGLE") null else Detail.Entries(d.type) } })
        },
        username = user.username, team = team ?: "STUVVION", onSignOut = { leave(onSignOut) },
    ) {
        key(current?.id) {
            when (route) {
                null -> Unit
                Route.Content -> if (current != null) when (val d = detail) {
                    null -> ContentScreen(cms, current.attributes.name, permissions) { type -> detail = if (type.kind == "SINGLE") Detail.Editor(type, null) else Detail.Entries(type) }
                    is Detail.Entries -> EntriesScreen(cms, d.type, permissions, onOpen = { id -> detail = Detail.Editor(d.type, id) })
                    is Detail.Editor -> EntryEditorScreen(
                        cms, current.attributes, d.type, d.id, permissions, onUnsaved = { unsaved = it },
                        onDeleted = { unsaved = false; detail = if (d.type.kind == "SINGLE") null else Detail.Entries(d.type) },
                    )
                }
                Route.Media -> MediaScreen(cms, current?.attributes?.defaultLocale ?: "es", permissions)
                Route.Projects -> ProjectsScreen(cms, list, current?.id, permissions.canManage, onSelect = { container.projects.select(it); route = Route.Content }, onChanged = { projects.reload() })
                Route.Observability -> ObservabilityScreen(container.observability, current?.id)
                Route.Settings -> SettingsScreen(user, appearance, onAppearance, onSignOut)
            }
        }
    }

    leaving?.let { action ->
        ConfirmDialog("Cambios sin guardar", "Si sales ahora, se pierden los cambios de esta entrada.", "Salir sin guardar", onDismiss = { leaving = null }) { unsaved = false; action(); null }
    }
}
