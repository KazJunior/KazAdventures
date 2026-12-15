import {
  AlertTriangle,
  ArrowRight,
  ArrowUpCircle,
  CheckCircle2,
  Coins,
  Crosshair,
  Crown,
  Droplets,
  Feather,
  Flame,
  Footprints,
  Gem,
  Hammer,
  Heart,
  Loader2,
  Moon,
  Package,
  Skull,
  Sparkles,
  Store,
  Zap,
} from 'lucide-react';
import {
  COMBAT_MODIFIER_LABELS,
  type EventChoice,
  type EventIconType,
} from '@shared/data/events';
import { useBattleStore } from '../store/battleStore';
import { sound } from '../utils/sound';

function EventIcon({
  type,
  color,
}: {
  type: EventIconType;
  color: string;
}) {
  const props = { className: 'h-7 w-7', style: { color } };
  switch (type) {
    case 'moon':
      return <Moon {...props} />;
    case 'merchant':
      return <Store {...props} />;
    case 'fairy':
      return <Sparkles {...props} />;
    case 'mushroom':
      return <Droplets {...props} />;
    case 'chest':
      return <Package {...props} />;
    case 'camp':
      return <Flame {...props} />;
    case 'bridge':
      return <Footprints {...props} />;
    case 'altar':
      return <Skull {...props} />;
    case 'spring':
      return <Droplets {...props} />;
    case 'spirit':
      return <Crosshair {...props} />;
    case 'raven':
      return <Feather {...props} />;
    case 'forge':
      return <Hammer {...props} />;
    case 'blessing':
      return <Crown {...props} />;
    case 'wrath':
      return <Zap {...props} />;
    case 'treasure':
      return <Gem {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

function getRiskPillStyle(tone: EventChoice['riskTone']) {
  switch (tone) {
    case 'danger':
      return 'border-rose-500/40 bg-rose-500/15 text-rose-200';
    case 'cost':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
    case 'magic':
      return 'border-sky-500/40 bg-sky-500/15 text-sky-200';
    case 'reward':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
    default:
      return 'border-white/15 bg-white/5 text-slate-300';
  }
}

export function EventModal() {
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const currentEvent = useBattleStore((s) => s.currentEvent);
  const lastEventResolution = useBattleStore((s) => s.lastEventResolution);
  const isBusy = useBattleStore((s) => s.isBusy);
  const errorMessage = useBattleStore((s) => s.errorMessage);
  const chooseEventOption = useBattleStore((s) => s.chooseEventOption);
  const proceedAfterEvent = useBattleStore((s) => s.proceedAfterEvent);
  const openProgressionModal = useBattleStore((s) => s.openProgressionModal);

  if (!run || !currentEvent) return null;

  const totalUnspentPoints = allies.reduce(
    (sum, a) => sum + a.unspentStatPoints,
    0
  );
  const totalPendingMilestones = allies.reduce(
    (sum, a) => sum + a.pendingSkillMilestones.length,
    0
  );

  const isChainEvent = currentEvent.condition?.priority === 'high';
  const nextModifierInfo = lastEventResolution?.nextCombatModifier
    ? COMBAT_MODIFIER_LABELS[lastEventResolution.nextCombatModifier]
    : null;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 py-8 bg-slate-950/60 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-slate-950/90 backdrop-blur-xl shadow-2xl shadow-black/80 my-auto">
        {/* Atmospheric themed header */}
        <div
          className={`relative bg-gradient-to-br ${currentEvent.backdropClass} border-b border-white/10 px-6 py-5`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-slate-950/70 shadow-lg"
                style={{
                  boxShadow: `0 0 24px ${currentEvent.accentColor}30`,
                }}
              >
                <EventIcon
                  type={currentEvent.icon}
                  color={currentEvent.accentColor}
                />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="rounded-full border border-white/15 bg-slate-950/60 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    {run.biome} • Estágio {run.currentStage}/{run.maxStages}
                  </span>
                  {isChainEvent && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                      <Sparkles className="h-2.5 w-2.5" />
                      Consequência de Escolha
                    </span>
                  )}
                </div>
                <h2 className="font-display text-2xl font-bold text-slate-100 leading-tight">
                  {currentEvent.title}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {currentEvent.subtitle}
                </p>
              </div>
            </div>

            {/* Compact player resources strip */}
            <div className="hidden sm:flex flex-col items-end gap-1 rounded-xl border border-white/10 bg-slate-950/65 px-3 py-2 text-[11px] font-mono">
              <span className="inline-flex items-center gap-1.5 text-rose-300">
                <Heart className="h-3 w-3 fill-rose-500/40" />
                {run.hp}/{run.maxHp}
              </span>
              <span className="inline-flex items-center gap-1.5 text-sky-300">
                <Sparkles className="h-3 w-3" />
                {run.mana}/{run.maxMana} MP
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <Coins className="h-3 w-3" />
                {run.gold} Ouro
              </span>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6">
          <p className="text-sm leading-relaxed text-slate-200">
            {currentEvent.description}
          </p>

          {errorMessage && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              {errorMessage}
            </div>
          )}

          {/* Choices OR Outcome */}
          {!lastEventResolution ? (
            <div className="mt-5 space-y-2.5">
              {currentEvent.choices.map((choice) => {
                const lacksGold =
                  choice.requiresGold !== undefined &&
                  run.gold < choice.requiresGold;
                const lacksMana =
                  choice.requiresMana !== undefined &&
                  run.mana < choice.requiresMana;
                const disabled = isBusy || lacksGold || lacksMana;

                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      sound.playClick();
                      void chooseEventOption(choice);
                    }}
                    className="group w-full text-left rounded-xl border border-white/10 bg-slate-900/75 px-4 py-3.5 hover:border-amber-400/55 hover:bg-slate-800/80 disabled:opacity-45 disabled:cursor-not-allowed transition-all"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-100 group-hover:text-amber-100 transition">
                        {choice.label}
                      </span>
                      {lacksGold && (
                        <span className="rounded bg-rose-950/90 border border-rose-500/40 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                          Ouro insuficiente ({choice.requiresGold})
                        </span>
                      )}
                      {!lacksGold && lacksMana && (
                        <span className="rounded bg-sky-950/90 border border-sky-500/40 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                          Mana insuficiente ({choice.requiresMana} MP)
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${getRiskPillStyle(
                          choice.riskTone
                        )}`}
                      >
                        {choice.riskTag}
                      </span>
                    </div>
                  </button>
                );
              })}

              {isBusy && (
                <div className="flex items-center justify-center gap-2 pt-2 text-xs text-amber-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Registrando escolha no NeonDB...
                </div>
              )}
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {/* Detailed Outcome Card */}
              <div className="rounded-xl border border-amber-400/30 bg-slate-900/85 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1.5">
                  Desfecho da Escolha
                </div>
                <p className="text-sm leading-relaxed text-slate-100">
                  {lastEventResolution.outcomeText}
                </p>

                {/* Outcome impact tags */}
                {lastEventResolution.summaryTags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {lastEventResolution.summaryTags.map((tag, i) => (
                      <span
                        key={i}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          tag.startsWith('-') || tag.includes('Emboscada') || tag.includes('Maldição')
                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                            : tag.startsWith('Flag:')
                            ? 'border-purple-400/40 bg-purple-500/15 text-purple-200'
                            : tag.includes('Elite')
                            ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
                            : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                        }`}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Highlight next combat modifier if triggered */}
                {nextModifierInfo && (
                  <div
                    className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                      nextModifierInfo.tone === 'danger'
                        ? 'border-rose-500/40 bg-rose-950/50 text-rose-200'
                        : nextModifierInfo.tone === 'elite'
                        ? 'border-amber-400/45 bg-amber-950/50 text-amber-200'
                        : 'border-emerald-400/40 bg-emerald-950/50 text-emerald-200'
                    }`}
                  >
                    <strong>Próximo Combate — {nextModifierInfo.title}:</strong>{' '}
                    {nextModifierInfo.description}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300/90">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Evento registrado no NeonDB
                </span>
                <div className="flex items-center gap-2">
                  {(totalUnspentPoints > 0 || totalPendingMilestones > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        openProgressionModal();
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-bold transition ${
                        totalPendingMilestones > 0
                          ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200 animate-pulse'
                          : 'border-amber-400/70 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                      }`}
                    >
                      <ArrowUpCircle className="h-4 w-4" />
                      {totalPendingMilestones > 0
                        ? `Nova Skill! (${totalUnspentPoints} pts)`
                        : `Evoluir (+${totalUnspentPoints} pts)`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      void proceedAfterEvent();
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-orange-400 transition"
                  >
                    Voltar ao Mapa
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default EventModal;
