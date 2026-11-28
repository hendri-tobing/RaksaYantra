import React, { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_COMPLIANCE_POLICY,
  LocalVault,
  SAMPLE_DATASETS,
  initRaksayantraFirebase,
  initializeOnDeviceAirlockModel,
  loadRemoteCompliancePolicy,
  publishSanitizedMobileHandoff,
  recordZeroKnowledgeAuditLog,
  runStage1SemanticAirlock,
  runStage2CloudReasoningStream,
  signInJudgeDemo,
  signInWithGoogleWorkspace,
  subscribeAuditLogs,
  subscribeMobileHandoffs,
  type CompliancePolicyConfig,
  type DetectedEntity,
  type DeviceModelState,
  type SampleDatasetPreset,
  type SanitizedMobileHandoff,
  type Stage1AirlockResult,
  type Stage2ReasoningResult,
  type ZeroKnowledgeAuditLog
} from '@raksayantra/core';
import { TopNavBar } from './components/TopNavBar';
import { ModelReadinessBar } from './components/ModelReadinessBar';
import { ThreePaneAirlock } from './components/ThreePaneAirlock';
import { NetworkProofModal } from './components/NetworkProofModal';
import { MobileHandoffFeed } from './components/MobileHandoffFeed';
import { AuditLogDrawer } from './components/AuditLogDrawer';
import { renderSampleDocumentToPng } from './utils/canvasSampleImage';

