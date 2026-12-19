plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Version aus der gemeinsamen Datei VERSION im Repo (z. B. 0.9.4)
val prismVersion = rootProject.file("../VERSION").readText().trim()
val parts = prismVersion.split(".").map { it.toIntOrNull() ?: 0 } + listOf(0, 0, 0)

android {
    namespace = "ch.prism.browser"
    // GeckoView 162 und Compose 1.13 verlangen API 37.2 zum Kompilieren
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "ch.prism.browser"
        minSdk = 26
        targetSdk = 36
        versionCode = parts[0] * 10000 + parts[1] * 100 + parts[2]
        versionName = prismVersion
    }

    // Release-Signatur: Schlüssel liegt bei Erik (GitHub-Secrets). Ohne Schlüssel wird nur die Debug-APK gebaut.
    val keystore = System.getenv("PRISM_KEYSTORE")
    signingConfigs {
        if (keystore != null) create("release") {
            storeFile = file(keystore)
            storePassword = System.getenv("PRISM_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("PRISM_KEY_ALIAS")
            keyPassword = System.getenv("PRISM_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            if (keystore != null) signingConfig = signingConfigs.getByName("release")
        }
    }
    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    packaging { jniLibs { useLegacyPackaging = true } }
}

dependencies {
    implementation("org.mozilla.geckoview:geckoview-arm64-v8a:162.0.20261214154921")
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("androidx.core:core-ktx:1.20.0")
}
