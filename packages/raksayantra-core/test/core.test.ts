import { describe, expect, it, vi } from 'vitest';

const { getGenerativeModelMock } = vi.hoisted(() => ({
  getGenerativeModelMock: vi.fn()
}));

vi.mock('firebase/ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/ai')>();
  return {
    ...actual,
    getGenerativeModel: (...args: Parameters<typeof actual.getGenerativeModel>) =>
      getGenerativeModelMock.getMockImplementation()
        ? getGenerativeModelMock(...args)
        : actual.getGenerativeModel(...args)
  };
});

import { LocalVault } from '../src/localVault';
import { deterministicPreMask } from '../src/fallbackMasker';
import { SAMPLE_DATASETS } from '../src/sampleDatasets';
import {
  DEFAULT_COMPLIANCE_POLICY,
  getRedactionSchemaJson,
  normalizeInferenceSource
} from '../src/schemas';
import {
  initializeOnDeviceAirlockModel,
  runStage1SemanticAirlock,
  runStage2CloudReasoningStream
} from '../src/hybridAirlock';
import { initRaksayantraFirebase } from '../src/firebaseConfig';
import {
  publishSanitizedMobileHandoff,
  recordZeroKnowledgeAuditLog,
  subscribeAuditLogs
} from '../src/telemetry';
import type { Firestore } from 'firebase/firestore';
import * as firebaseAi from 'firebase/ai';

describe('LocalVault — Ephemeral Token Storage & Stream Re-Hydration', () => {
  it('stores entities deterministically and re-hydrates full strings accurately', () => {
    const vault = new LocalVault('test-session-1');
    vault.registerEntities([
      {
        placeholder: '[PERSON_01]',
        originalValue: 'Dr. Aris Wibowo',
        category: 'PERSON',
        riskSeverity: 'HIGH'
      },
      {
        placeholder: '[GOVERNMENT_ID_01]',
        originalValue: '3174051808820004',
        category: 'GOVERNMENT_ID',
        riskSeverity: 'CRITICAL'
      },
      {
        placeholder: '[FINANCIAL_AMOUNT_01]',
        originalValue: '$14,500,000',
        category: 'FINANCIAL_AMOUNT',
        riskSeverity: 'HIGH'
      }
    ]);

    const cloudOutput =
      'Patient [PERSON_01] with ID [GOVERNMENT_ID_01] has an approved coverage limit of [FINANCIAL_AMOUNT_01].';
    const restored = vault.rehydrateText(cloudOutput);

    expect(restored).toBe(
      'Patient Dr. Aris Wibowo with ID 3174051808820004 has an approved coverage limit of $14,500,000.'
    );
    expect(vault.getEntityCount()).toBe(3);
  });

  it('handles streaming chunk boundaries where a bracket token is split across two chunks', () => {
    const vault = new LocalVault('stream-session');
    vault.registerEntities([
      {
        placeholder: '[PERSON_01]',
        originalValue: 'Budi Santoso',
        category: 'PERSON',
        riskSeverity: 'HIGH'
      },
      {
        placeholder: '[AMOUNT_01]',
        originalValue: 'Rp 450.000.000',
        category: 'FINANCIAL_AMOUNT',
        riskSeverity: 'CRITICAL'
      }
    ]);

    const rehydrator = vault.createStreamRehydrator();
    const out1 = rehydrator.pushChunk('Transfer initiated by [PER');
    const out2 = rehydrator.pushChunk('SON_01] for total value [AMO');
    const out3 = rehydrator.pushChunk('UNT_01] completed.');
    const flushed = rehydrator.flush();

    expect(out1 + out2 + out3 + flushed).toBe(
      'Transfer initiated by Budi Santoso for total value Rp 450.000.000 completed.'
    );
  });

  it('produces tokenized segments for interactive pill rendering in UI', () => {
    const vault = new LocalVault('segments-session');
    vault.registerEntities([
      {
        placeholder: '[PERSON_01]',
        originalValue: 'Elena Rostova',
        category: 'PERSON',
        riskSeverity: 'HIGH'
      }
    ]);

    const segments = vault.parseSegments(' Counterparty [PERSON_01] signed the NDA.');
    expect(segments).toHaveLength(3);
    expect(segments[1]).toMatchObject({
      type: 'entity',
      placeholder: '[PERSON_01]',
      originalValue: 'Elena Rostova',
      category: 'PERSON'
    });
  });

  it('holds back incomplete trailing bracket tokens in parseSegments during streaming and never writes to IndexedDB', () => {
    const openSpy = vi.fn();
    (globalThis as unknown as { indexedDB?: unknown }).indexedDB = { open: openSpy };

    try {
      const vault = new LocalVault('volatile-only-session');
      vault.registerEntities([
        {
          placeholder: '[PERSON_01]',
          originalValue: 'Budi Santoso',
          category: 'PERSON',
          riskSeverity: 'HIGH'
        }
      ]);

      expect(openSpy).not.toHaveBeenCalled();

      const midStreamSegments = vault.parseSegments('Patient [PERSON_01] referred to [PER', {
        holdIncompleteTail: true
      });
      const renderedMidStream = midStreamSegments
        .map((s) => (s.type === 'text' ? s.value : s.originalValue))
        .join('');
      expect(renderedMidStream).toBe('Patient Budi Santoso referred to ');
      expect(renderedMidStream).not.toContain('[PER');

      const finalSegments = vault.parseSegments('Patient [PERSON_01] referred to [PER', {
        holdIncompleteTail: false
      });
      const renderedFinal = finalSegments
        .map((s) => (s.type === 'text' ? s.value : s.originalValue))
        .join('');
      expect(renderedFinal).toBe('Patient Budi Santoso referred to [PER');
    } finally {
      delete (globalThis as unknown as { indexedDB?: unknown }).indexedDB;
    }
  });

  it('prevents echoed placeholders or colliding prefixes from overwriting existing LocalVault PII mappings', () => {
    const vault = new LocalVault('collision-guard-session');
    vault.registerEntities([
      {
        placeholder: '[PERSON_01]',
        originalValue: 'Budi Santoso',
        category: 'PERSON',
        riskSeverity: 'HIGH'
      },
      {
        placeholder: '[ORG_01]',
        originalValue: 'Acme Sovereign Corp',
        category: 'ORGANIZATION',
        riskSeverity: 'MEDIUM'
      }
    ]);

    // Simulate cloud fallback echoing placeholder as originalValue and colliding on [ORG_01]
    vault.registerEntities([
      {
        placeholder: '[PERSON_01]',
        originalValue: '[PERSON_01]',
        category: 'PERSON',
        riskSeverity: 'HIGH'
      },
      {
        placeholder: '[ORG_01]',
        originalValue: 'Stealth Quantum division',
        category: 'ORGANIZATION',
        riskSeverity: 'MEDIUM'
      }
    ]);

    expect(vault.getEntityByPlaceholder('[PERSON_01]')?.originalValue).toBe('Budi Santoso');
    expect(vault.getEntityByPlaceholder('[ORG_01]')?.originalValue).toBe('Acme Sovereign Corp');
    expect(vault.getEntityByPlaceholder('[ORG_02]')?.originalValue).toBe(
      'Stealth Quantum division'
    );
  });
});

