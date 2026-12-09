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
        priceHkd = 8,
        monthlyLimit = DEFAULT_MONTHLY_AI_LIMIT,
        summary = "100 requests/month • Gemini 3.8 Flash for math & screenshots + Flash-Lite for quick help."
    ),
    HYDROGEN(
        cloudValue = "HYDROGEN",
        displayName = "Hydrogen Pro",
        priceHkd = 15,
        monthlyLimit = DEFAULT_MONTHLY_AI_LIMIT,
        summary = "100 requests/month • Gemini 4 Hydrogen for hard math & Circle to Search + 3.8 Flash."
    );

    companion object {
        fun fromCloudValue(raw: String?): AiPlanTier {
            return when (raw?.trim()?.uppercase(Locale.US)) {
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
        displayName = "Flash 3.8",
        priceHkd = 8,
        requestsAdded = DEFAULT_MONTHLY_AI_LIMIT
    ),
    HYDROGEN(
        cloudValue = "HYDROGEN",
        displayName = "Hydrogen Pro",
        priceHkd = 15,
        requestsAdded = DEFAULT_MONTHLY_AI_LIMIT
    ),
    TOPUP_100(
        cloudValue = "TOPUP_100",
        displayName = "+100 Requests Top-Up",
        priceHkd = TOPUP_PRICE_HKD,
        requestsAdded = TOPUP_REQUESTS_AMOUNT
    );

    companion object {
        fun fromCloudValue(raw: String?): AiPaymentOption {
            return when (raw?.trim()?.uppercase(Locale.US)) {
                "FLASH_38" -> FLASH_38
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
    val description: String,
    val requiresHydrogenTier: Boolean
) {
    AUTO(
        storageValue = "AUTO",
        shortLabel = "Auto",
        fullLabel = "Auto (Smart)",
        modelId = null,
        description = "Picks the best model automatically",
        requiresHydrogenTier = false
    ),
    HYDROGEN(
        storageValue = "HYDROGEN",
        shortLabel = "4 Hydrogen",
        fullLabel = "Gemini 4 Hydrogen",
        modelId = "gemini-4-hydrogen",
        description = "Best for hard math, STEM & visual work",
        requiresHydrogenTier = true
    ),
    FLASH_38(
        storageValue = "FLASH_38",
        shortLabel = "3.8 Flash",
        fullLabel = "Gemini 3.8 Flash",
        modelId = "gemini-3.8-flash",
        description = "Balanced speed & strong reasoning",
        requiresHydrogenTier = false
    ),
    FLASH_LITE(
        storageValue = "FLASH_LITE",
        shortLabel = "3.5 Flash-Lite",
        fullLabel = "Gemini 3.5 Flash-Lite",
        modelId = "gemini-3.5-flash-lite",
        description = "Ultra-fast for quick homework & English",
        requiresHydrogenTier = false
    );

    fun isAllowedFor(access: AiAccessStatus): Boolean {
        if (!requiresHydrogenTier) return true
        return access.isAdmin || (access.allowed && access.plan == AiPlanTier.HYDROGEN)
    }

    fun effectiveFor(access: AiAccessStatus): AiModelChoice {
        return if (isAllowedFor(access)) this else AUTO
    }

    companion object {
        fun fromStorageValue(raw: String?): AiModelChoice {
            val trimmed = raw?.trim().orEmpty()
            val upper = trimmed.uppercase(Locale.US)
            return entries.firstOrNull {
                it.storageValue == upper || it.modelId.equals(trimmed, ignoreCase = true)
            } ?: AUTO
        }
    }
}

private const val AI_MODEL_PREFS_NAME = "duetoday_ai_prefs"
private const val KEY_SELECTED_AI_MODEL = "selected_ai_model"

fun loadSelectedAiModel(context: Context): AiModelChoice {
    val prefs = context.applicationContext.getSharedPreferences(AI_MODEL_PREFS_NAME, Context.MODE_PRIVATE)
    return AiModelChoice.fromStorageValue(prefs.getString(KEY_SELECTED_AI_MODEL, null))
}

fun saveSelectedAiModel(context: Context, choice: AiModelChoice) {
    val prefs = context.applicationContext.getSharedPreferences(AI_MODEL_PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().putString(KEY_SELECTED_AI_MODEL, choice.storageValue).apply()
}

enum class AiAccessReason {
    ADMIN,
    ACTIVE,
    NO_PLAN,
    EXPIRED,
    QUOTA_REACHED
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
    val expiresAtMillis: Long = 0L
) {
    val planLabel: String
        get() = if (isAdmin) "Admin · Unlimited" else plan.displayName

    val canRequestTopUp: Boolean
        get() = !isAdmin &&
            plan != AiPlanTier.NONE &&
            (reason == AiAccessReason.ACTIVE || reason == AiAccessReason.QUOTA_REACHED)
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
    val approvedBy: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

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
    val status: String = "PENDING",
    val adminNote: String = "",
    val createdAtMillis: Long = 0L,
    val updatedAtMillis: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Immutable
data class AdminAiRequestItem(
    val request: CloudAiPaymentRequest,
    val subscription: CloudAiSubscription?
)

fun isAdminAiEmail(email: String?): Boolean {
    val normalized = email?.trim()?.lowercase(Locale.US).orEmpty()
    return normalized in ADMIN_AI_EMAILS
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

fun evaluateAiAccess(
    email: String?,
    subscription: CloudAiSubscription?,
    nowMs: Long = System.currentTimeMillis()
): AiAccessStatus {
    val cycle = currentAiCycleKey(nowMs)
    if (isAdminAiEmail(email)) {
        return AiAccessStatus(
            allowed = true,
            isAdmin = true,
            reason = AiAccessReason.ADMIN,
            plan = AiPlanTier.HYDROGEN,
            monthlyLimit = Int.MAX_VALUE,
            requestsUsed = 0,
            requestsRemaining = Int.MAX_VALUE,
            cycleKey = cycle,
            expiresAtMillis = 0L
        )
    }

    val tier = AiPlanTier.fromCloudValue(subscription?.plan)
    if (subscription == null || tier == AiPlanTier.NONE) {
        return AiAccessStatus(
            allowed = false,
            isAdmin = false,
            reason = AiAccessReason.NO_PLAN,
            plan = AiPlanTier.NONE,
            monthlyLimit = DEFAULT_MONTHLY_AI_LIMIT,
            requestsUsed = 0,
            requestsRemaining = 0,
            cycleKey = cycle,
            expiresAtMillis = subscription?.expiresAtMillis ?: 0L
        )
    }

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
            expiresAtMillis = expires
        )
    }

    val limit = subscription.monthlyLimit.toInt().coerceIn(1, 10000)
    val used = if (subscription.cycleKey == cycle) {
        subscription.requestsUsed.toInt().coerceAtLeast(0)
    } else {
        0
    }
    val remaining = (limit - used).coerceAtLeast(0)
    if (remaining <= 0) {
        return AiAccessStatus(
            allowed = false,
            isAdmin = false,
            reason = AiAccessReason.QUOTA_REACHED,
            plan = tier,
            monthlyLimit = limit,
            requestsUsed = used,
            requestsRemaining = 0,
            cycleKey = cycle,
            expiresAtMillis = expires
        )
    }

    return AiAccessStatus(
        allowed = true,
        isAdmin = false,
        reason = AiAccessReason.ACTIVE,
        plan = tier,
        monthlyLimit = limit,
        requestsUsed = used,
        requestsRemaining = remaining,
        cycleKey = cycle,
        expiresAtMillis = expires
    )
}
