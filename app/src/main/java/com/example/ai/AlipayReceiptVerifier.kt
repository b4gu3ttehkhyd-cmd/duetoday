package com.example.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.util.Base64
import android.util.Log
import com.example.data.cloud.AiPaymentOption
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.security.MessageDigest
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

private const val RECEIPT_TAG = "AlipayReceiptVerifier"
private const val RECEIPT_PRIMARY_MODEL = "gemini-4-hydrogen"
private const val RECEIPT_FALLBACK_MODEL = "gemini-3.5-flash-lite"
private const val RECEIPT_PRIMARY_TIMEOUT_MS = 18_000L
private const val RECEIPT_FALLBACK_TIMEOUT_MS = 22_000L
private const val MAX_SCAN_DIMENSION_PX = 1024
private const val MAX_PREVIEW_DIMENSION_PX = 680
private const val MAX_PREVIEW_DATA_URL_CHARS = 185_000

data class PreparedReceiptImage(
    val scanBitmap: Bitmap,
    val previewBase64DataUrl: String,
    val receiptHash: String
)

data class ReceiptVerificationResult(
    val verified: Boolean,
    val isAlipayHk: Boolean,
    val isCompleted: Boolean,
    val recipientMatched: Boolean,
    val extractedAmountHkd: Double,
    val extractedRecipient: String,
    val extractedAccount: String,
    val extractedPaymentMethod: String,
    val extractedTimestamp: String,
    val extractedOrderId: String,
    val reason: String,
    val summary: String,
    val receiptHash: String,
    val previewBase64DataUrl: String
)

class AlipayReceiptVerifier(private val appContext: Context) {

    private val verificationSchema = Schema.obj(
        mapOf(
            "isAlipayHk" to Schema.boolean("True only if this screenshot is genuinely from the AlipayHK app (transfer confirmation screen or transaction detail/history screen)."),
            "isCompleted" to Schema.boolean("True only if the transfer/payment status clearly shows completed/successful (e.g. 已成功過數, 成功, 轉賬成功, 付款成功, 交易成功, Transfer successful, Successful, Completed). False if pending, processing, failed, cancelled, or a pre-payment confirmation screen."),
            "recipientMatched" to Schema.boolean("True only if the recipient is clearly Jeffrey Ho (such as 'Jeffrey Ho', 'Jeffrey Ho (HO, Y** D***)', '給Jeffrey Ho的過數', 'Transfer to Jeffrey Ho') AND/OR the recipient account shows '852-66****08' (or masked '66****08')."),
            "currencyIsHkd" to Schema.boolean("True if the paid amount is in HKD / HK$."),
            "extractedAmountHkd" to Schema.double("The numeric HKD transfer amount paid as a positive number (e.g. 8.0 for 'HKD 8.00' or '-HKD 8.00', 15.0 for 'HKD 15.00', 20.0, 50.0, 5.0). Return 0 if unreadable."),
            "extractedRecipient" to Schema.string("Recipient name text shown on screen (e.g. 'Jeffrey Ho (HO, Y** D***)' or 'Jeffrey Ho'), or empty string."),
            "extractedAccount" to Schema.string("Recipient account/phone text shown on screen (e.g. '852-66****08'), or empty string."),
            "extractedPaymentMethod" to Schema.string("Payment method shown on screen (e.g. 'AlipayHK Balance', '中國銀行 5114', 'HSBC', 'Visa', etc.), or empty string."),
            "extractedTimestamp" to Schema.string("Date/time shown on receipt if visible (e.g. '09/12/26 23:46:03'), or empty string."),
            "extractedOrderId" to Schema.string("Transaction/order number if visible (e.g. 交易訂單號), or empty string."),
            "suspiciousTampering" to Schema.boolean("True if the screenshot appears obviously edited, fabricated, pasted over, or not a real AlipayHK receipt screen."),
            "reason" to Schema.string("Short, clear 1-sentence explanation for the student (mention exact HKD amount or why it failed, without repeating personal recipient names or phone numbers).")
        )
    )

