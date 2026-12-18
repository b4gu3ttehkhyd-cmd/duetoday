package com.example.data.cloud

import android.content.Context
import androidx.annotation.Keep
import androidx.compose.runtime.Immutable
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

val ADMIN_AI_EMAILS = setOf("jeffreythepie@gmail.com", "jeffrey.ho@hkaa.edu.hk")
const val ADMIN_AI_EMAIL = "jeffreythepie@gmail.com"
const val DEFAULT_MONTHLY_AI_LIMIT = 100
const val FLASH_PACK_REQUESTS = 100
const val FLASH_PACK_PRICE_HKD = 8
const val HYDROGEN_PACK_REQUESTS = 100
const val HYDROGEN_PACK_PRICE_HKD = 15
const val NEON_PACK_REQUESTS = 50
const val NEON_PACK_PRICE_HKD = 20
const val BUNDLE_ALL_NEON_REQUESTS = 80
const val BUNDLE_ALL_PRICE_HKD = 50
const val BUNDLE_ALL_TOTAL_REQUESTS = BUNDLE_ALL_NEON_REQUESTS + HYDROGEN_PACK_REQUESTS + FLASH_PACK_REQUESTS
const val FREE_LITE_REQUESTS_LIMIT = 100
const val FREE_CIRCLE_TRIAL_LIMIT = 5
const val TOPUP_REQUESTS_AMOUNT = 100
const val TOPUP_PRICE_HKD = 5

enum class AiPlanTier(
    val cloudValue: String,
    val displayName: String,
    val priceHkd: Int,
    val monthlyLimit: Int,
    val summary: String
) {
    NONE(
        cloudValue = "NONE",
        displayName = "No Plan",
        priceHkd = 0,
        monthlyLimit = 0,
        summary = "Unlock with AlipayHK to use Gemini Study Helper & Live Screen."
    ),
    FLASH_38(
        cloudValue = "FLASH_38",
        displayName = "Flash 3.8",
        priceHkd = FLASH_PACK_PRICE_HKD,
        monthlyLimit = FLASH_PACK_REQUESTS,
        summary = "100 requests (30 days) • Fast everyday homework, math & screenshot helper."
    ),
    HYDROGEN(
        cloudValue = "HYDROGEN",
        displayName = "Hydrogen 4",
        priceHkd = HYDROGEN_PACK_PRICE_HKD,
        monthlyLimit = HYDROGEN_PACK_REQUESTS,
        summary = "100 requests (30 days) • Strong STEM, essays & Circle to Search reasoning."
    ),
    NEON(
        cloudValue = "NEON",
        displayName = "Neon 4",
        priceHkd = NEON_PACK_PRICE_HKD,
        monthlyLimit = NEON_PACK_REQUESTS,
        summary = "50 requests (30 days) • Flagship Gemini 4 Neon reasoning for hard math, coding & exams."
    ),
    BUNDLE_ALL(
        cloudValue = "BUNDLE_ALL",
        displayName = "All-in-One Bundle",
        priceHkd = BUNDLE_ALL_PRICE_HKD,
        monthlyLimit = BUNDLE_ALL_TOTAL_REQUESTS,
        summary = "80 Neon + 100 Hydrogen + 100 Flash 3.8 requests (30 days) with separate counters."
    );

    companion object {
        fun fromCloudValue(raw: String?): AiPlanTier {
            return when (raw?.trim()?.uppercase(Locale.US)) {
                "BUNDLE_ALL" -> BUNDLE_ALL
                "NEON" -> NEON
                "HYDROGEN" -> HYDROGEN
                "FLASH_38" -> FLASH_38
                else -> NONE
            }
        }
    }
}

