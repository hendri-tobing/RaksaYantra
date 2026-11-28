import React from 'react';
import {
  Cpu,
  Sparkles,
  CheckCircle2,
  Info,
  ArrowRight,
  ShieldCheck,
  FileWarning
} from 'lucide-react';
import type {
  DeviceModelState,
  Stage1AirlockResult,
  Stage2ReasoningResult
} from '@raksayantra/core';

interface ModelReadinessBarProps {
  deviceState: DeviceModelState;
  onInitializeDeviceModel: () => void;
  requireManualApproval: boolean;
  onToggleManualApproval: (val: boolean) => void;
  isSanitizing?: boolean;
  isReasoning?: boolean;
  awaitingManualApproval?: boolean;
  stage1Result?: Stage1AirlockResult | null;
  stage2Result?: Stage2ReasoningResult | null;
}

export const ModelReadinessBar: React.FC<ModelReadinessBarProps> = ({
  deviceState,
  onInitializeDeviceModel,
  requireManualApproval,
  onToggleManualApproval,
  isSanitizing = false,
  isReasoning = false,
  awaitingManualApproval = false,
  stage1Result = null,
  stage2Result = null
}) => {
  return (
    <div className="border-b border-[#1F2937] bg-[#0D1321]">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        {/* Device Status & Trigger */}
        <div className="flex flex-wrap items-center gap-3">
          {deviceState.status !== 'ON_DEVICE_READY' ? (
            <button
              type="button"
              onClick={onInitializeDeviceModel}
              disabled={deviceState.status === 'DOWNLOADING'}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-emerald-950 transition hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
            >
              <Cpu className="h-3.5 w-3.5" />
              {deviceState.status === 'DOWNLOADING'
                ? `Initializing Device Model (${deviceState.downloadProgress.toFixed(1)}%)...`
                : 'Initialize Local Gemini Nano Airlock'}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              `model.initializeDeviceModel()` verified — Local Chrome Prompt API Active
            </span>
          )}

          <p className="hidden md:flex items-center gap-1.5 text-xs text-slate-400">
            <Info className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span className="max-w-md truncate">{deviceState.detailMessage}</span>
          </p>
        </div>

        {/* 3-Stage Visual Pipeline Stepper */}
        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#090D16] px-3 py-1.5 text-[11px] font-mono">
          {/* Stage 1 */}
          <div className="flex items-center gap-1.5">
            {isSanitizing ? (
              <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
            ) : stage1Result ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-slate-600" />
            )}
            <span
              className={
                isSanitizing
                  ? 'font-semibold text-emerald-300'
                  : stage1Result
                  ? 'text-emerald-400'
                  : 'text-slate-400'
              }
            >
              Stage 1: Nano Scrubber
            </span>
          </div>

          <ArrowRight className="h-3 w-3 text-slate-600" />

          {/* Airlock Boundary */}
          <div className="flex items-center gap-1">
            {awaitingManualApproval ? (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-300 font-semibold animate-pulse">
                <FileWarning className="h-3 w-3" />
                Gate Paused
              </span>
            ) : stage1Result ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                Airlock Clear (0 PII)
              </span>
            ) : (
              <span className="text-slate-500">Airlock Boundary</span>
            )}
          </div>

          <ArrowRight className="h-3 w-3 text-slate-600" />

          {/* Stage 2 */}
          <div className="flex items-center gap-1.5">
            {isReasoning ? (
              <span className="flex h-2 w-2 rounded-full bg-cyan-400 animate-ping" />
            ) : stage2Result ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-slate-600" />
            )}
            <span
              className={
                isReasoning
                  ? 'font-semibold text-cyan-300'
                  : stage2Result
                  ? 'text-cyan-400'
                  : 'text-slate-400'
              }
            >
              Stage 2: Cloud Reasoning
            </span>
          </div>
        </div>

        {/* Human in the loop toggle & progress */}
        <div className="flex items-center gap-4">
          {deviceState.status === 'DOWNLOADING' ? (
            <div className="w-32 overflow-hidden rounded-full bg-slate-800 h-2">
              <div
                className="h-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${deviceState.downloadProgress}%` }}
              />
            </div>
          ) : null}

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={requireManualApproval}
              onChange={(e) => onToggleManualApproval(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
            />
            <span className="flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-amber-400" />
              HITL Gate
            </span>
          </label>
        </div>
      </div>
    </div>
  );
};