    private fun createVerifierModel(modelName: String, thinkingLevel: ThinkingLevel): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            generationConfig = generationConfig {
                temperature = 0.0f
                maxOutputTokens = 4096
                responseMimeType = "application/json"
                responseSchema = verificationSchema
                thinkingConfig = thinkingConfig {
                    this.thinkingLevel = thinkingLevel
                }
            }
        )

    private val primaryModel by lazy {
        createVerifierModel(RECEIPT_PRIMARY_MODEL, ThinkingLevel.LOW)
    }

    private val fallbackModel by lazy {
        // Ultra-fast automatic fallback for latency spikes, timeouts, or 429/503s.
        createVerifierModel(RECEIPT_FALLBACK_MODEL, ThinkingLevel.MINIMAL)
    }

    suspend fun prepareReceiptImage(uri: Uri): Result<PreparedReceiptImage> = withContext(Dispatchers.IO) {
        try {
            val rawBytes = appContext.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                ?: return@withContext Result.failure(IllegalArgumentException("Could not open the selected screenshot."))
            if (rawBytes.isEmpty()) {
                return@withContext Result.failure(IllegalArgumentException("The selected image is empty."))
            }
            val rawHash = sha256Hex(rawBytes)

            val decoded = decodeBitmapFromUri(uri, rawBytes)
                ?: return@withContext Result.failure(IllegalArgumentException("Could not read image format. Please choose a PNG or JPG screenshot."))

            val scanBitmap = scaleBitmapDown(decoded, MAX_SCAN_DIMENSION_PX)
            val previewDataUrl = encodeCompactPreviewDataUrl(decoded)
            if (decoded !== scanBitmap && !decoded.isRecycled) {
                decoded.recycle()
            }

            Result.success(
                PreparedReceiptImage(
                    scanBitmap = scanBitmap,
                    previewBase64DataUrl = previewDataUrl,
                    receiptHash = rawHash
                )
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(RECEIPT_TAG, "Failed to prepare receipt image", e)
            Result.failure(IllegalArgumentException(e.localizedMessage ?: "Could not load receipt screenshot."))
        }
    }

    suspend fun verifyReceipt(
        prepared: PreparedReceiptImage,
        expectedOption: AiPaymentOption
    ): Result<ReceiptVerificationResult> = withContext(Dispatchers.IO) {
        val expectedHkd = expectedOption.priceHkd.toDouble()
        val prompt = buildVerificationPrompt(expectedOption)

        val rawJson = try {
            runModelStream(primaryModel, prepared.scanBitmap, prompt, RECEIPT_PRIMARY_TIMEOUT_MS)
        } catch (e: TimeoutCancellationException) {
            // TimeoutCancellationException extends CancellationException: catch it BEFORE
            // CancellationException so timeouts fail over to the ultra-fast fallback model
            // instead of silently cancelling the caller's coroutine!
            currentCoroutineContext().ensureActive()
            Log.w(RECEIPT_TAG, "Primary receipt verifier timed out after ${RECEIPT_PRIMARY_TIMEOUT_MS}ms, trying fast fallback", e)
            try {
                runModelStream(fallbackModel, prepared.scanBitmap, prompt, RECEIPT_FALLBACK_TIMEOUT_MS)
            } catch (fallbackTimeout: TimeoutCancellationException) {
                currentCoroutineContext().ensureActive()
                Log.w(RECEIPT_TAG, "Fallback receipt verifier also timed out after ${RECEIPT_FALLBACK_TIMEOUT_MS}ms", fallbackTimeout)
                return@withContext Result.failure(
                    IllegalStateException("Receipt scan timed out waiting for Gemini. Your screenshot is attached — tap Retry or \"Submit for Manual Admin Review Instead\".")
                )
            } catch (ce: CancellationException) {
                throw ce
            } catch (fallbackErr: Exception) {
                val msg = fallbackErr.localizedMessage ?: "Receipt scan timed out. Please try again or submit for manual review."
                return@withContext Result.failure(IllegalStateException(msg))
            }
        } catch (e: CancellationException) {
            throw e
        } catch (primaryErr: Exception) {
            val primaryMsg = primaryErr.localizedMessage.orEmpty()
            val primaryLower = primaryMsg.lowercase(Locale.US)
            val isAppCheckErr = primaryLower.contains("app check") || primaryLower.contains("appcheck")
            val isNonTransient = isAppCheckErr || Regex("\\b(?:400|401|403)\\b").containsMatchIn(primaryLower)
            if (isAppCheckErr) {
                val refresh = refreshAppCheckTokenForAi()
                if (refresh.tokenObtained) {
                    try {
                        runModelStream(primaryModel, prepared.scanBitmap, prompt, RECEIPT_PRIMARY_TIMEOUT_MS)
                    } catch (retryTimeout: TimeoutCancellationException) {
                        currentCoroutineContext().ensureActive()
                        return@withContext Result.failure(
                            IllegalStateException("Receipt scan timed out after refreshing verification [${refresh.diagnostic}]. Please retry or submit for manual review.")
                        )
                    } catch (e: CancellationException) {
                        throw e
                    } catch (retryErr: Exception) {
                        val msg = retryErr.localizedMessage ?: primaryMsg.ifBlank { "Gemini could not scan the receipt right now." }
                        return@withContext Result.failure(IllegalStateException("$msg [${refresh.diagnostic}]"))
                    }
                } else {
                    val base = primaryMsg.ifBlank { "App Check verification failed." }
                    return@withContext Result.failure(IllegalStateException("$base [${refresh.diagnostic}]"))
                }
            } else if (isNonTransient) {
                val msg = primaryMsg.ifBlank { "Gemini could not scan the receipt right now." }
                return@withContext Result.failure(IllegalStateException(msg))
            } else {
                Log.w(RECEIPT_TAG, "Primary receipt verifier failed, trying fallback", primaryErr)
                try {
                    runModelStream(fallbackModel, prepared.scanBitmap, prompt, RECEIPT_FALLBACK_TIMEOUT_MS)
                } catch (fallbackTimeout: TimeoutCancellationException) {
                    currentCoroutineContext().ensureActive()
                    return@withContext Result.failure(
                        IllegalStateException("Receipt scan timed out waiting for Gemini. Your screenshot is attached — tap Retry or \"Submit for Manual Admin Review Instead\".")
                    )
                } catch (e: CancellationException) {
                    throw e
                } catch (fallbackErr: Exception) {
                    val msg = fallbackErr.localizedMessage ?: primaryErr.localizedMessage ?: "Gemini could not scan the receipt right now."
                    return@withContext Result.failure(IllegalStateException(msg))
                }
            }
        }

        try {
            val cleaned = cleanJsonPayload(rawJson)
            val json = JSONObject(cleaned)

            val isAlipayHk = json.optBoolean("isAlipayHk", false)
            val isCompleted = json.optBoolean("isCompleted", false)
            val recipientMatched = json.optBoolean("recipientMatched", false)
            val currencyIsHkd = json.optBoolean("currencyIsHkd", false)
            val extractedAmount = kotlin.math.abs(json.optDouble("extractedAmountHkd", 0.0))
                .takeIf { it.isFinite() } ?: 0.0
            val extractedRecipient = json.optString("extractedRecipient", "").trim().take(120)
            val extractedAccount = json.optString("extractedAccount", "").trim().take(60)
            val extractedPaymentMethod = json.optString("extractedPaymentMethod", "").trim().take(80)
            val extractedTimestamp = json.optString("extractedTimestamp", "").trim().take(60)
            val extractedOrderId = json.optString("extractedOrderId", "").trim().take(80)
            val suspiciousTampering = json.optBoolean("suspiciousTampering", false)
            val modelReason = json.optString("reason", "").trim().take(240)

            // Secondary deterministic sanity check on extracted recipient strings so hallucinations cannot slip through
            val recipientTextOk = recipientMatched && (
                extractedRecipient.contains("jeffrey", ignoreCase = true) ||
                    extractedRecipient.contains("ho, y", ignoreCase = true) ||
                    extractedAccount.contains("66****08") ||
                    extractedAccount.replace(" ", "").contains("852-66****08")
                )
            val amountOk = currencyIsHkd && (extractedAmount + 0.01 >= expectedHkd)
            val verified = isAlipayHk && isCompleted && recipientTextOk && amountOk && !suspiciousTampering

            // If order ID is visible on detail screen, bind it into the fingerprint hash to stop cropped re-uploads of the same order
            val effectiveHash = if (extractedOrderId.length >= 10) {
                sha256Hex("order:${extractedOrderId.lowercase(Locale.US)}".toByteArray(Charsets.UTF_8))
            } else {
                prepared.receiptHash
            }

            val failureReason = when {
                verified -> modelReason.ifBlank {
                    String.format(
                        Locale.US,
                        "Verified AlipayHK transfer of HK$%.2f.",
                        extractedAmount
                    )
                }
                suspiciousTampering -> "This image looks edited or doesn't match a real AlipayHK receipt. Please upload an unedited screenshot or submit for manual review."
                !isAlipayHk -> "This doesn't look like an AlipayHK transfer receipt screenshot. Please upload the full AlipayHK receipt showing the payment and amount."
                !isCompleted -> "Payment doesn't appear completed yet (look for 已成功過數 / 成功 / Successful). Please wait for completion and upload the full receipt."
                !recipientTextOk -> "Could not verify that this receipt matches the QR code above. Please upload the full AlipayHK receipt screenshot showing the payment and amount."
                !currencyIsHkd -> "Currency must be HKD (HK$). Please upload the HKD payment receipt."
                !amountOk -> String.format(
                    Locale.US,
                    "Detected HK$%.2f, but %s requires HK$%d. Please pay the full amount or select the matching pack.",
                    extractedAmount,
                    expectedOption.displayName,
                    expectedOption.priceHkd
                )
                else -> modelReason.ifBlank { "Could not verify receipt automatically. Please try a clearer screenshot or submit for manual review." }
            }

            val summaryParts = buildList {
                add(if (verified) "AI Verified" else "AI Flagged")
                if (extractedAmount > 0.0) add(String.format(Locale.US, "HK$%.2f", extractedAmount))
                if (extractedRecipient.isNotBlank()) add("To: $extractedRecipient")
                if (extractedAccount.isNotBlank()) add(extractedAccount)
                if (extractedPaymentMethod.isNotBlank()) add("Via: $extractedPaymentMethod")
                if (extractedTimestamp.isNotBlank()) add("Time: $extractedTimestamp")
                if (extractedOrderId.isNotBlank()) add("Order: $extractedOrderId")
            }

            Result.success(
                ReceiptVerificationResult(
                    verified = verified,
                    isAlipayHk = isAlipayHk,
                    isCompleted = isCompleted,
                    recipientMatched = recipientTextOk,
                    extractedAmountHkd = extractedAmount,
                    extractedRecipient = extractedRecipient,
                    extractedAccount = extractedAccount,
                    extractedPaymentMethod = extractedPaymentMethod,
                    extractedTimestamp = extractedTimestamp,
                    extractedOrderId = extractedOrderId,
                    reason = failureReason,
                    summary = summaryParts.joinToString(" · ").take(380),
                    receiptHash = effectiveHash,
                    previewBase64DataUrl = prepared.previewBase64DataUrl
                )
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(RECEIPT_TAG, "Failed to parse receipt verification JSON: $rawJson", e)
            Result.failure(IllegalStateException("Gemini returned an unreadable scan result. Please try again or submit for manual review."))
        }
    }

    private suspend fun runModelStream(
        model: GenerativeModel,
        bitmap: Bitmap,
        prompt: String,
        timeoutMs: Long
    ): String = withTimeout(timeoutMs) {
        val sb = StringBuilder()
        model.generateContentStream(
            content {
                image(bitmap)
                text(prompt)
            }
        ).collect { chunk ->
            chunk.text?.let { sb.append(it) }
        }
        val result = sb.toString().trim()
        if (result.isEmpty()) throw IllegalStateException("Empty verification response.")
        result
    }

    private fun buildVerificationPrompt(expectedOption: AiPaymentOption): String = """
        You are verifying an AlipayHK payment screenshot submitted by a student paying Jeffrey Ho for DueToday Gemini Study Helper.
        Selected Pack: ${expectedOption.displayName} (Required Amount: HKD ${expectedOption.priceHkd}.00).

        Inspect the image carefully. Genuine AlipayHK receipts can appear in TWO main layouts (in Traditional Chinese, Simplified Chinese, or English, in light or dark mode):
        1) Immediate Transfer Confirmation screen:
           - Shows AlipayHK icon ("HK 支") and completed status like "已成功過數", "轉賬成功", "付款成功", "Transfer successful", or "Transferred".
           - Shows amount like "HKD 8.00" (or HKD 15.00 / 20.00 / 50.00 / 5.00).
           - Shows Recipient ("收款人" / "Recipient" / "Payee"): "Jeffrey Ho (HO, Y** D***)" (redacted Chinese name in English) or "Jeffrey Ho (HO, Y** ...)".
           - Shows Recipient Account ("收款賬戶" / "Recipient Account"): "852-66****08".
        2) Transaction History / Order Detail screen:
           - Shows recipient heading like "給Jeffrey Ho的過數" or "Transfer to Jeffrey Ho" or "Jeffrey Ho".
           - Shows outgoing negative amount like "-HKD 8.00" (a minus sign simply means money sent out — extract the positive numeric value, e.g. 8.0).
           - Shows checkmark status like "成功", "已完成", "Successful", or "Completed".
           - Shows "收款人賬戶" / "Recipient Account": "852-66****08".
           - May also show "創建時間" (timestamp) and "交易訂單號" (transaction/order ID).

        IMPORTANT RULES:
        - Payment Method ("付款方式" / "Payment method") WILL VARY for every student! Accept ANY legitimate AlipayHK payment source (AlipayHK Balance / 餘額, Bank of China, HSBC, Hang Seng, Standard Chartered, FPS, Visa/Mastercard, Octopus, etc.). Never reject a receipt just because the payment method differs.
        - Recipient MUST clearly be Jeffrey Ho (e.g. "Jeffrey Ho", "Jeffrey Ho (HO, Y** D***)", "給Jeffrey Ho的過數") AND/OR recipient account "852-66****08" (masked "66****08"). If the payment was sent to someone else, set recipientMatched = false.
        - Status MUST clearly indicate a completed/successful payment (NOT pending, processing, failed, unpaid QR scan screen, or transfer-entry screen before paying).
        - Extract the exact HKD amount as a positive number (treat "-HKD 20.00" as 20.0).
        - Set suspiciousTampering = true if text alignment, fonts, pasted boxes, or artifacts look clearly forged or if the image is not a real AlipayHK receipt.
        - In "reason", state the payment status and HKD amount cleanly without repeating any personal recipient name or phone number.
        - Return strict JSON matching the schema.
    """.trimIndent()

    private fun decodeBitmapFromUri(uri: Uri, rawBytes: ByteArray): Bitmap? {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val source = ImageDecoder.createSource(appContext.contentResolver, uri)
                ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
                    val maxDim = max(info.size.width, info.size.height)
                    if (maxDim > MAX_SCAN_DIMENSION_PX) {
                        val scale = MAX_SCAN_DIMENSION_PX.toFloat() / maxDim.toFloat()
                        decoder.setTargetSize(
                            (info.size.width * scale).roundToInt().coerceAtLeast(1),
                            (info.size.height * scale).roundToInt().coerceAtLeast(1)
                        )
                    }
                    decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                }
            } else {
                BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size)
            }
        } catch (_: Exception) {
            BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size)
        }
    }

    private fun scaleBitmapDown(bitmap: Bitmap, maxDim: Int): Bitmap {
        val largest = max(bitmap.width, bitmap.height)
        if (largest <= maxDim) return bitmap
        val scale = maxDim.toFloat() / largest.toFloat()
        val w = (bitmap.width * scale).roundToInt().coerceAtLeast(1)
        val h = (bitmap.height * scale).roundToInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bitmap, w, h, true)
    }

    private fun encodeCompactPreviewDataUrl(source: Bitmap): String {
        var working = scaleBitmapDown(source, MAX_PREVIEW_DIMENSION_PX)
        val qualities = listOf(70, 58, 45, 34)
        var bestDataUrl = ""
        for (q in qualities) {
            val baos = ByteArrayOutputStream()
            working.compress(Bitmap.CompressFormat.JPEG, q, baos)
            val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
            val dataUrl = "data:image/jpeg;base64,$b64"
            bestDataUrl = dataUrl
            if (dataUrl.length <= MAX_PREVIEW_DATA_URL_CHARS) {
                if (working !== source && !working.isRecycled) working.recycle()
                return dataUrl
            }
        }
        // Extra downscale fallback if receipt is ultra-tall
        val smaller = scaleBitmapDown(working, 440)
        if (working !== source && !working.isRecycled) working.recycle()
        val baos = ByteArrayOutputStream()
        smaller.compress(Bitmap.CompressFormat.JPEG, 45, baos)
        if (smaller !== source && !smaller.isRecycled) smaller.recycle()
        val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
        val compact = "data:image/jpeg;base64,$b64"
        return if (compact.length <= MAX_PREVIEW_DATA_URL_CHARS) compact else bestDataUrl.take(MAX_PREVIEW_DATA_URL_CHARS)
    }

    private fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        return digest.joinToString("") { "%02x".format(it) }
    }

    private fun cleanJsonPayload(raw: String): String {
        var s = raw.trim()
        if (s.startsWith("```")) {
            s = s.removePrefix("```json").removePrefix("```JSON").removePrefix("```").trim()
            if (s.endsWith("```")) s = s.removeSuffix("```").trim()
        }
        val firstBrace = s.indexOf('{')
        val lastBrace = s.lastIndexOf('}')
        return if (firstBrace >= 0 && lastBrace > firstBrace) {
            s.substring(firstBrace, lastBrace + 1)
        } else {
            s
        }
    }
}