enum class AiPaymentOption(
    val cloudValue: String,
    val displayName: String,
    val priceHkd: Int,
    val requestsAdded: Int
) {
    FLASH_38(
        cloudValue = "FLASH_38",
        displayName = "Flash 3.8 (100 req)",
        priceHkd = FLASH_PACK_PRICE_HKD,
        requestsAdded = FLASH_PACK_REQUESTS
    ),
    HYDROGEN(
        cloudValue = "HYDROGEN",
        displayName = "Hydrogen 4 (100 req)",
        priceHkd = HYDROGEN_PACK_PRICE_HKD,
        requestsAdded = HYDROGEN_PACK_REQUESTS
    ),
    NEON(
        cloudValue = "NEON",
        displayName = "Neon 4 (50 req)",
        priceHkd = NEON_PACK_PRICE_HKD,
        requestsAdded = NEON_PACK_REQUESTS
    ),
    BUNDLE_ALL(
        cloudValue = "BUNDLE_ALL",
        displayName = "All-in-One Bundle (80N + 100H + 100F)",
        priceHkd = BUNDLE_ALL_PRICE_HKD,
        requestsAdded = BUNDLE_ALL_TOTAL_REQUESTS
    ),
    TOPUP_100(
        cloudValue = "TOPUP_100",
        displayName = "+100 Requests Top-Up",
        priceHkd = TOPUP_PRICE_HKD,
        requestsAdded = TOPUP_REQUESTS_AMOUNT
    );

    fun toPlanTierOrNull(): AiPlanTier? = when (this) {
        FLASH_38 -> AiPlanTier.FLASH_38
        HYDROGEN -> AiPlanTier.HYDROGEN
        NEON -> AiPlanTier.NEON
        BUNDLE_ALL -> AiPlanTier.BUNDLE_ALL
        TOPUP_100 -> null
    }

    companion object {
        fun fromCloudValue(raw: String?): AiPaymentOption {
            return when (raw?.trim()?.uppercase(Locale.US)) {
                "FLASH_38" -> FLASH_38
                "HYDROGEN" -> HYDROGEN
                "NEON" -> NEON
                "BUNDLE_ALL" -> BUNDLE_ALL
                "TOPUP_100" -> TOPUP_100
                else -> HYDROGEN
            }
        }
    }
}

enum class AiModelChoice(
    val storageValue: String,
    val shortLabel: String,
    val fullLabel: String,
    val modelId: String?,
    val description: String
) {
    AUTO(
        storageValue = "AUTO",
        shortLabel = "Auto",
        fullLabel = "Auto (Smart)",
        modelId = null,
        description = "Picks the best available model from your active packs"
    ),
    NEON(
        storageValue = "NEON",
        shortLabel = "4 Neon",
        fullLabel = "Gemini 4 Neon",
        modelId = "gemini-4-neon",
        description = "Flagship reasoning for hard math, STEM & coding (50 req · HK$20)"
    ),
    HYDROGEN(
        storageValue = "HYDROGEN",
        shortLabel = "4 Hydrogen",
        fullLabel = "Gemini 4 Hydrogen",
        modelId = "gemini-4-hydrogen",
        description = "Strong math, STEM, essays & visual work (100 req · HK$15)"
    ),
    FLASH_38(
        storageValue = "FLASH_38",
        shortLabel = "3.8 Flash",
        fullLabel = "Gemini 3.8 Flash",
        modelId = "gemini-3.8-flash",
        description = "Fast, reliable homework & screenshot help (100 req · HK$8)"
    );

    fun isAllowedFor(access: AiAccessStatus): Boolean {
        if (access.isAdmin) return true
        return when (this) {
            AUTO -> access.allowed
            NEON -> access.neonQuota.isUsable
            HYDROGEN -> access.hydrogenQuota.isUsable
            FLASH_38 -> access.flashQuota.isUsable ||
                (!access.usesPerModelBuckets && access.plan == AiPlanTier.HYDROGEN && access.allowed)
        }
    }

    fun effectiveFor(access: AiAccessStatus): AiModelChoice {
        if (isAllowedFor(access)) return this
        if (access.isAdmin) return NEON
        return when {
            access.neonQuota.isUsable -> NEON
            access.hydrogenQuota.isUsable -> HYDROGEN
            access.flashQuota.isUsable -> FLASH_38
            else -> AUTO
        }
    }

    fun requiredPaymentOption(): AiPaymentOption = when (this) {
        NEON -> AiPaymentOption.NEON
        HYDROGEN -> AiPaymentOption.HYDROGEN
        FLASH_38 -> AiPaymentOption.FLASH_38
        AUTO -> AiPaymentOption.BUNDLE_ALL
    }

    companion object {
        fun fromStorageValue(raw: String?): AiModelChoice {
            val trimmed = raw?.trim().orEmpty()
            val upper = trimmed.uppercase(Locale.US)
            if (upper == "FLASH_LITE" || trimmed.equals("gemini-3.5-flash-lite", ignoreCase = true)) {
                return AUTO
            }
            return entries.firstOrNull {
                it.storageValue == upper || it.modelId.equals(trimmed, ignoreCase = true)
            } ?: AUTO
        }
    }
}