describe('fallbackMasker — Zero-Trust Deterministic Pre-Masker', () => {
  it('redacts NIK, SSN, emails, phone numbers, currency amounts, IBANs, and API keys without leaking raw PII', () => {
    const rawInput = `
      Patient Name: Budi Santoso
      NIK: 3174051808820004
      SSN: 412-88-9021
      Email: budi.santoso@rs-harapan.co.id
      Phone: +62 812-9988-7766
      IBAN: DE89370400440532013000
      AWS Secret: AKIAIOSFODNN7EXAMPLE
      Total Claim: $48,250.00
    `;

    const result = deterministicPreMask(rawInput);

    expect(result.sanitizedText).not.toContain('3174051808820004');
    expect(result.sanitizedText).not.toContain('412-88-9021');
    expect(result.sanitizedText).not.toContain('budi.santoso@rs-harapan.co.id');
    expect(result.sanitizedText).not.toContain('+62 812-9988-7766');
    expect(result.sanitizedText).not.toContain('DE89370400440532013000');
    expect(result.sanitizedText).not.toContain('AKIAIOSFODNN7EXAMPLE');
    expect(result.sanitizedText).not.toContain('$48,250.00');
    expect(result.sanitizedText).not.toContain('Budi Santoso');
    expect(result.detectedEntities.length).toBeGreaterThanOrEqual(7);

    // Verify 100% roundtrip restoration via LocalVault
    const vault = new LocalVault('roundtrip');
    vault.registerEntities(result.detectedEntities);
    expect(vault.rehydrateText(result.sanitizedText)).toBe(rawInput);
  });

  it('does not swallow newlines across adjacent PII lines in SAMPLE_DATASETS or over-consume prose/currency suffixes', () => {
    // 1. Clinical HIPAA preset: Dr. Aris Wibowo on line 3 must NOT swallow "Patient" on line 4, and Budi Santoso MUST be redacted
    const clinical = deterministicPreMask(SAMPLE_DATASETS[0]!.rawText);
    expect(clinical.sanitizedText).not.toContain('Aris Wibowo');
    expect(clinical.sanitizedText).not.toContain('Budi Santoso');
    expect(clinical.sanitizedText).toContain('\nPatient Name:');

    // 2. Legal NDA preset: PT Sinar Quantum Labs must NOT swallow "\nAcquirer", and Ms. Elena Rostova & Mr. Marcus Vance must be redacted
    const legal = deterministicPreMask(SAMPLE_DATASETS[1]!.rawText);
    expect(legal.sanitizedText).not.toContain('PT Sinar Quantum Labs');
    expect(legal.sanitizedText).not.toContain('Marcus Vance');
    expect(legal.sanitizedText).not.toContain('Elena Rostova');
    expect(legal.sanitizedText).toContain('\nAcquirer Representative:');

    // 3. Fintech AML & Multimodal Prescription presets: verify zero leaked principals
    const fintech = deterministicPreMask(SAMPLE_DATASETS[2]!.rawText);
    expect(fintech.sanitizedText).not.toContain('Viktor Kovalenko');
    expect(fintech.sanitizedText).not.toContain('Horizon Trade Holdings Ltd');
    expect(fintech.sanitizedText).not.toContain('sk_test_SAMPLE_MOCK_TOKEN_NOT_A_REAL_KEY_1234567890');

    const rx = deterministicPreMask(SAMPLE_DATASETS[3]!.rawText);
    expect(rx.sanitizedText).not.toContain('Nadia Kusuma');
    expect(rx.sanitizedText).not.toContain('Jonathan Tanuwijaya');
    expect(rx.sanitizedText).not.toContain('Emerald Bay Cardiology & Diagnostics Hospital');

    // 4. Single-line prose organization boundary, 4+ digit unformatted currency ("$1500"), & word boundary ("$500 bonus")
    const prose =
      'Patient Budi Santoso admitted to RS Harapan Kita with Acute NSTEMI, paid $1500 deposit, and received a $500 bonus.';
    const maskedProse = deterministicPreMask(prose);
    expect(maskedProse.sanitizedText).not.toContain('Budi Santoso');
    expect(maskedProse.sanitizedText).not.toContain('RS Harapan Kita');
    expect(maskedProse.sanitizedText).not.toContain('1500');
    expect(maskedProse.sanitizedText).not.toContain(']0 ');
    expect(maskedProse.sanitizedText).toContain(' with Acute NSTEMI');
    expect(maskedProse.sanitizedText).toContain(' bonus.');
    expect(maskedProse.sanitizedText).not.toContain(']onus.');
  });
});

