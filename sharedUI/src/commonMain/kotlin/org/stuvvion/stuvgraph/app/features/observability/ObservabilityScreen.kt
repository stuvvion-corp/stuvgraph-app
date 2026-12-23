package org.stuvvion.stuvgraph.app.features.observability

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlin.math.roundToLong
import kotlin.time.Duration.Companion.hours
import kotlin.time.Instant
import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.core.http.userMessage
import org.stuvvion.stuvgraph.app.ui.CardColumns
import org.stuvvion.stuvgraph.app.ui.GlassCard

private enum class Period(val key: String, val label: String) { Hour("1h", "1 hora"), Day("24h", "24 horas"), Week("7d", "7 días"), Month("30d", "30 días") }
private enum class Section(val label: String) { Overview("Resumen"), Requests("Peticiones") }
private enum class Filter(val label: String, val status: String?) { All("Todas", null), Client("Rechazadas", "4xx"), Server("Error del servidor", "5xx") }

/** Tráfico de la API del proyecto [projectId]: solo las peticiones hechas con clave API. */
@Composable
fun ObservabilityScreen(api: ObservabilityApi, projectId: String?) {
    var period by remember { mutableStateOf(Period.Day) }
    var section by remember { mutableStateOf(Section.Overview) }
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Observabilidad", style = MaterialTheme.typography.headlineSmall)
        Text("Peticiones hechas con tus claves API.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        Choice(Section.entries, section, { it.label }) { section = it }
        Choice(Period.entries, period, { it.label }) { period = it }
        when (section) {
            Section.Overview -> Overview(api, projectId, period.key)
            Section.Requests -> Requests(api, projectId, period.key)
        }
    }
}

@Composable
private fun Overview(api: ObservabilityApi, projectId: String?, period: String) {
    var data by remember(projectId, period) { mutableStateOf<TrafficOverview?>(null) }
    var error by remember(projectId, period) { mutableStateOf<String?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(projectId, period, attempt) {
        error = null
        when (val r = api.overview(period)) {
            is ApiResult.Success -> data = r.value.data.attributes
            is ApiResult.Failure -> error = r.error.userMessage()
        }
    }
    val d = data
    when {
        error != null -> Failure(error.orEmpty()) { attempt++ }
        d == null -> CircularProgressIndicator()
        else -> {
            CardColumns {
                Facts {
                    Fact("Peticiones", "${d.totals.requests}"); Fact("Periodo anterior", "${d.previous.requests}")
                    Fact("Rechazadas", "${d.totals.errors4xx}"); Fact("Error del servidor", "${d.totals.errors5xx}")
                }
                Facts {
                    Fact("La mitad responde en", "${d.totals.latencyMs.p50.roundToLong()} ms"); Fact("El 95 % responde en", "${d.totals.latencyMs.p95.roundToLong()} ms")
                    Fact("Datos enviados", megabytes(d.totals.bytes))
                }
            }
            if (d.routes.isNotEmpty()) Listing("Rutas más usadas") {
                d.routes.forEach { r -> Item("${r.method} ${r.route}", "95 % en ${r.p95.roundToLong()} ms. ${errors(r.errors)}", "${r.requests}") }
            }
            if (d.consumers.isNotEmpty()) Listing("Claves API con más uso") {
                d.consumers.forEach { c -> Item(c.credential ?: "Clave eliminada", errors(c.errors), "${c.requests}") }
            }
        }
    }
}

/** Paginada hacia atrás por id. Cambiar de proyecto, periodo o filtro empieza de nuevo. */
@Composable
private fun Requests(api: ObservabilityApi, projectId: String?, period: String) {
    var filter by remember { mutableStateOf(Filter.All) }
    var items by remember(projectId, period, filter) { mutableStateOf(emptyList<RequestLog>()) }
    var before by remember(projectId, period, filter) { mutableStateOf<Long?>(null) }
    var next by remember(projectId, period, filter) { mutableStateOf<Long?>(null) }
    var loading by remember(projectId, period, filter) { mutableStateOf(true) }
    var error by remember(projectId, period, filter) { mutableStateOf<String?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(projectId, period, filter, before, attempt) {
        loading = true; error = null
        when (val r = api.requests(period, filter.status, before)) {
            is ApiResult.Success -> { items = items + r.value.items; next = r.value.nextBeforeId }
            is ApiResult.Failure -> error = r.error.userMessage()
        }
        loading = false
    }

    Choice(Filter.entries, filter, { it.label }) { filter = it }
    if (items.isNotEmpty()) Listing(null) {
        items.forEach { r ->
            val detail = listOfNotNull(localTime(r.createdAt), "${r.durationMs} ms", r.credential, r.error).joinToString(" · ")
            Item("${r.method} ${r.route}", "$detail\nID ${r.requestId}", "${r.status}", failed = r.status >= 400)
        }
    }
    when {
        loading -> CircularProgressIndicator()
        error != null -> Failure(error.orEmpty()) { attempt++ }
        items.isEmpty() -> Text("Sin peticiones con este filtro.")
        next != null -> OutlinedButton(onClick = { before = next }) { Text("Ver más") }
    }
}

@Composable
private fun <T> Choice(options: List<T>, selected: T, label: (T) -> String, onSelect: (T) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { o -> FilterChip(selected = o == selected, onClick = { onSelect(o) }, label = { Text(label(o)) }) }
    }
}

@Composable
private fun Listing(title: String?, content: @Composable () -> Unit) {
    if (title != null) Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
    GlassCard(Modifier.fillMaxWidth()) { Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) { content() } }
}

@Composable
private fun Item(title: String, detail: String, value: String, failed: Boolean = false) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text(value, color = if (failed) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface)
    }
}

@Composable
private fun Facts(content: @Composable () -> Unit) = GlassCard { Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { content() } }

@Composable
private fun Fact(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant); Text(value) }
}

@Composable
private fun Failure(message: String, onRetry: () -> Unit) {
    Text(message, color = MaterialTheme.colorScheme.error)
    OutlinedButton(onClick = onRetry) { Text("Reintentar") }
}

private fun errors(count: Long): String = if (count == 0L) "Sin errores" else "Con error: $count"
private fun megabytes(bytes: Long): String = "${(bytes / 104_857.6).roundToLong() / 10.0} MB"

/** Fecha y hora de Ecuador continental (UTC−5, sin horario de verano). */
private fun localTime(iso: String): String = (Instant.parse(iso) - 5.hours).toString().take(16).replace('T', ' ')
