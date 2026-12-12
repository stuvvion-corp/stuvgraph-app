package org.stuvvion.stuvgraph.app

import android.app.Application
import org.stuvvion.stuvgraph.app.core.config.AppEnvironment
import org.stuvvion.stuvgraph.app.core.config.EnvironmentConfig
import org.stuvvion.stuvgraph.app.core.storage.AndroidSecureStorage
import org.stuvvion.stuvgraph.app.di.AppContainer

class StuvgraphApplication : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(
            config = EnvironmentConfig(
                environment = AppEnvironment.parse(BuildConfig.APP_ENV),
                managementBaseUrl = BuildConfig.MANAGEMENT_BASE_URL,
                cmsBaseUrl = BuildConfig.CMS_BASE_URL,
            ),
            secureStorage = AndroidSecureStorage(this),
        )
    }
}
