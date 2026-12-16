import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Loader2,
  Lock,
  Play,
  Plus,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type { HeroClassName } from '@shared/types';
import { getEvolutionsForBaseClass } from '@shared/data/evolutions';
import { HERO_CLASSES, getClassMeta } from '../data/gameData';
import { useAuthStore } from '../store/authStore';
import { useBattleStore } from '../store/battleStore';
import { sound } from '../utils/sound';
import { ClassIcon, getUnlockHintForClass } from './ClassVisuals';

const CLASS_RATINGS: Record<
  HeroClassName,
  { ataque: number; defesa: number; suporte: number }
> = {
  Cavaleiro: { ataque: 65, defesa: 95, suporte: 60 },
  Curandeiro: { ataque: 45, defesa: 65, suporte: 100 },
  Arqueira: { ataque: 92, defesa: 45, suporte: 35 },
  Mago: { ataque: 96, defesa: 40, suporte: 55 },
  Ladino: { ataque: 95, defesa: 42, suporte: 40 },
  Lanceiro: { ataque: 82, defesa: 78, suporte: 45 },
  Berserker: { ataque: 98, defesa: 55, suporte: 30 },
  Bardo: { ataque: 55, defesa: 52, suporte: 96 },
  Necromante: { ataque: 90, defesa: 45, suporte: 68 },
  Alquimista: { ataque: 78, defesa: 62, suporte: 84 },
};

