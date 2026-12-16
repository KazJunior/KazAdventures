import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Loader2,
  RefreshCw,
  Shield,
  Sparkles,
  Star,
  Swords,
} from 'lucide-react';
import { getHeroControllerId } from '@shared/types';
import { getClassIdFromName } from '@shared/data/classes';
import {
  findEvolutionById,
  type ClassEvolutionDefinition,
} from '@shared/data/evolutions';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';
import { ClassIcon } from './ClassVisuals';

function formatEvolutionBonuses(evo: ClassEvolutionDefinition): string[] {
  const pills: string[] = [];
  if (evo.statBonuses.maxHpPct > 0) {
    pills.push(`+${Math.round(evo.statBonuses.maxHpPct * 100)}% HP Máx`);
  }
  if (evo.statBonuses.maxMana > 0) {
    pills.push(`+${evo.statBonuses.maxMana} Mana Máx`);
  }
  if (evo.statBonuses.atk) pills.push(`+${evo.statBonuses.atk} ATK`);
  if (evo.statBonuses.mag) pills.push(`+${evo.statBonuses.mag} MAG`);
  if (evo.statBonuses.def) pills.push(`+${evo.statBonuses.def} DEF`);
  if (evo.statBonuses.res) pills.push(`+${evo.statBonuses.res} RES`);
  if (evo.statBonuses.spd) pills.push(`+${evo.statBonuses.spd} SPD`);
  if (evo.statBonuses.crit) {
    pills.push(`+${Math.round(evo.statBonuses.crit * 100)}% CRIT`);
  }
  return pills;
}

