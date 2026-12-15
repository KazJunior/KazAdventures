import { useEffect } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  Heart,
  Loader2,
  Sparkles,
  Swords,
} from 'lucide-react';
import { getAreaConfig } from '@shared/data/areas';
import { useBattleStore } from '../store/battleStore';
import { sound } from '../utils/sound';

export function CampfireModal() {
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const isBusy = useBattleStore((s) => s.isBusy);
  const campfireActionUsed = useBattleStore((s) => s.campfireActionUsed);
  const campfireResultNote = useBattleStore((s) => s.campfireResultNote);
  const chooseCampfireAction = useBattleStore((s) => s.chooseCampfireAction);
  const leaveCampfire = useBattleStore((s) => s.leaveCampfire);

  // Subtle crackling campfire ambient audio via Web Audio API while on campfire screen
  useEffect(() => {
    sound.startCampfireAmbience();
    return () => {
      sound.stopCampfireAmbience();
    };
  }, []);

  if (!run) return null;

  const area = getAreaConfig(run.currentAct ?? 1);
  const storyXpReward = Math.round(35 * area.statMultiplier);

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
          {campfireActionUsed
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
            return (
              <div
                key={hero.id}
                className={`rounded-xl border px-3 py-1.5 backdrop-blur-md transition-all ${
                  campfireActionUsed
                    ? 'border-amber-400/50 bg-slate-950/84 shadow-[0_0_14px_rgba(251,191,36,0.18)]'
                    : isFallen
                    ? 'border-rose-500/50 bg-rose-950/65'
                    : 'border-white/12 bg-slate-950/76'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] mb-1">
                  <span className="font-bold text-slate-100 truncate">
                    {hero.name}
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
          {!campfireActionUsed ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void chooseCampfireAction('rest')}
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
                    dos vivos e reanima caídos com <strong>40% HP</strong>.
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void chooseCampfireAction('sharpen')}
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
                disabled={isBusy}
                onClick={() => void chooseCampfireAction('stories')}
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
                    e concede <strong>+{storyXpReward} XP</strong> para cada
                    herói.
                  </p>
                </div>
              </button>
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
