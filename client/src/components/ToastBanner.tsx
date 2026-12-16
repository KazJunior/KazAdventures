import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Crown,
  Loader2,
  LogOut,
  Package,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Star,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { getHeroControllerId } from '@shared/types';
import { useAuthStore } from '../store/authStore';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';

export function ToastBanner() {
  const authUser = useAuthStore((s) => s.user);
  const saveToastMessage = useBattleStore((s) => s.saveToastMessage);
  const errorMessage = useBattleStore((s) => s.errorMessage);
  const lootToasts = useBattleStore((s) => s.lootToasts);
  const dismissLootToast = useBattleStore((s) => s.dismissLootToast);
  const screen = useBattleStore((s) => s.screen);
  const allies = useBattleStore((s) => s.allies);
  const clearError = useBattleStore((s) => s.clearError);

  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoom = useMultiplayerStore((s) => s.room);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const mpRoomCode = useMultiplayerStore((s) => s.roomCode);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const mpIsHost = useMultiplayerStore((s) => s.isHost);
  const mpBusy = useMultiplayerStore((s) => s.isBusy);
  const mpConnectionStatus = useMultiplayerStore((s) => s.connectionStatus);
  const mpPusherState = useMultiplayerStore((s) => s.pusherState);
  const mpErrorMessage = useMultiplayerStore((s) => s.errorMessage);
  const clearMpError = useMultiplayerStore((s) => s.clearError);
  const manualSync = useMultiplayerStore((s) => s.manualSync);
  const roomPausedNotice = useMultiplayerStore((s) => s.roomPausedNotice);
  const clearRoomPausedNotice = useMultiplayerStore(
    (s) => s.clearRoomPausedNotice
  );
  const pauseRoomForAll = useMultiplayerStore((s) => s.pauseRoomForAll);
  const leaveWithoutAbandoning = useMultiplayerStore(
    (s) => s.leaveWithoutAbandoning
  );
  const markMemberAbsent = useMultiplayerStore((s) => s.markMemberAbsent);
  const delegateHero = useMultiplayerStore((s) => s.delegateHero);
  const lastUnlockedClassBanner = useMultiplayerStore(
    (s) => s.lastUnlockedClassBanner
  );
  const clearUnlockedClassBanner = useMultiplayerStore(
    (s) => s.clearUnlockedClassBanner
  );

  const [groupPopoverOpen, setGroupPopoverOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [actingPlayerId, setActingPlayerId] = useState<string | null>(null);
  const [delegatingHeroId, setDelegatingHeroId] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState<'leave' | 'pause' | null>(
    null
  );

  const effectiveMyId = myPlayerId ?? authUser?.id ?? null;
  const activeError =
    errorMessage || (mpMode === 'multiplayer' ? mpErrorMessage : null);
  const isRealtimeConnected = mpConnectionStatus === 'connected';
  const isReconnecting = mpConnectionStatus === 'reconnecting';
  const isActiveMatch =
    mpMode === 'multiplayer' &&
    Boolean(mpRoomCode) &&
    mpRoom?.status === 'in_progress';

  const presentMembers = mpMembers.filter((m) => m.isPresent ?? true);
  const absentHeroes = allies.filter((h) => {
    if (!h.ownerPlayerId) return false;
    const owner = mpMembers.find((m) => m.playerId === h.ownerPlayerId);
    return Boolean(owner && !(owner.isPresent ?? true));
  });

  const handleMarkAbsent = async (playerId: string) => {
    sound.playClick();
    setActingPlayerId(playerId);
    try {
      await markMemberAbsent(playerId);
    } finally {
      setActingPlayerId(null);
    }
  };

  const handleQuickDelegate = async (heroId: string, newControllerId: string) => {
    sound.playClick();
    setDelegatingHeroId(heroId);
    try {
      await delegateHero(heroId, newControllerId);
    } finally {
      setDelegatingHeroId(null);
    }
  };

  const handleLeaveWithoutAbandoning = async () => {
    sound.playClick();
    setSavingAction('leave');
    try {
      const ok = await leaveWithoutAbandoning();
      if (ok) {
        setSaveModalOpen(false);
        setGroupPopoverOpen(false);
      }
    } finally {
      setSavingAction(null);
    }
  };

  const handlePauseForAll = async () => {
    sound.playClick();
    setSavingAction('pause');
    try {
      const ok = await pauseRoomForAll();
      if (ok) {
        setSaveModalOpen(false);
        setGroupPopoverOpen(false);
      }
    } finally {
      setSavingAction(null);
    }
  };

  return (
    <>
      {/* Top-center system / Pusher realtime indicator / Multiplayer Group & Save controls */}
      <div className="pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 max-w-[calc(100vw-1rem)]">
        {/* Live Pusher WebSocket Status Pill + In-Match Group & Save/Exit Controls */}
        {mpMode === 'multiplayer' && mpRoomCode && (
          <div className="pointer-events-auto relative flex flex-wrap items-center justify-center gap-1.5">
            <div
              title={`Pusher WebSocket state: ${mpPusherState} • Sala ${mpRoomCode}`}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-bold backdrop-blur-md shadow-lg ${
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

            {isActiveMatch && (
              <>
                {/* Group Online Status & Host Delegation Popover Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setGroupPopoverOpen((prev) => !prev);
                    setSaveModalOpen(false);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold backdrop-blur-md shadow-lg transition ${
                    groupPopoverOpen
                      ? 'border-sky-300/80 bg-sky-900/90 text-sky-100'
                      : 'border-sky-400/45 bg-slate-950/85 text-sky-200 hover:border-sky-300/75 hover:bg-slate-900/90'
                  }`}
                >
                  <Users className="h-3.5 w-3.5 text-sky-300" />
                  👥 Grupo ({presentMembers.length}/{mpMembers.length} online)
                </button>

                {/* Save / Leave Mini-Modal Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setSaveModalOpen(true);
                    setGroupPopoverOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-slate-950/85 px-3 py-1 text-[11px] font-bold text-amber-200 backdrop-blur-md shadow-lg hover:border-amber-300 hover:bg-amber-950/60 transition"
                >
                  <Save className="h-3.5 w-3.5 text-amber-300" />
                  💾 Salvar / Sair
                </button>
              </>
            )}

            {/* Group Popover Panel */}
            {isActiveMatch && groupPopoverOpen && (
              <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,24rem)] rounded-2xl border border-sky-400/45 bg-slate-950/96 p-4 text-left backdrop-blur-xl shadow-2xl shadow-black/90">
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-white/10">
                  <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-sky-200">
                    <Users className="h-4 w-4 text-sky-400" />
                    Grupo da Expedição ({presentMembers.length}/
                    {mpMembers.length})
                  </div>
                  <button
                    type="button"
                    onClick={() => setGroupPopoverOpen(false)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Members List */}
                <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                  {mpMembers.map((m) => {
                    const isPresent = m.isPresent ?? true;
                    const isMemberHost = m.playerId === mpRoom?.hostPlayerId;
                    const isMe = m.playerId === effectiveMyId;
                    const controlledHeroes = allies.filter((h) => {
                      const ctrlId = getHeroControllerId(h);
                      if (ctrlId) return ctrlId === m.playerId;
                      return isMemberHost;
                    });
                    const isMarkingThis = actingPlayerId === m.playerId;

                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl border px-3 py-2 ${
                          isPresent
                            ? 'border-emerald-400/30 bg-emerald-950/20'
                            : 'border-white/10 bg-slate-900/70 opacity-80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100 min-w-0">
                            <span>{isPresent ? '🟢' : '⚪'}</span>
                            <span className="truncate">
                              @{m.username}
                              {isMe ? ' (Você)' : ''}
                            </span>
                            {isMemberHost && (
                              <Crown className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-[10px] font-bold ${
                                isPresent
                                  ? 'text-emerald-300'
                                  : 'text-slate-400'
                              }`}
                            >
                              {isPresent ? 'Online' : 'Ausente'}
                            </span>
                            {mpIsHost && isPresent && !isMe && (
                              <button
                                type="button"
                                disabled={mpBusy || isMarkingThis}
                                onClick={() => void handleMarkAbsent(m.playerId)}
                                title="Marcar jogador como ausente caso tenha caído ou fechado o navegador"
                                className="inline-flex items-center gap-1 rounded-md border border-rose-400/45 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30 transition disabled:opacity-45"
                              >
                                {isMarkingThis ? (
                                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                ) : (
                                  <UserMinus className="h-2.5 w-2.5" />
                                )}
                                Marcar Ausente
                              </button>
                            )}
                          </div>
                        </div>

                        {controlledHeroes.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {controlledHeroes.map((h) => {
                              const isDelegated =
                                h.ownerPlayerId && h.ownerPlayerId !== m.playerId;
                              return (
                                <span
                                  key={h.id}
                                  className={`rounded border px-1.5 py-0.5 text-[9.5px] font-semibold ${
                                    isDelegated
                                      ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                                      : 'border-white/10 bg-slate-950/75 text-slate-300'
                                  }`}
                                >
                                  {h.evolutionName ?? h.className} Nv.{h.level}
                                  {isDelegated && h.ownerUsername
                                    ? ` (de @${h.ownerUsername})`
                                    : ''}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Host Quick Reassignment for Absent Owners' Heroes */}
                {mpIsHost && absentHeroes.length > 0 && presentMembers.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-white/10">
                    <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300 mb-2">
                      <Shield className="h-3.5 w-3.5" />
                      Delegar Heróis de Jogadores Ausentes
                    </div>
                    <div className="space-y-1.5">
                      {absentHeroes.map((hero) => {
                        const ctrlId =
                          getHeroControllerId(hero) ??
                          mpRoom?.hostPlayerId ??
                          presentMembers[0].playerId;
                        const isDelegatingThis = delegatingHeroId === hero.id;
                        return (
                          <div
                            key={`quick-del-${hero.id}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-950/25 px-2.5 py-1.5"
                          >
                            <div className="min-w-0 text-[11px]">
                              <span className="font-bold text-amber-100">
                                {hero.evolutionName ?? hero.className}
                              </span>{' '}
                              <span className="text-slate-400">
                                (@{hero.ownerUsername})
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {isDelegatingThis && (
                                <Loader2 className="h-3 w-3 animate-spin text-amber-300" />
                              )}
                              <select
                                aria-label={`Reatribuir ${hero.name}`}
                                disabled={mpBusy || isDelegatingThis}
                                value={ctrlId}
                                onChange={(e) =>
                                  void handleQuickDelegate(
                                    hero.id,
                                    e.target.value
                                  )
                                }
                                className="rounded-md border border-amber-400/45 bg-slate-950 px-2 py-1 text-[10.5px] font-bold text-amber-100 focus:outline-none disabled:opacity-50"
                              >
                                {presentMembers.map((pm) => (
                                  <option key={pm.playerId} value={pm.playerId}>
                                    @{pm.username}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Room Paused / Saved Multiplayer Toast (visible even on TitleScreen!) */}
        {roomPausedNotice && (
          <div className="pointer-events-auto inline-flex items-center gap-2.5 rounded-2xl border border-amber-400/65 bg-slate-950/94 px-4 py-2.5 text-xs font-bold text-amber-100 backdrop-blur-xl shadow-2xl max-w-lg">
            <span>{roomPausedNotice}</span>
            <button
              type="button"
              onClick={clearRoomPausedNotice}
              className="rounded p-0.5 text-amber-300 hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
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

      {/* Save / Pause / Leave Without Abandoning Mini-Modal */}
      {isActiveMatch && saveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-amber-400/45 bg-slate-950/96 shadow-2xl shadow-black/95">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-gradient-to-r from-amber-500/20 via-slate-900 to-sky-950/40 px-5 py-4">
              <div className="flex items-center gap-2">
                <Save className="h-4 w-4 text-amber-300" />
                <h3 className="font-display text-base font-black text-amber-100">
                  Salvar ou Sair da Partida
                </h3>
              </div>
              <button
                type="button"
                disabled={Boolean(savingAction)}
                onClick={() => setSaveModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5">
              <div className="rounded-xl border border-sky-400/35 bg-sky-950/25 p-3.5">
                <div className="text-xs font-bold text-sky-100 mb-1">
                  Sair e Deixar o Grupo Continuar
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed mb-3">
                  O Host assumirá temporariamente o controle do seu herói para o
                  grupo não travar. Você poderá voltar depois usando o código{' '}
                  <strong className="font-mono text-amber-200">
                    {mpRoomCode}
                  </strong>{' '}
                  ou pela lista de Aventuras Salvas.
                </p>
                <button
                  type="button"
                  disabled={mpBusy || Boolean(savingAction)}
                  onClick={() => void handleLeaveWithoutAbandoning()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-sky-400/60 bg-sky-500/20 px-4 py-2.5 text-xs font-black text-sky-100 hover:bg-sky-400 hover:text-slate-950 transition disabled:opacity-50"
                >
                  {savingAction === 'leave' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogOut className="h-4 w-4" />
                  )}
                  Sair e Deixar o Grupo Continuar
                </button>
              </div>

              {mpIsHost && (
                <div className="rounded-xl border border-amber-400/45 bg-amber-950/25 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-100 mb-1">
                    <Crown className="h-3.5 w-3.5 text-amber-300" />
                    Salvar e Pausar para Todos (Host)
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed mb-3">
                    Salva o estado exato da expedição no NeonDB e retorna todos
                    os jogadores ao menu inicial para retomarem juntos outro dia.
                  </p>
                  <button
                    type="button"
                    disabled={mpBusy || Boolean(savingAction)}
                    onClick={() => void handlePauseForAll()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-400 to-amber-500 px-4 py-2.5 text-xs font-black text-slate-950 shadow hover:brightness-110 transition disabled:opacity-50"
                  >
                    {savingAction === 'pause' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    💾 Salvar e Pausar para Todos
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={Boolean(savingAction)}
                onClick={() => setSaveModalOpen(false)}
                className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 transition"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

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
