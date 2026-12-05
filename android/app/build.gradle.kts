import org.gradle.api.file.FileSystemOperations
import javax.inject.Inject

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

/**
 * Copia o site (index.html, css/, js/, assets/) da raiz do repositório para
 * dentro do APK. Assim o app usa sempre a mesma versão do site, sem duplicar arquivos.
 */
abstract class CopyWebApp : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val webFiles: ConfigurableFileCollection

    @get:Internal
    abstract val webRoot: DirectoryProperty

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @get:Inject
    abstract val fs: FileSystemOperations

    @TaskAction
    fun copy() {
        fs.sync {
            from(webRoot) {
                include("index.html", "css/**", "js/**", "fonts/**", "assets/icon.svg")
            }
            into(outputDir.dir("www"))
        }
    }
}

val webRootDir = rootProject.layout.projectDirectory.dir("..")
val copyWebApp = tasks.register<CopyWebApp>("copyWebApp") {
    webRoot.set(webRootDir)
    webFiles.from(fileTree(webRootDir) { include("index.html", "css/**", "js/**", "fonts/**", "assets/icon.svg") })
}

android {
    namespace = "com.vinylhaven.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.vinylhaven.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    signingConfigs {
        // Chave pública de distribuição "fora da loja" (sideload). Mantém as
        // atualizações do APK instaláveis por cima. Para a Play Store use a sua.
        create("sideload") {
            storeFile = file("sideload.keystore")
            storePassword = "vinylhaven"
            keyAlias = "vinylhaven"
            keyPassword = "vinylhaven"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.getByName("sideload")
        }
        debug {
            signingConfig = signingConfigs.getByName("sideload")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

androidComponents {
    onVariants { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(copyWebApp, CopyWebApp::outputDir)
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.13.0")
}
