package org.stuvvion.stuvgraph.app

import kotlin.js.JsExport
import org.stuvvion.stuvgraph.app.core.config.AppEnvironment
import org.stuvvion.stuvgraph.app.core.config.EnvironmentConfig
import org.stuvvion.stuvgraph.app.core.storage.InMemorySecureStorage
import org.stuvvion.stuvgraph.app.di.AppContainer
import org.stuvvion.stuvgraph.app.facade.SessionFacade

/**
 * Punto de entrada para React. Los tokens viven solo en memoria (en la web no hay almacenamiento seguro
 * persistente: recargar = iniciar sesión de nuevo), igual que manager.
 */
@JsExport
fun createWebSession(managementBaseUrl: String, cmsBaseUrl: String, environment: String): SessionFacade = AppContainer(
    config = EnvironmentConfig(AppEnvironment.parse(environment), managementBaseUrl, cmsBaseUrl),
    secureStorage = InMemorySecureStorage(),
).facade