enum class AiSourceMode(
    val storageValue: String,
    val shortLabel: String,
    val description: String
) {
    STANDARD(
        storageValue = "STANDARD",
        shortLabel = "Standard",
        description = "Uses your uploads, synced Canvas work & general knowledge"
    ),
    USER_ONLY(
        storageValue = "USER_ONLY",
        shortLabel = "My Uploads",
        description = "Strictly uses only what you uploaded, typed, or synced"
    ),
    WEB_SEARCH(
        storageValue = "WEB_SEARCH",
        shortLabel = "From Web",
        description = "Searches the live web with Google Search + your uploads"
    );

    companion object {
        fun fromStorageValue(raw: String?): AiSourceMode {
            val upper = raw?.trim()?.uppercase(Locale.US).orEmpty()
            return entries.firstOrNull { it.storageValue == upper } ?: STANDARD
        }
    }
}

private const val AI_MODEL_PREFS_NAME = "duetoday_ai_prefs"
private const val KEY_SELECTED_AI_MODEL = "selected_ai_model"
private const val KEY_SELECTED_AI_SOURCE_MODE = "selected_ai_source_mode"

fun loadSelectedAiModel(context: Context): AiModelChoice {
    val prefs = context.applicationContext.getSharedPreferences(AI_MODEL_PREFS_NAME, Context.MODE_PRIVATE)
    return AiModelChoice.fromStorageValue(prefs.getString(KEY_SELECTED_AI_MODEL, null))
}

