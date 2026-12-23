import org.jetbrains.compose.desktop.application.dsl.TargetFormat

plugins {
    alias(libs.plugins.kotlinJvm)
    alias(libs.plugins.composeMultiplatform)
    alias(libs.plugins.composeCompiler)
}

dependencies {
    implementation(project(":sharedUI"))
    implementation(compose.desktop.currentOs)
    implementation(libs.compose.runtime)
    implementation(libs.compose.ui)
    implementation(libs.kotlinx.coroutines.swing)
    implementation(libs.java.keyring)
    testImplementation(libs.kotlin.testJunit)
}

// Mismas propiedades que Android: -Pstuvvion.env=dev|qa|prod, -Pstuvvion.<env>.managementBaseUrl y -Pstuvvion.<env>.cmsBaseUrl.
// Quedan dentro del instalador; son URLs públicas, nunca secretos.
val appEnv = (findProperty("stuvvion.env") as String?) ?: "dev"
fun envUrl(name: String, dev: String, prod: String): String =
    (findProperty("stuvvion.$appEnv.$name") as String?) ?: when (appEnv) { "dev" -> dev; "prod" -> prod; else -> "" }
val managementUrl = envUrl("managementBaseUrl", "http://localhost:8080", "https://api.stuvvion.com")
val cmsUrl = envUrl("cmsBaseUrl", "http://localhost:8090", "https://cms.stuvvion.com/v2")

compose.desktop {
    application {
        mainClass = "org.stuvvion.stuvgraph.app.desktop.MainKt"
        jvmArgs("-Dstuvvion.environment=$appEnv", "-Dstuvvion.managementBaseUrl=$managementUrl", "-Dstuvvion.cmsBaseUrl=$cmsUrl")
        nativeDistributions {
            targetFormats(TargetFormat.Msi, TargetFormat.Dmg, TargetFormat.Deb)
            packageName = "StuvGraph Studio"
            packageVersion = (findProperty("stuvvion.versionName") as String?) ?: "1.0.0"
            description = "StuvGraph Studio"
            vendor = "STUVVION"
            // jdk.crypto.ec: TLS con curvas elípticas. jdk.unsupported y java.management: Compose y la biblioteca del llavero.
            modules("java.logging", "java.management", "java.naming", "java.sql", "jdk.crypto.ec", "jdk.unsupported")
            windows {
                iconFile.set(file("icons/icon.ico"))
                menuGroup = "STUVVION"
                shortcut = true
                dirChooser = true
                perUserInstall = true // no pide permisos de administrador
                upgradeUuid = "560fd07b-4413-4afa-b4b8-665c92676ff3" // no cambiar: así una versión nueva reemplaza a la anterior
            }
            macOS {
                iconFile.set(file("icons/icon.icns"))
                bundleID = "org.stuvvion.stuvgraph.app"
                // Firma y notarización: -Pcompose.desktop.mac.sign=true y -Pcompose.desktop.mac.signing.identity=…
            }
            linux { iconFile.set(file("icons/icon.png")) }
        }
    }
}
