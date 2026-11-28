import React from 'react';
import {
  ShieldCheck,
  Cpu,
  Sliders,
  FileSearch,
  Smartphone,
  Network,
  UserCheck,
  LogIn
} from 'lucide-react';
import type {
  AirlockPolicyMode,
  CompliancePolicyConfig,
  ComplianceProfileId,
  DeviceModelState
} from '@raksayantra/core';

interface TopNavBarProps {
  deviceState: DeviceModelState;
  policy: CompliancePolicyConfig;
  onPolicyChange: (updated: CompliancePolicyConfig) => void;
  user: { uid: string; displayName: string; isAnonymous: boolean };
  onGoogleSignIn: () => void;
  onOpenNetworkProof: () => void;
  onOpenAuditDrawer: () => void;
  onOpenMobileFeed: () => void;
  auditCount: number;
  mobileHandoffCount: number;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  deviceState,
  policy,
  onPolicyChange,
  user,
  onGoogleSignIn,
  onOpenNetworkProof,
  onOpenAuditDrawer,
  onOpenMobileFeed,
  auditCount,
  mobileHandoffCount
}) => {
  const [isConfigOpen, setIsConfigOpen] = React.useState<boolean>(false);

  React.useEffect(() => {
    if (!isConfigOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsConfigOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isConfigOpen]);
  const statusBadge = () => {
    if (deviceState.status === 'ON_DEVICE_READY') {
      return (
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          ON-DEVICE READY (Gemini Nano 4)
        </span>
      );
    }
    if (deviceState.status === 'DOWNLOADING') {
      return (
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
          DOWNLOADING NANO ({deviceState.downloadProgress.toFixed(1)}%)
        </span>
      );
    }
    if (deviceState.status === 'HYBRID_FALLBACK') {
      return (
        <span className="inline-flex items-center gap-2 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
          <Cpu className="h-3.5 w-3.5 text-cyan-400" />
          HYBRID FALLBACK (Local Pre-Mask + gemini-3.5-flash-lite)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-medium text-slate-300">
        <Cpu className="h-3.5 w-3.5 text-emerald-400" />
        HYBRID STANDBY (Click Initialize Nano or Run Preset)
      </span>
    );
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#1F2937] bg-[#090D16]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3">
        {/* Brand Identity */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/20 to-cyan-500/10 shadow-lg shadow-emerald-950/40">
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white">
                RAKSAYANTRA
              </h1>
              <span className="rounded border border-emerald-500/30 bg-emerald-950/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                ZERO-TRUST HYBRID AI AIRLOCK
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Firebase AI Logic (`PREFER_ON_DEVICE` &rarr; Local Ephemeral Vault &rarr; `PREFER_IN_CLOUD`)
            </p>
          </div>
        </div>

        {/* Status Pill & Remote Config Policy Simulator */}
        <div className="flex flex-wrap items-center gap-2.5">
          {statusBadge()}

          {/* Governance & Remote Config Popover Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsConfigOpen(!isConfigOpen)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                isConfigOpen
                  ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200 shadow-md shadow-indigo-950/40'
                  : 'border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              <Sliders className="h-3.5 w-3.5 text-indigo-400" />
              <span>Governance & Policy</span>
              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                {policy.airlockMode}
              </span>
            </button>

            {isConfigOpen ? (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/30 backdrop-blur-xs"
                  onClick={() => setIsConfigOpen(false)}
                />
                <div className="absolute right-0 top-full mt-2 z-50 w-84 rounded-xl border border-slate-700 bg-[#0D1321] p-4 shadow-2xl space-y-3.5">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Sliders className="h-3.5 w-3.5 text-indigo-400" />
                      Remote Config & Governance
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsConfigOpen(false)}
                      className="text-slate-400 hover:text-white text-xs cursor-pointer"
                    >
                      Done
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Inference Routing Mode:
                    </label>
                    <select
                      aria-label="Firebase Remote Config Inference Mode"
                      value={policy.airlockMode}
                      onChange={(e) =>
                        onPolicyChange({
                          ...policy,
                          airlockMode: e.target.value as AirlockPolicyMode
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-emerald-300 focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="PREFER_ON_DEVICE">PREFER_ON_DEVICE (Auto-Hybrid)</option>
                      <option value="ONLY_ON_DEVICE">ONLY_ON_DEVICE (Strict Airgap)</option>
                      <option value="PREFER_IN_CLOUD">PREFER_IN_CLOUD (Cloud Route)</option>
                    </select>
                    <p className="mt-1 text-[10px] text-slate-400">
                      Synchronized dynamically via Firebase Remote Config (`airlock_inference_mode`).
                    </p>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Stage 2 Cloud Reasoning Engine:
                    </label>
                    <select
                      aria-label="Cloud Reasoning Model"
                      value={policy.cloudReasoningModel}
                      onChange={(e) =>
                        onPolicyChange({
                          ...policy,
                          cloudReasoningModel: e.target.value
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-cyan-300 focus:border-cyan-500 focus:outline-none"
                    >
                      <option value="gemini-3.8-flash">gemini-3.8-flash (Recommended)</option>
                      <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fastest)</option>
                      <option value="gemini-4-hydrogen">gemini-4-hydrogen (Preview)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Active Compliance Domain Profile:
                    </label>
                    <select
                      aria-label="Compliance Domain Profile"
                      value={policy.activeCompliancePreset}
                      onChange={(e) =>
                        onPolicyChange({
                          ...policy,
                          activeCompliancePreset: e.target.value as ComplianceProfileId
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-indigo-300 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="GLOBAL_ENTERPRISE">GLOBAL_ENTERPRISE</option>
                      <option value="HIPAA_MEDICAL">HIPAA_MEDICAL</option>
                      <option value="GDPR_UU_PDP_LEGAL">GDPR_UU_PDP_LEGAL</option>
                      <option value="PCI_FINTECH">PCI_FINTECH</option>
                      <option value="DEVSECOPS_SECRETS">DEVSECOPS_SECRETS</option>
                    </select>
                  </div>
                </div>
              </>
            ) : null}
          </div>

          {/* Action Drawers & Proof Inspector */}
          <button
            type="button"
            onClick={onOpenNetworkProof}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <Network className="h-3.5 w-3.5" />
            Wire Proof
          </button>

          <button
            type="button"
            onClick={onOpenMobileFeed}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50"
          >
            <Smartphone className="h-3.5 w-3.5 text-cyan-400" />
            Android Bridge
            <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.2 font-mono text-[10px] text-cyan-300">
              {mobileHandoffCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAuditDrawer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500/50"
          >
            <FileSearch className="h-3.5 w-3.5 text-indigo-400" />
            Audit Trail
            <span className="rounded-full bg-indigo-500/20 px-1.5 py-0.2 font-mono text-[10px] text-indigo-300">
              {auditCount}
            </span>
          </button>

          {/* Firebase Auth Status */}
          <button
            type="button"
            onClick={onGoogleSignIn}
            title="Switch to Google Workspace Sign-In or continue in 1-Click Judge Session"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-slate-600"
          >
            {user.isAnonymous ? (
              <LogIn className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
            )}
            <span className="max-w-[140px] truncate">{user.displayName}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
