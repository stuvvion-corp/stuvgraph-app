package org.stuvvion.stuvgraph.app

import kotlin.js.JsExport
import kotlin.js.Promise
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.promise
import org.stuvvion.stuvgraph.app.facade.ApiGatewayCore
import org.stuvvion.stuvgraph.app.facade.ApiResponse
import org.stuvvion.stuvgraph.app.facade.SessionFacade

/** Pasarela para la UI Web hacia stuvgraph-api. Los contratos tipados de las vistas viven en `src/lib/types.ts`. */
@JsExport
class WebApiGateway internal constructor(session: SessionFacade) {
    private val core = ApiGatewayCore(session.container)
    private val scope = CoroutineScope(SupervisorJob())

    /** `path` relativo a la base de la API, p. ej. "api/v1/entries/post?page[number]=1". `body` JSON o null; `locale` → X-Locale. */
    fun request(method: String, path: String, body: String?, locale: String?): Promise<ApiResponse> =
        scope.promise { core.execute(method, path, body, locale) }
}

@JsExport
fun createWebGateway(session: SessionFacade): WebApiGateway = WebApiGateway(session)
