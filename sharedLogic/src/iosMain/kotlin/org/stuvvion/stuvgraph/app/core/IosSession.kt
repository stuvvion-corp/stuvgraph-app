package org.stuvvion.stuvgraph.app

import org.stuvvion.stuvgraph.app.core.config.AppEnvironment
import org.stuvvion.stuvgraph.app.core.config.EnvironmentConfig
import org.stuvvion.stuvgraph.app.core.storage.KeychainSecureStorage
import org.stuvvion.stuvgraph.app.di.AppContainer
import org.stuvvion.stuvgraph.app.facade.SessionFacade

/** Punto de entrada para SwiftUI: `IosSessionKt.createIosSession(...)`. Los tokens se guardan en el Keychain. */
fun createIosSession(managementBaseUrl: String, cmsBaseUrl: String, environment: String): SessionFacade = AppContainer(
    config = EnvironmentConfig(AppEnvironment.parse(environment), managementBaseUrl, cmsBaseUrl),
    secureStorage = KeychainSecureStorage(),
).facade
