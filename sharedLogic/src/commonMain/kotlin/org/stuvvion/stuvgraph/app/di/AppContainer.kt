package org.stuvvion.stuvgraph.app.di

import org.stuvvion.stuvgraph.app.core.http.ApiResult
import org.stuvvion.stuvgraph.app.core.http.callApi
import io.ktor.client.request.get
import kotlinx.serialization.Serializable
import io.ktor.client.HttpClient
import org.stuvvion.stuvgraph.app.core.auth.AuthApi
import org.stuvvion.stuvgraph.app.core.auth.SessionManager
import org.stuvvion.stuvgraph.app.core.auth.TokenStore
import org.stuvvion.stuvgraph.app.core.config.EnvironmentConfig
import org.stuvvion.stuvgraph.app.core.http.createAuthHttpClient
import org.stuvvion.stuvgraph.app.core.http.createCmsHttpClient
import org.stuvvion.stuvgraph.app.core.http.createStorageHttpClient
import org.stuvvion.stuvgraph.app.core.project.ProjectSelection
import org.stuvvion.stuvgraph.app.core.storage.SecureStorage
import org.stuvvion.stuvgraph.app.facade.SessionFacade
import org.stuvvion.stuvgraph.app.features.cms.CmsApi
import org.stuvvion.stuvgraph.app.features.observability.ObservabilityApi

/**
 * Composición manual (sin framework de DI), igual que manager: exportable a Swift/JS sin dependencias extra.
 * Cada plataforma aporta solo un [SecureStorage].
 */
class AppContainer(
    val config: EnvironmentConfig,
    secureStorage: SecureStorage,
) {
    private val authHttp: HttpClient = createAuthHttpClient(config)

    val auth = AuthApi(config, authHttp)

    val session: SessionManager = SessionManager(auth = auth, tokenStore = TokenStore(secureStorage))

    val projects = ProjectSelection(secureStorage)

    /** Cliente autenticado de stuvgraph-api. */
    val cmsClient: HttpClient by lazy { createCmsHttpClient(config, session, projects) }

    val cms: CmsApi by lazy { CmsApi(cmsClient, createStorageHttpClient()) }

    val observability: ObservabilityApi by lazy { ObservabilityApi(cmsClient) }

    /** Cierre de sesión completo: revoca la sesión en Management, borra credenciales y el proyecto activo. */
    suspend fun signOut() {
        session.signOut()
        projects.select(null)
    }

    /** Nombre de la organización para el selector de equipos; null si Management no responde. */
    suspend fun organizationName(): String? =
        (cmsClient.callApi<TeamProfile> { get("${config.managementBaseUrl}/api/v1/tenant/me") } as? ApiResult.Success)?.value?.organizationName

    /** Fachada sin tipos avanzados de Kotlin para SwiftUI y React. */
    val facade: SessionFacade by lazy { SessionFacade(this) }
}

@Serializable
private class TeamProfile(val organizationName: String? = null)
