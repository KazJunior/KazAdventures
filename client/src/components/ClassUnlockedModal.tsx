import { useEffect } from 'react';
import { CheckCircle2, Sparkles, Unlock } from 'lucide-react';
import { getEvolutionsForBaseClass } from '@shared/data/evolutions';
import { getClassMeta } from '../data/gameData';
import { useAuthStore } from '../store/authStore';
import { sound } from '../utils/sound';
import { ClassIcon } from './ClassVisuals';

export function ClassUnlockedModal() {
  const celebration = useAuthStore((s) => s.classUnlockedCelebration);
  const dismiss = useAuthStore((s) => s.dismissClassUnlockedCelebration);

  useEffect(() => {
    if (celebration) {
      sound.playAscensionFanfare();
    }
  }, [celebration]);

  if (!celebration) return null;

  const meta = getClassMeta(celebration.className);
  const evolutions = getEvolutionsForBaseClass(meta.id);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-md">
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border-2 bg-slate-950/95 shadow-2xl"
        style={{
          borderColor: `${meta.accentColor}90`,
          boxShadow: `0 0 55px ${meta.accentColor}35`,
        }}
      >
        {/* Top Celebratory Header */}
        <div
          className="relative px-6 py-6 text-center border-b border-white/10"
          style={{
            background: `radial-gradient(circle at top, ${meta.accentColor}30, rgba(2,6,23,0.96) 72%)`,
          }}
        >
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-500/20 px-3.5 py-1 text-[10px] font-black uppercase tracking-[0.22em] text-amber-200 mb-3">
            <Unlock className="h-3.5 w-3.5 text-amber-300" />
            Desbloqueio Permanente
          </div>

          <div
            className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border-2 bg-slate-900/90 shadow-xl"
            style={{
              borderColor: meta.accentColor,
              color: meta.accentColor,
              boxShadow: `0 0 28px ${meta.accentColor}50`,
            }}
          >
            <ClassIcon name={meta.name} className="h-8 w-8" />
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-black tracking-wide text-amber-100">
            🔓 NOVA CLASSE DESBLOQUEADA:{' '}
            <span style={{ color: meta.accentColor }}>
              {meta.name.toUpperCase()}!
            </span>
          </h2>
          <p className="mt-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
            {meta.title} • {meta.role}
          </p>
        </div>

        {/* Body Summary */}
        <div className="p-6 space-y-4">
          {celebration.victoryText && (
            <p className="rounded-xl border border-amber-400/25 bg-amber-950/25 px-3.5 py-2.5 text-xs leading-relaxed text-amber-100/95">
              {celebration.victoryText}
            </p>
          )}

          <p className="text-sm leading-relaxed text-slate-200">
            {meta.description}
          </p>

          {/* Compact Stat Highlights */}
          <div className="grid grid-cols-4 gap-1.5 text-center">
            {[
              { label: 'HP', val: meta.base.hp, cls: 'text-rose-300' },
              { label: 'MP', val: meta.base.mana, cls: 'text-sky-300' },
              { label: 'ATK', val: meta.base.atk, cls: 'text-amber-200' },
              { label: 'MAG', val: meta.base.mag, cls: 'text-fuchsia-200' },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-lg border border-white/10 bg-slate-900/80 py-1.5"
              >
                <div className="text-[9px] font-bold uppercase text-slate-500">
                  {s.label}
                </div>
                <div className={`font-mono text-xs font-bold ${s.cls}`}>
                  {s.val}
                </div>
              </div>
            ))}
          </div>

          {evolutions.length >= 2 && (
            <div className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2 text-xs text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span>Caminhos de Evolução:</span>
              <strong className="text-amber-200">{evolutions[0].name}</strong>
              <span className="text-slate-500">ou</span>
              <strong className="text-amber-200">{evolutions[1].name}</strong>
            </div>
          )}

          {celebration.unlockedForUsernames &&
            celebration.unlockedForUsernames.length > 0 && (
              <div className="text-center text-xs text-emerald-200/90">
                Desbloqueada no grupo para:{' '}
                <strong>
                  {celebration.unlockedForUsernames
                    .map((u) => `@${u}`)
                    .join(', ')}
                </strong>
              </div>
            )}

          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-3.5 py-2.5 text-center text-xs text-emerald-100">
            Esta classe foi salva permanentemente na sua conta e já estará
            disponível nas próximas expedições!
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              dismiss();
            }}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-400 to-amber-500 px-5 py-3 font-display text-sm font-black text-slate-950 shadow-lg hover:brightness-110 transition"
          >
            <CheckCircle2 className="h-4 w-4" />
            Continuar Expedição
          </button>
        </div>
      </div>
    </div>
  );
}

export default ClassUnlockedModal;
