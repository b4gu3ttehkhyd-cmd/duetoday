package com.example.data.update

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import com.example.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.CacheControl
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.net.URI
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

data class AppUpdateInfo(
    val versionName: String,
    val versionCode: Int = 0,
    val commitSha: String,
    val shortSha: String,
    val sizeBytes: Long,
    val builtAtIso: String,
    val builtAtMs: Long,
    val downloadUrl: String,
    val pageUrl: String,
    val isUpdateAvailable: Boolean
) {
    val updateKey: String
        get() = commitSha.ifBlank { builtAtMs.toString() }

    val formattedSize: String
        get() = if (sizeBytes > 0L) {
            String.format(Locale.US, "%.1f MB", sizeBytes / (1024.0 * 1024.0))
        } else {
            ""
        }
}

/**
 * Checks the GitHub Pages release metadata (`build-info.json`) for newer Android builds
 * and opens the official HTTPS download URL in the system browser via Intent.ACTION_VIEW.
 */
class AppUpdateChecker(
    private val context: Context,
    private val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(8, TimeUnit.SECONDS)
        .callTimeout(10, TimeUnit.SECONDS)
        .build()
) {
    private val appContext = context.applicationContext

    fun installedVersionSummary(): String {
        val localSha = BuildConfig.APP_COMMIT_SHA.trim().take(7)
        return if (localSha.isNotEmpty()) {
            "v${BuildConfig.VERSION_NAME} ($localSha)"
        } else {
            "v${BuildConfig.VERSION_NAME} (local build)"
        }
    }

    suspend fun checkForUpdates(): Result<AppUpdateInfo> = withContext(Dispatchers.IO) {
        runCatching {
            val request = Request.Builder()
                .url("$BUILD_INFO_URL?t=${System.currentTimeMillis()}")
                .cacheControl(CacheControl.FORCE_NETWORK)
                .header("Accept", "application/json")
                .build()

            val bodyText = httpClient.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    throw IllegalStateException("Update check failed (HTTP ${response.code})")
                }
                response.body?.string()?.takeIf { it.isNotBlank() }
                    ?: throw IllegalStateException("Empty update metadata response")
            }

            parseBuildInfo(bodyText)
        }
    }

    internal fun parseBuildInfo(jsonText: String): AppUpdateInfo {
        val json = JSONObject(jsonText)
        val versionName = json.optString("versionName", "1.0").trim().ifBlank { "1.0" }
        val versionCode = json.optInt("versionCode", 0).coerceAtLeast(0)
        val commitSha = json.optString("commitSha", "").trim()
        val shortSha = commitSha.take(7)
        val sizeBytes = json.optLong("sizeBytes", 0L).coerceAtLeast(0L)
        val builtAtIso = json.optString("builtAtIso", "").trim()
        val builtAtMs = json.optLong("builtAtMs", 0L).takeIf { it > 0L }
            ?: parseIsoUtcMillis(builtAtIso)

        val rawApkUrl = json.optString("apkUrl", "").trim()
        val resolvedApkUrl = resolveTrustedDownloadUrl(
            rawPathOrUrl = rawApkUrl,
            shortSha = shortSha,
            builtAtMs = builtAtMs
        )

        val updateAvailable = computeIsUpdateAvailable(
            remoteCommitSha = commitSha,
            remoteBuiltAtMs = builtAtMs,
            remoteVersionCode = versionCode
        )

        return AppUpdateInfo(
            versionName = versionName,
            versionCode = versionCode,
            commitSha = commitSha,
            shortSha = shortSha,
            sizeBytes = sizeBytes,
            builtAtIso = builtAtIso,
            builtAtMs = builtAtMs,
            downloadUrl = resolvedApkUrl,
            pageUrl = PAGES_BASE_URL,
            isUpdateAvailable = updateAvailable
        )
    }

    internal fun computeIsUpdateAvailable(
        remoteCommitSha: String,
        remoteBuiltAtMs: Long,
        remoteVersionCode: Int = 0,
        localSha: String = BuildConfig.APP_COMMIT_SHA.trim(),
        localBuildMs: Long = BuildConfig.APP_BUILD_TIME_MS,
        localVersionCode: Int = BuildConfig.VERSION_CODE
    ): Boolean {
        if (remoteVersionCode > 0 && localVersionCode > 1) {
            if (remoteVersionCode < localVersionCode) {
                return false
            }
            if (remoteVersionCode == localVersionCode &&
                (localSha.isBlank() || remoteCommitSha.equals(localSha, ignoreCase = true))
            ) {
                return false
            }
        }

        if (localSha.isNotEmpty()) {
            if (remoteCommitSha.isBlank() || remoteCommitSha.equals(localSha, ignoreCase = true)) {
                return false
            }
            return localBuildMs <= 0L || remoteBuiltAtMs <= 0L || remoteBuiltAtMs > localBuildMs
        }

        // Local/AI Studio builds don't have GITHUB_SHA; compare against installed APK timestamp
        // with a 2-minute buffer so freshly installed local builds do not immediately prompt.
        val installedUpdateMs = getInstalledPackageUpdateTimeMs()
        if (installedUpdateMs <= 0L || remoteBuiltAtMs <= 0L) {
            return false
        }
        return remoteBuiltAtMs > installedUpdateMs + LOCAL_BUILD_BUFFER_MS
    }

    @Suppress("DEPRECATION")
    private fun getInstalledPackageUpdateTimeMs(): Long {
        return runCatching {
            val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                appContext.packageManager.getPackageInfo(
                    appContext.packageName,
                    PackageManager.PackageInfoFlags.of(0)
                )
            } else {
                appContext.packageManager.getPackageInfo(appContext.packageName, 0)
            }
            info.lastUpdateTime
        }.getOrDefault(0L)
    }

    private fun resolveTrustedDownloadUrl(
        rawPathOrUrl: String,
        shortSha: String,
        builtAtMs: Long
    ): String {
        val baseUri = URI(PAGES_BASE_URL)
        val candidate = if (rawPathOrUrl.isBlank()) {
            URI(DEFAULT_APK_URL)
        } else {
            runCatching { baseUri.resolve(rawPathOrUrl) }.getOrNull() ?: URI(DEFAULT_APK_URL)
        }

        val isTrusted = candidate.scheme.equals("https", ignoreCase = true) &&
            candidate.host.equals(PAGES_HOST, ignoreCase = true) &&
            candidate.path.orEmpty().startsWith("/duetoday/")

        val safeUrl = if (isTrusted) candidate.toString() else DEFAULT_APK_URL
        val params = buildList {
            if (shortSha.isNotBlank()) add("v=$shortSha")
            if (builtAtMs > 0L) add("t=$builtAtMs")
        }
        if (params.isEmpty()) return safeUrl
        val separator = if ('?' in safeUrl) '&' else '?'
        return "$safeUrl$separator${params.joinToString("&")}"
    }

    private fun parseIsoUtcMillis(iso: String): Long {
        if (iso.isBlank()) return 0L
        val normalized = iso
            .replace(Regex("\\.\\d+"), "")
            .replace("+00:00", "Z")
        return runCatching {
            val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
            fmt.timeZone = TimeZone.getTimeZone("UTC")
            fmt.parse(normalized)?.time ?: 0L
        }.getOrDefault(0L)
    }

    companion object {
        const val PAGES_HOST = "b4gu3ttehkhyd-cmd.github.io"
        const val PAGES_BASE_URL = "https://b4gu3ttehkhyd-cmd.github.io/duetoday/"
        const val BUILD_INFO_URL = "https://b4gu3ttehkhyd-cmd.github.io/duetoday/downloads/build-info.json"
        const val DEFAULT_APK_URL = "https://b4gu3ttehkhyd-cmd.github.io/duetoday/downloads/DueToday.apk"
        private const val LOCAL_BUILD_BUFFER_MS = 120_000L
    }
}
