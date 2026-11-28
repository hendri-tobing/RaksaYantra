package com.raksayantra.scanner

import android.graphics.Bitmap
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.firebase.Firebase
import com.google.firebase.appcheck.appCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import com.google.firebase.initialize
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        try {
            Firebase.initialize(this)
            Firebase.appCheck.installAppCheckProviderFactory(
                if (BuildConfig.DEBUG) {
                    DebugAppCheckProviderFactory.getInstance()
                } else {
                    PlayIntegrityAppCheckProviderFactory.getInstance()
                }
            )
        } catch (e: Exception) {
            // Allows the Android scanner to run offline / demo mode even before google-services.json is configured
        }

        val engine = RaksayantraAndroidEngine()
        val syncRepo = FirestoreSyncRepository()

        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {
                RaksayantraScannerScreen(engine = engine, syncRepo = syncRepo)
            }
        }
    }
}

@Composable
fun RaksayantraScannerScreen(
    engine: RaksayantraAndroidEngine,
    syncRepo: FirestoreSyncRepository
) {
    val scope = rememberCoroutineScope()
    var documentTitle by remember { mutableStateOf("Emergency Triage & Insurance Claim #402") }
    var rawText by remember {
        mutableStateOf(
            "Patient Budi Santoso (NIK: 3174051808820004) admitted to RS Harapan Kita with Acute NSTEMI. Estimated claim: $28,450.00."
        )
    }
    var capturedBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var resultState by remember { mutableStateOf<SanitizedMobileResult?>(null) }
    var syncStatus by remember { mutableStateOf("Idle — Ready for On-Device Gemini Nano 4 Scan") }
    var isBusy by remember { mutableStateOf(false) }

    val cameraLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicturePreview()
    ) { bmp ->
        capturedBitmap = bmp
        if (bmp != null) {
            syncStatus = "Camera Bitmap captured — ready for local Multimodal Airlock"
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF090D16))
            .padding(16.dp)
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = "RAKSAYANTRA ANDROID AIRLOCK",
            color = Color(0xFF10B981),
            fontSize = 18.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = FontFamily.Monospace
        )
        Text(
            text = "Firebase AI Logic On-Device (Gemini Nano 4 / AICore) -> Firestore Web Handoff",
            color = Color(0xFF94A3B8),
            fontSize = 12.sp
        )

        OutlinedTextField(
            value = documentTitle,
            onValueChange = { documentTitle = it },
            label = { Text("Field Scan Title") },
            modifier = Modifier.fillMaxWidth()
        )

        OutlinedTextField(
            value = rawText,
            onValueChange = { rawText = it },
            label = { Text("Sensitive Field Note (Stays on Device)") },
            minLines = 4,
            modifier = Modifier.fillMaxWidth()
        )

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                onClick = { cameraLauncher.launch(null) },
                modifier = Modifier.weight(1f)
            ) {
                Text(if (capturedBitmap != null) "Retake Document Photo" else "Capture Document Bitmap")
            }

            Button(
                onClick = {
                    scope.launch {
                        isBusy = true
                        syncStatus = "Running OnDeviceConfig(ONLY_ON_DEVICE, PREVIEW)..."
                        try {
                            val sanitized = engine.sanitizeDocumentOnMobile(capturedBitmap, rawText)
                            resultState = sanitized
                            val handoffId = syncRepo.pushSanitizedHandoffToWebStudio(documentTitle, sanitized)
                            syncStatus = "Synced zero-PII payload ($handoffId) to Web Studio via Firestore!"
                        } catch (e: Exception) {
                            syncStatus = "Airlock Error: ${e.localizedMessage}"
                        } finally {
                            isBusy = false
                        }
                    }
                },
                enabled = !isBusy,
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                modifier = Modifier.weight(1f)
            ) {
                Text(if (isBusy) "Scrubbing..." else "Scrub & Sync to Web")
            }
        }

        Surface(
            color = Color(0xFF111827),
            shape = RoundedCornerShape(10.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(12.dp)) {
                Text(
                    text = "Telemetry: $syncStatus",
                    color = Color(0xFF38BDF8),
                    fontSize = 12.sp,
                    fontFamily = FontFamily.Monospace
                )
                resultState?.let { res ->
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = "inferenceSource: ${res.inferenceSource} | redacted: ${res.entitiesRedactedCount} (${res.latencyMs}ms)",
                        color = Color(0xFF10B981),
                        fontSize = 12.sp,
                        fontFamily = FontFamily.Monospace
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = res.sanitizedText,
                        color = Color(0xFFE2E8F0),
                        fontSize = 12.sp,
                        fontFamily = FontFamily.Monospace
                    )
                }
            }
        }
    }
}
