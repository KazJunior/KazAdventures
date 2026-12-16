import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Compass,
  Copy,
  Crosshair,
  FolderOpen,
  Heart,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Play,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import type { RoomStatus } from '@shared/types';
import { HERO_CLASSES } from '../data/gameData';
import { useAuthStore } from '../store/authStore';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';

function formatSavedTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Save recente';
  try {
    const dt = new Date(iso);
    return dt.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Save recente';
  }
}

function getSavedStatusBadge(status: RoomStatus): {
  label: string;
  className: string;
} {
  if (status === 'paused') {
    return {
      label: 'Pausada',
      className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
    };
  }
  if (status === 'resume_lobby') {
    return {
      label: 'Aguardando Grupo',
      className: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
    };
  }
  return {
    label: 'Em Andamento',
    className: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  };
}

function ClassIcon({ name, className }: { name: string; className?: string }) {
  if (name === 'Cavaleiro') return <Shield className={className} />;
  if (name === 'Curandeiro') return <Heart className={className} />;
  if (name === 'Arqueira') return <Crosshair className={className} />;
  return <Wand2 className={className} />;
}

export function TitleScreen() {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const restoringSession = useAuthStore((s) => s.restoringSession);
  const activeRunSummary = useAuthStore((s) => s.activeRunSummary);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const logout = useAuthStore((s) => s.logout);

  const isBusy = useBattleStore((s) => s.isBusy);
  const errorMessage = useBattleStore((s) => s.errorMessage);
  const goToPartySetup = useBattleStore((s) => s.goToPartySetup);
  const resumeActiveRun = useBattleStore((s) => s.resumeActiveRun);
  const openLeaderboard = useBattleStore((s) => s.openLeaderboard);
  const returnToMenu = useBattleStore((s) => s.returnToMenu);

  const mpBusy = useMultiplayerStore((s) => s.isBusy);
  const mpError = useMultiplayerStore((s) => s.errorMessage);
  const clearMpError = useMultiplayerStore((s) => s.clearError);
  const savedRooms = useMultiplayerStore((s) => s.savedRooms);
  const fetchSavedRooms = useMultiplayerStore((s) => s.fetchSavedRooms);
  const reopenSavedRoom = useMultiplayerStore((s) => s.reopenSavedRoom);
  const createRoom = useMultiplayerStore((s) => s.createRoom);
  const joinRoom = useMultiplayerStore((s) => s.joinRoom);
  const setPendingJoinCode = useMultiplayerStore((s) => s.setPendingJoinCode);
  const resetToSolo = useMultiplayerStore((s) => s.resetToSolo);

  const [muted, setMuted] = useState(() => sound.isMuted());
  const [guideOpen, setGuideOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [joinCodeOpen, setJoinCodeOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [reopeningCode, setReopeningCode] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated && user) {
      void fetchSavedRooms();
    }
  }, [isAuthenticated, user, fetchSavedRooms]);

  const handleReopenSavedRoom = async (code: string) => {
    sound.playClick();
    clearMpError();
    setReopeningCode(code);
    try {
      await reopenSavedRoom(code);
    } finally {
      setReopeningCode(null);
    }
  };

  const handleCopySavedCode = async (code: string) => {
    sound.playClick();
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleToggleMute = () => {
    const nextMuted = sound.toggleMute();
    setMuted(nextMuted);
  };

  const handlePrimaryPlay = () => {
    sound.playClick();
    resetToSolo();
    if (!isAuthenticated) {
      openAuthModal('login', 'play');
      return;
    }
    goToPartySetup();
  };

  const handleContinueJourney = async () => {
    sound.playClick();
    resetToSolo();
    await resumeActiveRun();
  };

  const handleNewExpedition = () => {
    sound.playClick();
    resetToSolo();
    if (!isAuthenticated) {
      openAuthModal('login', 'setup');
      return;
    }
    goToPartySetup();
  };

  const handleCreateCoopRoom = async () => {
    sound.playClick();
    clearMpError();
    if (!isAuthenticated) {
      openAuthModal('login', 'create_room');
      return;
    }
    await createRoom();
  };

  const handleJoinCoopSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.trim().toUpperCase();
    if (cleaned.length < 4) return;
    sound.playClick();
    clearMpError();
    if (!isAuthenticated) {
      setPendingJoinCode(cleaned);
      openAuthModal('login', 'join_room');
      return;
    }
    await joinRoom(cleaned);
  };

  const handleLogout = () => {
    sound.playClick();
    resetToSolo();
    logout();
    returnToMenu();
  };

  return (
    <div className="relative z-10 flex min-h-screen w-full flex-col justify-between overflow-x-hidden">
      {/* Soft cinematic radial + bottom dark vignette letting the 3D forest breathe */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(6, 15, 13, 0.08) 0%, rgba(4, 10, 12, 0.56) 62%, rgba(2, 6, 10, 0.88) 100%)',
        }}
      />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-64 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />

      {/* ================================================================= */}
      {/* TOP BAR: Profile / Auth Pill + Discreet Audio Toggle              */}
      {/* ================================================================= */}
      <header className="relative z-20 flex items-center justify-end gap-2.5 p-5 sm:px-8 sm:pt-6">
        {restoringSession ? (
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/65 px-4 py-2 text-xs text-slate-300 backdrop-blur-md">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            Restaurando sessão...
          </div>
        ) : isAuthenticated && user ? (
          <div className="flex items-center gap-2 rounded-full border border-emerald-400/30 bg-slate-950/72 pl-2 pr-2 py-1.5 backdrop-blur-md shadow-xl">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500/30 to-amber-500/25 border border-emerald-400/50 text-emerald-200">
              <User className="h-3.5 w-3.5" />
            </div>
            <span className="pr-1.5 text-xs font-bold text-slate-100">
              @{user.username}
            </span>
            <span className="h-4 w-px bg-white/12" />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 transition"
            >
              <LogOut className="h-3 w-3" />
              Sair
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              openAuthModal('login', 'none');
            }}
            className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-slate-950/72 px-4 py-2 text-xs font-bold text-emerald-100 backdrop-blur-md shadow-xl hover:border-amber-300/70 hover:bg-slate-900/90 transition"
          >
            <LogIn className="h-3.5 w-3.5 text-emerald-300" />
            Entrar / Criar Conta
          </button>
        )}

        <button
          type="button"
          onClick={handleToggleMute}
          title={muted ? 'Ativar áudio' : 'Silenciar áudio'}
          className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md shadow-xl transition ${
            muted
              ? 'border-rose-400/40 bg-rose-950/60 text-rose-300 hover:bg-rose-900/70'
              : 'border-white/15 bg-slate-950/72 text-slate-200 hover:border-emerald-400/50 hover:text-emerald-200'
          }`}
        >
          {muted ? (
            <VolumeX className="h-4 w-4" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
        </button>
      </header>

      {/* ================================================================= */}
      {/* CENTER HEROIC LOGO & PRIMARY ACTIONS (No Heavy Card!)             */}
      {/* ================================================================= */}
      <section className="relative z-20 flex flex-1 flex-col items-center justify-center px-6 text-center -mt-6">
        <div className="mb-3 inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.3em] text-emerald-300/85 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          RPG Roguelike por Turnos
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
        </div>

        <h1
          className="font-display text-5xl sm:text-6xl md:text-7xl font-black tracking-[0.08em] text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-300 to-emerald-400 select-none"
          style={{
            filter:
              'drop-shadow(0 6px 28px rgba(16, 185, 129, 0.35)) drop-shadow(0 2px 10px rgba(0, 0, 0, 0.95))',
          }}
        >
          KAZADVENTURES
        </h1>

        <p className="mt-3 max-w-xl text-sm sm:text-base font-medium text-slate-200/92 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
          Aventura Roguelike Tática nas Terras Sombrias
        </p>

        {(errorMessage || mpError) && (
          <div className="mt-5 max-w-md rounded-xl border border-rose-500/50 bg-rose-950/85 px-4 py-2 text-xs text-rose-200 backdrop-blur-md shadow-xl">
            {mpError ?? errorMessage}
          </div>
        )}

        {/* Primary Solo Action Area */}
        <div className="mt-8 flex flex-col items-center gap-3 w-full max-w-md">
          {isAuthenticated && activeRunSummary ? (
            <>
              <button
                type="button"
                disabled={isBusy || mpBusy}
                onClick={() => void handleContinueJourney()}
                className="group w-full flex flex-col items-center justify-center rounded-2xl border border-emerald-300/60 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 px-8 py-3.5 text-slate-950 shadow-[0_0_36px_rgba(16,185,129,0.42)] hover:brightness-110 active:scale-[0.99] transition disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-2.5 font-display text-lg font-black tracking-wide">
                  {isBusy ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Play className="h-5 w-5 fill-slate-950" />
                  )}
                  Continuar Jornada
                </span>
                <span className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-bold text-slate-900/85">
                  <Compass className="h-3.5 w-3.5" />
                  Ato {activeRunSummary.currentAct ?? 1} • {activeRunSummary.biome} •{' '}
                  {activeRunSummary.currentStage}/{activeRunSummary.maxStages}
                </span>
              </button>

              <button
                type="button"
                disabled={isBusy || mpBusy}
                onClick={handleNewExpedition}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-slate-950/68 px-6 py-2.5 text-sm font-bold text-slate-100 backdrop-blur-md hover:border-amber-400/65 hover:bg-slate-900/85 hover:text-amber-200 transition"
              >
                <Swords className="h-4 w-4 text-amber-300" />
                Nova Expedição Solo
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isBusy || mpBusy || restoringSession}
              onClick={handlePrimaryPlay}
              className="group w-full inline-flex items-center justify-center gap-3 rounded-2xl border border-amber-200/70 bg-gradient-to-r from-amber-500 via-orange-400 to-amber-500 px-10 py-3.5 font-display text-xl font-black tracking-wider text-slate-950 shadow-[0_0_40px_rgba(245,158,11,0.45)] hover:brightness-110 hover:scale-[1.01] active:scale-[0.99] transition disabled:opacity-60"
            >
              <Play className="h-5 w-5 fill-slate-950 transition-transform group-hover:translate-x-0.5" />
              JOGAR SOLO
            </button>
          )}

          {/* Highlighted Co-op Multiplayer Block (Up to 4 Players) */}
          <div className="mt-2 w-full rounded-2xl border border-sky-400/35 bg-slate-950/76 p-3.5 backdrop-blur-xl shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-2.5 px-0.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-sky-200">
                <Users className="h-3.5 w-3.5 text-sky-400" />
                Multiplayer Cooperativo
              </span>
              <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                Até 4 Jogadores
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBusy || mpBusy || restoringSession}
                onClick={() => void handleCreateCoopRoom()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-300/50 bg-gradient-to-r from-sky-500/25 to-emerald-500/25 px-3 py-2.5 text-xs font-extrabold text-sky-100 hover:border-sky-300 hover:from-sky-500/35 hover:to-emerald-500/35 transition disabled:opacity-50"
              >
                {mpBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Users className="h-3.5 w-3.5 text-sky-300" />
                )}
                Criar Grupo
              </button>

              <button
                type="button"
                disabled={isBusy || mpBusy || restoringSession}
                onClick={() => {
                  sound.playClick();
                  clearMpError();
                  setJoinCodeOpen((prev) => !prev);
                }}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition disabled:opacity-50 ${
                  joinCodeOpen
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                    : 'border-white/15 bg-white/5 text-slate-100 hover:border-amber-400/55 hover:text-amber-200'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-300" />
                Entrar com Código
              </button>
            </div>

            {joinCodeOpen && (
              <form
                onSubmit={(e) => void handleJoinCoopSubmit(e)}
                className="mt-2.5 flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={6}
                  value={joinCodeInput}
                  onChange={(e) =>
                    setJoinCodeInput(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                    )
                  }
                  placeholder="EX: K7M4P9"
                  autoFocus
                  className="flex-1 rounded-xl border border-amber-400/45 bg-slate-900/90 px-3 py-2 font-mono text-sm font-black uppercase tracking-[0.22em] text-amber-100 placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={mpBusy || joinCodeInput.trim().length < 4}
                  className="rounded-xl border border-amber-300/60 bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-110 transition disabled:opacity-45"
                >
                  {mpBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'Entrar'
                  )}
                </button>
              </form>
            )}
          </div>

          {/* Saved Multiplayer Adventures Section */}
          {isAuthenticated && savedRooms.length > 0 && (
            <div className="mt-2 w-full rounded-2xl border border-amber-400/40 bg-slate-950/82 p-3.5 text-left backdrop-blur-xl shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-2.5 px-0.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-amber-200">
                  <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
                  📂 Continuar Aventura Multiplayer
                </span>
                <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                  {savedRooms.length}
                </span>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                {savedRooms.map((sr) => {
                  const badge = getSavedStatusBadge(sr.status);
                  const summary = sr.saveSummaryJson;
                  const onlineCount = sr.members.filter((m) => m.isPresent).length;
                  const isThisReopening = reopeningCode === sr.code;
                  const isCopied = copiedCode === sr.code;

                  return (
                    <div
                      key={sr.code}
                      className="rounded-xl border border-white/12 bg-slate-900/85 p-3 transition hover:border-amber-400/45"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-black tracking-[0.14em] text-amber-200">
                            {sr.code}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          {formatSavedTimestamp(sr.savedAt ?? sr.updatedAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold text-slate-200 mb-1.5">
                        <span className="inline-flex items-center gap-1 text-emerald-200">
                          <Compass className="h-3 w-3 text-emerald-400" />
                          {summary
                            ? `Ato ${summary.act} • ${summary.biome}`
                            : 'Expedição Cooperativa'}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {onlineCount}/{sr.members.length} online
                        </span>
                      </div>

                      {summary && summary.heroSummaries.length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-2.5">
                          {summary.heroSummaries.map((h, idx) => (
                            <span
                              key={`${sr.code}-h-${idx}`}
                              className="rounded-md border border-white/10 bg-slate-950/75 px-1.5 py-0.5 text-[10px] text-slate-300"
                            >
                              <strong className="text-slate-100">
                                {h.evolutionName ?? h.className}
                              </strong>{' '}
                              Nv.{h.level}{' '}
                              <span className="text-slate-400">
                                (@{h.ownerUsername})
                              </span>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={mpBusy || isBusy}
                          onClick={() => void handleReopenSavedRoom(sr.code)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 px-3 py-1.5 text-xs font-black text-slate-950 shadow hover:brightness-110 transition disabled:opacity-50"
                        >
                          {isThisReopening ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Play className="h-3.5 w-3.5 fill-slate-950" />
                          )}
                          ▶ Continuar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopySavedCode(sr.code)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-amber-400/50 hover:text-amber-200 transition"
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copiar Código
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ================================================================= */}
      {/* BOTTOM BAR: Compact Secondary Buttons + Discreet v1.0 Tag         */}
      {/* ================================================================= */}
      <footer className="relative z-20 flex flex-col sm:flex-row items-center justify-between gap-4 px-6 pb-6 pt-4">
        <span className="font-mono text-[11px] font-semibold text-slate-400/70 select-none sm:w-32">
          v1.0
        </span>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              void openLeaderboard();
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-slate-950/68 px-4 py-2 text-xs font-bold text-slate-200 backdrop-blur-md hover:border-amber-400/55 hover:text-amber-200 hover:bg-slate-900/85 transition"
          >
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            Ranking
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setGuideOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-slate-950/68 px-4 py-2 text-xs font-bold text-slate-200 backdrop-blur-md hover:border-emerald-400/55 hover:text-emerald-200 hover:bg-slate-900/85 transition"
          >
            <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
            Guia / Classes
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setSettingsOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-slate-950/68 px-4 py-2 text-xs font-bold text-slate-200 backdrop-blur-md hover:border-sky-400/55 hover:text-sky-200 hover:bg-slate-900/85 transition"
          >
            <Settings className="h-3.5 w-3.5 text-sky-400" />
            Configurações
          </button>
        </div>

        <div className="hidden sm:block sm:w-32" />
      </footer>

      {/* ================================================================= */}
      {/* QUICK GUIDE / CLASSES MODAL                                       */}
      {/* ================================================================= */}
      {guideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 py-6 backdrop-blur-md overflow-y-auto">
          <div className="w-full max-w-2xl my-auto overflow-hidden rounded-2xl border border-emerald-400/25 bg-slate-950/94 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 bg-gradient-to-r from-emerald-500/15 to-amber-500/10">
              <div className="flex items-center gap-2.5">
                <BookOpen className="h-5 w-5 text-emerald-300" />
                <h2 className="font-display text-lg font-bold text-slate-100">
                  Guia do Aventureiro & Classes
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setGuideOpen(false);
                }}
                className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-400 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-6 max-h-[72vh] overflow-y-auto">
              {/* Tactical Mechanics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-sky-400/25 bg-sky-950/25 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300 mb-1">
                    <Sparkles className="h-3.5 w-3.5" /> Ação Foco
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Reduz em <strong>40%</strong> todo dano recebido até o
                    próximo turno do herói e restaura <strong>+2 Mana</strong>.
                    Essencial contra ataques carregados do Chefe!
                  </p>
                </div>

                <div className="rounded-xl border border-amber-400/25 bg-amber-950/25 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 mb-1">
                    <Clock className="h-3.5 w-3.5" /> Cooldowns
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Habilidades especiais entram em recarga por 1 a 3 turnos.
                    Ataques básicos (0 Mana) nunca têm recarga e todas as skills
                    resetam ao iniciar um novo estágio.
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/25 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 mb-1">
                    <Compass className="h-3.5 w-3.5" /> Eventos & Marcos
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Escolhas pós-combate criam consequências reais até o Chefe
                    (8/8). Suba de nível para alocar atributos e desbloquear
                    skills épicas nos níveis 5, 10 e 15!
                  </p>
                </div>
              </div>

              {/* 4 Classes Summary */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  As 4 Classes Jogáveis
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {HERO_CLASSES.map((cls) => (
                    <div
                      key={cls.name}
                      className="rounded-xl border border-white/10 bg-slate-900/75 p-3.5"
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <span
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-slate-950/80"
                          style={{ color: cls.accentColor }}
                        >
                          <ClassIcon name={cls.name} className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="text-xs font-bold text-slate-100">
                            {cls.name}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {cls.role}
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-snug">
                        {cls.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* QUICK SETTINGS MODAL                                              */}
      {/* ================================================================= */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/15 bg-slate-950/94 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-sky-400" />
                <h2 className="font-display text-sm font-bold text-slate-100">
                  Configurações
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setSettingsOpen(false);
                }}
                className="rounded-lg border border-white/10 bg-white/5 p-1 text-slate-400 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5">
              <button
                type="button"
                onClick={handleToggleMute}
                className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                  muted
                    ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                    : 'border-emerald-400/40 bg-emerald-950/35 text-emerald-200'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {muted ? (
                    <VolumeX className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-emerald-400" />
                  )}
                  Efeitos Sonoros (Web Audio)
                </span>
                <span className="font-mono text-[10px] uppercase">
                  {muted ? 'Mudo' : 'Ativo'}
                </span>
              </button>

              {isAuthenticated && user && (
                <div className="rounded-xl border border-white/10 bg-slate-900/75 px-3.5 py-2.5 text-xs text-slate-300 flex items-center justify-between">
                  <span>
                    Sessão ativa:{' '}
                    <strong className="text-emerald-300">@{user.username}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false);
                      handleLogout();
                    }}
                    className="text-[11px] font-bold text-rose-300 hover:text-rose-200"
                  >
                    Sair
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default TitleScreen;
