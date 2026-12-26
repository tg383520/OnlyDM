import java.util.Properties

plugins {
    id("com.android.application")
}

// inject/ 를 빌드 때 assets로 복사한다 (테스트 파일 제외).
val copyInject = tasks.register<Copy>("copyInjectAssets") {
    from(rootProject.file("../inject")) { exclude("**/*.test.js") }
    into(layout.buildDirectory.dir("generated/inject-assets"))
}

// 서명 정보는 저장소 밖 파일에서 읽는다. 없으면 release는 서명 없이 빌드한다.
val signingPath: String? = System.getenv("ONLYDM_SIGNING_PROPS")
val signingFile: File = if (!signingPath.isNullOrBlank()) File(signingPath) else File(System.getProperty("user.home"), ".onlydm/keystore.properties")
val signingProps: Properties? = if (signingFile.isFile) Properties() else null
if (signingProps != null) {
    signingFile.inputStream().use { signingProps.load(it) }
}

android {
    namespace = "app.onlydm"
    compileSdk = 37

    buildFeatures {
        buildConfig = true
    }

    defaultConfig {
        applicationId = "app.onlydm"
        minSdk = 26
        targetSdk = 37
        versionCode = 4
        versionName = "1.2.0"
    }

    if (signingProps != null) {
        signingConfigs {
            create("release") {
                val storePath = signingProps.getProperty("storeFile")
                storeFile = if (File(storePath).isAbsolute) File(storePath) else File(signingFile.absoluteFile.parentFile, storePath)
                storePassword = signingProps.getProperty("storePassword")
                keyAlias = signingProps.getProperty("keyAlias")
                keyPassword = signingProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        getByName("release") {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (signingProps != null) {
                signingConfig = signingConfigs.getByName("release")
            } else {
                logger.warn("경고: 서명 파일 없음 - release를 서명 없이 빌드한다")
            }
        }
    }

    sourceSets {
        getByName("main").assets.directories.add(layout.buildDirectory.dir("generated/inject-assets").get().asFile.path)
    }
}

// 자산 병합과 릴리스 lint 모델 생성이 inject-assets 폴더를 읽으므로 복사 뒤에 돈다.
tasks.matching { (it.name.startsWith("merge") && it.name.endsWith("Assets")) || it.name.contains("lint", ignoreCase = true) }.configureEach {
    dependsOn(copyInject)
}

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.browser:browser:1.10.0")
    implementation("com.squareup.okhttp3:okhttp:5.5.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20231013")
}
