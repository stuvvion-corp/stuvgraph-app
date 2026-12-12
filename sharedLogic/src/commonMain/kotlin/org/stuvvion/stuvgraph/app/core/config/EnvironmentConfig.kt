package org.stuvvion.stuvgraph.app.core.config

enum class AppEnvironment {
    DEV, TEST, PROD;

    companion object {
        /** "QA" es alias de TEST (flavor `qa` en Android, `.env.qa` en web, `Qa.xcconfig` en iOS). */
        fun parse(value: String): AppEnvironment {
            val v = value.trim().uppercase().let { if (it == "QA") "TEST" else it }
            return entries.firstOrNull { it.name == v } ?: error("Unknown environment '$value' (expected DEV | QA/TEST | PROD)")
        }
    }
}

/**
 * Configuración inmutable por ambiente. Cada plataforma la construye con su mecanismo nativo
 * (Android: BuildConfig por flavor, iOS: xcconfig → Info.plist, Web: Vite .env.<mode>).
 *  - [managementBaseUrl]: identidad (login de clientes de Management).
 *  - [cmsBaseUrl]: stuvgraph-api (contenido, medios, IA), p. ej. `https://cms.stuvvion.com/v2`.
 */
class EnvironmentConfig(
    val environment: AppEnvironment,
    managementBaseUrl: String,
    cmsBaseUrl: String,
) {
    val managementBaseUrl: String = managementBaseUrl.trim().trimEnd('/')
    val cmsBaseUrl: String = cmsBaseUrl.trim().trimEnd('/')
    val isProd: Boolean get() = environment == AppEnvironment.PROD

    init {
        require(this.managementBaseUrl.isNotEmpty()) { "managementBaseUrl is not configured for $environment" }
        require(this.cmsBaseUrl.isNotEmpty()) { "cmsBaseUrl is not configured for $environment" }
        require(!isProd || (this.managementBaseUrl.startsWith("https://") && this.cmsBaseUrl.startsWith("https://"))) { "PROD requires HTTPS" }
    }
}