export function PartySetupScreen() {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const activeRunSummary = useAuthStore((s) => s.activeRunSummary);
  const unlockedClasses = useAuthStore((s) => s.unlockedClasses);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);

  const setupPartyClasses = useBattleStore((s) => s.setupPartyClasses);
  const setSetupPartyClasses = useBattleStore((s) => s.setSetupPartyClasses);
  const startNewRun = useBattleStore((s) => s.startNewRun);
  const resumeActiveRun = useBattleStore((s) => s.resumeActiveRun);
  const returnToMenu = useBattleStore((s) => s.returnToMenu);
  const isBusy = useBattleStore((s) => s.isBusy);
  const errorMessage = useBattleStore((s) => s.errorMessage);

  const [inspectedClass, setInspectedClass] = useState<HeroClassName>(
    setupPartyClasses[0] ?? 'Cavaleiro'
  );

  const accountUnlockedClasses = user?.unlockedClasses ?? unlockedClasses;
  const isClassUnlocked = (cls: (typeof HERO_CLASSES)[number]) =>
    cls.isStarter || accountUnlockedClasses.includes(cls.id);

  // Strip any locked classes from party selection if account changes / logs out
  useEffect(() => {
    const valid = setupPartyClasses.filter((clsName) => {
      const meta = getClassMeta(clsName);
      return meta.isStarter || accountUnlockedClasses.includes(meta.id);
    });
    if (valid.length !== setupPartyClasses.length) {
      setSetupPartyClasses(valid.length > 0 ? valid : ['Cavaleiro']);
    }
  }, [accountUnlockedClasses, setupPartyClasses, setSetupPartyClasses]);

  const inspectedMeta = getClassMeta(inspectedClass);
  const inspectedUnlocked = isClassUnlocked(inspectedMeta);
  const inspectedUnlockHint = getUnlockHintForClass(inspectedMeta.id);
  const inspectedEvolutions = getEvolutionsForBaseClass(inspectedMeta.id);
  const unlockedCount = HERO_CLASSES.filter((c) => isClassUnlocked(c)).length;
  const canAddMore = setupPartyClasses.length < 4;

  const handleAddClass = (cls: HeroClassName) => {
    const meta = getClassMeta(cls);
    setInspectedClass(cls);
    if (!isClassUnlocked(meta)) {
      sound.playClick();
      return;
    }
    if (!canAddMore) return;
    sound.playClick();
    setSetupPartyClasses([...setupPartyClasses, cls]);
  };

  const handleRemoveSlot = (index: number) => {
    sound.playClick();
    setSetupPartyClasses(setupPartyClasses.filter((_, i) => i !== index));
  };

  const handleToggleQuickClass = (cls: HeroClassName) => {
    const meta = getClassMeta(cls);
    if (!isClassUnlocked(meta)) {
      setInspectedClass(cls);
      sound.playClick();
      return;
    }
    const existingIdx = setupPartyClasses.lastIndexOf(cls);
    if (existingIdx >= 0 && !canAddMore) {
      handleRemoveSlot(existingIdx);
      return;
    }
    if (existingIdx >= 0) {
      handleRemoveSlot(existingIdx);
    } else if (canAddMore) {
      handleAddClass(cls);
    }
  };

  const handleStartExpedition = async () => {
    if (setupPartyClasses.length === 0 || isBusy) return;
    sound.playClick();
    if (!isAuthenticated || !user) {
      openAuthModal('login', 'setup');
      return;
    }
    await startNewRun(user.username, setupPartyClasses);
  };

  const handleResumeExisting = async () => {
    sound.playClick();
    await resumeActiveRun();
  };

  return (
    <div className="pointer-events-none relative z-10 flex min-h-screen w-full flex-col justify-between p-4 sm:p-6">
      {/* Subtle top & bottom gradient scrims keeping the center-upper 3D arena crystal clear */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-0 h-32 bg-gradient-to-b from-slate-950/88 via-slate-950/45 to-transparent" />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-80 bg-gradient-to-t from-slate-950/92 via-slate-950/55 to-transparent" />

      {/* ================================================================= */}
      {/* TOP HEADER: Back + Party Slots + Active Run Warning               */}
      {/* ================================================================= */}
      <header className="pointer-events-auto relative z-20 mx-auto w-full max-w-6xl space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-slate-950/76 px-4 py-3 backdrop-blur-xl shadow-2xl">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              returnToMenu();
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-amber-400/50 hover:text-amber-200 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao Menu
          </button>

          {/* Party Slot Tags */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200 mr-1">
              <Users className="h-4 w-4 text-emerald-400" />
              Seu Time:{' '}
              <span className="font-mono text-amber-300">
                {setupPartyClasses.length}/4
              </span>{' '}
              Heróis
            </span>

            {setupPartyClasses.length === 0 ? (
              <span className="rounded-lg border border-dashed border-white/20 px-2.5 py-1 text-[11px] text-slate-400">
                Selecione ao menos 1 classe abaixo
              </span>
            ) : (
              setupPartyClasses.map((cls, idx) => {
                const meta = getClassMeta(cls);
                return (
                  <button
                    key={`${cls}-${idx}`}
                    type="button"
                    onClick={() => handleRemoveSlot(idx)}
                    title={`Remover ${cls} do time`}
                    className="group inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-950/55 px-2.5 py-1 text-xs font-bold text-emerald-100 hover:border-rose-400/70 hover:bg-rose-950/55 hover:text-rose-200 transition"
                  >
                    <span style={{ color: meta.accentColor }}>
                      <ClassIcon name={cls} className="h-3.5 w-3.5" />
                    </span>
                    <span>{idx === 0 ? `${cls} (Líder)` : cls}</span>
                    <X className="h-3 w-3 opacity-70 group-hover:opacity-100" />
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Active run preservation notice */}
        {activeRunSummary && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-amber-950/70 px-4 py-2 text-xs text-amber-100 backdrop-blur-md shadow-xl">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
              <span>
                Você já possui uma jornada ativa em{' '}
                <strong>
                  {activeRunSummary.biome} ({activeRunSummary.currentStage}/
                  {activeRunSummary.maxStages})
                </strong>
                . Iniciar uma nova expedição encerrará a anterior.
              </span>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleResumeExisting()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-emerald-300 transition shrink-0"
            >
              <Play className="h-3 w-3 fill-slate-950" />
              Continuar Jornada Atual
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="rounded-xl border border-rose-500/45 bg-rose-950/80 px-4 py-2 text-xs text-rose-200 backdrop-blur-md">
            {errorMessage}
          </div>
        )}
      </header>

      {/* ================================================================= */}
      {/* OPEN 3D SHOWCASE SPACER (Selected .glb heroes visible right here) */}
      {/* ================================================================= */}
      <div className="flex-1 min-h-[175px] sm:min-h-[215px]" />

      {/* ================================================================= */}
      {/* BOTTOM DECK: 10 Compact Class Cards (Left) + Inspector (Right)    */}
      {/* ================================================================= */}
      <section className="pointer-events-auto relative z-20 mx-auto w-full max-w-6xl space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* LEFT: 10 Class Cards in Clean Responsive 2-Column Scrollable Grid */}
          <div className="lg:col-span-7 flex flex-col rounded-2xl border border-white/10 bg-slate-950/65 p-3 backdrop-blur-xl shadow-2xl">
            <div className="flex items-center justify-between gap-2 px-1 pb-2.5 mb-2 border-b border-white/10">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                Classes Disponíveis
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-950/60 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                <Sparkles className="h-3 w-3 text-amber-300" />
                {unlockedCount}/{HERO_CLASSES.length} Desbloqueadas
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[430px] overflow-y-auto pr-1">
              {HERO_CLASSES.map((cls) => {
                const unlocked = isClassUnlocked(cls);
                const countInParty = setupPartyClasses.filter(
                  (c) => c === cls.name
                ).length;
                const isInParty = countInParty > 0;
                const isInspected = inspectedClass === cls.name;
                const ratings = CLASS_RATINGS[cls.name];

                return (
                  <div
                    key={cls.name}
                    onMouseEnter={() => setInspectedClass(cls.name)}
                    onClick={() => setInspectedClass(cls.name)}
                    className={`flex flex-col justify-between rounded-xl border p-3 cursor-pointer transition-all ${
                      !unlocked
                        ? isInspected
                          ? 'border-purple-400/75 bg-slate-950/90 opacity-85 shadow-[0_0_20px_rgba(168,85,247,0.18)]'
                          : 'border-white/8 bg-slate-950/75 opacity-60 grayscale-[45%] hover:opacity-80 hover:border-purple-400/45'
                        : isInspected
                        ? 'border-amber-400/80 bg-slate-950/92 shadow-[0_0_22px_rgba(245,158,11,0.16)]'
                        : isInParty
                        ? 'border-emerald-400/50 bg-slate-950/82 hover:border-emerald-300/80'
                        : 'border-white/12 bg-slate-950/74 hover:border-white/30'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-slate-900/90"
                            style={{
                              color: unlocked ? cls.accentColor : '#94a3b8',
                            }}
                          >
                            <ClassIcon name={cls.name} className="h-4 w-4" />
                            {!unlocked && (
                              <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-purple-400/70 bg-slate-950 text-purple-300">
                                <Lock className="h-2.5 w-2.5" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-xs sm:text-sm font-bold text-slate-100 truncate">
                              {cls.name}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {cls.role}
                            </div>
                          </div>
                        </div>

                        {!unlocked ? (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-purple-400/45 bg-purple-950/70 px-2 py-0.5 text-[9px] font-bold text-purple-200">
                            <Lock className="h-2.5 w-2.5" />
                            Não desbloqueada
                          </span>
                        ) : (
                          isInParty && (
                            <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-bold text-emerald-200">
                              <Check className="h-2.5 w-2.5" />
                              {countInParty > 1 ? `x${countInParty}` : 'No Time'}
                            </span>
                          )
                        )}
                      </div>

                      {/* 3 Quick Visual Rating Bars */}
                      <div className="space-y-1">
                        {[
                          {
                            label: 'ATK',
                            val: ratings.ataque,
                            bar: 'from-amber-500 to-orange-400',
                          },
                          {
                            label: 'DEF',
                            val: ratings.defesa,
                            bar: 'from-sky-500 to-cyan-400',
                          },
                          {
                            label: 'SUP',
                            val: ratings.suporte,
                            bar: 'from-emerald-500 to-teal-400',
                          },
                        ].map((r) => (
                          <div
                            key={r.label}
                            className="flex items-center gap-1.5 text-[9.5px]"
                          >
                            <span className="w-7 font-mono font-semibold text-slate-500">
                              {r.label}
                            </span>
                            <div className="h-1 flex-1 rounded-full bg-slate-900 overflow-hidden border border-white/5">
                              <div
                                className={`h-full bg-gradient-to-r ${r.bar} rounded-full`}
                                style={{ width: `${r.val}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Add / In-Team / Locked Action Strip */}
                    <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center gap-1.5">
                      {!unlocked ? (
                        <div className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-purple-500/30 bg-purple-950/35 px-2.5 py-1 text-[10px] font-semibold text-purple-200/90">
                          <Lock className="h-3 w-3 shrink-0" />
                          Clique para ver pista
                        </div>
                      ) : isInParty ? (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleQuickClass(cls.name);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2 py-1 text-[10.5px] font-bold text-emerald-200 hover:border-rose-400/60 hover:bg-rose-500/15 hover:text-rose-200 transition"
                          >
                            <Check className="h-3 w-3" /> No Time
                          </button>
                          {canAddMore && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddClass(cls.name);
                              }}
                              title={`Adicionar outro ${cls.name}`}
                              className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10.5px] font-bold text-slate-200 hover:border-amber-400/60 hover:text-amber-200 transition"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAddMore}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddClass(cls.name);
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/12 px-2.5 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition disabled:opacity-35"
                        >
                          <Plus className="h-3 w-3" />
                          Adicionar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Detailed Class Inspection Panel */}
          <aside className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-white/14 bg-slate-950/88 p-4 backdrop-blur-xl shadow-2xl">
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5 mb-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900"
                    style={{
                      color: inspectedUnlocked
                        ? inspectedMeta.accentColor
                        : '#c084fc',
                    }}
                  >
                    <ClassIcon name={inspectedMeta.name} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-slate-100 leading-tight truncate">
                      {inspectedMeta.name}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        — {inspectedMeta.title}
                      </span>
                    </h3>
                    <div className="text-[11px] font-semibold text-emerald-300">
                      {inspectedMeta.role}
                    </div>
                  </div>
                </div>

                {!inspectedUnlocked && (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-purple-400/55 bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-bold text-purple-200">
                    <Lock className="h-3 w-3" />
                    Bloqueada
                  </span>
                )}
              </div>

              {/* Unlock Hint Callout when Locked */}
              {!inspectedUnlocked && inspectedUnlockHint && (
                <div className="mb-3 rounded-xl border border-purple-400/45 bg-gradient-to-r from-purple-950/80 to-indigo-950/75 px-3 py-2.5 text-xs text-purple-100 shadow-lg">
                  <div className="flex items-center gap-1.5 font-bold text-amber-200 mb-1">
                    <Lock className="h-3.5 w-3.5 text-purple-300 shrink-0" />
                    Como Desbloquear
                  </div>
                  <p className="text-[11px] leading-relaxed text-purple-100/95">
                    {inspectedUnlockHint}
                  </p>
                </div>
              )}

              <p className="text-xs text-slate-300 leading-relaxed mb-2.5">
                {inspectedMeta.description}
              </p>

              {/* Discrete Evolution Paths Preview */}
              {inspectedEvolutions.length >= 2 && (
                <div className="mb-3 flex items-center gap-1.5 rounded-lg border border-amber-400/25 bg-amber-950/25 px-2.5 py-1.5 text-[11px] text-amber-100/95">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  <span className="text-slate-300">Evolui para:</span>
                  <span className="font-bold text-amber-200">
                    {inspectedEvolutions[0].name}
                  </span>
                  <span className="text-slate-400">ou</span>
                  <span className="font-bold text-amber-200">
                    {inspectedEvolutions[1].name}
                  </span>
                </div>
              )}

              {/* Clean Base Stats Table */}
              <div className="grid grid-cols-4 gap-1.5 mb-3 text-center">
                {[
                  {
                    label: 'HP',
                    val: inspectedMeta.base.hp,
                    cls: 'text-rose-300',
                  },
                  {
                    label: 'MP',
                    val: inspectedMeta.base.mana,
                    cls: 'text-sky-300',
                  },
                  {
                    label: 'ATK',
                    val: inspectedMeta.base.atk,
                    cls: 'text-amber-200',
                  },
                  {
                    label: 'MAG',
                    val: inspectedMeta.base.mag,
                    cls: 'text-fuchsia-200',
                  },
                  {
                    label: 'DEF',
                    val: inspectedMeta.base.def,
                    cls: 'text-emerald-200',
                  },
                  {
                    label: 'RES',
                    val: inspectedMeta.base.res,
                    cls: 'text-cyan-200',
                  },
                  {
                    label: 'SPD',
                    val: inspectedMeta.base.spd,
                    cls: 'text-violet-200',
                  },
                  {
                    label: 'CRIT',
                    val: `${Math.round(inspectedMeta.base.crit * 100)}%`,
                    cls: 'text-yellow-200',
                  },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="rounded-lg border border-white/6 bg-slate-900/80 py-1.5 px-1"
                  >
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      {s.label}
                    </div>
                    <div className={`font-mono text-xs font-bold ${s.cls}`}>
                      {s.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* 4 Initial Skills with Mana Cost & Cooldown */}
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Habilidades Iniciais
                </div>
                <div className="space-y-1.5">
                  {inspectedMeta.skills.map((sk) => (
                    <div
                      key={sk.id}
                      className="rounded-lg border border-white/8 bg-slate-900/75 px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-100">
                          {sk.name}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {sk.cooldown > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-950/75 border border-amber-500/35 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-200">
                              <Clock className="h-2.5 w-2.5" />
                              CD {sk.cooldown}t
                            </span>
                          )}
                          <span className="rounded bg-sky-500/15 border border-sky-400/30 px-1.5 py-0.5 font-mono text-[9px] font-bold text-sky-300">
                            {sk.manaCost} MP
                          </span>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-snug mt-0.5">
                        {sk.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* Final Launch Bar */}
        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={setupPartyClasses.length === 0 || isBusy}
            onClick={() => void handleStartExpedition()}
            className="w-full sm:w-auto sm:min-w-[340px] inline-flex items-center justify-center gap-2.5 rounded-2xl border border-amber-300/70 bg-gradient-to-r from-amber-500 via-orange-400 to-amber-500 px-8 py-3.5 font-display text-base font-black tracking-wide text-slate-950 shadow-[0_0_32px_rgba(245,158,11,0.38)] hover:brightness-110 active:scale-[0.99] transition disabled:opacity-35 disabled:cursor-not-allowed"
          >
            {isBusy ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Preparando Expedição...
              </>
            ) : (
              <>
                <Swords className="h-5 w-5" />
                Iniciar Expedição ({setupPartyClasses.length}/4{' '}
                {setupPartyClasses.length === 1 ? 'Herói' : 'Heróis'})
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}

export default PartySetupScreen;
