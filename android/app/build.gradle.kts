plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// La clé de signature vient des secrets GitHub, jamais du dépôt.
val cle = System.getenv("CLE_FICHIER")?.takeIf { it.isNotEmpty() }

android {
    namespace = "fr.surfaceo.app"
    compileSdk = 35
    defaultConfig {
        applicationId = "fr.surfaceo.app"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("NUMERO") ?: "1").toInt()
        versionName = "1.5"
    }
    signingConfigs {
        if (cle != null) create("officielle") {
            storeFile = file(cle)
            storePassword = System.getenv("CLE_MOT_DE_PASSE")
            keyAlias = "surfaceo"
            keyPassword = System.getenv("CLE_MOT_DE_PASSE")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            if (cle != null) signingConfig = signingConfigs.getByName("officielle")
            else {
                // Sans la clé : une appli d'essai à part, pour ne jamais bloquer les vraies mises à jour.
                signingConfig = signingConfigs.getByName("debug")
                applicationIdSuffix = ".essai"
                versionNameSuffix = "-essai"
            }
        }
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    // La même page que sur iPhone.
    sourceSets["main"].assets.srcDir("../../ios/Web")
}

dependencies {
    implementation("com.google.ar:core:1.49.0")
    implementation("androidx.core:core:1.15.0")
    implementation("androidx.webkit:webkit:1.12.1")
    testImplementation("junit:junit:4.13.2")
}
