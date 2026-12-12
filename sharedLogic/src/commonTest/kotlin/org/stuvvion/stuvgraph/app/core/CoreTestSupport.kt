package org.stuvvion.stuvgraph.app.core

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandler
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.serialization.kotlinx.json.json
import org.stuvvion.stuvgraph.app.core.auth.b64url
import org.stuvvion.stuvgraph.app.core.config.AppEnvironment
import org.stuvvion.stuvgraph.app.core.config.EnvironmentConfig
import org.stuvvion.stuvgraph.app.core.http.ApiJson

val testConfig = EnvironmentConfig(AppEnvironment.DEV, "http://localhost:8080", "http://localhost:8090")

fun mockClient(handler: MockRequestHandler) = HttpClient(MockEngine(handler)) {
    install(ContentNegotiation) { json(ApiJson) }
}

fun jwt(claims: String) = "h.${b64url(claims.encodeToByteArray())}.s"
