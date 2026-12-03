plugins {
    id("com.android.application")
}

// inject/ 를 빌드 때 assets로 복사한다 (테스트 파일 제외).
val copyInject = tasks.register<Copy>("copyInjectAssets") {
    from(rootProject.file("../inject")) { exclude("**/*.test.js") }
    into(layout.buildDirectory.dir("generated/inject-assets"))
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
        versionCode = 1
        versionName = "0.1.0"
    }

    buildTypes {
        getByName("release") {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // 로컬 설치용 임시 서명. E8에서 실제 릴리스 키로 교체한다.
            signingConfig = signingConfigs.getByName("debug")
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
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20231013")
}
