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

    sourceSets {
        getByName("main").assets.directories.add(layout.buildDirectory.dir("generated/inject-assets").get().asFile.path)
    }
}

tasks.matching { it.name.startsWith("merge") && it.name.endsWith("Assets") }.configureEach {
    dependsOn(copyInject)
}

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20231013")
}