export const App: React.FC = () => {
  const firebaseServices = useMemo(() => initRaksayantraFirebase(), []);
  const vault = useMemo(() => new LocalVault('web-studio-airlock'), []);

  const initialPreset = SAMPLE_DATASETS[0]!;
  const [activePresetId, setActivePresetId] = useState<string>(initialPreset.id);
  const [rawText, setRawText] = useState<string>(initialPreset.rawText);
  const [userTaskPrompt, setUserTaskPrompt] = useState<string>(initialPreset.defaultTaskPrompt);
  const [imageState, setImageState] = useState<{
    dataUrl: string;
    base64Data: string;
    mimeType: string;
  } | null>(null);

  const [policy, setPolicy] = useState<CompliancePolicyConfig>({
    ...DEFAULT_COMPLIANCE_POLICY,
    activeCompliancePreset: initialPreset.complianceProfile
  });

  const [deviceState, setDeviceState] = useState<DeviceModelState>({
    status: 'UNINITIALIZED',
    downloadProgress: 0,
    detailMessage:
      'Firebase AI Logic Hybrid SDK loaded (`InferenceMode.PREFER_ON_DEVICE`). Click Initialize or Engage Airlock.'
  });

  const [user, setUser] = useState<{ uid: string; displayName: string; isAnonymous: boolean }>({
    uid: 'anon_judge_demo_2026',
    displayName: 'Judge Evaluator (Zero-Trust Session)',
    isAnonymous: true
  });

  const [sanitizedText, setSanitizedText] = useState<string>('');
  const [entities, setEntities] = useState<DetectedEntity[]>([]);
  const [stage1Result, setStage1Result] = useState<Stage1AirlockResult | null>(null);
  const [stage2Result, setStage2Result] = useState<Stage2ReasoningResult | null>(null);
  const [streamingRawCloud, setStreamingRawCloud] = useState<string>('');
  const [streamingRehydrated, setStreamingRehydrated] = useState<string>('');

  const [isSanitizing, setIsSanitizing] = useState<boolean>(false);
  const [isReasoning, setIsReasoning] = useState<boolean>(false);
  const [awaitingManualApproval, setAwaitingManualApproval] = useState<boolean>(false);

  const [isNetworkModalOpen, setIsNetworkModalOpen] = useState<boolean>(false);
  const [isMobileFeedOpen, setIsMobileFeedOpen] = useState<boolean>(false);
  const [isAuditDrawerOpen, setIsAuditDrawerOpen] = useState<boolean>(false);

  const [auditLogs, setAuditLogs] = useState<ZeroKnowledgeAuditLog[]>([]);
  const [mobileHandoffs, setMobileHandoffs] = useState<SanitizedMobileHandoff[]>([]);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;

    void signInJudgeDemo(firebaseServices).then((signedInUser) => {
      if (!cancelled) {
        setUser(signedInUser);
        setIsAuthReady(true);
      }
    });

    void loadRemoteCompliancePolicy(firebaseServices).then((remote) => {
      if (!cancelled) {
        setPolicy((prev) => ({
          ...remote,
          activeCompliancePreset: prev.activeCompliancePreset
        }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [firebaseServices]);

  useEffect(() => {
    if (!isAuthReady) return undefined;

    const unsubAudit = subscribeAuditLogs(
      firebaseServices.firestore,
      firebaseServices.isLiveProjectConfigured,
      user.uid,
      setAuditLogs
    );
    const unsubMobile = subscribeMobileHandoffs(
      firebaseServices.firestore,
      firebaseServices.isLiveProjectConfigured,
      user.uid,
      setMobileHandoffs
    );

    return () => {
      unsubAudit();
      unsubMobile();
    };
  }, [firebaseServices, isAuthReady, user.uid]);

  const ensureAuthenticatedUser = async () => {
    if (isAuthReady) return user;
    const signedInUser = await signInJudgeDemo(firebaseServices);
    setUser(signedInUser);
    setIsAuthReady(true);
    return signedInUser;
  };

  const handleInitializeDeviceModel = async () => {
    await initializeOnDeviceAirlockModel(firebaseServices.ai, setDeviceState);
  };

  const handleSelectPreset = (preset: SampleDatasetPreset) => {
    setActivePresetId(preset.id);
    setRawText(preset.rawText);
    setUserTaskPrompt(preset.defaultTaskPrompt);
    setPolicy((prev) => ({
      ...prev,
      activeCompliancePreset: preset.complianceProfile
    }));
    setSanitizedText('');
    setEntities([]);
    setStage1Result(null);
    setStage2Result(null);
    setStreamingRawCloud('');
    setStreamingRehydrated('');
    setAwaitingManualApproval(false);

    if (preset.modality === 'IMAGE' && preset.imageDocumentSpec) {
      const rendered = renderSampleDocumentToPng(preset.imageDocumentSpec);
      setImageState(rendered);
    } else {
      setImageState(null);
    }
  };

  const executeStage2 = async (
    sanitizedPayload: string,
    s1Result: Stage1AirlockResult
  ) => {
    setIsReasoning(true);
    setAwaitingManualApproval(false);
    setStreamingRawCloud('');
    setStreamingRehydrated('');

    try {
      const s2 = await runStage2CloudReasoningStream({
        ai: firebaseServices.ai,
        isLiveProjectConfigured: firebaseServices.isLiveProjectConfigured,
        sanitizedText: sanitizedPayload,
        userTaskPrompt,
        policy,
        vault,
        onStreamUpdate: ({ rawCloudText, rehydratedText }) => {
          setStreamingRawCloud(rawCloudText);
          setStreamingRehydrated(rehydratedText);
        }
      });
      setStage2Result(s2);

      const activeUser = await ensureAuthenticatedUser();
      await recordZeroKnowledgeAuditLog(
        firebaseServices.firestore,
        firebaseServices.isLiveProjectConfigured,
        {
          timestamp: new Date().toISOString(),
          userId: activeUser.uid,
          platform: 'WEB_STUDIO_CHROME',
          stage1InferenceSource: s1Result.inferenceSource,
          stage2InferenceSource: s2.inferenceSource,
          stage2Model: s2.modelUsed,
          complianceProfile: policy.activeCompliancePreset,
          entitiesRedactedCount: vault.getEntityCount(),
          entityBreakdown: vault.getCategoryBreakdown(),
          stage1LatencyMs: s1Result.latencyMs,
          estimatedCloudTokensSaved: s2.estimatedCloudTokensSaved
        }
      );
    } finally {
      setIsReasoning(false);
    }
  };

  const handleRunFullPipeline = async () => {
    setIsSanitizing(true);
    setStage2Result(null);
    setStreamingRawCloud('');
    setStreamingRehydrated('');

    try {
      // Automatically initialize local model on first user gesture if still uninitialized
      let currentStatus = deviceState.status;
      if (currentStatus === 'UNINITIALIZED') {
        const initialized = await initializeOnDeviceAirlockModel(
          firebaseServices.ai,
          setDeviceState
        );
        currentStatus = initialized.status;
      }

      const s1 = await runStage1SemanticAirlock({
        ai: firebaseServices.ai,
        isLiveProjectConfigured: firebaseServices.isLiveProjectConfigured,
        rawText,
        imagePart: imageState
          ? { mimeType: imageState.mimeType, base64Data: imageState.base64Data }
          : undefined,
        policy,
        vault,
        deviceStatus: currentStatus
      });

      setSanitizedText(s1.sanitizedText);
      setEntities(vault.getEntities());
      setStage1Result(s1);
      setIsSanitizing(false);

      if (policy.requireManualAirlockApproval) {
        setAwaitingManualApproval(true);
      } else {
        await executeStage2(s1.sanitizedText, s1);
      }
    } catch {
      setIsSanitizing(false);
    }
  };

  const handleApproveAndForward = async () => {
    if (!stage1Result) return;
    await executeStage2(sanitizedText, stage1Result);
  };

  const handleSimulateAndroidFieldScan = async () => {
    const activeUser = await ensureAuthenticatedUser();
    await publishSanitizedMobileHandoff(
      firebaseServices.firestore,
      firebaseServices.isLiveProjectConfigured,
      {
        handoffId: `scan_${Math.floor(1000 + Math.random() * 9000)}`,
        userId: activeUser.uid,
        createdAt: new Date().toISOString(),
        sourcePlatform: 'ANDROID_GEMINI_NANO_4 (OnDeviceModelOption.PREVIEW)',
        stage1InferenceSource: 'ON_DEVICE',
        documentTitle: 'Bedside ICU Consultation & Insurance Pre-Auth',
        sanitizedText:
          'Patient [PERSON_01] (ID: [GOVERNMENT_ID_01]) evaluated by [PERSON_02] at [ORG_01] for [MEDICAL_CONDITION_01]. Pre-authorized surgical cap: [FINANCIAL_AMOUNT_01].',
        entityCategories: ['PERSON', 'GOVERNMENT_ID', 'ORGANIZATION', 'MEDICAL_CONDITION', 'FINANCIAL_AMOUNT']
      }
    );
  };

  const handleLoadHandoffIntoStudio = (handoff: SanitizedMobileHandoff) => {
    vault.clear();
    setActivePresetId('');
    setImageState(null);
    setAwaitingManualApproval(false);

    // Derive token bindings dynamically from the handoff's actual placeholders without fabricating PII
    const tokenMatches = Array.from(
      new Set(handoff.sanitizedText.match(/\[([A-Z0-9_]+?)_\d{2,3}\]/g) || [])
    );
    const derivedEntities: DetectedEntity[] = tokenMatches.map((placeholder) => {
      const upper = placeholder.toUpperCase();
      let category: DetectedEntity['category'] = 'GOVERNMENT_ID';
      if (upper.includes('PERSON') || upper.includes('PATIENT')) category = 'PERSON';
      else if (upper.includes('ORG')) category = 'ORGANIZATION';
      else if (upper.includes('AMOUNT') || upper.includes('FINANCIAL')) category = 'FINANCIAL_AMOUNT';
      else if (upper.includes('MEDICAL') || upper.includes('CONDITION')) category = 'MEDICAL_CONDITION';
      else if (upper.includes('CONTACT') || upper.includes('EMAIL') || upper.includes('PHONE')) category = 'CONTACT_INFO';
      else if (upper.includes('SECRET') || upper.includes('KEY')) category = 'API_KEY_SECRET';

      return {
        placeholder,
        originalValue: `[Mobile Vault Airgapped: ${placeholder.slice(1, -1)}]`,
        category,
        riskSeverity: 'HIGH'
      };
    });

    vault.registerEntities(derivedEntities);

    setRawText(
      `[CROSS-DEVICE HANDOFF FROM ${handoff.sourcePlatform}]\nRaw PII stayed strictly inside Android Room Vault on the field phone.\n\nReceived Sanitized Payload:\n${handoff.sanitizedText}`
    );
    setSanitizedText(handoff.sanitizedText);
    setEntities(vault.getEntities());
    const syntheticS1: Stage1AirlockResult = {
      sanitizedText: handoff.sanitizedText,
      documentSummaryType: handoff.documentTitle,
      inferenceSource: handoff.stage1InferenceSource,
      latencyMs: 240,
      preMaskAppliedCount: derivedEntities.length,
      totalEntitiesProtected: derivedEntities.length,
      wirePayloadPreview: {
        mode: 'ANDROID_ON_DEVICE_HANDOFF',
        sanitizedPromptCharacters: handoff.sanitizedText.length,
        rawPiiBytesSentToCloud: 0
      }
    };
    setStage1Result(syntheticS1);
    void executeStage2(handoff.sanitizedText, syntheticS1);
  };

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100">
      <TopNavBar
        deviceState={deviceState}
        policy={policy}
        onPolicyChange={setPolicy}
        user={user}
        onGoogleSignIn={() =>
          void signInWithGoogleWorkspace(firebaseServices)
            .then(setUser)
            .catch(() => {
              // Ignore user-closed OAuth popup
            })
        }
        onOpenNetworkProof={() => setIsNetworkModalOpen(true)}
        onOpenAuditDrawer={() => setIsAuditDrawerOpen(true)}
        onOpenMobileFeed={() => setIsMobileFeedOpen(true)}
        auditCount={auditLogs.length}
        mobileHandoffCount={mobileHandoffs.length}
      />

      <ModelReadinessBar
        deviceState={deviceState}
        onInitializeDeviceModel={() => void handleInitializeDeviceModel()}
        requireManualApproval={policy.requireManualAirlockApproval}
        onToggleManualApproval={(val) =>
          setPolicy((prev) => ({ ...prev, requireManualAirlockApproval: val }))
        }
        isSanitizing={isSanitizing}
        isReasoning={isReasoning}
        awaitingManualApproval={awaitingManualApproval}
        stage1Result={stage1Result}
        stage2Result={stage2Result}
      />

      <ThreePaneAirlock
        presets={SAMPLE_DATASETS}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        rawText={rawText}
        onRawTextChange={setRawText}
        userTaskPrompt={userTaskPrompt}
        onUserTaskPromptChange={setUserTaskPrompt}
        imageState={imageState}
        onImageSelected={setImageState}
        onClearImage={() => setImageState(null)}
        sanitizedText={sanitizedText}
        onSanitizedTextChange={setSanitizedText}
        stage1Result={stage1Result}
        stage2Result={stage2Result}
        streamingRawCloud={streamingRawCloud}
        streamingRehydrated={streamingRehydrated}
        isSanitizing={isSanitizing}
        isReasoning={isReasoning}
        awaitingManualApproval={awaitingManualApproval}
        vault={vault}
        entities={entities}
        onRunFullPipeline={() => void handleRunFullPipeline()}
        onApproveAndForwardStage2={() => void handleApproveAndForward()}
      />

      <NetworkProofModal
        isOpen={isNetworkModalOpen}
        onClose={() => setIsNetworkModalOpen(false)}
        sanitizedText={sanitizedText}
        userTaskPrompt={userTaskPrompt}
        policy={policy}
        entities={entities}
        stage1Result={stage1Result}
        stage2Result={stage2Result}
      />

      <MobileHandoffFeed
        isOpen={isMobileFeedOpen}
        onClose={() => setIsMobileFeedOpen(false)}
        handoffs={mobileHandoffs}
        onLoadHandoffIntoStudio={handleLoadHandoffIntoStudio}
        onSimulateAndroidFieldScan={() => void handleSimulateAndroidFieldScan()}
      />

      <AuditLogDrawer
        isOpen={isAuditDrawerOpen}
        onClose={() => setIsAuditDrawerOpen(false)}
        logs={auditLogs}
      />
    </div>
  );
};

export default App;
