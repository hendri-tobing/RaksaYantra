import React, { useEffect, useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { ShieldCheck, Cpu, Play, Sparkles, Lock } from 'lucide-react';
import {
  DEFAULT_COMPLIANCE_POLICY,
  LocalVault,
  SAMPLE_DATASETS,
  initRaksayantraFirebase,
  initializeOnDeviceAirlockModel,
  runStage1SemanticAirlock,
  runStage2CloudReasoningStream,
  type DeviceModelState
} from '@raksayantra/core';
import './sidepanel.css';

const SidePanelApp: React.FC = () => {
  const firebaseServices = useMemo(() => initRaksayantraFirebase(), []);
  const vault = useMemo(() => new LocalVault('chrome-sidepanel-airlock'), []);

  const [rawText, setRawText] = useState<string>(SAMPLE_DATASETS[0]!.rawText);
  const [taskPrompt, setTaskPrompt] = useState<string>(
    'Summarize key compliance & risk takeaways safely.'
  );
  const [deviceState, setDeviceState] = useState<DeviceModelState>({
    status: 'UNINITIALIZED',
    downloadProgress: 0,
    detailMessage: 'Chrome Side-Panel Airlock Ready'
  });
  const [sanitizedText, setSanitizedText] = useState<string>('');
  const [rehydratedOutput, setRehydratedOutput] = useState<string>('');
  const [inferenceBadge, setInferenceBadge] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);

  useEffect(() => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const consumeSelection = (selectionText: string) => {
        vault.clear();
        setRawText(selectionText);
        setSanitizedText('');
        setRehydratedOutput('');
        setInferenceBadge('');
        void chrome.storage.local.remove('raksayantraPendingSelection');
      };

      chrome.storage.local.get(['raksayantraPendingSelection'], (res) => {
        const pending = res.raksayantraPendingSelection as { text?: string } | undefined;
        if (pending?.text) {
          consumeSelection(pending.text);
        }
      });

      const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes) => {
        const updated = changes.raksayantraPendingSelection?.newValue as
          | { text?: string }
          | undefined;
        if (updated?.text) {
          consumeSelection(updated.text);
        }
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }
    return undefined;
  }, [vault]);

  const handleSanitizeAndAnalyze = async () => {
    setBusy(true);
    setRehydratedOutput('');
    try {
      let status = deviceState.status;
      if (status === 'UNINITIALIZED') {
        const s = await initializeOnDeviceAirlockModel(firebaseServices.ai, setDeviceState);
        status = s.status;
      }

      const s1 = await runStage1SemanticAirlock({
        ai: firebaseServices.ai,
        isLiveProjectConfigured: firebaseServices.isLiveProjectConfigured,
        rawText,
        policy: DEFAULT_COMPLIANCE_POLICY,
        vault,
        deviceStatus: status
      });

      setSanitizedText(s1.sanitizedText);
      setInferenceBadge(s1.inferenceSource);

      await runStage2CloudReasoningStream({
        ai: firebaseServices.ai,
        isLiveProjectConfigured: firebaseServices.isLiveProjectConfigured,
        sanitizedText: s1.sanitizedText,
        userTaskPrompt: taskPrompt,
        policy: DEFAULT_COMPLIANCE_POLICY,
        vault,
        onStreamUpdate: ({ rehydratedText }) => setRehydratedOutput(rehydratedText)
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090D16] p-3 text-slate-100 space-y-3">
      <header className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-[#111827] p-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <div>
            <h1 className="text-xs font-bold tracking-wide text-white">RAKSAYANTRA SIDE PANEL</h1>
            <p className="text-[10px] text-slate-400">Zero-Trust Browser Prompt Firewall</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
          <Cpu className="h-3 w-3" />
          {inferenceBadge || deviceState.status}
        </span>
      </header>

      <div className="rounded-xl border border-amber-500/30 bg-[#111827] p-3 space-y-2">
        <label className="block font-mono text-[10px] font-semibold uppercase text-amber-300">
          1. Highlighted Webpage Selection (Local Vault)
        </label>
        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={6}
          className="w-full rounded-lg border border-slate-800 bg-[#090D16] p-2.5 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
        />
        <input
          type="text"
          value={taskPrompt}
          onChange={(e) => setTaskPrompt(e.target.value)}
          className="w-full rounded-lg border border-slate-800 bg-[#090D16] px-2.5 py-1.5 text-xs text-slate-200"
        />
        <button
          type="button"
          onClick={() => void handleSanitizeAndAnalyze()}
          disabled={busy || !rawText.trim()}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {busy ? 'Running Hybrid Airlock...' : 'Sanitize Locally & Analyze'}
        </button>
      </div>

      {sanitizedText ? (
        <div className="rounded-xl border border-emerald-500/30 bg-[#111827] p-3 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono">
            <span className="text-emerald-300 flex items-center gap-1">
              <Lock className="h-3 w-3" />2. Zero-PII Wire Payload
            </span>
            <span className="text-slate-400">{vault.getEntityCount()} tokens masked</span>
          </div>
          <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded bg-[#090D16] p-2 font-mono text-[11px] text-emerald-200">
            {sanitizedText}
          </pre>
        </div>
      ) : null}

      {rehydratedOutput ? (
        <div className="rounded-xl border border-cyan-500/30 bg-[#111827] p-3 space-y-1.5">
          <span className="flex items-center gap-1 font-mono text-[10px] text-cyan-300">
            <Sparkles className="h-3 w-3" />
            3. Locally Re-Hydrated Cloud Response
          </span>
          <div className="whitespace-pre-wrap rounded bg-[#090D16] p-2.5 text-xs leading-relaxed text-slate-200">
            {rehydratedOutput}
          </div>
        </div>
      ) : null}
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SidePanelApp />
  </React.StrictMode>
);
