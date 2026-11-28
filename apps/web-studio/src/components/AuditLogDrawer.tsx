import React from 'react';
import { X, FileSearch, ShieldCheck } from 'lucide-react';
import type { ZeroKnowledgeAuditLog } from '@raksayantra/core';

interface AuditLogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  logs: ZeroKnowledgeAuditLog[];
}

export const AuditLogDrawer: React.FC<AuditLogDrawerProps> = ({ isOpen, onClose, logs }) => {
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
            <FileSearch className="h-5 w-5 text-indigo-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                Firestore Zero-Knowledge Compliance Audit Trail
              </h3>
              <p className="text-xs text-slate-400">
                Collection `audit_logs` — Enforced by `firestore.rules` (`rawPiiStored == false`)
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

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {logs.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-6 text-center text-xs text-slate-400">
              Run any preset through the Hybrid Airlock to record a zero-knowledge compliance telemetry entry.
            </div>
          ) : (
            logs.map((log) => (
              <div
                key={log.id || log.timestamp}
                className="rounded-xl border border-slate-800 bg-[#111827] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-indigo-300">
                    {log.complianceProfile}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="rounded bg-[#090D16] p-2">
                    <span className="block text-[10px] text-slate-500">Stage 1 Airlock</span>
                    <span className="text-emerald-400">{log.stage1InferenceSource}</span>
                  </div>
                  <div className="rounded bg-[#090D16] p-2">
                    <span className="block text-[10px] text-slate-500">Stage 2 Cloud</span>
                    <span className="text-cyan-400">{log.stage2InferenceSource}</span>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                  <span>
                    Entities Protected: <strong>{log.entitiesRedactedCount}</strong>
                  </span>
                  <span>
                    Latency: <strong>{log.stage1LatencyMs}ms</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-mono text-[10px]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    rawPiiStored: false
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
