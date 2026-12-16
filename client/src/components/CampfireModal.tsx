import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  Heart,
  Loader2,
  RefreshCw,
  Sparkles,
  Swords,
} from 'lucide-react';
import { getHeroControllerId } from '@shared/types';
import { getAreaConfig } from '@shared/data/areas';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';

export function CampfireModal() {
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const isBusy = useBattleStore((s) => s.isBusy);
  const campfireActionUsed = useBattleStore((s) => s.campfireActionUsed);
  const campfireResultNote = useBattleStore((s) => s.campfireResultNote);
  const chooseCampfireAction = useBattleStore((s) => s.chooseCampfireAction);
  const triggerCampfireBlessing = useBattleStore(
    (s) => s.triggerCampfireBlessing
  );
  const leaveCampfire = useBattleStore((s) => s.leaveCampfire);

  // Co-op multiplayer individual campfire actions + auto ready-check
  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoom = useMultiplayerStore((s) => s.room);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const mpBusy = useMultiplayerStore((s) => s.isBusy);
  const mpError = useMultiplayerStore((s) => s.errorMessage);
  const pusherConfigured = useMultiplayerStore((s) => s.pusherConfigured);
  const performPlayerAction = useMultiplayerStore((s) => s.performPlayerAction);
  const setReadyCheck = useMultiplayerStore((s) => s.setReadyCheck);
  const manualSync = useMultiplayerStore((s) => s.manualSync);

  const isMultiplayer = mpMode === 'multiplayer' && Boolean(mpRoom);
  const [mpActionNote, setMpActionNote] = useState<string | null>(null);
  const seenUsedIdsRef = useRef<Set<string>>(new Set());

  // Subtle crackling campfire ambient audio via Web Audio API while on campfire screen
  useEffect(() => {
    sound.startCampfireAmbience();
    return () => {
      sound.stopCampfireAmbience();
    };
  }, []);

  // Trigger 3D golden blessing glow on whichever teammate just performed their campfire action!
  const usedByIds = mpRoom?.syncStateJson?.campfireUsedByPlayerIds ?? [];
  useEffect(() => {
    if (!isMultiplayer) return;
    for (const pid of usedByIds) {
      if (!seenUsedIdsRef.current.has(pid)) {
        seenUsedIdsRef.current.add(pid);
        if (pid !== myPlayerId) {
          sound.playFocus();
          triggerCampfireBlessing(pid);
        }
      }
    }
  }, [isMultiplayer, usedByIds, myPlayerId, triggerCampfireBlessing]);

  if (!run) return null;

  const area = getAreaConfig(
    run.currentAct ?? 1,
    run.mapStateJson?.biomeId ?? run.mapStateJson?.areaId ?? run.biome
  );
  const storyXpReward = Math.round(35 * area.statMultiplier);

  const myCampfireDone = isMultiplayer
    ? Boolean(myPlayerId && usedByIds.includes(myPlayerId))
    : campfireActionUsed;
  const effectiveBusy = isBusy || (isMultiplayer && mpBusy);

  const readyCheck =
    isMultiplayer && mpRoom?.readyChecksJson?.phase === 'campfire'
      ? mpRoom.readyChecksJson
      : null;
  const readyPlayerIds = readyCheck?.readyPlayerIds ?? [];
  const totalMembers = Math.max(
    1,
    mpMembers.filter((m) => m.isPresent ?? true).length
  );

  const handleCampfirePick = async (choice: 'rest' | 'sharpen' | 'stories') => {
    if (!isMultiplayer) {
      await chooseCampfireAction(choice);
      return;
    }
    if (effectiveBusy || myCampfireDone) return;

    const actionMap = {
      rest: 'campfire_rest',
      sharpen: 'campfire_sharpen',
      stories: 'campfire_stories',
    } as const;

    const noteMap = {
      rest: 'Descanso Profundo aplicado aos seus heróis (+55% HP, 100% Mana).',
      sharpen:
        'Afiar Armas & Meditar aplicado aos seus heróis (+25% HP, +60% Mana, +18% ATK/MAG).',
      stories: `Vigília aplicada aos seus heróis (+30% HP, +70% Mana, +${storyXpReward} XP).`,
    };

    sound.playLevelUp();
    if (myPlayerId) {
      seenUsedIdsRef.current.add(myPlayerId);
    }
    const ok = await performPlayerAction({ action: actionMap[choice] });
    if (!ok) return;

    triggerCampfireBlessing(myPlayerId ?? null);
    setMpActionNote(noteMap[choice]);
    // Automatically mark player ready in campfire ready-check so party returns together once all pick!
    await setReadyCheck('campfire', true);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5 select-none">
      {/* Subtle dark edge vignette keeping the 3D campfire & seated heroes wide open in the center */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-28 bg-gradient-to-b from-slate-950/80 via-slate-950/35 to-transparent" />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 h-72 bg-gradient-to-t from-slate-950/92 via-slate-950/60 to-transparent" />

      {/* Discreet Top Atmospheric Header */}
      <header className="relative z-10 mx-auto flex items-center gap-2.5 rounded-full border border-orange-400/35 bg-slate-950/75 px-5 py-2 backdrop-blur-md shadow-xl">
        <Flame className="h-4 w-4 text-orange-400 animate-pulse" />
        <span className="font-display text-xs sm:text-sm font-bold tracking-wide text-amber-100">
          Acampamento Noturno • {area.name}
        </span>
        <span className="h-3.5 w-px bg-white/15" />
        <span className="text-[11px] font-semibold text-orange-300/90">
          {isMultiplayer
            ? myCampfireDone
              ? `Aguardando aliados (${readyPlayerIds.length}/${totalMembers} prontos)`
              : 'Escolha 1 ação para os seus heróis'
            : campfireActionUsed
            ? 'Ação concluída'
            : 'Escolha 1 ação ao redor do fogo'}
        </span>
      </header>

      {/* Open Center Spacer for the 3D Campfire + Seated Party */}
      <div className="flex-1" />

      {/* Bottom Stylized Deck (Leaves 3D Heroes Completely Visible Above!) */}
      <section className="pointer-events-auto relative z-10 mx-auto w-full max-w-4xl space-y-2.5">
        {/* Live Party HP / Mana / Level Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {allies.map((hero) => {
            const hpPct = Math.max(
              0,
              Math.min(100, (hero.hp / Math.max(1, hero.maxHp)) * 100)
            );
            const mpPct = Math.max(
              0,
              Math.min(100, (hero.mana / Math.max(1, hero.maxMana)) * 100)
            );
            const isFallen = hero.hp <= 0;
            const ctrlId = getHeroControllerId(hero);
            const isMine = !isMultiplayer || !ctrlId || ctrlId === myPlayerId;
            const ownerActed =
              isMultiplayer && ctrlId
                ? usedByIds.includes(ctrlId)
                : campfireActionUsed;

            return (
              <div
                key={hero.id}
                className={`rounded-xl border px-3 py-1.5 backdrop-blur-md transition-all ${
                  ownerActed
                    ? 'border-amber-400/55 bg-slate-950/84 shadow-[0_0_14px_rgba(251,191,36,0.2)]'
                    : isFallen
                    ? 'border-rose-500/50 bg-rose-950/65'
                    : isMultiplayer && isMine
                    ? 'border-emerald-400/50 bg-slate-950/82'
                    : 'border-white/12 bg-slate-950/76'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] mb-1">
                  <span className="font-bold text-slate-100 truncate">
                    {hero.name}
                    {isMultiplayer && hero.ownerUsername && (
                      <span
                        className={`ml-1 text-[9px] font-semibold ${
                          isMine ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        @{hero.ownerUsername}
                      </span>
                    )}
                    {isFallen && (
                      <span className="ml-1 text-[9px] text-rose-300">
                        (Caído)
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-amber-300 shrink-0">
                    Nv.{hero.level}
                  </span>
                </div>
                <div className="relative h-2 w-full rounded-full bg-slate-900 overflow-hidden mb-1">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 to-rose-500 transition-all duration-500"
                    style={{ width: `${hpPct}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center font-mono text-[8px] font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                    HP {hero.hp}/{hero.maxHp}
                  </span>
                </div>
                <div className="relative h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all duration-500"
                    style={{ width: `${mpPct}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center font-mono text-[7px] font-bold text-sky-50">
                    MP {hero.mana}/{hero.maxMana}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Campfire Actions OR Post-Action Departure Bar */}
        <div className="rounded-2xl border border-orange-400/30 bg-slate-950/88 p-3.5 backdrop-blur-xl shadow-2xl">
          {isMultiplayer && mpError && (
            <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              {mpError}
            </div>
          )}

          {!myCampfireDone ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={effectiveBusy}
                onClick={() => void handleCampfirePick('rest')}
                className="group flex items-start gap-3 text-left rounded-xl border border-emerald-400/35 bg-emerald-950/30 p-3 hover:border-emerald-300 hover:bg-emerald-950/55 transition disabled:opacity-45"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/45 bg-emerald-500/15 text-emerald-300 group-hover:scale-105 transition">
                  <Heart className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-xs sm:text-sm font-bold text-emerald-200">
                    Descanso Profundo
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300 leading-snug">
                    Recupera <strong>55% HP</strong>, <strong>100% Mana</strong>{' '}
                    dos {isMultiplayer ? 'seus heróis' : 'vivos'} e reanima caídos com <strong>40% HP</strong>.
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={effectiveBusy}
                onClick={() => void handleCampfirePick('sharpen')}
                className="group flex items-start gap-3 text-left rounded-xl border border-amber-400/35 bg-amber-950/30 p-3 hover:border-amber-300 hover:bg-amber-950/55 transition disabled:opacity-45"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-300 group-hover:scale-105 transition">
                  <Swords className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-xs sm:text-sm font-bold text-amber-200">
                    Afiar Armas & Meditar
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300 leading-snug">
                    Recupera <strong>25% HP</strong> e <strong>60% Mana</strong>
                    , concedendo <strong>+18% ATK e MAG</strong> no próximo
                    combate.
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={effectiveBusy}
                onClick={() => void handleCampfirePick('stories')}
                className="group flex items-start gap-3 text-left rounded-xl border border-fuchsia-400/35 bg-fuchsia-950/30 p-3 hover:border-fuchsia-300 hover:bg-fuchsia-950/55 transition disabled:opacity-45"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/45 bg-fuchsia-500/15 text-fuchsia-300 group-hover:scale-105 transition">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-xs sm:text-sm font-bold text-fuchsia-200">
                    Contar Histórias / Vigília
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300 leading-snug">
                    Recupera <strong>30% HP</strong>, <strong>70% Mana</strong>{' '}
                    e concede <strong>+{storyXpReward} XP</strong> para{' '}
                    {isMultiplayer ? 'os seus heróis' : 'cada herói'}.
                  </p>
                </div>
              </button>
            </div>
          ) : isMultiplayer ? (
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-100">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                <span>
                  {mpActionNote ??
                    'Sua ação na fogueira foi concluída! Você está pronto.'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {!pusherConfigured && (
                  <button
                    type="button"
                    onClick={() => void manualSync()}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                )}
                <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2 text-xs sm:text-sm font-bold text-emerald-200">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
                  Aguardando aliados ({readyPlayerIds.length}/{totalMembers} prontos)
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-100">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                <span>{campfireResultNote}</span>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void leaveCampfire()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-400 to-amber-500 px-5 py-2.5 text-xs sm:text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:brightness-110 transition disabled:opacity-50"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Salvando...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Apagar o Fogo e Voltar ao Mapa
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default CampfireModal;
