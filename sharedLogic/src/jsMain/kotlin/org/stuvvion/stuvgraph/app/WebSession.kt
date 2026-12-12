package org.stuvvion.stuvgraph.app

import kotlin.js.JsExport
import org.stuvvion.stuvgraph.app.core.config.AppEnvironment
import org.stuvvion.stuvgraph.app.core.config.EnvironmentConfig
import org.stuvvion.stuvgraph.app.core.storage.WebSessionStorage
import org.stuvvion.stuvgraph.app.di.AppContainer
import org.stuvvion.stuvgraph.app.facade.SessionFacade

/**
 * Punto de entrada para React. Los tokens viven en el `sessionStorage` de la pestaña (como manager): F5 conserva la
 * sesión, cerrar la pestaña la termina y se descartan tras 30 min sin actividad (webApp/src/lib/idle.ts).
 */
@JsExport
fun createWebSession(managementBaseUrl: String, cmsBaseUrl: String, environment: String): SessionFacade = AppContainer(
    config = EnvironmentConfig(AppEnvironment.parse(environment), managementBaseUrl, cmsBaseUrl),
    secureStorage = WebSessionStorage(),
).facade
