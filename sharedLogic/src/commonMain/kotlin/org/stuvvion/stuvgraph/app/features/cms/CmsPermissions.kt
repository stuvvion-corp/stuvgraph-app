package org.stuvvion.stuvgraph.app.features.cms

/** Habilidades de la sesión (`GET /session`): `*`, `recurso:*` o `recurso:acción`. Solo decide qué se muestra; la API vuelve a comprobarlas. */
class CmsPermissions(private val abilities: Collection<String>, val canManage: Boolean) {
    fun can(ability: String): Boolean = "*" in abilities || ability in abilities || "${ability.substringBefore(':')}:*" in abilities
}
