import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Compass,
  Copy,
  Crown,
  Loader2,
  Shield,
  Sparkles,
  Swords,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { getHeroControllerId } from '@shared/types';
import { useAuthStore } from '../store/authStore';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';
import { ClassIcon } from './ClassVisuals';

export function ResumeLobby() {
  const authUser = useAuthStore((s) => s.user);
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);

  const room = useMultiplayerStore((s) => s.room);
  const members = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const isHost = useMultiplayerStore((s) => s.isHost);
  const isBusy = useMultiplayerStore((s) => s.isBusy);
  const errorMessage = useMultiplayerStore((s) => s.errorMessage);
  const delegateHero = useMultiplayerStore((s) => s.delegateHero);
  const resumeFromLobby = useMultiplayerStore((s) => s.resumeFromLobby);
  const leaveWithoutAbandoning = useMultiplayerStore(
    (s) => s.leaveWithoutAbandoning
  );

  const [copied, setCopied] = useState(false);
  const [delegatingHeroId, setDelegatingHeroId] = useState<string | null>(null);
  const [resuming, setResuming] = useState(false);
  const [leaving, setLeaving] = useState(false);

  if (!room || room.status !== 'resume_lobby') return null;

  const effectiveMyId = myPlayerId ?? authUser?.id ?? null;
  const presentMembers = members.filter((m) => m.isPresent ?? true);
  const hostMember =
    members.find((m) => m.playerId === room.hostPlayerId) ?? presentMembers[0];

  const summary = room.saveSummaryJson;
  const map = run?.mapStateJson;
  const curNode = map?.nodes.find((n) => n.id === map.currentNodeId);
  const displayAct = summary?.act ?? run?.currentAct ?? 1;
  const displayBiome =
    summary?.biome ?? run?.biome ?? map?.areaName ?? 'Floresta Ancestral';
  const displayRow =
    (summary?.row ?? curNode?.row ?? Math.max(0, (run?.currentStage ?? 1) - 1)) +
    1;

  // Use hydrated allies (or fallback to run.statsJson.party)
  const partyList =
    allies.length > 0
      ? allies.map((a, idx) => ({
          heroId: a.id || (idx === 0 ? 'ally-main' : `ally-member-${idx}`),
          name: a.name,
          className: a.className,
          evolutionName: a.evolutionName,
          level: a.level,
          hp: a.hp,
          maxHp: a.maxHp,
          ownerPlayerId: a.ownerPlayerId,
          ownerUsername: a.ownerUsername,
          controllerPlayerId: a.controllerPlayerId,
          controllerUsername: a.controllerUsername,
        }))
      : (run?.statsJson?.party ?? []).map((h, idx) => ({
          heroId: idx === 0 ? 'ally-main' : `ally-member-${idx}`,
          name: h.name,
          className: h.className,
          evolutionName: h.evolutionName ?? null,
          level: h.level,
          hp: h.hp,
          maxHp: h.maxHp,
          ownerPlayerId: h.ownerPlayerId,
          ownerUsername: h.ownerUsername,
          controllerPlayerId: h.controllerPlayerId,
          controllerUsername: h.controllerUsername,
        }));

  const handleCopyCode = async () => {
    sound.playClick();
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDelegateChange = async (
    heroId: string,
    newControllerId: string
  ) => {
    sound.playClick();
    setDelegatingHeroId(heroId);
    try {
      await delegateHero(heroId, newControllerId);
    } finally {
      setDelegatingHeroId(null);
    }
  };

  const handleResume = async () => {
    if (!isHost || isBusy || resuming) return;
    sound.playLevelUp();
    setResuming(true);
    try {
      await resumeFromLobby();
    } finally {
      setResuming(false);
    }
  };

  const handleBackToMenu = async () => {
    if (isBusy || leaving) return;
    sound.playClick();
    setLeaving(true);
    try {
      await leaveWithoutAbandoning();
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div className="relative z-20 flex min-h-screen w-full flex-col justify-between p-4 sm:p-6 pt-16 sm:pt-16">
      {/* Soft top/bottom vignette keeping the 3D evolved heroes showcase visible in center */}
      <div className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-slate-950/80 via-slate-950/30 to-slate-950/92" />

      {/* Header */}
      <header className="relative z-10 mx-auto w-full max-w-5xl rounded-2xl border border-amber-400/40 bg-slate-950/85 px-5 py-4 backdrop-blur-xl shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/45 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-sky-200">
                <Users className="h-3 w-3" /> Sala de Retomada
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                <Compass className="h-3 w-3 text-emerald-400" />
                Ato {displayAct} • {displayBiome} • Fileira {displayRow}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-300">
              Aguardando amigos — você pode retomar mesmo se alguém não puder voltar.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3.5 py-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80">
                Código:
              </span>
              <span className="font-mono text-base font-black tracking-[0.2em] text-amber-200">
                {room.code}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-slate-100 hover:border-amber-400/60 hover:text-amber-200 transition"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" /> Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copiar
                </>
              )}
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/75 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            {errorMessage}
          </div>
        )}
      </header>

      {/* Main Content: Players Panel + Hero Control / Delegation Panel */}
      <section className="relative z-10 mx-auto my-auto grid w-full max-w-5xl grid-cols-1 lg:grid-cols-12 gap-4 py-4">
        {/* Left: Players Panel */}
        <div className="lg:col-span-5 rounded-2xl border border-white/12 bg-slate-950/86 p-4 backdrop-blur-xl shadow-2xl">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-sky-200">
              <Users className="h-4 w-4 text-sky-400" />
              Jogadores da Expedição ({presentMembers.length}/{members.length})
            </h2>
          </div>

          <div className="space-y-2">
            {members.map((m) => {
              const isPresent = m.isPresent ?? true;
              const isMemberHost = m.playerId === room.hostPlayerId;
              const isMe = m.playerId === effectiveMyId;
              const controlledCount = partyList.filter((h) => {
                const ctrlId = getHeroControllerId(h);
                if (ctrlId) return ctrlId === m.playerId;
                return isMemberHost;
              }).length;

              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                    isPresent
                      ? 'border-emerald-400/35 bg-emerald-950/20'
                      : 'border-white/10 bg-slate-900/65 opacity-75'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                      <span>{isPresent ? '🟢' : '⚪'}</span>
                      <span className="truncate">
                        @{m.username}
                        {isMe ? ' (Você)' : ''}
                      </span>
                      {isMemberHost && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 border border-amber-400/45 px-1.5 py-0.5 text-[9.5px] font-black text-amber-200">
                          <Crown className="h-2.5 w-2.5 text-amber-300" /> Host
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-400">
                      {isPresent
                        ? `Conectado • ${controlledCount} ${
                            controlledCount === 1 ? 'herói' : 'heróis'
                          }`
                        : 'Ausente — pode entrar com o código a qualquer momento'}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      isPresent
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-500/40 bg-slate-800/80 text-slate-300'
                    }`}
                  >
                    {isPresent ? 'Conectado' : 'Ausente'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Hero Control & Delegation Panel */}
        <div className="lg:col-span-7 rounded-2xl border border-white/12 bg-slate-950/86 p-4 backdrop-blur-xl shadow-2xl">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-200">
              <Shield className="h-4 w-4 text-amber-400" />
              Controle de Heróis & Delegação
            </h2>
            {!isHost && (
              <span className="text-[10px] text-slate-400">
                Apenas o Host pode reatribuir heróis ausentes
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            {partyList.map((hero) => {
              const ownerMember = hero.ownerPlayerId
                ? members.find((m) => m.playerId === hero.ownerPlayerId)
                : undefined;
              const ownerIsPresent = ownerMember
                ? ownerMember.isPresent ?? true
                : true;
              const currentCtrlId = getHeroControllerId(hero);
              const ctrlMember =
                presentMembers.find((m) => m.playerId === currentCtrlId) ??
                hostMember;
              const effectiveCtrlId =
                ctrlMember?.playerId ?? hostMember?.playerId ?? '';
              const effectiveCtrlName =
                ctrlMember?.username ??
                hero.controllerUsername ??
                hostMember?.username ??
                'Host';
              const isDelegatingThis = delegatingHeroId === hero.heroId;

              return (
                <div
                  key={hero.heroId}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${
                    ownerIsPresent
                      ? 'border-white/12 bg-slate-900/80'
                      : 'border-amber-400/45 bg-amber-950/25'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border shrink-0 ${
                        ownerIsPresent
                          ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                          : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      <ClassIcon
                        name={hero.className}
                        className="h-4 w-4"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-xs sm:text-sm font-bold text-slate-100 truncate">
                          {hero.evolutionName ?? hero.className}
                        </span>
                        {hero.evolutionName && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-purple-500/20 border border-purple-400/40 px-1.5 py-0.5 text-[9px] font-bold text-purple-200">
                            <Sparkles className="h-2.5 w-2.5" /> Evoluído
                          </span>
                        )}
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                          Nv.{hero.level}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Dono:{' '}
                        <strong className="text-slate-200">
                          @{hero.ownerUsername ?? ownerMember?.username ?? 'Grupo'}
                        </strong>{' '}
                        • HP {hero.hp}/{hero.maxHp}
                      </div>
                    </div>
                  </div>

                  {/* Ownership / Delegation status */}
                  {ownerIsPresent ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200">
                      <UserCheck className="h-3.5 w-3.5" />
                      Controlado pelo dono
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                        <UserMinus className="h-3.5 w-3.5" />
                        Dono ausente — Controlado por: @{effectiveCtrlName}
                      </span>

                      {isHost && presentMembers.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          {isDelegatingThis && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
                          )}
                          <select
                            aria-label={`Delegar ${hero.name}`}
                            disabled={isBusy || isDelegatingThis}
                            value={effectiveCtrlId}
                            onChange={(e) =>
                              void handleDelegateChange(
                                hero.heroId,
                                e.target.value
                              )
                            }
                            className="rounded-lg border border-amber-400/50 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-amber-100 focus:border-amber-300 focus:outline-none disabled:opacity-50"
                          >
                            {presentMembers.map((pm) => (
                              <option key={pm.playerId} value={pm.playerId}>
                                @{pm.username}
                                {pm.playerId === room.hostPlayerId
                                  ? ' (Host)'
                                  : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-slate-950/88 px-5 py-3.5 backdrop-blur-xl shadow-2xl">
        <button
          type="button"
          disabled={isBusy || leaving}
          onClick={() => void handleBackToMenu()}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-rose-400/50 hover:bg-rose-950/40 hover:text-rose-200 transition disabled:opacity-50"
        >
          {leaving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowLeft className="h-4 w-4" />
          )}
          Voltar ao Menu
        </button>

        {isHost ? (
          <button
            type="button"
            disabled={isBusy || resuming || presentMembers.length === 0}
            onClick={() => void handleResume()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-400 to-emerald-400 px-6 py-2.5 font-display text-sm font-black text-slate-950 shadow-[0_0_28px_rgba(245,158,11,0.35)] hover:brightness-110 transition disabled:opacity-50"
          >
            {resuming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Swords className="h-4 w-4" />
            )}
            ⚔ Retomar Aventura Agora
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-950/40 px-4 py-2 text-xs font-semibold text-sky-200">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
            Aguardando o Host (@{hostMember?.username ?? 'Host'}) retomar a
            aventura...
          </div>
        )}
      </footer>
    </div>
  );
}

export default ResumeLobby;
