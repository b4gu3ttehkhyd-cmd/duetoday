pluginManagement {
  repositories {
    google {
      content {
        includeGroupByRegex("com\\.android.*")
        includeGroupByRegex("com\\.google.*")
        includeGroupByRegex("androidx.*")
      }
    }
    // Google's Maven Central mirror avoids HTTP 429 rate limits on shared CI runner IPs;
    // mavenCentral() remains immediately below as fallback for freshly published artifacts.
    maven(url = "https://maven-central.storage-download.googleapis.com/maven2")
    mavenCentral()
    gradlePluginPortal()
  }
}

plugins { id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0" }

dependencyResolutionManagement {
  repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
  repositories {
    google()
    maven(url = "https://maven-central.storage-download.googleapis.com/maven2")
    mavenCentral()
  }
}

rootProject.name = "DueToday"

include(":app")
