import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useBattleStore } from '../store/battleStore';

export function ToastBanner() {
  const saveToastMessage = useBattleStore((s) => s.saveToastMessage);
  const errorMessage = useBattleStore((s) => s.errorMessage);
  const screen = useBattleStore((s) => s.screen);
  const clearError = useBattleStore((s) => s.clearError);

  return (
    <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2">
      {/* Discrete "Progresso salvo" toast */}
      {saveToastMessage && (
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-slate-950/88 px-4 py-1.5 text-xs font-semibold text-emerald-200 backdrop-blur-md shadow-xl">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          {saveToastMessage}
        </div>
      )}

      {/* Network / NeonDB error toast during active gameplay */}
      {errorMessage && screen !== 'menu' && (
        <div className="pointer-events-auto inline-flex items-center gap-2.5 rounded-xl border border-rose-500/45 bg-rose-950/92 px-4 py-2 text-xs font-medium text-rose-100 backdrop-blur-md shadow-2xl max-w-md">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={clearError}
            className="rounded p-0.5 text-rose-300 hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default ToastBanner;