describe('Stage 1 Hybrid Airlock Security Invariants', () => {
  it('never sends unmasked rawText or raw imagePart to PREFER_IN_CLOUD even when deviceStatus is ON_DEVICE_READY', async () => {
    const generateContentSpy = vi.fn().mockResolvedValue({
      response: {
        inferenceSource: 'in_cloud',
        text: () =>
          JSON.stringify({
            sanitizedText: 'Patient [PERSON_01] admitted.',
            detectedEntities: [],
            documentSummaryType: 'Clinical Note'
          })
      }
    });

    getGenerativeModelMock.mockReturnValue({
      chromeAdapter: { mode: 'only_on_device' },
      generateContent: generateContentSpy
    } as unknown as firebaseAi.GenerativeModel);

    try {
      const vault = new LocalVault('cloud-policy-test');
      const res = await runStage1SemanticAirlock({
        ai: {} as firebaseAi.AI,
        isLiveProjectConfigured: true,
        rawText: 'Patient Name: Budi Santoso\nNIK: 3174051808820004',
        imagePart: { mimeType: 'image/png', base64Data: 'SENSITIVE_BASE64_IMAGE' },
        policy: {
          ...DEFAULT_COMPLIANCE_POLICY,
          airlockMode: 'PREFER_IN_CLOUD'
        },
        vault,
        deviceStatus: 'ON_DEVICE_READY'
      });

      expect(generateContentSpy).toHaveBeenCalledTimes(1);
      const passedParts = generateContentSpy.mock.calls[0]![0] as unknown[];
      const serializedArgs = JSON.stringify(passedParts);
      expect(serializedArgs).not.toContain('Budi Santoso');
      expect(serializedArgs).not.toContain('3174051808820004');
      expect(serializedArgs).not.toContain('SENSITIVE_BASE64_IMAGE');
      expect(res.wirePayloadPreview.rawPiiBytesSentToCloud).toBe(0);
    } finally {
      getGenerativeModelMock.mockReset();
    }
  });

  it('enforces ONLY_ON_DEVICE when passing raw input and reports LOCAL_DETERMINISTIC_AIRGAP when on-device inference throws', async () => {
    const observedModes: string[] = [];
    getGenerativeModelMock.mockImplementation((_ai, modelParams) => {
      if ('mode' in modelParams) {
        observedModes.push(modelParams.mode);
      }
      return {
        chromeAdapter: { mode: 'only_on_device' },
        generateContent: vi.fn().mockRejectedValue(new Error('On-device session failed'))
      } as unknown as firebaseAi.GenerativeModel;
    });

    try {
      const vault = new LocalVault('throw-fallback-test');
      const res = await runStage1SemanticAirlock({
        ai: {} as firebaseAi.AI,
        isLiveProjectConfigured: false,
        rawText: 'Patient Name: Budi Santoso\nNIK: 3174051808820004',
        policy: {
          ...DEFAULT_COMPLIANCE_POLICY,
          airlockMode: 'PREFER_ON_DEVICE'
        },
        vault,
        deviceStatus: 'ON_DEVICE_READY'
      });

      expect(observedModes[0]).toBe(firebaseAi.InferenceMode.ONLY_ON_DEVICE);
      expect(res.inferenceSource).toBe('LOCAL_DETERMINISTIC_AIRGAP');
      expect(res.sanitizedText).not.toContain('Budi Santoso');
    } finally {
      getGenerativeModelMock.mockReset();
    }
  });

  it('guards against @firebase/ai silent cloud bypass when globalThis.LanguageModel is undefined', async () => {
    // Ensure globalThis.LanguageModel is absent (standard browser without Chrome Nano flags)
    delete (globalThis as unknown as { LanguageModel?: unknown }).LanguageModel;
    getGenerativeModelMock.mockReset();

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network blocked'));

    try {
      const services = initRaksayantraFirebase();
      const states: string[] = [];
      const initResult = await initializeOnDeviceAirlockModel(services.ai, (st) =>
        states.push(st.status)
      );

      // Must NOT falsely report ON_DEVICE_READY when window.LanguageModel is absent
      expect(initResult.status).toBe('HYBRID_FALLBACK');

      // Even if caller passes deviceStatus: 'ON_DEVICE_READY', real @firebase/ai model without chromeAdapter must NEVER hit fetch() with raw PII
      const vault = new LocalVault('no-language-model-bypass-test');
      const res = await runStage1SemanticAirlock({
        ai: services.ai,
        isLiveProjectConfigured: false,
        rawText: 'Patient Name: Budi Santoso\nNIK: 3174051808820004',
        imagePart: { mimeType: 'image/png', base64Data: 'RAW_PHI_PRESCRIPTION_PNG' },
        policy: {
          ...DEFAULT_COMPLIANCE_POLICY,
          airlockMode: 'ONLY_ON_DEVICE'
        },
        vault,
        deviceStatus: 'ON_DEVICE_READY'
      });

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(res.inferenceSource).toBe('LOCAL_DETERMINISTIC_AIRGAP');
      expect(res.sanitizedText).not.toContain('Budi Santoso');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('preserves 1-to-1 on-device token mappings without identity swaps or orphaned prefixes in Step 2A', async () => {
    const rawInput =
      'Sender: Mr. Hendra Wijaya\nAttending Physician: Dr. Aris Wibowo\nPatient Name: Budi Santoso\nNIK: 3174051808820004';

    const generateContentSpy = vi.fn().mockResolvedValue({
      response: {
        inferenceSource: 'on_device',
        text: () =>
          JSON.stringify({
            // Nano numbers PERSON tokens in reverse order, uses [NIK_01] instead of [GOVERNMENT_ID_01], and misses Mr. Hendra Wijaya
            sanitizedText:
              'Sender: Mr. Hendra Wijaya\nAttending Physician: [PERSON_02]\nPatient Name: [PERSON_01]\nNIK: [NIK_01]',
            detectedEntities: [
              {
                placeholder: '[PERSON_01]',
                originalValue: 'Budi Santoso',
                category: 'PERSON',
                riskSeverity: 'HIGH'
              },
              {
                placeholder: '[PERSON_02]',
                originalValue: 'Dr. Aris Wibowo',
                category: 'PERSON',
                riskSeverity: 'MEDIUM'
              },
              {
                placeholder: '[NIK_01]',
                originalValue: '3174051808820004',
                category: 'GOVERNMENT_ID',
                riskSeverity: 'CRITICAL'
              }
            ],
            documentSummaryType: 'Clinical Handoff'
          })
      }
    });

    getGenerativeModelMock.mockReturnValue({
      chromeAdapter: { mode: 'only_on_device' },
      generateContent: generateContentSpy
    } as unknown as firebaseAi.GenerativeModel);

    try {
      const vault = new LocalVault('step-2a-ordering-test');
      const res = await runStage1SemanticAirlock({
        ai: {} as firebaseAi.AI,
        isLiveProjectConfigured: true,
        rawText: rawInput,
        policy: {
          ...DEFAULT_COMPLIANCE_POLICY,
          airlockMode: 'PREFER_ON_DEVICE'
        },
        vault,
        deviceStatus: 'ON_DEVICE_READY'
      });

      expect(res.inferenceSource).toBe('ON_DEVICE');
      expect(res.sanitizedText).not.toContain('Hendra Wijaya');
      expect(res.sanitizedText).not.toContain('Aris Wibowo');
      expect(res.sanitizedText).not.toContain('Budi Santoso');
      expect(res.sanitizedText).not.toContain('3174051808820004');

      // Re-hydration must restore exact identities without swapping Dr. Aris / Budi or leaving [NIK_01] orphaned
      expect(vault.rehydrateText(res.sanitizedText)).toBe(rawInput);
    } finally {
      getGenerativeModelMock.mockReset();
    }
  });

  it('rejects Step 2A when strictLocalModel omits chromeAdapter property', async () => {
    const generateContentSpy = vi.fn();
    getGenerativeModelMock.mockReturnValue({
      generateContent: generateContentSpy
    } as unknown as firebaseAi.GenerativeModel);

    try {
      const vault = new LocalVault('missing-chrome-adapter-test');
      const res = await runStage1SemanticAirlock({
        ai: {} as firebaseAi.AI,
        isLiveProjectConfigured: false,
        rawText: 'Patient Name: Budi Santoso\nNIK: 3174051808820004',
        imagePart: { mimeType: 'image/png', base64Data: 'RAW_PHI_IMAGE' },
        policy: {
          ...DEFAULT_COMPLIANCE_POLICY,
          airlockMode: 'ONLY_ON_DEVICE'
        },
        vault,
        deviceStatus: 'ON_DEVICE_READY'
      });

      expect(generateContentSpy).not.toHaveBeenCalled();
      expect(res.inferenceSource).toBe('LOCAL_DETERMINISTIC_AIRGAP');
    } finally {
      getGenerativeModelMock.mockReset();
    }
  });

  it('scrubs newly pasted unregistered PII in Pane 2 before Stage 2 cloud reasoning', async () => {
    const streamSpy = vi.fn().mockImplementation(async () => {
      async function* gen() {
        yield { text: () => 'Analysis complete.' };
      }
      return {
        stream: gen(),
        response: Promise.resolve({ inferenceSource: 'in_cloud' })
      };
    });

    getGenerativeModelMock.mockReturnValue({
      generateContentStream: streamSpy
    } as unknown as firebaseAi.GenerativeModel);

    try {
      const vault = new LocalVault('pane2-edit-scrub-test');
      vault.registerEntities([
        {
          placeholder: '[PERSON_01]',
          originalValue: 'Budi Santoso',
          category: 'PERSON',
          riskSeverity: 'HIGH'
        }
      ]);

      await runStage2CloudReasoningStream({
        ai: {} as firebaseAi.AI,
        isLiveProjectConfigured: true,
        sanitizedText:
          'Patient [PERSON_01] pasted unregistered NIK: 3174051808820004 and email: budi.secret@corp.id and key sk_test_SAMPLE_MOCK_TOKEN_NOT_A_REAL_KEY_1234567890.',
        userTaskPrompt: 'Summarize risks.',
        policy: {
          ...DEFAULT_COMPLIANCE_POLICY,
          airlockMode: 'PREFER_ON_DEVICE'
        },
        vault,
        onStreamUpdate: () => {}
      });

      expect(streamSpy).toHaveBeenCalledTimes(1);
      const sentPrompt = streamSpy.mock.calls[0]![0] as string;
      expect(sentPrompt).not.toContain('3174051808820004');
      expect(sentPrompt).not.toContain('budi.secret@corp.id');
      expect(sentPrompt).not.toContain('sk_test_SAMPLE_MOCK_TOKEN_NOT_A_REAL_KEY_1234567890');
    } finally {
      getGenerativeModelMock.mockReset();
    }
  });
});

describe('Schemas & Sample Judge Presets', () => {
  it('defines valid Firebase AI Structured Output schema and normalizes inferenceSource', () => {
    const json = getRedactionSchemaJson();
    expect(json.type).toBe('object');
    expect(json.required).toContain('sanitizedText');
    expect(json.required).toContain('detectedEntities');
    expect(normalizeInferenceSource('on_device')).toBe('ON_DEVICE');
    expect(normalizeInferenceSource('in_cloud')).toBe('IN_CLOUD');
  });

  it('includes all 4 required 1-Click Judge Demo Presets in English', () => {
    expect(SAMPLE_DATASETS).toHaveLength(4);
    const ids = SAMPLE_DATASETS.map((d) => d.id);
    expect(ids).toEqual(['clinical-hipaa', 'legal-nda', 'fintech-aml', 'multimodal-prescription']);
  });

  it('requires and preserves userId ownership on SanitizedMobileHandoff records', async () => {
    const record = await publishSanitizedMobileHandoff({} as Firestore, false, {
      handoffId: 'scan_ownership_test',
      userId: 'judge_uid_001',
      createdAt: new Date().toISOString(),
      sourcePlatform: 'ANDROID_GEMINI_NANO_4',
      stage1InferenceSource: 'ON_DEVICE',
      documentTitle: 'Ownership Check Scan',
      sanitizedText: 'Patient [PERSON_01] cleared.',
      entityCategories: ['PERSON']
    });
    expect(record.userId).toBe('judge_uid_001');
  });

  it('merges local-only session audit logs with remote snapshots and scopes by userId', async () => {
    const localEntry = await recordZeroKnowledgeAuditLog({} as Firestore, false, {
      timestamp: '2026-11-15T04:00:00.000Z',
      userId: 'user_alpha',
      platform: 'WEB_STUDIO_CHROME',
      stage1InferenceSource: 'ON_DEVICE',
      stage2InferenceSource: 'IN_CLOUD',
      stage2Model: 'gemini-3.8-flash',
      complianceProfile: 'HIPAA_MEDICAL',
      entitiesRedactedCount: 3,
      entityBreakdown: { PERSON: 2, GOVERNMENT_ID: 1 },
      stage1LatencyMs: 42,
      estimatedCloudTokensSaved: 144
    });

    await recordZeroKnowledgeAuditLog({} as Firestore, false, {
      timestamp: '2026-11-15T04:01:00.000Z',
      userId: 'user_beta',
      platform: 'WEB_STUDIO_CHROME',
      stage1InferenceSource: 'ON_DEVICE',
      stage2InferenceSource: 'IN_CLOUD',
      stage2Model: 'gemini-3.8-flash',
      complianceProfile: 'HIPAA_MEDICAL',
      entitiesRedactedCount: 1,
      entityBreakdown: { PERSON: 1 },
      stage1LatencyMs: 20,
      estimatedCloudTokensSaved: 48
    });

    let received: Array<{ id?: string; userId: string }> = [];
    const unsub = subscribeAuditLogs({} as Firestore, false, 'user_alpha', (logs) => {
      received = logs;
    });
    unsub();

    expect(received.some((l) => l.id === localEntry.id)).toBe(true);
    expect(received.every((l) => l.userId === 'user_alpha')).toBe(true);
  });
});
