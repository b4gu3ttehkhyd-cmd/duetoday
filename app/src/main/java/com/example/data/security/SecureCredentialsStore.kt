package com.example.data.security

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.compose.runtime.Immutable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

enum class ConnectionMode {
    NONE,
    CANVAS_API
}

@Immutable
data class AccountMetadata(
    val mode: ConnectionMode = ConnectionMode.NONE,
    val schoolHost: String = "",
    val baseUrl: String = "",
    val studentName: String = "",
    val lastSyncEpochMillis: Long = 0L,
    val showCompletedInToday: Boolean = true,
    val onboardingSkipped: Boolean = false,
    val classRemindersEnabled: Boolean = false,
    val morningSummaryEnabled: Boolean = true,
    val morningSummaryHour: Int = 7,
    val morningSummaryMinute: Int = 30,
    val assignmentRemindersEnabled: Boolean = true,
    val assignmentReminderLeadHours: Int = 2,
    val workspaceSyncEnabled: Boolean = false,
    val workspaceLastSyncMillis: Long = 0L,
    val workspaceSyncedEventsCount: Int = 0,
    val workspaceSyncedTasksCount: Int = 0,
    val hiddenDueCourseIds: Set<String> = emptySet(),
    val excludedGradeCourseIds: Set<String> = emptySet(),
    val sessionOnly: Boolean = false
) {
    val isConnected: Boolean
        get() = mode != ConnectionMode.NONE && schoolHost.isNotBlank()
}

/**
 * Encrypts school Canvas access tokens using Android Keystore
 * AES-256-GCM before storing them in private SharedPreferences.
 * In Session-Only Mode, tokens are held strictly in process memory and never persisted to disk.
 */
class SecureCredentialsStore(context: Context) {

    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private val _metadata = MutableStateFlow(readMetadata())
    val metadata: StateFlow<AccountMetadata> = _metadata.asStateFlow()

