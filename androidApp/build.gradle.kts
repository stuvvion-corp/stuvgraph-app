import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.androidApplication)
    alias(libs.plugins.composeCompiler)
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_11
    }
}
dependencies {
    implementation(project(":sharedUI"))

    implementation(libs.androidx.activity.compose)

    implementation(libs.compose.uiToolingPreview)
    debugImplementation(libs.compose.uiTooling)
}

// Config por ambiente: -Pstuvvion.<env>.managementBaseUrl / -Pstuvvion.<env>.cmsBaseUrl o ~/.gradle/gradle.properties.
fun envProp(env: String, name: String, default: String = ""): String =
    (findProperty("stuvvion.$env.$name") as String?) ?: default

android {
    namespace = "org.stuvvion.stuvgraph.app"
    compileSdk = libs.versions.android.compileSdk.get().toInt()

    defaultConfig {
        applicationId = "org.stuvvion.stuvgraph.app"
        minSdk = libs.versions.android.minSdk.get().toInt()
        targetSdk = libs.versions.android.targetSdk.get().toInt()
        versionCode = (findProperty("stuvvion.versionCode") as String?)?.toInt() ?: 1
        versionName = (findProperty("stuvvion.versionName") as String?) ?: "1.0"
    }

    // Release signing: credentials come from Gradle properties / CI secrets, never from the repository.
    //   -Pstuvvion.release.storeFile=/abs/path/upload.jks -Pstuvvion.release.storePassword=... \
    //   -Pstuvvion.release.keyAlias=... -Pstuvvion.release.keyPassword=...
    val releaseStoreFile = findProperty("stuvvion.release.storeFile") as String?
    signingConfigs {
        if (releaseStoreFile != null) {
            create("release") {
                storeFile = file(releaseStoreFile)
                storePassword = findProperty("stuvvion.release.storePassword") as String?
                keyAlias = findProperty("stuvvion.release.keyAlias") as String?
                keyPassword = findProperty("stuvvion.release.keyPassword") as String?
            }
        }
    }

    flavorDimensions += "env"
    productFlavors {
        // DEV: emulador (10.0.2.2 = host): Management en 8080 y stuvgraph-api en 8090.
        // PROD: URLs públicas por defecto; QA obligatoria mediante propiedades de Gradle.
        listOf(
            Triple("dev", "http://10.0.2.2:8080", "http://10.0.2.2:8090"),
            Triple("qa", "", ""),
            Triple("prod", "https://api.stuvvion.com", "https://cms.stuvvion.com/v2"),
        ).forEach { (env, management, cms) ->
            create(env) {
                dimension = "env"
                buildConfigField("String", "APP_ENV", "\"${env.uppercase()}\"")
                buildConfigField("String", "MANAGEMENT_BASE_URL", "\"${envProp(env, "managementBaseUrl", management)}\"")
                buildConfigField("String", "CMS_BASE_URL", "\"${envProp(env, "cmsBaseUrl", cms)}\"")
            }
        }
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
    buildTypes {
        release {
            if (releaseStoreFile != null) signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}