import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clipboard,
  Clock,
  Crown,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type { HeroClassName } from '@shared/types';
import { getEvolutionsForBaseClass } from '@shared/data/evolutions';
import { HERO_CLASSES, getClassMeta } from '../data/gameData';
import { useAuthStore } from '../store/authStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';
import { ClassIcon, getUnlockHintForClass } from './ClassVisuals';

const MEMBER_ACCENT_STYLES = [
  'border-emerald-400/55 bg-emerald-950/60 text-emerald-200',
  'border-sky-400/55 bg-sky-950/60 text-sky-200',
  'border-amber-400/55 bg-amber-950/60 text-amber-200',
  'border-fuchsia-400/55 bg-fuchsia-950/60 text-fuchsia-200',
];

export function MultiplayerLobby() {
  const room = useMultiplayerStore((s) => s.room);
  const roomCode = useMultiplayerStore((s) => s.roomCode);
  const members = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const isHost = useMultiplayerStore((s) => s.isHost);
  const connectionStatus = useMultiplayerStore((s) => s.connectionStatus);
  const pusherConfigured = useMultiplayerStore((s) => s.pusherConfigured);
  const isBusy = useMultiplayerStore((s) => s.isBusy);
  const isSyncing = useMultiplayerStore((s) => s.isSyncing);
  const errorMessage = useMultiplayerStore((s) => s.errorMessage);
  const clearError = useMultiplayerStore((s) => s.clearError);
  const updateSelection = useMultiplayerStore((s) => s.updateSelection);
  const startRoomRun = useMultiplayerStore((s) => s.startRoomRun);
  const leaveRoom = useMultiplayerStore((s) => s.leaveRoom);
  const manualSync = useMultiplayerStore((s) => s.manualSync);
  const getMaxClassesAllowed = useMultiplayerStore(
    (s) => s.getMaxClassesAllowed
  );

  const authUser = useAuthStore((s) => s.user);
  const unlockedClasses = useAuthStore((s) => s.unlockedClasses);
  const accountUnlockedClasses = authUser?.unlockedClasses ?? unlockedClasses;

  const [copied, setCopied] = useState(false);
  const [inspectedClass, setInspectedClass] =
    useState<HeroClassName>('Cavaleiro');

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(t);
  }, [copied]);

  if (!room || !roomCode) return null;

  const isClassUnlocked = (cls: (typeof HERO_CLASSES)[number]) =>
    cls.isStarter || accountUnlockedClasses.includes(cls.id);

  // Map classes chosen by OTHER members in the room so we can show "Escolhida por @Amigo"
  // even when that class is locked on the logged-in user's account!
  const pickedByTeammatesMap = new Map<HeroClassName, string[]>();
  for (const m of members) {
    if (m.playerId === myPlayerId) continue;
    for (const cls of m.selectedClassesJson ?? []) {
      const list = pickedByTeammatesMap.get(cls) ?? [];
      if (!list.includes(m.username)) {
        list.push(m.username);
      }
      pickedByTeammatesMap.set(cls, list);
    }
  }

  const myMember = members.find((m) => m.playerId === myPlayerId) ?? null;
  const myClasses: HeroClassName[] = myMember?.selectedClassesJson ?? [];
  const myReady = Boolean(myMember?.isReady);
  const maxAllowed = getMaxClassesAllowed();

  const inspectedMeta = getClassMeta(inspectedClass);
  const inspectedUnlocked = isClassUnlocked(inspectedMeta);
  const inspectedUnlockHint = getUnlockHintForClass(inspectedMeta.id);
  const inspectedEvolutions = getEvolutionsForBaseClass(inspectedMeta.id);

  const totalSelectedHeroes = members.reduce(
    (sum, m) => sum + (m.selectedClassesJson?.length ?? 0),
    0
  );

  const allMembersValidAndReady =
    members.length >= 1 &&
    members.every(
      (m) =>
        (m.selectedClassesJson?.length ?? 0) >= 1 &&
        (m.selectedClassesJson?.length ?? 0) <= maxAllowed &&
        m.isReady
    );

  const ruleMessage =
    members.length === 2
      ? 'Modo Dupla: cada jogador escolhe até 2 personagens'
      : members.length >= 3
      ? 'Grupo (3–4): cada jogador escolhe 1 personagem'
      : 'Sala Aberta (1/4): escolha até 4 personagens ou compartilhe o código para jogar em coop';

  const handleCopyCode = async () => {
    sound.playClick();
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const handleAddClass = (cls: HeroClassName) => {
    setInspectedClass(cls);
    const meta = getClassMeta(cls);
    if (!isClassUnlocked(meta)) {
      sound.playClick();
      return;
    }
    if (isBusy) return;
    sound.playClick();
    clearError();

    // If single-slot mode (3-4 players), clicking another class replaces directly for smooth UX!
    if (maxAllowed === 1) {
      if (myClasses[0] === cls) return;
      void updateSelection([cls], false);
      return;
    }

    if (myClasses.length >= maxAllowed) return;
    void updateSelection([...myClasses, cls], false);
  };

  const handleRemoveSlot = (index: number) => {
    if (isBusy) return;
    sound.playClick();
    clearError();
    const next = myClasses.filter((_, i) => i !== index);
    void updateSelection(next, false);
  };

  const handleToggleReady = () => {
    if (isBusy || myClasses.length === 0) return;
    sound.playClick();
    clearError();
    void updateSelection(myClasses, !myReady);
  };

  const handleStartMatch = () => {
    if (isBusy || !isHost || !allMembersValidAndReady) return;
    sound.playClick();
    void startRoomRun();
  };

  return (
    <div className="relative z-10 flex min-h-screen w-full flex-col justify-between p-4 sm:p-6">
      {/* Soft edge vignette keeping the center-top 3D forest showcase crystal clear */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(4, 10, 14, 0.78) 0%, rgba(4, 10, 14, 0.14) 28%, rgba(4, 10, 14, 0.18) 56%, rgba(3, 8, 12, 0.92) 100%)',
        }}
      />

      {/* ================================================================= */}
      {/* TOP HEADER: Room Code, Copy Button, Realtime Status & Player Count */}
      {/* ================================================================= */}
      <header className="relative z-20 mx-auto w-full max-w-6xl space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/25 bg-slate-950/78 px-4 py-3 backdrop-blur-xl shadow-2xl">
          {/* Room Code + Copy */}
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-300/80">
                Código da Sala Cooperativa
              </div>
              <div className="flex items-center gap-2.5 mt-0.5">
                <span className="font-mono text-2xl sm:text-3xl font-black tracking-[0.22em] text-amber-200 drop-shadow-[0_2px_10px_rgba(251,191,36,0.35)]">
                  {roomCode}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    copied
                      ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-100'
                      : 'border-amber-400/40 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Clipboard className="h-3.5 w-3.5 text-amber-300" />
                      Copiar Código
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Status: Pusher Connection + Player Counter + Dev Fallback Sync */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-semibold">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)] animate-pulse'
                    : connectionStatus === 'reconnecting'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-slate-500'
                }`}
              />
              <span
                className={
                  connectionStatus === 'connected'
                    ? 'text-emerald-200'
                    : connectionStatus === 'reconnecting'
                    ? 'text-amber-200'
                    : 'text-slate-400'
                }
              >
                {connectionStatus === 'connected'
                  ? 'Conectado'
                  : connectionStatus === 'reconnecting'
                  ? 'Reconectando...'
                  : 'Modo Manual'}
              </span>
            </div>

            {!pusherConfigured && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void manualSync()}
                title="VITE_PUSHER_KEY não configurada — clique para sincronizar manualmente"
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-950/65 px-3 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-900/80 transition disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-sky-300 ${
                    isSyncing ? 'animate-spin' : ''
                  }`}
                />
                Sincronizar
              </button>
            )}

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-950/60 px-3 py-1.5 text-xs font-bold text-emerald-100">
              <Users className="h-3.5 w-3.5 text-emerald-300" />
              Jogadores: {members.length}/4
            </div>
          </div>
        </div>

        {/* Dynamic Class-Limit Rule Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-950/55 px-4 py-2 text-xs text-amber-100 backdrop-blur-md shadow-lg">
          <span className="inline-flex items-center gap-2 font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            {ruleMessage}
          </span>
          <span className="font-mono text-[11px] text-amber-200/85">
            Heróis na Arena: {totalSelectedHeroes}/4
          </span>
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-rose-500/50 bg-rose-950/85 px-4 py-2 text-xs text-rose-100 backdrop-blur-md shadow-lg">
            {errorMessage}
          </div>
        )}
      </header>

      {/* Open Middle Space letting the 3D forest clearing + chosen hero models shine! */}
      <div className="min-h-[140px] sm:min-h-[190px] flex-1" />

      {/* ================================================================= */}
      {/* BOTTOM CONTROL DOCK: Members + 10-Class Picker + Inspector        */}
      {/* ================================================================= */}
      <section className="relative z-20 mx-auto w-full max-w-6xl space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* LEFT (4 cols): Room Members + Inspected Class Details */}
          <div className="lg:col-span-4 flex flex-col gap-3">
            {/* Room Members Panel */}
            <div className="rounded-2xl border border-white/12 bg-slate-950/84 p-3.5 backdrop-blur-xl shadow-2xl">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-emerald-300" />
                  Grupo ({members.length}/4)
                </h2>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                  Tempo Real
                </span>
              </div>

              <div className="space-y-1.5">
                {members.map((member, idx) => {
                  const memberIsHost = member.playerId === room.hostPlayerId;
                  const isMe = member.playerId === myPlayerId;
                  const accentStyle =
                    MEMBER_ACCENT_STYLES[idx % MEMBER_ACCENT_STYLES.length];

                  return (
                    <div
                      key={member.id}
                      className={`rounded-xl border p-2 transition ${
                        isMe
                          ? 'border-emerald-400/50 bg-emerald-950/35'
                          : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-black ${accentStyle}`}
                          >
                            {idx + 1}
                          </span>
                          <span className="text-xs font-bold text-slate-100 truncate">
                            @{member.username}
                          </span>
                          {memberIsHost && (
                            <Crown className="h-3 w-3 text-amber-300 shrink-0" />
                          )}
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold shrink-0 ${
                            member.isReady
                              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                              : 'border-amber-400/35 bg-amber-500/10 text-amber-200/85'
                          }`}
                        >
                          {member.isReady ? 'Pronto' : 'Escolhendo'}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        {member.selectedClassesJson.length === 0 ? (
                          <span className="text-[10px] italic text-slate-500">
                            Nenhum herói selecionado
                          </span>
                        ) : (
                          member.selectedClassesJson.map((cls, cIdx) => (
                            <span
                              key={`${member.id}-${cls}-${cIdx}`}
                              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200"
                            >
                              <ClassIcon
                                name={cls}
                                className="h-2.5 w-2.5 text-amber-300"
                              />
                              {cls}
                              {isMe && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRemoveSlot(cIdx)}
                                  className="ml-0.5 text-slate-400 hover:text-rose-300 transition"
                                  title="Remover classe"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              )}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}

                {Array.from({ length: Math.max(0, 4 - members.length) }).map(
                  (_, i) => (
                    <div
                      key={`empty-slot-${i}`}
                      className="rounded-xl border border-dashed border-white/10 bg-white/[0.015] px-2.5 py-1.5 text-[10px] text-slate-500 flex items-center justify-between"
                    >
                      <span>Vaga aberta</span>
                      <span className="font-mono text-[9.5px]">{roomCode}</span>
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Compact Inspector for Focused Class (with Unlock Hint & Evolution Preview) */}
            <div className="flex-1 rounded-2xl border border-white/12 bg-slate-950/86 p-3.5 backdrop-blur-xl shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-slate-900"
                    style={{
                      color: inspectedUnlocked
                        ? inspectedMeta.accentColor
                        : '#c084fc',
                    }}
                  >
                    <ClassIcon name={inspectedMeta.name} className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-slate-100 truncate">
                      {inspectedMeta.name}
                    </div>
                    <div className="text-[10px] font-semibold text-emerald-300 truncate">
                      {inspectedMeta.role}
                    </div>
                  </div>
                </div>
                {!inspectedUnlocked && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/50 bg-purple-950/70 px-2 py-0.5 text-[9.5px] font-bold text-purple-200">
                    <Lock className="h-2.5 w-2.5" /> Não desbloqueada
                  </span>
                )}
              </div>

              {!inspectedUnlocked && inspectedUnlockHint ? (
                <div className="mb-2 rounded-xl border border-purple-400/45 bg-purple-950/55 p-2.5 text-[11px] text-purple-100 leading-relaxed">
                  <div className="font-bold text-amber-200 mb-0.5 flex items-center gap-1">
                    <Lock className="h-3 w-3 text-purple-300" />
                    Pista de Desbloqueio
                  </div>
                  {inspectedUnlockHint}
                </div>
              ) : (
                <p className="text-[11px] text-slate-300 leading-snug mb-2">
                  {inspectedMeta.description}
                </p>
              )}

              {inspectedEvolutions.length >= 2 && (
                <div className="mb-2 flex flex-wrap items-center gap-1 rounded-lg border border-amber-400/25 bg-amber-950/25 px-2 py-1 text-[10px] text-amber-100">
                  <Sparkles className="h-3 w-3 text-amber-300 shrink-0" />
                  <span className="text-slate-300">Evolui para:</span>
                  <strong className="text-amber-200">
                    {inspectedEvolutions[0].name}
                  </strong>
                  <span className="text-slate-400">ou</span>
                  <strong className="text-amber-200">
                    {inspectedEvolutions[1].name}
                  </strong>
                </div>
              )}

              <div className="space-y-1">
                {inspectedMeta.skills.slice(0, 4).map((sk) => (
                  <div
                    key={sk.id}
                    className="flex items-center justify-between gap-2 rounded bg-slate-900/75 px-2 py-1 text-[10px]"
                  >
                    <span className="font-semibold text-slate-200 truncate">
                      {sk.name}
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-1 font-mono text-[9px] text-sky-300">
                      {sk.cooldown > 0 && (
                        <span className="text-amber-300 inline-flex items-center gap-0.5">
                          <Clock className="h-2.5 w-2.5" />
                          {sk.cooldown}t
                        </span>
                      )}
                      {sk.manaCost} MP
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT (8 cols): 10-Class Picker with Lock Badges & Dynamic Cap */}
          <div className="lg:col-span-8 rounded-2xl border border-white/12 bg-slate-950/84 p-4 backdrop-blur-xl shadow-2xl flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-100">
                    Escolha{' '}
                    {maxAllowed === 1
                      ? 'seu Herói'
                      : `seus Heróis (${myClasses.length}/${maxAllowed})`}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {maxAllowed === 1
                      ? 'Clique em uma classe desbloqueada para selecionar ou trocar seu herói.'
                      : `Você controla os heróis que escolher aqui (máx. ${maxAllowed}).`}
                  </p>
                </div>
                <span className="rounded-lg border border-emerald-400/35 bg-emerald-950/55 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-200">
                  Seus Slots: {myClasses.length}/{maxAllowed}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[370px] overflow-y-auto pr-1">
                {HERO_CLASSES.map((cls) => {
                  const unlocked = isClassUnlocked(cls);
                  const pickedCount = myClasses.filter(
                    (c) => c === cls.name
                  ).length;
                  const teammatePickers = pickedByTeammatesMap.get(cls.name) ?? [];
                  const canPick =
                    unlocked &&
                    (maxAllowed === 1
                      ? pickedCount === 0
                      : myClasses.length < maxAllowed);
                  const isInspected = inspectedClass === cls.name;

                  return (
                    <button
                      key={cls.name}
                      type="button"
                      disabled={isBusy || (unlocked && !canPick && maxAllowed > 1)}
                      onMouseEnter={() => setInspectedClass(cls.name)}
                      onClick={() => handleAddClass(cls.name)}
                      className={`group rounded-xl border p-2.5 text-left transition ${
                        !unlocked
                          ? isInspected
                            ? 'border-purple-400/75 bg-slate-950/90 opacity-80'
                            : 'border-white/8 bg-slate-950/70 opacity-60 grayscale-[45%] hover:opacity-80 hover:border-purple-400/50'
                          : pickedCount > 0
                          ? 'border-emerald-400/75 bg-emerald-950/45 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                          : isInspected
                          ? 'border-amber-400/65 bg-slate-900/90'
                          : 'border-white/12 bg-slate-900/65 hover:border-amber-400/55 hover:bg-slate-900/90'
                      } disabled:opacity-50`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-slate-950/90"
                            style={{
                              color: unlocked ? cls.accentColor : '#94a3b8',
                            }}
                          >
                            <ClassIcon name={cls.name} className="h-4 w-4" />
                            {!unlocked && (
                              <span className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-purple-400/70 bg-slate-950 text-purple-300">
                                <Lock className="h-2 w-2" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs sm:text-sm font-bold text-slate-100 leading-tight truncate">
                              {cls.name}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-400 truncate">
                              {cls.role}
                            </div>
                          </div>
                        </div>

                        {!unlocked ? (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-md border border-purple-400/45 bg-purple-950/75 px-1.5 py-0.5 text-[9.5px] font-bold text-purple-200">
                            <Lock className="h-2.5 w-2.5" />
                            Não desbloqueada
                          </span>
                        ) : pickedCount > 0 ? (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-md border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                            <Check className="h-3 w-3" />
                            {pickedCount > 1 ? `x${pickedCount}` : 'Escolhido'}
                          </span>
                        ) : (
                          <span className="shrink-0 inline-flex items-center gap-0.5 rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-slate-300 group-hover:border-amber-400/55 group-hover:text-amber-200">
                            <Plus className="h-3 w-3" />
                            {maxAllowed === 1 ? 'Usar' : 'Add'}
                          </span>
                        )}
                      </div>

                      {teammatePickers.length > 0 && (
                        <div className="mt-1.5 flex items-center gap-1">
                          <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/45 bg-sky-950/70 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-200">
                            <Users className="h-2.5 w-2.5 text-sky-300 shrink-0" />
                            Escolhida por{' '}
                            {teammatePickers.map((u) => `@${u}`).join(', ')}
                          </span>
                        </div>
                      )}

                      <div className="mt-2 grid grid-cols-4 gap-1 font-mono text-[9.5px] text-slate-300">
                        <span className="rounded bg-black/35 px-1 py-0.5 text-center">
                          HP {cls.base.hp}
                        </span>
                        <span className="rounded bg-black/35 px-1 py-0.5 text-center">
                          ATK {cls.base.atk}
                        </span>
                        <span className="rounded bg-black/35 px-1 py-0.5 text-center">
                          MAG {cls.base.mag}
                        </span>
                        <span className="rounded bg-black/35 px-1 py-0.5 text-center">
                          SPD {cls.base.spd}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void leaveRoom()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-950/45 px-4 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-900/60 transition disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sair da Sala
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isBusy || myClasses.length === 0}
                  onClick={handleToggleReady}
                  className={`inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-xs font-extrabold transition disabled:opacity-45 ${
                    myReady
                      ? 'border-emerald-300/70 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35'
                      : 'border-amber-400/60 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                  }`}
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  {myReady ? 'Pronto ✓ (Cancelar)' : 'Marcar como Pronto'}
                </button>

                {isHost && (
                  <button
                    type="button"
                    disabled={isBusy || !allMembersValidAndReady}
                    onClick={handleStartMatch}
                    title={
                      allMembersValidAndReady
                        ? 'Iniciar expedição com o grupo'
                        : 'Todos os jogadores precisam escolher ao menos 1 classe e marcar Pronto'
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-300/70 bg-gradient-to-r from-amber-500 via-orange-400 to-amber-500 px-5 py-2.5 font-display text-xs font-black tracking-wide text-slate-950 shadow-[0_0_24px_rgba(245,158,11,0.35)] hover:brightness-110 transition disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <Swords className="h-4 w-4" />
                    Iniciar Aventura Cooperativa
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default MultiplayerLobby;
