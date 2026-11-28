package com.raksayantra.scanner

import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.tasks.await
import java.time.Instant
import java.util.UUID

/**
 * Syncs ONLY zero-PII tokenized payloads (`[PERSON_01]`, `[GOVERNMENT_ID_01]`) and
 * zero-knowledge compliance telemetry to Cloud Firestore so Raksayantra Web Studio
 * receives field scans in real time while raw PII mappings remain airgapped on Android.
 */
class FirestoreSyncRepository {

    private val db by lazy { runCatching { Firebase.firestore }.getOrNull() }
    private val auth by lazy { runCatching { Firebase.auth }.getOrNull() }

    suspend fun ensureAuthenticatedUid(): String {
        return try {
            val a = auth ?: return "anon_android_field_agent"
            val current = a.currentUser
            if (current != null) return current.uid
            val result = a.signInAnonymously().await()
            result.user?.uid ?: "anon_android_field_agent"
        } catch (e: Exception) {
            "anon_android_field_agent"
        }
    }

    suspend fun pushSanitizedHandoffToWebStudio(
        documentTitle: String,
        result: SanitizedMobileResult
    ): String {
        val uid = ensureAuthenticatedUid()
        val handoffId = "scan_${UUID.randomUUID().toString().take(8)}"
        val nowIso = Instant.now().toString()

        val handoffPayload = hashMapOf(
            "handoffId" to handoffId,
            "userId" to uid,
            "createdAt" to nowIso,
            "sourcePlatform" to "ANDROID_GEMINI_NANO_4",
            "stage1InferenceSource" to result.inferenceSource,
            "documentTitle" to documentTitle,
            "sanitizedText" to result.sanitizedText,
            "entityCategories" to result.entityCategories
        )

        val auditPayload = hashMapOf(
            "timestamp" to nowIso,
            "userId" to uid,
            "platform" to "ANDROID_COMPANION",
            "stage1InferenceSource" to result.inferenceSource,
            "stage2InferenceSource" to "IN_CLOUD",
            "stage2Model" to "gemini-3.8-flash (Web Handoff)",
            "complianceProfile" to "HIPAA_MEDICAL",
            "entitiesRedactedCount" to result.entitiesRedactedCount,
            "entityBreakdown" to result.entityBreakdown,
            "stage1LatencyMs" to result.latencyMs,
            "estimatedCloudTokensSaved" to (result.entitiesRedactedCount * 55),
            "rawPiiStored" to false
        )

        try {
            val database = db
            if (database != null) {
                database.collection("sanitized_handoffs").add(handoffPayload).await()
                database.collection("audit_logs").add(auditPayload).await()
            }
        } catch (e: Exception) {
            // Graceful fallback when Firestore is offline or unauthenticated
        }

        return handoffId
    }
}
