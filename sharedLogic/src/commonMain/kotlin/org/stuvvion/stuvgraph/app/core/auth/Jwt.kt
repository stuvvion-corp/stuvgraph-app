package org.stuvvion.stuvgraph.app.core.auth

import kotlin.io.encoding.Base64
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.stuvvion.stuvgraph.app.core.http.ApiJson

/**
 * Lee claims del access token SOLO para presentación (nombre, rol, menús). La firma no se valida aquí:
 * stuvgraph-api y Management son la autoridad. Tokens de cliente: `sub`/`preferred_username`/`email`, `role`, `org_id`.
 */
internal fun parseSessionUser(jwt: String): SessionUser? = try {
    val payload = jwt.split('.').getOrNull(1)
    if (payload == null) null else {
        val bytes = Base64.UrlSafe.withPadding(Base64.PaddingOption.PRESENT_OPTIONAL).decode(payload)
        val obj = ApiJson.parseToJsonElement(bytes.decodeToString()).jsonObject
        fun claim(name: String) = obj[name]?.jsonPrimitive?.contentOrNull
        SessionUser(
            username = claim("preferred_username") ?: claim("email") ?: claim("sub") ?: "unknown",
            organizationId = claim("org_id"),
            role = claim("role"),
        )
    }
} catch (e: Exception) {
    null
}
