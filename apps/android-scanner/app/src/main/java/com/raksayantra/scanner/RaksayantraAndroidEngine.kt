package com.raksayantra.scanner

import android.graphics.Bitmap
import com.google.firebase.Firebase
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.OnDeviceModelOption
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.content

data class SanitizedMobileResult(
    val sanitizedText: String,
    val inferenceSource: String,
    val latencyMs: Long,
    val entitiesRedactedCount: Int,
    val entityBreakdown: Map<String, Int>,
    val entityCategories: List<String>
)

/**
 * RaksayantraAndroidEngine executes Stage 1 Semantic PII Airlock on mobile devices
 * using Firebase AI Logic (`firebase-ai:18.2.0` + `firebase-ai-ondevice:16.0.0-beta08`).
 *
 * Security Invariants:
 * 1. Raw `Bitmap` and unmasked `rawText` are ONLY ever passed to `InferenceMode.ONLY_ON_DEVICE`
 *    targeting Gemini Nano 4 (`OnDeviceModelOption.PREVIEW`) via AICore.
 * 2. If AICore / Gemini Nano 4 is unavailable on the device, Raksayantra runs a deterministic
 *    local pre-masker in RAM first; raw camera `Bitmap` never falls back to the cloud, and any
 *    text cloud fallback (`InferenceMode.ONLY_IN_CLOUD`) receives ONLY pre-masked text.
 * 3. Every LLM output is passed through `localDeterministicPreMask` post-enforcement so missed
 *    NIK/SSN/secret tokens can never reach Cloud Firestore `sanitized_handoffs`.
 */
@OptIn(PublicPreviewAPI::class)
class RaksayantraAndroidEngine {

    private val strictOnDeviceModel by lazy {
        Firebase.ai(backend = GenerativeBackend.googleAI())
            .generativeModel(
                modelName = "gemini-3.5-flash-lite",
                onDeviceConfig = OnDeviceConfig(
                    mode = InferenceMode.ONLY_ON_DEVICE,
                    modelOption = OnDeviceModelOption.PREVIEW
                )
            )
    }

    private val cloudFallbackSanitizerModel by lazy {
        Firebase.ai(backend = GenerativeBackend.googleAI())
            .generativeModel(
                modelName = "gemini-3.5-flash-lite",
                onDeviceConfig = OnDeviceConfig(
                    mode = InferenceMode.ONLY_IN_CLOUD
                )
            )
    }

    suspend fun sanitizeDocumentOnMobile(
        bitmap: Bitmap?,
        rawText: String
    ): SanitizedMobileResult {
        val startMs = System.currentTimeMillis()
        val preMaskedText = localDeterministicPreMask(rawText)

        val systemInstruction = """
            You are Raksayantra, a zero-trust mobile privacy airlock.
            Redact all PII, patient names, executive names, organizations, government IDs (NIK/SSN/Passport/IBAN),
            phone numbers, emails, API keys/secrets, medical diagnoses, and financial amounts into bracketed tokens:
            [PERSON_01], [ORG_01], [GOVERNMENT_ID_01], [CONTACT_INFO_01], [API_KEY_SECRET_01], [MEDICAL_CONDITION_01], [FINANCIAL_AMOUNT_01].
            Keep existing bracketed tokens intact and return ONLY the sanitized text with zero raw PII remaining.
        """.trimIndent()

        var finalSanitized = preMaskedText
        var source = "LOCAL_DETERMINISTIC_AIRGAP"

        try {
            // Step 1: Attempt strict ON_DEVICE inference via AICore (safe for raw Bitmap + rawText)
            val onDeviceResponse = if (bitmap != null) {
                strictOnDeviceModel.generateContent(
                    content {
                        image(bitmap)
                        text("$systemInstruction\n\nADDITIONAL NOTES:\n$rawText")
                    }
                )
            } else {
                strictOnDeviceModel.generateContent("$systemInstruction\n\nRAW DOCUMENT:\n$rawText")
            }
            if (onDeviceResponse.inferenceSource != InferenceSource.ON_DEVICE) {
                throw IllegalStateException("Non-on-device inference rejected by Stage 1 airlock")
            }
            val candidate = onDeviceResponse.text?.takeIf { it.isNotBlank() } ?: preMaskedText
            finalSanitized = localDeterministicPreMask(candidate)
            source = "ON_DEVICE"
        } catch (_: Exception) {
            // Step 2: AICore unavailable — NEVER upload raw Bitmap or unmasked rawText!
            // Only forward preMaskedText when there is no raw camera Bitmap attached.
            if (bitmap == null && preMaskedText.isNotBlank()) {
                try {
                    val cloudResponse = cloudFallbackSanitizerModel.generateContent(
                        "$systemInstruction\n\nPRE-MASKED DOCUMENT:\n$preMaskedText"
                    )
                    val candidate = cloudResponse.text?.takeIf { it.isNotBlank() } ?: preMaskedText
                    finalSanitized = localDeterministicPreMask(candidate)
                    source = if (cloudResponse.inferenceSource == InferenceSource.ON_DEVICE) {
                        "ON_DEVICE"
                    } else {
                        "IN_CLOUD"
                    }
                } catch (_: Exception) {
                    finalSanitized = preMaskedText
                    source = "LOCAL_DETERMINISTIC_AIRGAP"
                }
            }
        }

        val breakdown = computeEntityBreakdown(finalSanitized)
        val totalCount = breakdown.values.sum()

        return SanitizedMobileResult(
            sanitizedText = finalSanitized,
            inferenceSource = source,
            latencyMs = System.currentTimeMillis() - startMs,
            entitiesRedactedCount = totalCount,
            entityBreakdown = breakdown,
            entityCategories = breakdown.keys.toList()
        )
    }

