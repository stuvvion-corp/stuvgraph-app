@file:OptIn(ExperimentalMaterial3Api::class)

package org.stuvvion.stuvgraph.app.features.content

import org.stuvvion.stuvgraph.app.ui.wideDialog
import org.stuvvion.stuvgraph.app.ui.WideDialogProperties
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimeInput
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlin.time.Clock
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant

/** Lista en un diálogo, con un encabezado fijo opcional. */
@Composable
internal fun ListDialog(title: String, onDismiss: () -> Unit, header: @Composable () -> Unit = {}, content: @Composable () -> Unit) = AlertDialog(modifier = Modifier.wideDialog(), properties = WideDialogProperties, 
    onDismissRequest = onDismiss, title = { Text(title) },
    text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            header()
            Column(Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState())) { content() }
        }
    },
    confirmButton = { TextButton(onClick = onDismiss) { Text("Cerrar") } },
)

/** El calendario de Material trabaja con medianoche UTC: una fecha civil se lee y escribe en UTC. */
private fun Long.isoDate(): String = Instant.fromEpochMilliseconds(this).toString().take(10)
private fun String.dateMillis(): Long? = Instant.parseOrNull("${take(10)}T00:00:00Z")?.toEpochMilliseconds()

@Composable
internal fun DateDialog(value: String, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    val state = rememberDatePickerState(initialSelectedDateMillis = value.dateMillis())
    DatePickerDialog(
        onDismiss, confirmButton = { Button(enabled = state.selectedDateMillis != null, onClick = { onPick(state.selectedDateMillis!!.isoDate()) }) { Text("Aceptar") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    ) { DatePicker(state) }
}

private val ECUADOR = 5.hours // UTC−5 todo el año, como el resto de la app

/** Fecha y después hora, en hora de Ecuador. Entrega un instante ISO-8601. */
@Composable
internal fun DateTimeDialog(title: String, value: String?, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    val local = remember { ((value?.let(Instant::parseOrNull) ?: (Clock.System.now() + 1.hours)) - ECUADOR).toString() }
    var date by remember { mutableStateOf<String?>(null) }
    val time = rememberTimePickerState(local.substring(11, 13).toInt(), local.substring(14, 16).toInt(), is24Hour = true)
    val chosen = date
    if (chosen == null) DateDialog(local, onDismiss) { date = it }
    else AlertDialog(modifier = Modifier.wideDialog(), properties = WideDialogProperties, 
        onDismissRequest = onDismiss, title = { Text(title) },
        text = { Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { Text("$chosen, hora de Ecuador"); TimeInput(time) } },
        confirmButton = {
            Button(onClick = { onPick((Instant.parse("${chosen}T00:00:00Z") + time.hour.hours + time.minute.minutes + ECUADOR).toString()) }) { Text("Aceptar") }
        },
        dismissButton = { TextButton(onClick = { date = null }) { Text("Cambiar fecha") } },
    )
}
