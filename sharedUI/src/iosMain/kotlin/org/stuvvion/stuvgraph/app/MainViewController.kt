package org.stuvvion.stuvgraph.app

import androidx.compose.ui.window.ComposeUIViewController
import platform.UIKit.UIViewController
import org.stuvvion.stuvgraph.app.core.config.AppEnvironment
import org.stuvvion.stuvgraph.app.core.config.EnvironmentConfig
import org.stuvvion.stuvgraph.app.core.storage.KeychainSecureStorage
import org.stuvvion.stuvgraph.app.di.AppContainer

/** Una sola por proceso: SwiftUI puede volver a crear la vista (varias ventanas en iPad) sin perder la sesión. */
private var container: AppContainer? = null

/** Entrada desde Swift, con las URLs del Info.plist del ambiente. Los tokens se guardan en el Keychain. */
fun MainViewController(managementBaseUrl: String, cmsBaseUrl: String, environment: String): UIViewController {
    val app = container ?: AppContainer(EnvironmentConfig(AppEnvironment.parse(environment), managementBaseUrl, cmsBaseUrl), KeychainSecureStorage()).also { container = it }
    return ComposeUIViewController { App(app) }
}
