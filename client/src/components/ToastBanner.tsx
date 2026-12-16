import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Package,
  RefreshCw,
  Sparkles,
  Star,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';

export function ToastBanner() {
  const saveToastMessage = useBattleStore((s) => s.saveToastMessage);
  const errorMessage = useBattleStore((s) => s.errorMessage);
  const lootToasts = useBattleStore((s) => s.lootToasts);
  const dismissLootToast = useBattleStore((s) => s.dismissLootToast);
  const screen = useBattleStore((s) => s.screen);
  const clearError = useBattleStore((s) => s.clearError);
  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoomCode = useMultiplayerStore((s) => s.roomCode);
  const mpConnectionStatus = useMultiplayerStore((s) => s.connectionStatus);
  const mpPusherState = useMultiplayerStore((s) => s.pusherState);
  const mpErrorMessage = useMultiplayerStore((s) => s.errorMessage);
  const clearMpError = useMultiplayerStore((s) => s.clearError);
  const manualSync = useMultiplayerStore((s) => s.manualSync);
  const lastUnlockedClassBanner = useMultiplayerStore(
    (s) => s.lastUnlockedClassBanner
  );
  const clearUnlockedClassBanner = useMultiplayerStore(
    (s) => s.clearUnlockedClassBanner
  );

  const activeError = errorMessage || (mpMode === 'multiplayer' ? mpErrorMessage : null);
  const isRealtimeConnected = mpConnectionStatus === 'connected';
  const isReconnecting = mpConnectionStatus === 'reconnecting';

  return (
    <>
      {/* Top-center system / Pusher realtime indicator / class unlock / error toasts */}
      <div className="pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2">
        {/* Live Pusher WebSocket Status Pill in Co-op Multiplayer */}
        {mpMode === 'multiplayer' && mpRoomCode && (
          <div
            title={`Pusher WebSocket state: ${mpPusherState} • Sala ${mpRoomCode}`}
            className={`pointer-events-auto inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-bold backdrop-blur-md shadow-lg ${
              isRealtimeConnected
                ? 'border-emerald-400/50 bg-emerald-950/85 text-emerald-200'
                : 'border-amber-400/60 bg-amber-950/90 text-amber-200'
            }`}
          >
            {isRealtimeConnected ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  isRealtimeConnected
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-amber-400'
                }`}
              />
              {isRealtimeConnected
                ? 'Tempo Real'
                : isReconnecting
                ? 'Reconectando...'
                : 'Sem Pusher'}
            </span>
            <span className="font-mono text-[10px] opacity-75">
              #{mpRoomCode}
            </span>
            {!isRealtimeConnected && (
              <button
                type="button"
                onClick={() => void manualSync()}
                title="Sincronizar sala manualmente"
                className="ml-0.5 rounded-full bg-amber-400/20 p-1 text-amber-200 hover:bg-amber-400/35 transition"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
        {/* Co-op Permanent Class Unlock Pusher Banner */}
        {lastUnlockedClassBanner && (
          <div className="pointer-events-auto inline-flex items-center gap-2.5 rounded-2xl border-2 border-amber-400/80 bg-slate-950/94 px-5 py-2.5 text-xs font-bold text-amber-100 backdrop-blur-xl shadow-[0_0_32px_rgba(251,191,36,0.35)]">
            <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              Classe{' '}
              <strong className="text-amber-300">
                {lastUnlockedClassBanner.className}
              </strong>{' '}
              desbloqueada permanentemente para{' '}
              {lastUnlockedClassBanner.unlockedForUsernames
                .map((u) => `@${u}`)
                .join(', ')}
              !
            </span>
            <button
              type="button"
              onClick={clearUnlockedClassBanner}
              className="rounded p-0.5 text-amber-300 hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Discrete "Progresso salvo" toast */}
        {saveToastMessage && (
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-slate-950/88 px-4 py-1.5 text-xs font-semibold text-emerald-200 backdrop-blur-md shadow-xl">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            {saveToastMessage}
          </div>
        )}

        {/* Network / NeonDB / Multiplayer error toast during active gameplay */}
        {activeError && screen !== 'menu' && (
          <div className="pointer-events-auto inline-flex items-center gap-2.5 rounded-xl border border-rose-500/55 bg-rose-950/94 px-4 py-2 text-xs font-semibold text-rose-100 backdrop-blur-md shadow-2xl max-w-md">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{activeError}</span>
            <button
              type="button"
              onClick={() => {
                clearError();
                clearMpError();
              }}
              className="rounded p-0.5 text-rose-300 hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Top-right Loot, Recipe & Exclusive Item Notification Stack */}
      {lootToasts.length > 0 && (
        <div className="pointer-events-none fixed top-20 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
          {lootToasts.map((toast) => {
            const isExclusive = toast.kind === 'exclusive';
            const isRecipe = toast.kind === 'recipe';

            const frameClass = isExclusive
              ? 'border-amber-400/80 bg-gradient-to-br from-amber-950/95 via-slate-950/95 to-yellow-950/92 shadow-[0_0_28px_rgba(251,191,36,0.35)]'
              : isRecipe
                ? 'border-purple-400/60 bg-gradient-to-br from-purple-950/92 via-slate-950/94 to-indigo-950/92 shadow-[0_0_22px_rgba(168,85,247,0.28)]'
                : 'border-emerald-400/45 bg-slate-950/92 shadow-xl';

            const iconBg = isExclusive
              ? 'bg-amber-400/20 text-amber-300 border-amber-300/50'
              : isRecipe
                ? 'bg-purple-400/20 text-purple-200 border-purple-300/40'
                : 'bg-emerald-400/15 text-emerald-300 border-emerald-400/35';

            return (
              <div
                key={toast.id}
                className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 backdrop-blur-xl transition-all ${frameClass}`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${iconBg}`}
                >
                  {isExclusive ? (
                    <Star className="h-4 w-4 fill-amber-300 text-amber-300" />
                  ) : isRecipe ? (
                    <BookOpen className="h-4 w-4" />
                  ) : (
                    <Package className="h-4 w-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  {toast.badge && (
                    <div
                      className={`mb-0.5 inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider uppercase ${
                        isExclusive
                          ? 'bg-amber-400/25 text-amber-200 border border-amber-300/45'
                          : 'bg-purple-400/25 text-purple-200 border border-purple-300/40'
                      }`}
                    >
                      {toast.badge}
                    </div>
                  )}
                  <div
                    className={`truncate text-xs font-bold ${
                      isExclusive
                        ? 'text-amber-100'
                        : isRecipe
                          ? 'text-purple-100'
                          : 'text-emerald-100'
                    }`}
                  >
                    {toast.title}
                  </div>
                  {toast.subtitle && (
                    <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-300">
                      {toast.subtitle}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissLootToast(toast.id)}
                  className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                  aria-label="Fechar notificação"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

export default ToastBanner;
