import React from 'react';
import { X, Smartphone, PlusCircle, ArrowDownToLine, Cpu } from 'lucide-react';
import type { SanitizedMobileHandoff } from '@raksayantra/core';

interface MobileHandoffFeedProps {
  isOpen: boolean;
  onClose: () => void;
  handoffs: SanitizedMobileHandoff[];
  onLoadHandoffIntoStudio: (handoff: SanitizedMobileHandoff) => void;
  onSimulateAndroidFieldScan: () => void;
}

export const MobileHandoffFeed: React.FC<MobileHandoffFeedProps> = ({
  isOpen,
  onClose,
  handoffs,
  onLoadHandoffIntoStudio,
  onSimulateAndroidFieldScan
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

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-slate-800 bg-[#0D1321] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                Android Companion &rarr; Web Studio Bridge
              </h3>
              <p className="text-xs text-slate-400">
                Real-time Firestore `sanitized_handoffs` feed (`firebase-ai-ondevice` AICore)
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

        <div className="border-b border-slate-800 bg-slate-900/50 p-4">
          <button
            type="button"
            onClick={onSimulateAndroidFieldScan}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
          >
            <PlusCircle className="h-4 w-4" />
            Simulate Incoming Android Gemini Nano 4 Field Scan
          </button>
          <p className="mt-1.5 text-[11px] text-slate-400">
            Demonstrates how `apps/android-scanner` scrubs camera `Bitmap` PII on-device via `OnDeviceModelOption.PREVIEW` before syncing sanitized text to Cloud Firestore.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {handoffs.map((item) => (
            <div
              key={item.id || item.handoffId}
              className="rounded-xl border border-slate-800 bg-[#111827] p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{item.documentTitle}</span>
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                  <Cpu className="h-3 w-3" />
                  {item.stage1InferenceSource}
                </span>
              </div>
              <p className="mt-1 font-mono text-[10px] text-cyan-400">{item.sourcePlatform}</p>
              <pre className="mt-2 whitespace-pre-wrap rounded border border-slate-800 bg-[#090D16] p-2.5 font-mono text-[11px] text-slate-300">
                {item.sanitizedText}
              </pre>
              <button
                type="button"
                onClick={() => {
                  onLoadHandoffIntoStudio(item);
                  onClose();
                }}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
                Import Sanitized Payload into Stage 2 Cloud Reasoning
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
