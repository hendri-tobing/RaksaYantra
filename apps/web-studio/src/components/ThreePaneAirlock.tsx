import React, { useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  Play,
  FileWarning,
  Stethoscope,
  Scale,
  CreditCard,
  ScanLine
} from 'lucide-react';
import type {
  DetectedEntity,
  LocalVault,
  SampleDatasetPreset,
  Stage1AirlockResult,
  Stage2ReasoningResult
} from '@raksayantra/core';
import { MultimodalDropzone } from './MultimodalDropzone';

interface ThreePaneAirlockProps {
  presets: SampleDatasetPreset[];
  activePresetId: string;
  onSelectPreset: (preset: SampleDatasetPreset) => void;
  rawText: string;
  onRawTextChange: (val: string) => void;
  userTaskPrompt: string;
  onUserTaskPromptChange: (val: string) => void;
  imageState: { dataUrl: string; base64Data: string; mimeType: string } | null;
  onImageSelected: (img: { dataUrl: string; base64Data: string; mimeType: string }) => void;
  onClearImage: () => void;
  sanitizedText: string;
  onSanitizedTextChange: (val: string) => void;
  stage1Result: Stage1AirlockResult | null;
  stage2Result: Stage2ReasoningResult | null;
  streamingRawCloud: string;
  streamingRehydrated: string;
  isSanitizing: boolean;
  isReasoning: boolean;
  awaitingManualApproval: boolean;
  vault: LocalVault;
  entities: DetectedEntity[];
  onRunFullPipeline: () => void;
  onApproveAndForwardStage2: () => void;
}

