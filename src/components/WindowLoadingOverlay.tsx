import React from 'react';
import { CheckCircle2, Loader2, Lock } from 'lucide-react';

interface WindowLoadingOverlayProps {
  visible: boolean;
  title: string;
  progress: number;
  stage?: string;
}

export const WindowLoadingOverlay: React.FC<WindowLoadingOverlayProps> = ({
  visible,
  title,
  progress,
  stage,
}) => {
  if (!visible) return null;

  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const isComplete = clamped >= 100;

  return (
    <div
      id="window-loading-overlay"
      role="status"
      aria-live="polite"
      aria-busy={!isComplete}
      aria-label={`Loading ${title}: ${clamped}%`}
      className="fixed inset-0 z-[9996] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4 select-none"
    >
      <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 overflow-hidden">
        {/* Top Bar */}
        <div className="px-5 py-3.5 bg-slate-950 text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400 font-medium leading-none">
              Loading Window
            </p>
            <h3 className="text-sm font-semibold text-white truncate mt-1">
              {title}
            </h3>
          </div>
          <div className="text-right shrink-0">
            <span
              className={`text-xl font-bold font-mono-code tabular-nums leading-none ${
                isComplete ? 'text-emerald-400' : 'text-white'
              }`}
            >
              {clamped}%
            </span>
          </div>
        </div>

        {/* Progress Body */}
        <div className="px-5 py-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 font-medium truncate">
              {isComplete ? 'Window ready' : stage || 'Syncing live database...'}
            </span>
            <span className="font-mono-code tabular-nums font-semibold text-slate-900 shrink-0">
              {clamped} / 100%
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-150 ease-out ${
                isComplete ? 'bg-emerald-500' : 'bg-emerald-600'
              }`}
              style={{ width: `${clamped}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-medium">
              {isComplete ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="text-emerald-700">100% loaded · Unlocking</span>
                </>
              ) : (
                <>
                  <Loader2 className="w-3.5 h-3.5 text-emerald-600 animate-spin shrink-0" />
                  <span>Fetching latest records...</span>
                </>
              )}
            </span>

            {!isComplete && (
              <span className="inline-flex items-center gap-1 text-slate-400 font-medium shrink-0">
                <Lock className="w-3 h-3" />
                <span>Wait for 100%</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
