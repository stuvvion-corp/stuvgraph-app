package org.stuvvion.stuvgraph.app.core.project

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.stuvvion.stuvgraph.app.core.storage.SecureStorage

/**
 * Proyecto activo del panel. Se envía como `X-Project-Id` en cada petición a stuvgraph-api, que comprueba que
 * pertenece a la organización del token (si no, 401). Sin proyecto elegido, la API usa el más antiguo.
 * No es un secreto: se guarda junto a los tokens solo por comodidad.
 */
class ProjectSelection(private val storage: SecureStorage) {
    private val _current = MutableStateFlow(storage.get(KEY)?.takeIf { UUID_RE.matches(it) })
    val current: StateFlow<String?> = _current.asStateFlow()

    fun select(projectId: String?) {
        val id = projectId?.trim()?.takeIf { UUID_RE.matches(it) }
        if (id == null) storage.remove(KEY) else storage.put(KEY, id)
        _current.value = id
    }

    private companion object {
        const val KEY = "cms.project"
        val UUID_RE = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    }
}
