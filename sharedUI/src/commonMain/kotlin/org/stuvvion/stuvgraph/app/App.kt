package org.stuvvion.stuvgraph.app

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeContentPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import org.stuvvion.stuvgraph.app.core.auth.SessionState
import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.di.AppContainer
import org.stuvvion.stuvgraph.app.features.cms.ContentTypeInfo
import org.stuvvion.stuvgraph.app.features.cms.EntryInfo
import org.stuvvion.stuvgraph.app.features.cms.ProjectInfo
import org.stuvvion.stuvgraph.app.features.cms.Resource
import org.stuvvion.stuvgraph.app.features.cms.displayTitle

/**
 * App móvil de StuvGraph (Android con Compose), mismo modelo que manager: la sesión y las reglas viven en sharedLogic.
 * Alcance inicial: entrar, elegir proyecto y revisar contenido (tipos → entradas → detalle). La edición completa está en la web.
 */
@Composable
fun App(container: AppContainer) {
    val state by container.session.state.collectAsState()
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { container.session.start() }
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) darkColorScheme() else lightColorScheme()) {
        Surface(Modifier.fillMaxSize().safeContentPadding()) {
            when (val s = state) {
                SessionState.Unknown, SessionState.SigningIn -> Centered { CircularProgressIndicator() }
                is SessionState.SignedOut -> LoginScreen(s.message) { email, password -> scope.launch { container.session.signIn(email, password) } }
                is SessionState.SignedIn -> ContentBrowser(container, s.user.username, s.user.canManage) { scope.launch { container.signOut() } }
            }
        }
    }
}

@Composable
private fun Centered(content: @Composable () -> Unit) =
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) { content() }

@Composable
private fun LoginScreen(message: String?, onSignIn: (String, String) -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center) {
        Text("StuvGraph Studio", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
        Text("Entra con tu cuenta de STUVVION.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(24.dp))
        OutlinedTextField(email, { email = it }, label = { Text("Correo") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(password, { password = it }, label = { Text("Contraseña") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
            visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
        if (message != null) { Spacer(Modifier.height(12.dp)); Text(message, color = MaterialTheme.colorScheme.error) }
        Spacer(Modifier.height(20.dp))
        Button(onClick = { onSignIn(email, password); password = "" }, enabled = email.isNotBlank() && password.isNotEmpty(), modifier = Modifier.fillMaxWidth()) { Text("Entrar") }
    }
}

private sealed class Screen {
    data object Projects : Screen()
    data object Types : Screen()
    data object Observability : Screen()
    class Entries(val type: ContentTypeInfo) : Screen()
    class Detail(val type: ContentTypeInfo, val entry: Resource<EntryInfo>) : Screen()
}

@Composable
private fun ContentBrowser(container: AppContainer, username: String, canManage: Boolean, onSignOut: () -> Unit) {
    val scope = rememberCoroutineScope()
    var screen by remember { mutableStateOf<Screen>(Screen.Types) }
    var projects by remember { mutableStateOf<List<Resource<ProjectInfo>>>(emptyList()) }
    var types by remember { mutableStateOf<List<ContentTypeInfo>>(emptyList()) }
    var entries by remember { mutableStateOf<List<Resource<EntryInfo>>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    val activeProject by container.projects.current.collectAsState()

    fun <T> load(block: suspend () -> ApiResult<T>, onOk: (T) -> Unit) {
        scope.launch {
            loading = true; error = null
            when (val r = block()) {
                is ApiResult.Success -> onOk(r.value)
                is ApiResult.Failure -> error = r.error.message
            }
            loading = false
        }
    }

    LaunchedEffect(activeProject) {
        load({ container.cms.projects() }) { projects = it.data }
        load({ container.cms.contentTypes() }) { doc -> types = doc.data.map { it.attributes }.filter { it.kind != "COMPONENT" } }
    }
    LaunchedEffect(screen) {
        (screen as? Screen.Entries)?.let { s -> load({ container.cms.entries(s.type.apiId) }) { entries = it.items } }
    }

    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f)) {
                val name = projects.firstOrNull { it.id == activeProject }?.attributes?.name ?: projects.firstOrNull()?.attributes?.name ?: "Sin proyecto"
                Text(name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                Text(username, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            TextButton(onClick = { screen = Screen.Projects }) { Text("Proyectos") }
            TextButton(onClick = onSignOut) { Text("Salir") }
        }
        HorizontalDivider(Modifier.padding(vertical = 8.dp))
        if (loading) CircularProgressIndicator(Modifier.padding(8.dp))
        error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        when (val s = screen) {
            Screen.Projects -> LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(projects, key = { it.id }) { p ->
                    Row(Modifier.fillMaxWidth().clickable { container.projects.select(p.id); screen = Screen.Types }.padding(12.dp)) {
                        Text(p.attributes.name, Modifier.weight(1f))
                        if (p.id == activeProject) Text("Activo", color = MaterialTheme.colorScheme.primary)
                    }
                }
            }
            Screen.Types -> LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (canManage) item(key = "observability") {
                    Card(Modifier.fillMaxWidth().clickable { screen = Screen.Observability }) { Text("Observabilidad", Modifier.padding(16.dp)) }
                }
                items(types, key = { it.apiId }) { t ->
                    Card(Modifier.fillMaxWidth().clickable { screen = Screen.Entries(t) }) { Text(t.name, Modifier.padding(16.dp)) }
                }
            }
            Screen.Observability -> {
                TextButton(onClick = { screen = Screen.Types }) { Text("← Contenido") }
                ObservabilityScreen(container.observability, activeProject)
            }
            is Screen.Entries -> {
                TextButton(onClick = { screen = Screen.Types }) { Text("← ${s.type.name}") }
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(entries, key = { it.id }) { e ->
                        Card(Modifier.fillMaxWidth().clickable { screen = Screen.Detail(s.type, e) }) {
                            Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(e.attributes.displayTitle(), Modifier.weight(1f))
                                AssistChip(onClick = {}, label = { Text(e.attributes.status) })
                            }
                        }
                    }
                }
            }
            is Screen.Detail -> {
                TextButton(onClick = { screen = Screen.Entries(s.type) }) { Text("← ${s.type.name}") }
                LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item { Text(s.entry.attributes.displayTitle(), style = MaterialTheme.typography.headlineSmall) }
                    items(s.entry.attributes.values?.entries?.toList().orEmpty(), key = { it.key }) { (k, v) ->
                        Column {
                            Text(k, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text((v as? JsonPrimitive)?.content ?: v.toString(), maxLines = 12)
                        }
                    }
                }
            }
        }
    }
}