export function EvolutionModal() {
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const currentEvolutionEvent = useBattleStore((s) => s.currentEvolutionEvent);
  const isBusy = useBattleStore((s) => s.isBusy);
  const errorMessage = useBattleStore((s) => s.errorMessage);
  const chooseSoloEvolutionPath = useBattleStore(
    (s) => s.chooseSoloEvolutionPath
  );

  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoom = useMultiplayerStore((s) => s.room);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const mpBusy = useMultiplayerStore((s) => s.isBusy);
  const mpError = useMultiplayerStore((s) => s.errorMessage);
  const pusherConfigured = useMultiplayerStore((s) => s.pusherConfigured);
  const evolveRoomHero = useMultiplayerStore((s) => s.evolveRoomHero);
  const setReadyCheck = useMultiplayerStore((s) => s.setReadyCheck);
  const manualSync = useMultiplayerStore((s) => s.manualSync);

  const [ascensionBanner, setAscensionBanner] = useState<{
    name: string;
    title: string;
    auraColor: string;
  } | null>(null);
  const [confirmingEvoId, setConfirmingEvoId] = useState<string | null>(null);

  if (!run || !currentEvolutionEvent) return null;

  const isMultiplayer = mpMode === 'multiplayer' && Boolean(mpRoom);
  const effectiveBusy = isBusy || (isMultiplayer && mpBusy) || Boolean(confirmingEvoId);
  const displayedError = errorMessage || (isMultiplayer ? mpError : null);
  const totalMembers = Math.max(
    1,
    mpMembers.filter((m) => m.isPresent ?? true).length
  );

  const evoA = findEvolutionById(currentEvolutionEvent.pathAEvolutionId);
  const evoB = findEvolutionById(currentEvolutionEvent.pathBEvolutionId);
  const paths = [evoA, evoB].filter(
    (e): e is ClassEvolutionDefinition => Boolean(e)
  );

  const allEligibleHeroes = allies.filter((h) => {
    const baseId = h.baseClassId ?? getClassIdFromName(h.className);
    return baseId === currentEvolutionEvent.baseClassId && !h.evolutionId;
  });

  const myEligibleHeroes = allEligibleHeroes.filter((h) => {
    if (!isMultiplayer) return true;
    const ctrlId = getHeroControllerId(h);
    return !ctrlId || ctrlId === myPlayerId;
  });

  const myOwnedSameClassCount = allies.filter((h) => {
    const baseId = h.baseClassId ?? getClassIdFromName(h.className);
    if (baseId !== currentEvolutionEvent.baseClassId) return false;
    if (!isMultiplayer) return true;
    const ctrlId = getHeroControllerId(h);
    return !ctrlId || ctrlId === myPlayerId;
  }).length;

  const activeHeroToEvolve = myEligibleHeroes[0] ?? null;
  const highlightedHero =
    activeHeroToEvolve ??
    allEligibleHeroes[0] ??
    allies.find(
      (h) =>
        (h.baseClassId ?? getClassIdFromName(h.className)) ===
        currentEvolutionEvent.baseClassId
    ) ??
    null;

  const pendingOwnerNames = Array.from(
    new Set(
      allEligibleHeroes
        .map((h) => h.controllerUsername ?? h.ownerUsername)
        .filter((name): name is string => Boolean(name))
    )
  );

  const evoReady =
    isMultiplayer && mpRoom?.readyChecksJson?.phase === 'evolution_event'
      ? mpRoom.readyChecksJson.readyPlayerIds ?? []
      : [];
  const amIReadyEvo = Boolean(myPlayerId && evoReady.includes(myPlayerId));
  const isObserver = isMultiplayer && myOwnedSameClassCount === 0;

  const handleConfirmEvolution = async (evo: ClassEvolutionDefinition) => {
    if (effectiveBusy || !activeHeroToEvolve) return;
    setConfirmingEvoId(evo.id);
    sound.playAscensionFanfare();
    setAscensionBanner({
      name: evo.name,
      title: evo.title,
      auraColor: evo.auraColor,
    });

    await new Promise((resolve) => window.setTimeout(resolve, 1150));

    try {
      if (isMultiplayer) {
        const slotIdx =
          activeHeroToEvolve.slot ??
          Math.max(
            0,
            allies.findIndex((a) => a.id === activeHeroToEvolve.id)
          );
        await evolveRoomHero(slotIdx, evo.id);
      } else {
        await chooseSoloEvolutionPath(evo.id);
      }
    } finally {
      setConfirmingEvoId(null);
      setAscensionBanner(null);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 py-7 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      {/* Brief Celebratory Ascension Transition Overlay */}
      {ascensionBanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-lg p-6">
          <div
            className="flex flex-col items-center text-center rounded-3xl border-2 px-10 py-8 shadow-2xl animate-pulse"
            style={{
              borderColor: ascensionBanner.auraColor,
              background:
                'radial-gradient(circle at top, rgba(30,41,59,0.96), rgba(2,6,23,0.98))',
              boxShadow: `0 0 60px ${ascensionBanner.auraColor}55`,
            }}
          >
            <div
              className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border-2 bg-slate-900/90"
              style={{
                borderColor: ascensionBanner.auraColor,
                color: ascensionBanner.auraColor,
              }}
            >
              <Crown className="h-9 w-9" />
            </div>
            <div className="text-xs font-black uppercase tracking-[0.3em] text-amber-200/90 mb-1">
              ✨ Ascensão Concluída ✨
            </div>
            <h2
              className="font-display text-3xl sm:text-4xl font-black tracking-wide"
              style={{
                color: ascensionBanner.auraColor,
                textShadow: `0 0 24px ${ascensionBanner.auraColor}80`,
              }}
            >
              ASCENSÃO CONCLUÍDA — {ascensionBanner.name.toUpperCase()}!
            </h2>
            <p className="mt-1.5 text-sm font-semibold text-slate-300">
              {ascensionBanner.title}
            </p>
          </div>
        </div>
      )}

      <div className="w-full max-w-5xl my-auto overflow-hidden rounded-3xl border border-amber-400/45 bg-slate-950/95 shadow-2xl shadow-black/90">
        {/* ============================================================= */}
        {/* THEMATIC SITE NARRATIVE HEADER + ASCENDING HERO CALLOUT       */}
        {/* ============================================================= */}
        <div
          className={`bg-gradient-to-br ${currentEvolutionEvent.backdropClass} border-b border-white/10 px-6 py-5`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/55 bg-amber-500/20 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-200 mb-1.5">
                <Crown className="h-3 w-3" />
                {currentEvolutionEvent.subtitle}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-amber-100">
                {currentEvolutionEvent.title}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {highlightedHero && (
                <div className="inline-flex items-center gap-2.5 rounded-xl border border-amber-300/40 bg-slate-950/75 px-3.5 py-2 backdrop-blur-md">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300/40 bg-amber-500/15 text-amber-300">
                    <ClassIcon
                      name={highlightedHero.className}
                      className="h-4 w-4"
                    />
                  </div>
                  <div className="text-left">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300/85">
                      Herói em Ascensão
                    </div>
                    <div className="text-xs font-extrabold text-slate-100">
                      {highlightedHero.name} • {highlightedHero.className} Nv.{' '}
                      {highlightedHero.level}
                      {highlightedHero.ownerUsername && (
                        <span className="ml-1 text-sky-300">
                          (@{highlightedHero.ownerUsername})
                        </span>
                      )}
                      {isMultiplayer &&
                        highlightedHero.controllerPlayerId &&
                        highlightedHero.ownerPlayerId &&
                        highlightedHero.controllerPlayerId !==
                          highlightedHero.ownerPlayerId && (
                          <span className="ml-1.5 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200">
                            Assumido por{' '}
                            {highlightedHero.controllerPlayerId === myPlayerId
                              ? '@Você'
                              : `@${highlightedHero.controllerUsername ?? 'Host'}`}
                          </span>
                        )}
                    </div>
                  </div>
                </div>
              )}

              {isMultiplayer && !pusherConfigured && (
                <button
                  type="button"
                  onClick={() => void manualSync()}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/20"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-slate-200/95">
            {currentEvolutionEvent.description}
          </p>

          {/* Clear Skill Replacement & Mastery Preservation Notice */}
          <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-fuchsia-400/35 bg-slate-950/65 px-3.5 py-2 text-[11px] text-slate-200">
            <AlertCircle className="h-3.5 w-3.5 text-fuchsia-300 shrink-0" />
            <span>
              Suas <strong>4 habilidades iniciais</strong> serão substituídas;
              talentos de <strong>Nível 5+</strong> serão mantidos no slot de{' '}
              <strong className="text-fuchsia-300">★ Maestria</strong>.
            </span>
          </div>
        </div>

        {/* ============================================================= */}
        {/* BODY: 2 EPIC PATH CARDS + MULTIPLAYER OBSERVER SUPPORT CARD   */}
        {/* ============================================================= */}
        <div className="p-6 space-y-4">
          {displayedError && (
            <div className="rounded-xl border border-rose-500/50 bg-rose-950/75 px-4 py-2 text-xs text-rose-100">
              {displayedError}
            </div>
          )}

          {/* Observer Banner when Non-Owner in Co-op */}
          {isObserver && (
            <div className="rounded-xl border border-sky-400/40 bg-sky-950/45 px-4 py-2.5 text-xs text-sky-100 flex items-center justify-between gap-3">
              <span className="font-semibold">
                ⏳ Aguardando{' '}
                <strong className="text-amber-200">
                  {pendingOwnerNames.length > 0
                    ? pendingOwnerNames.map((n) => `@${n}`).join(', ')
                    : 'o dono do herói'}
                </strong>{' '}
                escolher o caminho de evolução...
              </span>
              <span className="shrink-0 rounded-full border border-sky-400/40 bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-bold text-sky-200">
                Modo Observador
              </span>
            </div>
          )}

          <div
            className={`grid grid-cols-1 gap-4 ${
              isObserver ? 'lg:grid-cols-12' : 'md:grid-cols-2'
            }`}
          >
            {/* Path A & Path B Cards */}
            <div
              className={`${
                isObserver
                  ? 'lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4'
                  : 'contents'
              }`}
            >
              {paths.map((evo, pathIdx) => {
                const statPills = formatEvolutionBonuses(evo);
                const canChooseThis = Boolean(activeHeroToEvolve);

                return (
                  <div
                    key={evo.id}
                    className="flex flex-col justify-between rounded-2xl border-2 bg-slate-900/85 p-4 transition-all shadow-xl"
                    style={{
                      borderColor: `${evo.auraColor}80`,
                      boxShadow: `0 0 28px ${evo.auraColor}18`,
                    }}
                  >
                    <div>
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-white/10">
                        <div>
                          <div className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-0.5">
                            Caminho {pathIdx === 0 ? 'A' : 'B'}
                          </div>
                          <h3
                            className="font-display text-xl font-black leading-tight"
                            style={{
                              color: evo.auraColor,
                              textShadow: `0 0 18px ${evo.auraColor}45`,
                            }}
                          >
                            {evo.name}
                          </h3>
                          <p className="text-xs font-semibold text-slate-300 mt-0.5">
                            {evo.title}
                          </p>
                        </div>
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-slate-950/90"
                          style={{
                            borderColor: `${evo.auraColor}70`,
                            color: evo.auraColor,
                          }}
                        >
                          <Sparkles className="h-5 w-5" />
                        </span>
                      </div>

                      {/* Immediate Stat Bonuses */}
                      <div className="mb-3">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                          Bônus Imediatos de Ascensão
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {statPills.map((pill) => (
                            <span
                              key={pill}
                              className="rounded-lg border px-2 py-0.5 font-mono text-[10.5px] font-bold text-slate-100"
                              style={{
                                borderColor: `${evo.auraColor}50`,
                                backgroundColor: `${evo.auraColor}18`,
                              }}
                            >
                              {pill}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Highlighted Unique Passive */}
                      <div
                        className="mb-3.5 rounded-xl border p-3"
                        style={{
                          borderColor: `${evo.auraColor}55`,
                          background: `linear-gradient(135deg, ${evo.auraColor}1c, rgba(15,23,42,0.88))`,
                        }}
                      >
                        <div
                          className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider mb-1"
                          style={{ color: evo.auraColor }}
                        >
                          <Star className="h-3.5 w-3.5 fill-current" />
                          Passiva Única
                        </div>
                        <p className="text-xs font-medium leading-relaxed text-slate-100">
                          {evo.passiveDescription}
                        </p>
                      </div>

                      {/* Complete 4 New Skills List */}
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                          4 Novas Habilidades da Evolução
                        </div>
                        <div className="space-y-1.5">
                          {evo.skills.map((sk) => (
                            <div
                              key={sk.id}
                              className="rounded-lg border border-white/10 bg-slate-950/80 px-2.5 py-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-100">
                                  {sk.name}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  {sk.cooldown > 0 && (
                                    <span className="inline-flex items-center gap-0.5 rounded border border-amber-500/35 bg-amber-950/75 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-200">
                                      <Clock className="h-2.5 w-2.5" />
                                      CD {sk.cooldown}t
                                    </span>
                                  )}
                                  <span className="rounded border border-sky-400/30 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-sky-300">
                                    {sk.manaCost} MP
                                  </span>
                                </div>
                              </div>
                              <p className="mt-0.5 text-[10.5px] leading-snug text-slate-400">
                                {sk.description}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Confirm Evolution Button (Owner Only) */}
                    {canChooseThis && (
                      <button
                        type="button"
                        disabled={effectiveBusy}
                        onClick={() => void handleConfirmEvolution(evo)}
                        className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-display text-sm font-black tracking-wide text-slate-950 shadow-lg hover:brightness-110 active:scale-[0.99] transition disabled:opacity-45"
                        style={{
                          background: `linear-gradient(90deg, ${evo.auraColor}, #fbbf24)`,
                        }}
                      >
                        {confirmingEvoId === evo.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Crown className="h-4 w-4" />
                        )}
                        Ascender para {evo.name}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Multiplayer Observer Support Side Card */}
            {isObserver && (
              <aside className="lg:col-span-4 flex flex-col justify-between rounded-2xl border border-emerald-400/45 bg-gradient-to-b from-emerald-950/45 via-slate-900/90 to-slate-950/95 p-5 shadow-xl">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-200 mb-3">
                    <Shield className="h-3 w-3" />
                    Apoio de Companheiro
                  </span>

                  <h3 className="font-display text-lg font-bold text-emerald-100 mb-2">
                    Testemunhe a Ascensão
                  </h3>

                  <p className="text-xs leading-relaxed text-slate-300 mb-4">
                    {currentEvolutionEvent.teammateSupportText}
                  </p>

                  <div className="rounded-xl border border-amber-400/40 bg-amber-950/35 p-3.5 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/90">
                      Sua Recompensa de Apoio
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/20 px-3 py-1.5 font-mono text-xs font-extrabold text-amber-200">
                        <Coins className="h-3.5 w-3.5 text-amber-300" />
                        +25 Ouro
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/45 bg-purple-500/20 px-3 py-1.5 font-mono text-xs font-extrabold text-purple-200">
                        <Swords className="h-3.5 w-3.5 text-purple-300" />
                        +30 XP
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Grupo pronto:</span>
                    <span className="font-mono font-bold text-emerald-300">
                      {evoReady.length}/{totalMembers}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={effectiveBusy || amIReadyEvo}
                    onClick={() => {
                      sound.playClick();
                      void setReadyCheck('evolution_event', true);
                    }}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-extrabold transition ${
                      amIReadyEvo
                        ? 'border border-emerald-400/60 bg-emerald-500/25 text-emerald-100 cursor-default'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-lg hover:brightness-110'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {amIReadyEvo
                      ? `Apoio Confirmado! (${evoReady.length}/${totalMembers})`
                      : 'Confirmar Apoio (Pronto)'}
                  </button>
                </div>
              </aside>
            )}
          </div>

          {/* Owner already evolved in multiplayer, waiting on others */}
          {!activeHeroToEvolve && !isObserver && isMultiplayer && (
            <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-semibold text-emerald-100">
                ✨ Seu herói já concluiu a ascensão! Aguardando o restante do
                grupo confirmar ({evoReady.length}/{totalMembers} prontos).
              </div>
              {!amIReadyEvo && (
                <button
                  type="button"
                  disabled={effectiveBusy}
                  onClick={() => {
                    sound.playClick();
                    void setReadyCheck('evolution_event', true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-300 transition"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Pronto para o Mapa
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default EvolutionModal;
