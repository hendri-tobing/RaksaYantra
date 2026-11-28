# Raksayantra (रक्षयन्त्र) — Zero-Trust Hybrid AI PII Airlock & Prompt Firewall

[![License](https://img.shields.io/badge/License-Apache_2.0-emerald.svg)](./LICENSE)
[![Firebase AI Logic](https://img.shields.io/badge/Firebase_AI_Logic-v13.3.0_%7C_Android_18.2.0-orange.svg)](https://firebase.google.com/docs/ai-logic)
[![Platforms](https://img.shields.io/badge/Platforms-Web_Studio_%7C_Chrome_MV3_%7C_Android-cyan.svg)](#monorepo-structure)

**Raksayantra** (*"The Guardian Engine"*) is a multi-platform, zero-trust AI workspace and prompt firewall built for **#BuildHybridAI 2026**. It enables healthcare clinicians, M&A attorneys, financial compliance analysts, and DevSecOps engineers to harness frontier cloud Gemini models (`gemini-3.8-flash` / `gemini-4-hydrogen`) **without ever exposing raw PII, PHI, financial secrets, or credentials to the network**.

---

## Core Architectural Thesis: Hybrid Boundary as a Cryptographic Semantic Airlock

Instead of treating on-device inference merely as an offline fallback, Raksayantra turns the boundary between **On-Device** and **In-Cloud** inference in the **Firebase AI Logic Hybrid SDK** into a two-stage privacy airlock:

```text
[Pane 1: Raw Local Vault]  --->  Stage 1: Firebase AI Logic (PREFER_ON_DEVICE / ONLY_ON_DEVICE)
  Patient Name, NIK/SSN,          • Chrome 139+ Gemini Nano 4 / Android AICore (nano-v4)
  Rx Image PNG, IBAN,             • Emits Structured JSON replacing PII with [PERSON_01], [ID_01]
  API Keys                        • Stores dictionary strictly in Local Ephemeral Vault (Volatile RAM Only)
                                                 |
                                                 v  (0 Raw PII Bytes Cross the Wire!)
[Pane 3: Re-Hydrated UI]   <---  Stage 2: Firebase AI Logic (PREFER_IN_CLOUD)
  Swaps [PERSON_01] back          • Sends ONLY tokenized text to gemini-3.8-flash
  to real identity in RAM         • Streams deep clinical/legal/AML analysis via generateContentStream()
```

---

## Firebase Ecosystem Integration

| Firebase Product | Role in Raksayantra | Implementation |
| :--- | :--- | :--- |
| **Firebase AI Logic (Web & Android)** | Orchestrates `PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, and `PREFER_IN_CLOUD`, Structured JSON Output (`Schema.object`), Multimodal Image PII scrubbing, `model.initializeDeviceModel()` download progress, and `response.inferenceSource` verification. | `packages/raksayantra-core/src/hybridAirlock.ts` & `apps/android-scanner/.../RaksayantraAndroidEngine.kt` |
| **Firebase App Check** | Enforces reCAPTCHA Enterprise (Web), Play Integrity (Android), and `self.FIREBASE_APPCHECK_DEBUG_TOKEN` for local judge testing. | `packages/raksayantra-core/src/firebaseConfig.ts` |
| **Firebase Remote Config** | Governs enterprise compliance policies (`airlock_mode`, `cloud_reasoning_model`, `active_compliance_preset`, `require_manual_airlock_approval`) with a live header simulator. | `packages/raksayantra-core/src/firebaseConfig.ts` & `TopNavBar.tsx` |
| **Cloud Firestore** | 1) `audit_logs`: Zero-knowledge telemetry (`rawPiiStored == false` enforced in `firestore.rules`).<br>2) `sanitized_handoffs`: Real-time Android Field Scanner &rarr; Desktop Web Studio bridge. | `packages/raksayantra-core/src/telemetry.ts` & `firestore.rules` |
| **Firebase Authentication** | Instant 1-Click Anonymous Judge Session + Google Workspace Sign-In. | `packages/raksayantra-core/src/firebaseConfig.ts` |
| **Firebase Hosting** | Deploys the 3-Pane Web Studio (`apps/web-studio/dist`). | `firebase.json` |

---

## Monorepo Structure

```text
raksayantra/
├── LICENSE                         # Apache License 2.0
├── firebase.json                   # Firebase Hosting + Firestore rules config
├── firestore.rules                 # Enforces rawPiiStored == false & blocks rawText fields
├── packages/
│   └── raksayantra-core/           # Shared Hybrid AI Engine, LocalVault, Stream Re-hydrator, Pre-Masker
├── apps/
│   ├── web-studio/                 # 3-Pane X-Ray Airlock Studio (React 19 + Vite + Tailwind v4)
│   ├── chrome-extension/           # Manifest V3 Side-Panel & Right-Click Airlock Extension
│   └── android-scanner/            # Native Kotlin + Jetpack Compose Companion (firebase-ai-ondevice)
```

---

## Quick Start for Judges

### 1. Install & Run Web Studio
```bash
npm install
npm run dev
```
Open `http://localhost:5173`.
- **Works on ANY browser immediately:** Even if Chrome Gemini Nano is not downloaded yet (or if tested on Safari/Firefox), Raksayantra never crashes—it runs its local `<2ms` deterministic PII pre-masker and gracefully engages Hybrid Fallback mode!
- **4 Instant 1-Click Judge Presets:** Test HIPAA Clinical Discharge, M&A Term Sheet NDA, Fintech AML Wire Log, and **1-Click Multimodal Prescription Image Scan** without typing anything.

### 2. Enable Chrome 139+ On-Device Gemini Nano (Optional for `inferenceSource: ON_DEVICE`)
1. Open Chrome 139+ and navigate to `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` &rarr; set to **Enabled**.
2. Navigate to `chrome://flags/#optimization-guide-on-device-model` &rarr; set to **Enabled BypassPerfRequirement**.
3. Relaunch Chrome and click **"Initialize Local Gemini Nano Airlock"** in the Raksayantra header to trigger `model.initializeDeviceModel()`.

### 3. Load the Chrome Side-Panel Extension (`apps/chrome-extension`)
```bash
npm run build --workspace=apps/chrome-extension
```
1. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `apps/chrome-extension/dist`.
2. Highlight sensitive text on any webpage &rarr; Right-click **"Sanitize & Analyze with Raksayantra Airlock"**.

### 4. Android Companion App (`apps/android-scanner`)
Open `apps/android-scanner` in Android Studio Ladybug+ (`minSdk 26`, `targetSdk 35`), add your `google-services.json`, and run on an AICore-capable device (e.g., Pixel 9 / Pixel 10) to test `com.google.firebase:firebase-ai:18.2.0` + `com.google.firebase:firebase-ai-ondevice:16.0.0-beta08` (`OnDeviceModelOption.PREVIEW`).

---

## Verification & Automated Tests

```bash
npm test          # Runs Vitest suite on LocalVault, chunk-boundary stream re-hydration & zero-PII pre-masking
npm run typecheck # Strict TypeScript verification across all workspaces
npm run build     # Production build of Core, Web Studio, and Chrome Extension MV3
```

## License
Licensed under the **Apache License, Version 2.0**. See [LICENSE](./LICENSE).