    private fun localDeterministicPreMask(input: String): String {
        var working = input
        val rules = listOf(
            "API_KEY_SECRET" to Regex("""\b(?:AKIA[0-9A-Z]{16}|sk_(?:live|test)_[0-9a-zA-Z_]{16,}|ghp_[0-9a-zA-Z]{20,}|AIza[0-9A-Za-z\-_]{30,})\b"""),
            "GOVERNMENT_ID" to Regex("""\b(?:[A-Z]{2}\d{2}[A-Z0-9]{11,30}|\d{16}|\d{3}-\d{2}-\d{4}|[A-Z]{1,2}\d{7,8})\b"""),
            "CONTACT_INFO" to Regex("""\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b|(?:\+\d{1,3}[ \t-]?)?(?:\(\d{2,4}\)[ \t-]?|\d{2,4}[ \t-])\d{3,4}[ \t-]\d{3,5}\b"""),
            "FINANCIAL_AMOUNT" to Regex("""(?:\$|USD[ \t]?|EUR[ \t]?|SGD[ \t]?|Rp\.?[ \t]?)(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?(?:[ \t]?(?:Million|Billion|M|B|jt|miliar)\b)?""", RegexOption.IGNORE_CASE),
            "MEDICAL_CONDITION" to Regex("""(?:with|Diagnosis:)[ \t]+(Acute[ \t]+[A-Za-z0-9\- ]+?)(?=[.;,\r\n]|$)"""),
            "ORG" to Regex("""\b(?:PT[ \t]+[A-Z][A-Za-z0-9&.\-]*(?:[ \t]+[A-Z][A-Za-z0-9&.\-]*){0,4}|RS[ \t]+[A-Z][A-Za-z0-9&.\-]*(?:[ \t]+[A-Z][A-Za-z0-9&.\-]*){0,3})\b"""),
            "PERSON" to Regex("""(?:\bPatient:?[ \t]+((?:(?:Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)[ \t]+)?[A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){1,2}))|((?:Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)[ \t]+[A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){1,2})""")
        )

        for ((prefix, regex) in rules) {
            val existingMax = Regex("""\[${Regex.escape(prefix)}_(\d{2,3})\]""")
                .findAll(working)
                .mapNotNull { it.groupValues[1].toIntOrNull() }
                .maxOrNull() ?: 0
            var counter = existingMax
            val seen = mutableMapOf<String, String>()
            working = regex.replace(working) { matchResult ->
                val target = matchResult.groups[1]?.value ?: matchResult.groups[2]?.value ?: matchResult.value
                val placeholder = seen.getOrPut(target) {
                    counter += 1
                    "[${prefix}_${counter.toString().padStart(2, '0')}]"
                }
                matchResult.value.replace(target, placeholder)
            }
        }
        return working
    }

    private fun computeEntityBreakdown(sanitizedText: String): Map<String, Int> {
        val tokenRegex = Regex("""\[([A-Z0-9_]+?)_\d{2,3}\]""")
        val distinctTokensByCategory = mutableMapOf<String, MutableSet<String>>()

        for (match in tokenRegex.findAll(sanitizedText)) {
            val fullToken = match.value
            val rawPrefix = match.groupValues[1]
            val category = when {
                rawPrefix.contains("PERSON") || rawPrefix.contains("PATIENT") -> "PERSON"
                rawPrefix.contains("ORG") -> "ORGANIZATION"
                rawPrefix.contains("ID") || rawPrefix.contains("IBAN") || rawPrefix.contains("NIK") -> "GOVERNMENT_ID"
                rawPrefix.contains("AMOUNT") || rawPrefix.contains("FINANCIAL") -> "FINANCIAL_AMOUNT"
                rawPrefix.contains("MEDICAL") || rawPrefix.contains("CONDITION") -> "MEDICAL_CONDITION"
                rawPrefix.contains("CONTACT") || rawPrefix.contains("EMAIL") || rawPrefix.contains("PHONE") -> "CONTACT_INFO"
                rawPrefix.contains("SECRET") || rawPrefix.contains("KEY") -> "API_KEY_SECRET"
                else -> "GOVERNMENT_ID"
            }
            distinctTokensByCategory.getOrPut(category) { mutableSetOf() }.add(fullToken)
        }

        return distinctTokensByCategory.mapValues { it.value.size }
    }
}