export const ThreePaneAirlock: React.FC<ThreePaneAirlockProps> = ({
  presets,
  activePresetId,
  onSelectPreset,
  rawText,
  onRawTextChange,
  userTaskPrompt,
  onUserTaskPromptChange,
  imageState,
  onImageSelected,
  onClearImage,
  sanitizedText,
  onSanitizedTextChange,
  stage1Result,
  stage2Result,
  streamingRawCloud,
  streamingRehydrated,
  isSanitizing,
  isReasoning,
  awaitingManualApproval,
  vault,
  entities,
  onRunFullPipeline,
  onApproveAndForwardStage2
}) => {
  const [hoveredPlaceholder, setHoveredPlaceholder] = useState<string | null>(null);
  const [pinnedPlaceholder, setPinnedPlaceholder] = useState<string | null>(null);
  const [pane1InspectMode, setPane1InspectMode] = useState<boolean>(false);
  const [pane2EditMode, setPane2EditMode] = useState<boolean>(false);
  const [pane3ViewMode, setPane3ViewMode] = useState<'REHYDRATED' | 'RAW_CLOUD'>('REHYDRATED');

  const activeHighlight = pinnedPlaceholder || hoveredPlaceholder;

  const togglePin = (placeholder: string) => {
    setPinnedPlaceholder((prev) => (prev === placeholder ? null : placeholder));
  };

  const presetIcon = (id: string) => {
    switch (id) {
      case 'clinical-hipaa':
        return <Stethoscope className="h-3.5 w-3.5 text-rose-400" />;
      case 'legal-nda':
        return <Scale className="h-3.5 w-3.5 text-amber-400" />;
      case 'fintech-aml':
        return <CreditCard className="h-3.5 w-3.5 text-cyan-400" />;
      default:
        return <ScanLine className="h-3.5 w-3.5 text-emerald-400" />;
    }
  };

  const rawSegments = vault.parseRawSegments(rawText);
  const wireSegments = vault.parseSegments(sanitizedText);
  const cloudSourceText = streamingRawCloud || stage2Result?.rawCloudStreamText || '';
  const cloudSegments = vault.parseSegments(cloudSourceText, {
    holdIncompleteTail: isReasoning
  });

  return (
    <section className="mx-auto max-w-[1600px] px-4 py-4">
      {/* 1-Click Judge Demo Presets Bar */}
      <div className="mb-4 rounded-xl border border-[#1F2937] bg-[#111827]/90 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            1-Click Judge Evaluation Presets (Zero Typing Required)
          </span>
          <span className="text-xs text-slate-400">
            Hover over any redacted token in Pane 2 or Pane 3 to cross-highlight the real secret across all panes
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {presets.map((preset) => {
            const isActive = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setPane1InspectMode(false);
                  setPane2EditMode(false);
                  onSelectPreset(preset);
                }}
                className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition ${
                  isActive
                    ? 'border-emerald-500/60 bg-emerald-950/30 shadow-md shadow-emerald-950/30'
                    : 'border-slate-800 bg-slate-900/70 hover:border-slate-700 hover:bg-slate-900'
                }`}
              >
                <div className="mb-1 flex w-full items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                    {presetIcon(preset.id)}
                    {preset.title}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                    {preset.badge}
                  </span>
                </div>
                <p className="line-clamp-1 text-[11px] text-slate-400">{preset.subtitle}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-Pane Cryptographic Semantic Airlock Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* PANE 1: RAW SENSITIVE VAULT (Crimson / Amber Alert Zone) */}
        <div className="flex flex-col rounded-xl border border-amber-500/30 bg-[#111827] shadow-xl">
          <div className="flex items-center justify-between border-b border-amber-500/20 bg-amber-950/20 px-4 py-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Pane 1: Raw Local Vault
                </h2>
                <p className="text-[11px] text-amber-300/80">
                  Unredacted PII/PHI — Never Leaves Device Memory
                </p>
              </div>
            </div>
            {entities.length > 0 ? (
              <div className="flex items-center rounded-lg border border-amber-500/30 bg-[#090D16] p-0.5 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() => setPane1InspectMode(false)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition ${
                    !pane1InspectMode
                      ? 'bg-amber-500/20 font-semibold text-amber-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Raw Input
                </button>
                <button
                  type="button"
                  onClick={() => setPane1InspectMode(true)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition ${
                    pane1InspectMode
                      ? 'bg-amber-500/20 font-semibold text-amber-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  X-Ray Highlights
                </button>
              </div>
            ) : (
              <span className="rounded bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                HIGH RISK ZONE
              </span>
            )}
          </div>

          <div className="flex flex-1 flex-col p-3.5">
            {/* Primary Action Button - Prominently Placed Above the Fold */}
            <button
              type="button"
              onClick={() => {
                setPane1InspectMode(true);
                onRunFullPipeline();
              }}
              disabled={isSanitizing || isReasoning || !rawText.trim()}
              className="mb-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 bg-[length:200%_auto] px-4 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-emerald-950/60 transition-all hover:bg-right hover:shadow-emerald-900/80 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current text-emerald-200" />
              {isSanitizing
                ? 'Stage 1: Scrubbing PII in Local Airlock...'
                : isReasoning
                ? 'Stage 2: Streaming Cloud Reasoning...'
                : 'Engage Hybrid Airlock & Analyze'}
            </button>

            {pane1InspectMode && entities.length > 0 ? (
              <div className="min-h-[230px] flex-1 whitespace-pre-wrap rounded-lg border border-slate-800 bg-[#090D16] p-3 font-mono text-xs leading-relaxed text-slate-200">
                {rawSegments.map((seg, i) =>
                  seg.type === 'text' ? (
                    <span key={i}>{seg.value}</span>
                  ) : (
                    <span
                      key={i}
                      onClick={() => togglePin(seg.placeholder)}
                      onMouseEnter={() => setHoveredPlaceholder(seg.placeholder)}
                      onMouseLeave={() => setHoveredPlaceholder(null)}
                      className={`group relative cursor-pointer rounded px-1.5 py-0.5 font-semibold transition ${
                        activeHighlight === seg.placeholder
                          ? 'bg-rose-500 text-white ring-2 ring-rose-300'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30'
                      }`}
                    >
                      {seg.originalValue}
                      <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:block z-40 whitespace-nowrap rounded-md bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] text-slate-200 shadow-xl font-mono">
                        Mapped to {seg.placeholder} ({seg.category})
                        {pinnedPlaceholder === seg.placeholder ? ' • Pinned' : ' • Click to pin'}
                      </span>
                    </span>
                  )
                )}
              </div>
            ) : (
              <textarea
                aria-label="Raw sensitive input document"
                value={rawText}
                onChange={(e) => onRawTextChange(e.target.value)}
                rows={10}
                placeholder="Paste confidential clinical notes, M&A contracts, bank logs, or API configs..."
                className="min-h-[230px] w-full flex-1 resize-none rounded-lg border border-slate-800 bg-[#090D16] p-3 font-mono text-xs leading-relaxed text-slate-200 placeholder-slate-600 focus:border-amber-500/60 focus:outline-none"
              />
            )}

            <MultimodalDropzone
              imagePreviewUrl={imageState?.dataUrl || null}
              onImageSelected={onImageSelected}
              onClearImage={onClearImage}
            />

            <div className="mt-3">
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Cloud Reasoning Objective (Sent with Sanitized Payload):
              </label>
              <input
                type="text"
                value={userTaskPrompt}
                onChange={(e) => onUserTaskPromptChange(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setPane1InspectMode(true);
                onRunFullPipeline();
              }}
              disabled={isSanitizing || isReasoning || !rawText.trim()}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-emerald-300 hover:bg-emerald-900/50 disabled:opacity-50 transition cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" />
              Re-Analyze Input
            </button>
          </div>
        </div>

        {/* PANE 2: ON-DEVICE WIRE X-RAY INSPECTOR (Cyber Emerald Zone) */}
        <div className="flex flex-col rounded-xl border border-emerald-500/30 bg-[#111827] shadow-xl">
          <div className="flex items-center justify-between border-b border-emerald-500/20 bg-emerald-950/20 px-4 py-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Pane 2: Sanitized Wire X-Ray
                </h2>
                <p className="text-[11px] text-emerald-300/80">
                  Exact Zero-PII Payload Crossing to Cloud Gemini
                </p>
              </div>
            </div>

            {stage1Result ? (
              <span className="rounded border border-emerald-500/50 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                inferenceSource: {stage1Result.inferenceSource}
              </span>
            ) : (
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-400">
                AWAITING SCAN
              </span>
            )}
          </div>

          <div className="flex flex-1 flex-col p-3.5">
            {/* Telemetry Strip */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 text-[11px]">
              <span className="font-mono text-emerald-400">
                Entities Redacted: <strong>{entities.length}</strong>
              </span>
              <span className="font-mono text-slate-400">
                Latency: <strong>{stage1Result ? `${stage1Result.latencyMs}ms` : '--'}</strong>
              </span>
              <button
                type="button"
                onClick={() => setPane2EditMode(!pane2EditMode)}
                disabled={!sanitizedText}
                className="text-xs font-medium text-cyan-400 hover:underline disabled:opacity-40"
              >
                {pane2EditMode ? 'Done Editing' : 'Inspect / Edit Wire Text'}
              </button>
            </div>

            {pinnedPlaceholder ? (
              <div className="mb-2 flex items-center justify-between rounded border border-cyan-500/30 bg-cyan-950/30 px-2.5 py-1 text-[11px] font-mono text-cyan-200">
                <span>
                  Inspecting pinned token: <strong>{pinnedPlaceholder}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setPinnedPlaceholder(null)}
                  className="text-cyan-400 hover:text-white underline cursor-pointer"
                >
                  Unpin
                </button>
              </div>
            ) : null}

            {/* Sanitized Wire Text Display */}
            {pane2EditMode ? (
              <textarea
                aria-label="Editable sanitized wire payload"
                value={sanitizedText}
                onChange={(e) => onSanitizedTextChange(e.target.value)}
                className="min-h-[220px] w-full flex-1 resize-none rounded-lg border border-emerald-500/40 bg-[#090D16] p-3 font-mono text-xs leading-relaxed text-emerald-200 focus:outline-none"
              />
            ) : (
              <div className="min-h-[220px] flex-1 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-[#090D16] p-3 font-mono text-xs leading-relaxed text-slate-300">
                {!sanitizedText ? (
                  <div className="flex h-full flex-col items-center justify-center text-center text-slate-500">
                    <Lock className="mb-2 h-7 w-7 text-emerald-500/40" />
                    <p>Click "Engage Hybrid Airlock & Analyze" to tokenize sensitive entities locally.</p>
                  </div>
                ) : (
                  wireSegments.map((seg, idx) =>
                    seg.type === 'text' ? (
                      <span key={idx}>{seg.value}</span>
                    ) : (
                      <span
                        key={idx}
                        onClick={() => togglePin(seg.placeholder)}
                        onMouseEnter={() => setHoveredPlaceholder(seg.placeholder)}
                        onMouseLeave={() => setHoveredPlaceholder(null)}
                        className={`group relative inline-block cursor-pointer rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold transition ${
                          activeHighlight === seg.placeholder
                            ? 'bg-emerald-400 text-slate-950 ring-2 ring-emerald-200'
                            : 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        }`}
                      >
                        {seg.placeholder}
                        <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:block z-40 whitespace-nowrap rounded-md bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] text-slate-200 shadow-xl font-mono">
                          Vault Secret: "{seg.originalValue}" ({seg.category})
                          {pinnedPlaceholder === seg.placeholder ? ' • Pinned' : ' • Click to pin'}
                        </span>
                      </span>
                    )
                  )
                )}
              </div>
            )}

            {/* Ephemeral Local Vault Mapping Table */}
            <div className="mt-3 rounded-lg border border-slate-800 bg-[#090D16] p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-mono text-[10px] font-semibold uppercase text-slate-400">
                  Local Ephemeral Vault Dictionary (Volatile RAM Only)
                </span>
                <span className="font-mono text-[10px] text-emerald-400">
                  0 Bytes Sent to Cloud
                </span>
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1">
                {entities.length === 0 ? (
                  <p className="py-2 text-center text-[11px] text-slate-600">
                    Vault empty — no tokens registered yet.
                  </p>
                ) : (
                  entities.map((ent) => (
                    <div
                      key={ent.placeholder}
                      onClick={() => togglePin(ent.placeholder)}
                      onMouseEnter={() => setHoveredPlaceholder(ent.placeholder)}
                      onMouseLeave={() => setHoveredPlaceholder(null)}
                      className={`flex cursor-pointer items-center justify-between rounded px-2 py-1 font-mono text-[11px] transition ${
                        activeHighlight === ent.placeholder
                          ? 'bg-emerald-500/30 text-white ring-1 ring-emerald-400'
                          : 'bg-slate-900/80 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-emerald-400 font-semibold">{ent.placeholder}</span>
                      <span className="mx-2 text-slate-600">&harr;</span>
                      <span className="truncate max-w-[150px] text-amber-300">
                        {ent.originalValue}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-slate-400">
                        {ent.category}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {awaitingManualApproval ? (
              <button
                type="button"
                onClick={onApproveAndForwardStage2}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg transition hover:bg-indigo-500 cursor-pointer"
              >
                Approve Sanitized Payload & Forward to Cloud Gemini
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        {/* PANE 3: CLOUD REASONING & LOCAL STREAM RE-HYDRATION (Electric Indigo / Cyan Zone) */}
        <div className="flex flex-col rounded-xl border border-cyan-500/30 bg-[#111827] shadow-xl">
          <div className="flex items-center justify-between border-b border-cyan-500/20 bg-cyan-950/20 px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Pane 3: Re-Hydrated Intelligence
                </h2>
                <p className="text-[11px] text-cyan-300/80">
                  Cloud Reasoning Restored Locally in Real-Time RAM
                </p>
              </div>
            </div>

            {/* Toggle between Re-Hydrated View & Raw Cloud View */}
            <div className="flex items-center rounded-lg border border-slate-700 bg-[#090D16] p-0.5 text-[10px] font-mono">
              <button
                type="button"
                onClick={() => setPane3ViewMode('REHYDRATED')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
                  pane3ViewMode === 'REHYDRATED'
                    ? 'bg-cyan-500/20 font-semibold text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Eye className="h-3 w-3" />
                Restored
              </button>
              <button
                type="button"
                onClick={() => setPane3ViewMode('RAW_CLOUD')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
                  pane3ViewMode === 'RAW_CLOUD'
                    ? 'bg-indigo-500/20 font-semibold text-indigo-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <EyeOff className="h-3 w-3" />
                Raw Cloud
              </button>
            </div>
          </div>

          <div className="flex flex-1 flex-col p-3.5">
            {/* Stage 2 Model Badge */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#090D16] px-3 py-2 text-[11px] font-mono">
              <span className="text-cyan-300">
                Stage 2: {stage2Result ? stage2Result.modelUsed : isReasoning ? 'Streaming...' : 'Idle'}
              </span>
              <span className="text-indigo-300">
                {stage2Result ? `inferenceSource: ${stage2Result.inferenceSource}` : ''}
              </span>
            </div>

            <div className="min-h-[340px] flex-1 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-[#090D16] p-3.5 text-xs leading-relaxed text-slate-200">
              {!cloudSourceText && !streamingRehydrated ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-slate-500">
                  {awaitingManualApproval ? (
                    <div className="flex flex-col items-center justify-center p-4 text-center">
                      <FileWarning className="mb-2.5 h-8 w-8 text-amber-400 animate-pulse" />
                      <p className="text-sm font-semibold text-amber-200">
                        Paused at Human-in-the-Loop Airlock Gate
                      </p>
                      <p className="mt-1.5 max-w-sm text-xs text-slate-300">
                        Zero PII has crossed to cloud. Review the sanitized tokens in Pane 2, then approve to stream Cloud Gemini reasoning.
                      </p>
                      <button
                        type="button"
                        onClick={onApproveAndForwardStage2}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-xl shadow-indigo-950/80 transition hover:from-indigo-500 hover:to-cyan-500 active:scale-[0.99] cursor-pointer"
                      >
                        Approve Sanitized Payload & Stream Stage 2
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <Sparkles className="mb-2 h-7 w-7 text-cyan-500/40" />
                      <p>
                        Re-hydrated clinical, legal, or financial analysis will stream here with interactive local identity pills.
                      </p>
                    </>
                  )}
                </div>
              ) : pane3ViewMode === 'RAW_CLOUD' ? (
                <div className="font-mono text-xs text-indigo-200">
                  <div className="mb-2 rounded border border-indigo-500/30 bg-indigo-950/30 px-2.5 py-1.5 text-[11px] text-indigo-300">
                    PROOF FOR JUDGES: Below is the exact raw stream returned by Google Cloud Gemini. Notice it reasoned over pseudonyms without knowing real names or IDs!
                  </div>
                  {cloudSourceText}
                </div>
              ) : (
                <div>
                  {cloudSegments.map((seg, idx) =>
                    seg.type === 'text' ? (
                      <span key={idx}>{seg.value}</span>
                    ) : (
                      <span
                        key={idx}
                        onClick={() => togglePin(seg.placeholder)}
                        onMouseEnter={() => setHoveredPlaceholder(seg.placeholder)}
                        onMouseLeave={() => setHoveredPlaceholder(null)}
                        className={`group relative mx-0.5 inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold transition ${
                          activeHighlight === seg.placeholder
                            ? 'bg-cyan-400 text-slate-950 ring-2 ring-cyan-200'
                            : 'border border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                        }`}
                      >
                        <Lock className="h-2.5 w-2.5 text-cyan-400" />
                        {seg.originalValue}
                        <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:block z-40 whitespace-nowrap rounded-md bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] text-slate-200 shadow-xl font-mono">
                          Restored from {seg.placeholder} ({seg.category})
                          {pinnedPlaceholder === seg.placeholder ? ' • Pinned' : ' • Click to pin'}
                        </span>
                      </span>
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