    private val preferenceChangeListener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
        _metadata.value = readMetadata()
    }

    init {
        prefs.registerOnSharedPreferenceChangeListener(preferenceChangeListener)
    }

    fun saveApiConnection(
        baseUrl: String,
        schoolHost: String,
        accessToken: String,
        studentName: String,
        syncTimeMillis: Long,
        sessionOnly: Boolean = false
    ) {
        if (sessionOnly) {
            inMemorySession = InMemorySessionConnection(
                baseUrl = baseUrl,
                schoolHost = schoolHost,
                accessToken = accessToken,
                studentName = studentName,
                lastSyncEpochMillis = syncTimeMillis
            )
            prefs.edit()
                .remove(KEY_MODE)
                .remove(KEY_BASE_URL)
                .remove(KEY_SCHOOL_HOST)
                .remove(KEY_STUDENT_NAME)
                .remove(KEY_SECRET_PAYLOAD)
                .remove(KEY_LAST_SYNC)
                .putBoolean(KEY_ONBOARDING_SKIPPED, false)
                .apply()
        } else {
            inMemorySession = null
            val encryptedToken = encryptSecret(accessToken)
            prefs.edit()
                .putString(KEY_MODE, ConnectionMode.CANVAS_API.name)
                .putString(KEY_BASE_URL, baseUrl)
                .putString(KEY_SCHOOL_HOST, schoolHost)
                .putString(KEY_STUDENT_NAME, studentName)
                .putString(KEY_SECRET_PAYLOAD, encryptedToken)
                .putLong(KEY_LAST_SYNC, syncTimeMillis)
                .putBoolean(KEY_ONBOARDING_SKIPPED, false)
                .apply()
        }
        _metadata.value = readMetadata()
    }

    fun setOnboardingSkipped(skipped: Boolean) {
        prefs.edit().putBoolean(KEY_ONBOARDING_SKIPPED, skipped).apply()
        _metadata.value = readMetadata()
    }

    fun updateLastSync(syncTimeMillis: Long, studentName: String? = null) {
        val activeSession = inMemorySession
        if (activeSession != null) {
            inMemorySession = activeSession.copy(
                lastSyncEpochMillis = syncTimeMillis,
                studentName = if (!studentName.isNullOrBlank()) studentName else activeSession.studentName
            )
            _metadata.value = readMetadata()
            return
        }
        val editor = prefs.edit().putLong(KEY_LAST_SYNC, syncTimeMillis)
        if (!studentName.isNullOrBlank()) {
            editor.putString(KEY_STUDENT_NAME, studentName)
        }
        editor.apply()
        _metadata.value = readMetadata()
    }

    fun setShowCompletedInToday(show: Boolean) {
        prefs.edit().putBoolean(KEY_SHOW_COMPLETED, show).apply()
        _metadata.value = readMetadata()
    }

    fun setHiddenDueCourseIds(courseIds: Set<String>) {
        val clean = courseIds.mapNotNull { it.trim().takeIf(String::isNotEmpty) }.toHashSet()
        prefs.edit().putStringSet(KEY_HIDDEN_DUE_COURSE_IDS, clean).apply()
        _metadata.value = readMetadata()
    }

    fun setCourseHiddenInDueAll(courseId: String, hidden: Boolean) {
        val cleanId = courseId.trim()
        if (cleanId.isEmpty()) return
        val current = HashSet(prefs.getStringSet(KEY_HIDDEN_DUE_COURSE_IDS, emptySet()) ?: emptySet())
        if (hidden) {
            current.add(cleanId)
        } else {
            current.remove(cleanId)
        }
        prefs.edit().putStringSet(KEY_HIDDEN_DUE_COURSE_IDS, current).apply()
        _metadata.value = readMetadata()
    }

    fun setExcludedGradeCourseIds(courseIds: Set<String>) {
        val clean = courseIds.mapNotNull { it.trim().takeIf(String::isNotEmpty) }.toHashSet()
        prefs.edit().putStringSet(KEY_EXCLUDED_GRADE_COURSE_IDS, clean).apply()
        _metadata.value = readMetadata()
    }

    fun setCourseGradeExcluded(courseId: String, excluded: Boolean) {
        val cleanId = courseId.trim()
        if (cleanId.isEmpty()) return
        val current = HashSet(prefs.getStringSet(KEY_EXCLUDED_GRADE_COURSE_IDS, emptySet()) ?: emptySet())
        if (excluded) {
            current.add(cleanId)
        } else {
            current.remove(cleanId)
        }
        prefs.edit().putStringSet(KEY_EXCLUDED_GRADE_COURSE_IDS, current).apply()
        _metadata.value = readMetadata()
    }

    fun setClassRemindersEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_CLASS_REMINDERS_ENABLED, enabled).apply()
        _metadata.value = readMetadata()
    }

    fun setMorningSummarySettings(enabled: Boolean, hour: Int, minute: Int) {
        prefs.edit()
            .putBoolean(KEY_MORNING_SUMMARY_ENABLED, enabled)
            .putInt(KEY_MORNING_SUMMARY_HOUR, hour.coerceIn(0, 23))
            .putInt(KEY_MORNING_SUMMARY_MINUTE, minute.coerceIn(0, 59))
            .apply()
        _metadata.value = readMetadata()
    }

    fun setAssignmentReminderSettings(enabled: Boolean, leadHours: Int) {
        prefs.edit()
            .putBoolean(KEY_ASSIGNMENT_REMINDERS_ENABLED, enabled)
            .putInt(KEY_ASSIGNMENT_REMINDER_LEAD_HOURS, leadHours.coerceIn(1, 48))
            .apply()
        _metadata.value = readMetadata()
    }

    fun getLastSignedInUid(): String? = prefs.getString(KEY_LAST_SIGNED_IN_UID, null)

    fun setLastSignedInUid(uid: String?) {
        val editor = prefs.edit()
        if (uid.isNullOrBlank()) {
            editor.remove(KEY_LAST_SIGNED_IN_UID)
        } else {
            editor.putString(KEY_LAST_SIGNED_IN_UID, uid)
        }
        editor.commit()
    }

    fun getDataOwnerUid(): String? = prefs.getString(KEY_DATA_OWNER_UID, null)

    fun setDataOwnerUid(uid: String?) {
        val editor = prefs.edit()
        if (uid.isNullOrBlank()) {
            editor.remove(KEY_DATA_OWNER_UID)
        } else {
            editor.putString(KEY_DATA_OWNER_UID, uid)
        }
        editor.commit()
    }

    fun applyCloudPreferences(
        showCompletedInToday: Boolean,
        classRemindersEnabled: Boolean,
        morningSummaryEnabled: Boolean,
        morningSummaryHour: Int,
        morningSummaryMinute: Int,
        assignmentRemindersEnabled: Boolean,
        assignmentReminderLeadHours: Int
    ) {
        prefs.edit()
            .putBoolean(KEY_SHOW_COMPLETED, showCompletedInToday)
            .putBoolean(KEY_CLASS_REMINDERS_ENABLED, classRemindersEnabled)
            .putBoolean(KEY_MORNING_SUMMARY_ENABLED, morningSummaryEnabled)
            .putInt(KEY_MORNING_SUMMARY_HOUR, morningSummaryHour.coerceIn(0, 23))
            .putInt(KEY_MORNING_SUMMARY_MINUTE, morningSummaryMinute.coerceIn(0, 59))
            .putBoolean(KEY_ASSIGNMENT_REMINDERS_ENABLED, assignmentRemindersEnabled)
            .putInt(KEY_ASSIGNMENT_REMINDER_LEAD_HOURS, assignmentReminderLeadHours.coerceIn(1, 48))
            .apply()
        _metadata.value = readMetadata()
    }

    fun setWorkspaceSyncEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_WORKSPACE_SYNC_ENABLED, enabled).apply()
        _metadata.value = readMetadata()
    }

    fun updateWorkspaceSyncResult(
        syncTimeMillis: Long,
        eventsCount: Int,
        tasksCount: Int
    ) {
        prefs.edit()
            .putBoolean(KEY_WORKSPACE_SYNC_ENABLED, true)
            .putLong(KEY_WORKSPACE_LAST_SYNC, syncTimeMillis)
            .putInt(KEY_WORKSPACE_EVENTS_COUNT, eventsCount)
            .putInt(KEY_WORKSPACE_TASKS_COUNT, tasksCount)
            .apply()
        _metadata.value = readMetadata()
    }

    fun getWorkspaceCalendarId(): String? = prefs.getString(KEY_WORKSPACE_CALENDAR_ID, null)
    fun setWorkspaceCalendarId(id: String?) {
        prefs.edit().apply {
            if (id.isNullOrBlank()) remove(KEY_WORKSPACE_CALENDAR_ID) else putString(KEY_WORKSPACE_CALENDAR_ID, id)
        }.apply()
    }

    fun getWorkspaceTaskListId(): String? = prefs.getString(KEY_WORKSPACE_TASKLIST_ID, null)
    fun setWorkspaceTaskListId(id: String?) {
        prefs.edit().apply {
            if (id.isNullOrBlank()) remove(KEY_WORKSPACE_TASKLIST_ID) else putString(KEY_WORKSPACE_TASKLIST_ID, id)
        }.apply()
    }

    fun getDismissedUpdateDialogKey(): String = prefs.getString(KEY_DISMISSED_UPDATE_DIALOG, "") ?: ""
    fun setDismissedUpdateDialogKey(key: String) {
        prefs.edit().putString(KEY_DISMISSED_UPDATE_DIALOG, key).apply()
    }

    fun getDismissedUpdateBannerKey(): String = prefs.getString(KEY_DISMISSED_UPDATE_BANNER, "") ?: ""
    fun setDismissedUpdateBannerKey(key: String) {
        prefs.edit().putString(KEY_DISMISSED_UPDATE_BANNER, key).apply()
    }

    fun clearWorkspaceSync() {
        prefs.edit()
            .putBoolean(KEY_WORKSPACE_SYNC_ENABLED, false)
            .remove(KEY_WORKSPACE_LAST_SYNC)
            .remove(KEY_WORKSPACE_EVENTS_COUNT)
            .remove(KEY_WORKSPACE_TASKS_COUNT)
            .remove(KEY_WORKSPACE_CALENDAR_ID)
            .remove(KEY_WORKSPACE_TASKLIST_ID)
            .commit()
        _metadata.value = readMetadata()
    }

    fun readSecret(): String? {
        inMemorySession?.let { return it.accessToken }
        val payload = prefs.getString(KEY_SECRET_PAYLOAD, null) ?: return null
        return decryptSecret(payload)
    }

    /**
     * Returns true once whenever the installed APK build fingerprint changes (an app update),
     * persisting the new fingerprint so post-update session token recovery runs automatically.
     */
    fun consumeAppUpdateDetected(currentFingerprint: String): Boolean {
        val clean = currentFingerprint.trim()
        if (clean.isBlank()) return false
        val previous = prefs.getString(KEY_LAST_APP_BUILD_FINGERPRINT, null)?.trim()
        if (previous == clean) return false
        prefs.edit().putString(KEY_LAST_APP_BUILD_FINGERPRINT, clean).apply()
        return !previous.isNullOrBlank()
    }

    fun clearConnection() {
        inMemorySession = null
        prefs.edit()
            .remove(KEY_MODE)
            .remove(KEY_BASE_URL)
            .remove(KEY_SCHOOL_HOST)
            .remove(KEY_STUDENT_NAME)
            .remove(KEY_SECRET_PAYLOAD)
            .remove(KEY_LAST_SYNC)
            .remove(KEY_HIDDEN_DUE_COURSE_IDS)
            .remove(KEY_EXCLUDED_GRADE_COURSE_IDS)
            .putBoolean(KEY_ONBOARDING_SKIPPED, false)
            .commit()
        _metadata.value = readMetadata()
    }

    /**
     * Synchronously wipes all account-scoped credentials, preferences, and sync state when
     * signing out or switching Google accounts so the next user starts with a clean slate.
     */
    fun resetForAccountSwitch(newOwnerUid: String?) {
        inMemorySession = null
        val editor = prefs.edit()
            .remove(KEY_MODE)
            .remove(KEY_BASE_URL)
            .remove(KEY_SCHOOL_HOST)
            .remove(KEY_STUDENT_NAME)
            .remove(KEY_SECRET_PAYLOAD)
            .remove(KEY_LAST_SYNC)
            .remove(KEY_HIDDEN_DUE_COURSE_IDS)
            .remove(KEY_EXCLUDED_GRADE_COURSE_IDS)
            .putBoolean(KEY_ONBOARDING_SKIPPED, false)
            .putBoolean(KEY_SHOW_COMPLETED, true)
            .putBoolean(KEY_CLASS_REMINDERS_ENABLED, false)
            .putBoolean(KEY_MORNING_SUMMARY_ENABLED, true)
            .putInt(KEY_MORNING_SUMMARY_HOUR, 7)
            .putInt(KEY_MORNING_SUMMARY_MINUTE, 30)
            .putBoolean(KEY_ASSIGNMENT_REMINDERS_ENABLED, true)
            .putInt(KEY_ASSIGNMENT_REMINDER_LEAD_HOURS, 2)
            .putBoolean(KEY_WORKSPACE_SYNC_ENABLED, false)
            .remove(KEY_WORKSPACE_LAST_SYNC)
            .remove(KEY_WORKSPACE_EVENTS_COUNT)
            .remove(KEY_WORKSPACE_TASKS_COUNT)
            .remove(KEY_WORKSPACE_CALENDAR_ID)
            .remove(KEY_WORKSPACE_TASKLIST_ID)
        if (newOwnerUid.isNullOrBlank()) {
            editor.remove(KEY_LAST_SIGNED_IN_UID)
            editor.remove(KEY_DATA_OWNER_UID)
        } else {
            editor.putString(KEY_LAST_SIGNED_IN_UID, newOwnerUid)
            editor.putString(KEY_DATA_OWNER_UID, newOwnerUid)
        }
        editor.commit()
        _metadata.value = readMetadata()
    }

    private fun readMetadata(): AccountMetadata {
        val session = inMemorySession
        val modeName = prefs.getString(KEY_MODE, ConnectionMode.NONE.name)
        val persistedMode = runCatching { ConnectionMode.valueOf(modeName ?: ConnectionMode.NONE.name) }
            .getOrDefault(ConnectionMode.NONE)
        return AccountMetadata(
            mode = if (session != null) ConnectionMode.CANVAS_API else persistedMode,
            schoolHost = session?.schoolHost ?: (prefs.getString(KEY_SCHOOL_HOST, "") ?: ""),
            baseUrl = session?.baseUrl ?: (prefs.getString(KEY_BASE_URL, "") ?: ""),
            studentName = session?.studentName ?: (prefs.getString(KEY_STUDENT_NAME, "") ?: ""),
            lastSyncEpochMillis = session?.lastSyncEpochMillis ?: prefs.getLong(KEY_LAST_SYNC, 0L),
            showCompletedInToday = prefs.getBoolean(KEY_SHOW_COMPLETED, true),
            onboardingSkipped = prefs.getBoolean(KEY_ONBOARDING_SKIPPED, false),
            classRemindersEnabled = prefs.getBoolean(KEY_CLASS_REMINDERS_ENABLED, false),
            morningSummaryEnabled = prefs.getBoolean(KEY_MORNING_SUMMARY_ENABLED, true),
            morningSummaryHour = prefs.getInt(KEY_MORNING_SUMMARY_HOUR, 7),
            morningSummaryMinute = prefs.getInt(KEY_MORNING_SUMMARY_MINUTE, 30),
            assignmentRemindersEnabled = prefs.getBoolean(KEY_ASSIGNMENT_REMINDERS_ENABLED, true),
            assignmentReminderLeadHours = prefs.getInt(KEY_ASSIGNMENT_REMINDER_LEAD_HOURS, 2),
            workspaceSyncEnabled = prefs.getBoolean(KEY_WORKSPACE_SYNC_ENABLED, false),
            workspaceLastSyncMillis = prefs.getLong(KEY_WORKSPACE_LAST_SYNC, 0L),
            workspaceSyncedEventsCount = prefs.getInt(KEY_WORKSPACE_EVENTS_COUNT, 0),
            workspaceSyncedTasksCount = prefs.getInt(KEY_WORKSPACE_TASKS_COUNT, 0),
            hiddenDueCourseIds = (prefs.getStringSet(KEY_HIDDEN_DUE_COURSE_IDS, emptySet()) ?: emptySet())
                .mapNotNull { it.trim().takeIf(String::isNotEmpty) }
                .toSet(),
            excludedGradeCourseIds = (prefs.getStringSet(KEY_EXCLUDED_GRADE_COURSE_IDS, emptySet()) ?: emptySet())
                .mapNotNull { it.trim().takeIf(String::isNotEmpty) }
                .toSet(),
            sessionOnly = session != null
        )
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val keyGenerator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        keyGenerator.init(spec)
        return keyGenerator.generateKey()
    }

    private fun encryptSecret(plainText: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        val cipherBytes = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
        val combined = ByteArray(1 + iv.size + cipherBytes.size)
        combined[0] = iv.size.toByte()
        System.arraycopy(iv, 0, combined, 1, iv.size)
        System.arraycopy(cipherBytes, 0, combined, 1 + iv.size, cipherBytes.size)
        return Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private fun decryptSecret(encoded: String): String? {
        return runCatching {
            val combined = Base64.decode(encoded, Base64.NO_WRAP)
            if (combined.size < 14) return null
            val ivLength = combined[0].toInt() and 0xFF
            if (combined.size <= 1 + ivLength) return null
            val iv = combined.copyOfRange(1, 1 + ivLength)
            val cipherBytes = combined.copyOfRange(1 + ivLength, combined.size)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(cipherBytes), Charsets.UTF_8)
        }.getOrNull()
    }

    private data class InMemorySessionConnection(
        val baseUrl: String,
        val schoolHost: String,
        val accessToken: String,
        val studentName: String,
        val lastSyncEpochMillis: Long
    )

    companion object {
        @Volatile
        private var inMemorySession: InMemorySessionConnection? = null

        private const val PREFS_NAME = "duetoday_secure_account"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "duetoday_canvas_credential_key"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"

        private const val KEY_MODE = "connection_mode"
        private const val KEY_BASE_URL = "base_url"
        private const val KEY_SCHOOL_HOST = "school_host"
        private const val KEY_STUDENT_NAME = "student_name"
        private const val KEY_SECRET_PAYLOAD = "secret_payload"
        private const val KEY_LAST_SYNC = "last_sync"
        private const val KEY_SHOW_COMPLETED = "show_completed_today"
        private const val KEY_ONBOARDING_SKIPPED = "onboarding_skipped"
        private const val KEY_CLASS_REMINDERS_ENABLED = "class_reminders_enabled"
        private const val KEY_MORNING_SUMMARY_ENABLED = "morning_summary_enabled"
        private const val KEY_MORNING_SUMMARY_HOUR = "morning_summary_hour"
        private const val KEY_MORNING_SUMMARY_MINUTE = "morning_summary_minute"
        private const val KEY_ASSIGNMENT_REMINDERS_ENABLED = "assignment_reminders_enabled"
        private const val KEY_ASSIGNMENT_REMINDER_LEAD_HOURS = "assignment_reminder_lead_hours"
        private const val KEY_LAST_SIGNED_IN_UID = "last_signed_in_google_uid"
        private const val KEY_DATA_OWNER_UID = "local_data_owner_uid"
        private const val KEY_WORKSPACE_SYNC_ENABLED = "workspace_sync_enabled"
        private const val KEY_WORKSPACE_LAST_SYNC = "workspace_last_sync"
        private const val KEY_WORKSPACE_EVENTS_COUNT = "workspace_events_count"
        private const val KEY_WORKSPACE_TASKS_COUNT = "workspace_tasks_count"
        private const val KEY_WORKSPACE_CALENDAR_ID = "workspace_calendar_id"
        private const val KEY_WORKSPACE_TASKLIST_ID = "workspace_tasklist_id"
        private const val KEY_DISMISSED_UPDATE_DIALOG = "dismissed_update_dialog_key"
        private const val KEY_DISMISSED_UPDATE_BANNER = "dismissed_update_banner_key"
        private const val KEY_HIDDEN_DUE_COURSE_IDS = "hidden_due_course_ids"
        private const val KEY_EXCLUDED_GRADE_COURSE_IDS = "excluded_grade_course_ids"
        private const val KEY_LAST_APP_BUILD_FINGERPRINT = "last_app_build_fingerprint"
    }
}