fun saveSelectedAiModel(context: Context, choice: AiModelChoice) {
    val prefs = context.applicationContext.getSharedPreferences(AI_MODEL_PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().putString(KEY_SELECTED_AI_MODEL, choice.storageValue).apply()
}

fun loadSelectedAiSourceMode(context: Context): AiSourceMode {
    val prefs = context.applicationContext.getSharedPreferences(AI_MODEL_PREFS_NAME, Context.MODE_PRIVATE)
    return AiSourceMode.fromStorageValue(prefs.getString(KEY_SELECTED_AI_SOURCE_MODE, null))
}

fun saveSelectedAiSourceMode(context: Context, mode: AiSourceMode) {
    val prefs = context.applicationContext.getSharedPreferences(AI_MODEL_PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().putString(KEY_SELECTED_AI_SOURCE_MODE, mode.storageValue).apply()
}

enum class AiAccessReason {
    ADMIN,
    ACTIVE,
    NO_PLAN,
    EXPIRED,
    QUOTA_REACHED
}

@Immutable
data class ModelQuotaBucket(
    val model: AiModelChoice,
    val shortLabel: String,
    val limit: Int = 0,
    val used: Int = 0,
    val expiresAtMillis: Long = 0L,
    val isActiveWindow: Boolean = false
) {
    val remaining: Int get() = if (isActiveWindow) (limit - used).coerceAtLeast(0) else 0
    val isOwned: Boolean get() = limit > 0 && isActiveWindow
    val isUsable: Boolean get() = isOwned && remaining > 0
}

@Immutable
data class AiAccessStatus(
    val allowed: Boolean = false,
    val isAdmin: Boolean = false,
    val reason: AiAccessReason = AiAccessReason.NO_PLAN,
    val plan: AiPlanTier = AiPlanTier.NONE,
    val monthlyLimit: Int = DEFAULT_MONTHLY_AI_LIMIT,
    val requestsUsed: Int = 0,
    val requestsRemaining: Int = 0,
    val cycleKey: String = currentAiCycleKey(),
    val expiresAtMillis: Long = 0L,
    val usesPerModelBuckets: Boolean = false,
    val neonQuota: ModelQuotaBucket = ModelQuotaBucket(AiModelChoice.NEON, "Neon"),
    val hydrogenQuota: ModelQuotaBucket = ModelQuotaBucket(AiModelChoice.HYDROGEN, "Hydrogen"),
    val flashQuota: ModelQuotaBucket = ModelQuotaBucket(AiModelChoice.FLASH_38, "Flash 3.8"),
    val freeLiteLimit: Int = FREE_LITE_REQUESTS_LIMIT,
    val freeLiteUsed: Int = 0,
    val circleTrialLimit: Int = FREE_CIRCLE_TRIAL_LIMIT,
    val circleTrialClaimed: Boolean = false,
    val circleTrialUsed: Int = 0
) {
    val freeLiteRemaining: Int
        get() = if (isAdmin) Int.MAX_VALUE else (freeLiteLimit - freeLiteUsed).coerceAtLeast(0)

    val circleTrialRemaining: Int
        get() = when {
            isAdmin -> Int.MAX_VALUE
            circleTrialClaimed -> (circleTrialLimit - circleTrialUsed).coerceAtLeast(0)
            else -> 0
        }

    val circleTrialAvailableToClaim: Boolean
        get() = !hasPaidOrAdminAccess && !circleTrialClaimed

    /** True when the student has an active paid pack (or is Admin), unlocking multi-model, Circle to Search, and file uploads. */
    val hasPaidOrAdminAccess: Boolean
        get() = isAdmin || allowed

    /** True when the student can use Circle to Search (paid/admin OR remaining 3.8 Flash trial messages). */
    val canUseCircleToSearch: Boolean
        get() = hasPaidOrAdminAccess || circleTrialRemaining > 0

    /** True when Circle to Search is currently running on the 5-message 3.8 Flash free trial. */
    val isUsingCircleTrial: Boolean
        get() = !hasPaidOrAdminAccess && circleTrialRemaining > 0

    /** True when the student can use Gemini Chat right now (either paid/admin OR remaining free 3.5 Lite requests). */
    val canChat: Boolean
        get() = hasPaidOrAdminAccess || freeLiteRemaining > 0

    /** True when chatting is currently using the 100-request free Gemini 3.5 Flash-Lite tier (photos only). */
    val isUsingFreeLite: Boolean
        get() = !hasPaidOrAdminAccess && freeLiteRemaining > 0

    val activeModelBuckets: List<ModelQuotaBucket>
        get() = listOf(neonQuota, hydrogenQuota, flashQuota).filter { it.isOwned }

    val planLabel: String
        get() = when {
            isAdmin -> "Admin · Unlimited"
            activeModelBuckets.size == 3 -> "All-in-One Bundle"
            activeModelBuckets.size == 2 -> activeModelBuckets.joinToString(" + ") { it.shortLabel }
            activeModelBuckets.size == 1 -> activeModelBuckets.first().shortLabel
            plan != AiPlanTier.NONE -> plan.displayName
            else -> "Gemini 3.5 Lite (Free)"
        }

    val canRequestTopUp: Boolean
        get() = !isAdmin && (
            hydrogenQuota.isOwned ||
                flashQuota.isOwned ||
                (!usesPerModelBuckets && (plan == AiPlanTier.FLASH_38 || plan == AiPlanTier.HYDROGEN) &&
                    (reason == AiAccessReason.ACTIVE || reason == AiAccessReason.QUOTA_REACHED))
            )

    val canAddModels: Boolean
        get() = !isAdmin

    fun quotaFor(model: AiModelChoice): ModelQuotaBucket? = when (model) {
        AiModelChoice.NEON -> neonQuota
        AiModelChoice.HYDROGEN -> hydrogenQuota
        AiModelChoice.FLASH_38 -> flashQuota
        AiModelChoice.AUTO -> null
    }

    fun compactSummary(): String {
        if (isAdmin) return "Admin · Unlimited (Neon · Hydrogen · Flash 3.8)"
        val buckets = activeModelBuckets
        if (buckets.isNotEmpty()) {
            return buckets.joinToString(" · ") { "${it.shortLabel} ${it.remaining}/${it.limit}" }
        }
        return if (plan != AiPlanTier.NONE) {
            "${plan.displayName} · $requestsRemaining/$monthlyLimit"
        } else {
            "No active AI pack"
        }
    }
}

@Keep
@IgnoreExtraProperties
data class CloudAiSubscription(
    @DocumentId val id: String = "",
    val userId: String = "",
    val email: String = "",
    val displayName: String = "",
    val plan: String = "NONE",
    val monthlyLimit: Long = DEFAULT_MONTHLY_AI_LIMIT.toLong(),
    val requestsUsed: Long = 0L,
    val cycleKey: String = "",
    val expiresAtMillis: Long = 0L,
    val neonLimit: Long = 0L,
    val neonUsed: Long = 0L,
    val neonExpiresAtMillis: Long = 0L,
    val hydrogenLimit: Long = 0L,
    val hydrogenUsed: Long = 0L,
    val hydrogenExpiresAtMillis: Long = 0L,
    val flashLimit: Long = 0L,
    val flashUsed: Long = 0L,
    val flashExpiresAtMillis: Long = 0L,
    val freeLiteUsed: Long = 0L,
    val circleTrialClaimed: Boolean = false,
    val circleTrialUsed: Long = 0L,
    val approvedBy: String = "",
    val lastAutoReceiptHash: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun hasExplicitBuckets(): Boolean = neonLimit > 0L || hydrogenLimit > 0L || flashLimit > 0L
}

@Keep
@IgnoreExtraProperties
data class CloudAiPaymentRequest(
    @DocumentId val id: String = "",
    val userId: String = "",
    val email: String = "",
    val displayName: String = "",
    val requestedPlan: String = "HYDROGEN",
    val amountHkd: Long = 15L,
    val alipayNote: String = "",
    val alipayPhone: String = "",
    val status: String = "PENDING",
    val adminNote: String = "",
    val receiptImageBase64: String = "",
    val receiptHash: String = "",
    val aiVerified: Boolean = false,
    val aiSummary: String = "",
    val aiExtractedAmountHkd: Double = 0.0,
    val needsAdminReview: Boolean = false,
    val createdAtMillis: Long = 0L,
    val updatedAtMillis: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun isPending(): Boolean = status.equals("PENDING", ignoreCase = true)
    fun isAutoApproved(): Boolean = status.equals("AUTO_APPROVED", ignoreCase = true)
    fun needsAdminAttention(): Boolean = isPending() || (isAutoApproved() && needsAdminReview)
}

@Immutable
data class AdminAiRequestItem(
    val request: CloudAiPaymentRequest,
    val subscription: CloudAiSubscription?
)

fun isConfiguredAdminEmailCandidate(email: String?): Boolean {
    val normalized = email?.trim()?.lowercase(Locale.US).orEmpty()
    return normalized in ADMIN_AI_EMAILS
}

fun isAdminAiEmail(email: String?, isEmailVerified: Boolean = false): Boolean {
    if (!isEmailVerified) return false
    return isConfiguredAdminEmailCandidate(email)
}

fun currentAiCycleKey(nowMs: Long = System.currentTimeMillis()): String {
    val fmt = SimpleDateFormat("yyyy-MM", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }
    return fmt.format(Date(nowMs))
}

fun formatShortExpiryDate(expiresAtMillis: Long): String {
    if (expiresAtMillis <= 0L) return ""
    val fmt = SimpleDateFormat("MMM d", Locale.US)
    return fmt.format(Date(expiresAtMillis))
}

private fun buildBucket(
    model: AiModelChoice,
    shortLabel: String,
    limit: Long,
    used: Long,
    expiresAtMillis: Long,
    nowMs: Long
): ModelQuotaBucket {
    val safeLimit = limit.toInt().coerceIn(0, 10000)
    val safeUsed = used.toInt().coerceIn(0, safeLimit.coerceAtLeast(0))
    val safeExp = expiresAtMillis.coerceAtLeast(0L)
    val active = safeLimit > 0 && safeExp > nowMs
    return ModelQuotaBucket(
        model = model,
        shortLabel = shortLabel,
        limit = if (active) safeLimit else 0,
        used = if (active) safeUsed else 0,
        expiresAtMillis = safeExp,
        isActiveWindow = active
    )
}

fun evaluateAiAccess(
    email: String?,
    subscription: CloudAiSubscription?,
    nowMs: Long = System.currentTimeMillis(),
    isEmailVerified: Boolean = false
): AiAccessStatus {
    val cycle = currentAiCycleKey(nowMs)
    if (isAdminAiEmail(email, isEmailVerified = isEmailVerified)) {
        return AiAccessStatus(
            allowed = true,
            isAdmin = true,
            reason = AiAccessReason.ADMIN,
            plan = AiPlanTier.BUNDLE_ALL,
            monthlyLimit = Int.MAX_VALUE,
            requestsUsed = 0,
            requestsRemaining = Int.MAX_VALUE,
            cycleKey = cycle,
            expiresAtMillis = 0L,
            usesPerModelBuckets = true,
            neonQuota = ModelQuotaBucket(AiModelChoice.NEON, "Neon", Int.MAX_VALUE, 0, Long.MAX_VALUE, true),
            hydrogenQuota = ModelQuotaBucket(AiModelChoice.HYDROGEN, "Hydrogen", Int.MAX_VALUE, 0, Long.MAX_VALUE, true),
            flashQuota = ModelQuotaBucket(AiModelChoice.FLASH_38, "Flash 3.8", Int.MAX_VALUE, 0, Long.MAX_VALUE, true),
            circleTrialLimit = FREE_CIRCLE_TRIAL_LIMIT,
            circleTrialClaimed = false,
            circleTrialUsed = 0
        )
    }

    val safeFreeLiteUsed = (subscription?.freeLiteUsed ?: 0L).toInt().coerceIn(0, FREE_LITE_REQUESTS_LIMIT)
    val safeCircleTrialClaimed = subscription?.circleTrialClaimed == true
    val safeCircleTrialUsed = (subscription?.circleTrialUsed ?: 0L).toInt().coerceIn(0, FREE_CIRCLE_TRIAL_LIMIT)
    val tier = AiPlanTier.fromCloudValue(subscription?.plan)
    if (subscription == null || (tier == AiPlanTier.NONE && !subscription.hasExplicitBuckets())) {
        return AiAccessStatus(
            allowed = false,
            isAdmin = false,
            reason = AiAccessReason.NO_PLAN,
            plan = AiPlanTier.NONE,
            monthlyLimit = DEFAULT_MONTHLY_AI_LIMIT,
            requestsUsed = 0,
            requestsRemaining = 0,
            cycleKey = cycle,
            expiresAtMillis = subscription?.expiresAtMillis ?: 0L,
            freeLiteLimit = FREE_LITE_REQUESTS_LIMIT,
            freeLiteUsed = safeFreeLiteUsed,
            circleTrialLimit = FREE_CIRCLE_TRIAL_LIMIT,
            circleTrialClaimed = safeCircleTrialClaimed,
            circleTrialUsed = safeCircleTrialUsed
        )
    }

    if (subscription.hasExplicitBuckets()) {
        val neon = buildBucket(
            AiModelChoice.NEON, "Neon",
            subscription.neonLimit, subscription.neonUsed, subscription.neonExpiresAtMillis, nowMs
        )
        val hydrogen = buildBucket(
            AiModelChoice.HYDROGEN, "Hydrogen",
            subscription.hydrogenLimit, subscription.hydrogenUsed, subscription.hydrogenExpiresAtMillis, nowMs
        )
        val flash = buildBucket(
            AiModelChoice.FLASH_38, "Flash 3.8",
            subscription.flashLimit, subscription.flashUsed, subscription.flashExpiresAtMillis, nowMs
        )
        val activeBuckets = listOf(neon, hydrogen, flash).filter { it.isOwned }
        val maxExp = maxOf(
            subscription.expiresAtMillis,
            subscription.neonExpiresAtMillis,
            subscription.hydrogenExpiresAtMillis,
            subscription.flashExpiresAtMillis
        )
        if (activeBuckets.isEmpty()) {
            return AiAccessStatus(
                allowed = false,
                isAdmin = false,
                reason = AiAccessReason.EXPIRED,
                plan = tier,
                monthlyLimit = subscription.monthlyLimit.toInt().coerceIn(0, 10000),
                requestsUsed = subscription.requestsUsed.toInt().coerceAtLeast(0),
                requestsRemaining = 0,
                cycleKey = cycle,
                expiresAtMillis = maxExp,
                usesPerModelBuckets = true,
                neonQuota = neon,
                hydrogenQuota = hydrogen,
                flashQuota = flash,
                freeLiteLimit = FREE_LITE_REQUESTS_LIMIT,
                freeLiteUsed = safeFreeLiteUsed,
                circleTrialLimit = FREE_CIRCLE_TRIAL_LIMIT,
                circleTrialClaimed = safeCircleTrialClaimed,
                circleTrialUsed = safeCircleTrialUsed
            )
        }
        val totalLimit = activeBuckets.sumOf { it.limit }
        val totalUsed = activeBuckets.sumOf { it.used }
        val totalRemaining = activeBuckets.sumOf { it.remaining }
        val derivedTier = when {
            activeBuckets.size == 3 -> AiPlanTier.BUNDLE_ALL
            neon.isOwned -> AiPlanTier.NEON
            hydrogen.isOwned -> AiPlanTier.HYDROGEN
            else -> AiPlanTier.FLASH_38
        }
        return AiAccessStatus(
            allowed = totalRemaining > 0,
            isAdmin = false,
            reason = if (totalRemaining > 0) AiAccessReason.ACTIVE else AiAccessReason.QUOTA_REACHED,
            plan = derivedTier,
            monthlyLimit = totalLimit,
            requestsUsed = totalUsed,
            requestsRemaining = totalRemaining,
            cycleKey = cycle,
            expiresAtMillis = maxExp,
            usesPerModelBuckets = true,
            neonQuota = neon,
            hydrogenQuota = hydrogen,
            flashQuota = flash,
            freeLiteLimit = FREE_LITE_REQUESTS_LIMIT,
            freeLiteUsed = safeFreeLiteUsed,
            circleTrialLimit = FREE_CIRCLE_TRIAL_LIMIT,
            circleTrialClaimed = safeCircleTrialClaimed,
            circleTrialUsed = safeCircleTrialUsed
        )
    }

    // Backwards-compatible legacy single-pool subscription
    val expires = subscription.expiresAtMillis.coerceAtLeast(0L)
    if (expires <= 0L || nowMs > expires) {
        return AiAccessStatus(
            allowed = false,
            isAdmin = false,
            reason = AiAccessReason.EXPIRED,
            plan = tier,
            monthlyLimit = subscription.monthlyLimit.toInt().coerceIn(1, 10000),
            requestsUsed = if (subscription.cycleKey == cycle) subscription.requestsUsed.toInt().coerceAtLeast(0) else 0,
            requestsRemaining = 0,
            cycleKey = cycle,
            expiresAtMillis = expires,
            freeLiteLimit = FREE_LITE_REQUESTS_LIMIT,
            freeLiteUsed = safeFreeLiteUsed,
            circleTrialLimit = FREE_CIRCLE_TRIAL_LIMIT,
            circleTrialClaimed = safeCircleTrialClaimed,
            circleTrialUsed = safeCircleTrialUsed
        )
    }

    val limit = subscription.monthlyLimit.toInt().coerceIn(1, 10000)
    val used = if (subscription.cycleKey == cycle) {
        subscription.requestsUsed.toInt().coerceAtLeast(0)
    } else {
        0
    }
    val remaining = (limit - used).coerceAtLeast(0)
    val legacyHydrogen = if (tier == AiPlanTier.HYDROGEN) {
        ModelQuotaBucket(AiModelChoice.HYDROGEN, "Hydrogen", limit, used, expires, true)
    } else {
        ModelQuotaBucket(AiModelChoice.HYDROGEN, "Hydrogen")
    }
    val legacyFlash = if (tier == AiPlanTier.FLASH_38) {
        ModelQuotaBucket(AiModelChoice.FLASH_38, "Flash 3.8", limit, used, expires, true)
    } else {
        ModelQuotaBucket(AiModelChoice.FLASH_38, "Flash 3.8")
    }
    val legacyNeon = if (tier == AiPlanTier.NEON) {
        ModelQuotaBucket(AiModelChoice.NEON, "Neon", limit, used, expires, true)
    } else {
        ModelQuotaBucket(AiModelChoice.NEON, "Neon")
    }

    return AiAccessStatus(
        allowed = remaining > 0,
        isAdmin = false,
        reason = if (remaining > 0) AiAccessReason.ACTIVE else AiAccessReason.QUOTA_REACHED,
        plan = tier,
        monthlyLimit = limit,
        requestsUsed = used,
        requestsRemaining = remaining,
        cycleKey = cycle,
        expiresAtMillis = expires,
        usesPerModelBuckets = false,
        neonQuota = legacyNeon,
        hydrogenQuota = legacyHydrogen,
        flashQuota = legacyFlash,
        freeLiteLimit = FREE_LITE_REQUESTS_LIMIT,
        freeLiteUsed = safeFreeLiteUsed,
        circleTrialLimit = FREE_CIRCLE_TRIAL_LIMIT,
        circleTrialClaimed = safeCircleTrialClaimed,
        circleTrialUsed = safeCircleTrialUsed
    )
}
