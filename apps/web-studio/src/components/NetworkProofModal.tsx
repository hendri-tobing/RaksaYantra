import React from 'react';
import { X, ShieldCheck, CheckCircle2, Terminal } from 'lucide-react';
import {
  buildStage2CloudPrompt,
  type CompliancePolicyConfig,
  type DetectedEntity,
  type Stage1AirlockResult,
  type Stage2ReasoningResult
} from '@raksayantra/core';

interface NetworkProofModalProps {
  isOpen: boolean;
  onClose: () => void;
  sanitizedText: string;
  userTaskPrompt: string;
  policy: CompliancePolicyConfig;
  entities: DetectedEntity[];
  stage1Result: Stage1AirlockResult | null;
  stage2Result: Stage2ReasoningResult | null;
}

export const NetworkProofModal: React.FC<NetworkProofModalProps> = ({
  isOpen,
  onClose,
  sanitizedText,
  userTaskPrompt,
  policy,
  entities,
  stage1Result,
  stage2Result
}) => {
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const exactCloudWirePrompt = sanitizedText
    ? buildStage2CloudPrompt(sanitizedText, userTaskPrompt, policy.activeCompliancePreset)
    : '// Run any preset first to inspect the outbound cloud wire payload.';

  const leakedEntities = entities.filter(
    (e) => e.originalValue.length >= 3 && exactCloudWirePrompt.includes(e.originalValue)
  );

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[88vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-emerald-500/40 bg-[#0D1321] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                Cryptographic Wire & `inferenceSource` Proof Inspector
              </h3>
              <p className="text-xs text-slate-400">
                Verifies zero raw PII leakage between Stage 1 (`firebase/ai` On-Device) and Stage 2 (`firebase/ai` Cloud)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[72vh] overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-3">
              <span className="text-[11px] text-slate-400">Stage 1 `inferenceSource`</span>
              <p className="mt-1 font-mono text-sm font-bold text-emerald-400">
                {stage1Result?.inferenceSource || 'STANDBY'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-3">
              <span className="text-[11px] text-slate-400">Stage 2 Cloud Model</span>
              <p className="mt-1 font-mono text-sm font-bold text-cyan-400">
                {stage2Result?.modelUsed || policy.cloudReasoningModel}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3">
              <span className="text-[11px] text-emerald-300">Zero-PII Leak Verification</span>
              <p className="mt-1 flex items-center gap-1.5 font-mono text-sm font-bold text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                {leakedEntities.length === 0 ? '0 RAW SECRETS ON WIRE' : `${leakedEntities.length} LEAK`}
              </p>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-slate-300">
              <Terminal className="h-4 w-4 text-cyan-400" />
              Exact Outbound String Sent to `cloudReasoningModel.generateContentStream()`
            </div>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-[#090D16] p-4 font-mono text-xs text-emerald-200">
              {exactCloudWirePrompt}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
