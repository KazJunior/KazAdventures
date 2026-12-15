import {
  ArrowRight,
  Check,
  Coins,
  Gem,
  Heart,
  Loader2,
  Package,
  Sparkles,
  Store,
} from 'lucide-react';
import { getAreaConfig } from '@shared/data/areas';
import { useBattleStore } from '../store/battleStore';

export function ShopModal() {
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const shopStock = useBattleStore((s) => s.shopStock);
  const isBusy = useBattleStore((s) => s.isBusy);
  const buyShopConsumable = useBattleStore((s) => s.buyShopConsumable);
  const buyShopRelic = useBattleStore((s) => s.buyShopRelic);
  const healHeroAtShop = useBattleStore((s) => s.healHeroAtShop);
  const leaveShop = useBattleStore((s) => s.leaveShop);

  if (!run || !shopStock) return null;

  const area = getAreaConfig(run.currentAct ?? 1);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-4 py-6 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-4xl my-auto overflow-hidden rounded-2xl border border-amber-400/35 bg-slate-950/94 shadow-2xl shadow-black/90">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-amber-500/20 via-stone-900/80 to-emerald-950/35 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/15 text-amber-300 shadow-lg">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-amber-100">
                  Mercador Itinerante
                </h2>
                <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                  Ato {area.act} • {area.name}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Suprimentos de campanha, relíquia rara e serviços de curandeiro
                ambulante.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-4 py-2 font-mono text-sm font-black text-amber-300 shadow">
            <Coins className="h-4 w-4 text-amber-400" />
            {run.gold} Ouro
          </span>
        </div>

        <div className="space-y-5 p-6 max-h-[68vh] overflow-y-auto">
          {/* 1. Consumables (4 procedural act-scaled items) */}
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300 mb-2.5">
              <Package className="h-3.5 w-3.5" /> Consumíveis de Expedição
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {shopStock.consumables.map(({ item, price }) => {
                const canAfford = run.gold >= price;
                const ownedQty =
                  run.inventoryJson.find((i) => i.id === item.id)?.quantity ?? 0;

                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-xl border border-white/12 bg-slate-900/80 p-3.5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1.5 mb-1">
                        <span className="text-xs font-bold text-slate-100 leading-tight">
                          {item.name}
                        </span>
                        <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-300">
                          x{ownedQty}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        {item.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!canAfford || isBusy}
                      onClick={() => void buyShopConsumable(item, price)}
                      className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition disabled:opacity-35"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      {price} Ouro
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Passive Run Relic + 3. Traveling Healer Service */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* 1 Unowned Passive Run Relic */}
            <div className="lg:col-span-5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300 mb-2.5">
                <Gem className="h-3.5 w-3.5" /> Relíquia Passiva da Run
              </h3>
              {shopStock.relics.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4 text-xs text-slate-400">
                  Você já colecionou todas as relíquias disponíveis desta loja!
                </div>
              ) : (
                shopStock.relics.map(({ relic, price, purchased }) => {
                  const canAfford = run.gold >= price && !purchased;
                  return (
                    <div
                      key={relic.id}
                      className={`flex flex-col justify-between rounded-xl border p-4 h-[calc(100%-26px)] ${
                        purchased
                          ? 'border-emerald-400/35 bg-emerald-950/25 opacity-75'
                          : 'border-amber-400/40 bg-gradient-to-br from-amber-950/35 to-slate-900/90 shadow-lg'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="font-display text-sm font-bold text-amber-100">
                            {relic.name}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              relic.rarity === 'rare'
                                ? 'bg-purple-500/25 text-purple-200 border border-purple-400/40'
                                : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                            }`}
                          >
                            {relic.rarity === 'rare' ? 'Rara' : 'Passiva'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {relic.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford || isBusy}
                        onClick={() => void buyShopRelic(relic, price)}
                        className="mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/55 bg-amber-500/20 px-3 py-2 text-xs font-black text-amber-100 hover:bg-amber-400 hover:text-slate-950 transition disabled:opacity-40"
                      >
                        {purchased ? (
                          <>
                            <Check className="h-4 w-4" /> Relíquia Adquirida
                          </>
                        ) : (
                          <>
                            <Coins className="h-4 w-4" /> Comprar ({price} Ouro)
                          </>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Traveling Healer Service */}
            <div className="lg:col-span-7">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300 mb-2.5">
                <Heart className="h-3.5 w-3.5" /> Serviço do Curandeiro Ambulante
              </h3>
              <div className="rounded-xl border border-white/12 bg-slate-900/75 p-3 space-y-2">
                {allies.map((hero) => {
                  const isFallen = hero.hp <= 0;
                  const isFull = !isFallen && hero.hp >= hero.maxHp;
                  const servicePrice = isFallen
                    ? shopStock.revivePrice
                    : shopStock.healPrice;
                  const canHeal = !isFull && run.gold >= servicePrice && !isBusy;
                  const hpPct = Math.max(
                    0,
                    Math.min(100, (hero.hp / Math.max(1, hero.maxHp)) * 100)
                  );

                  return (
                    <div
                      key={hero.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/8 bg-slate-950/75 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-slate-100 truncate">
                            {hero.name}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            HP {hero.hp}/{hero.maxHp}
                          </span>
                          {isFallen && (
                            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">
                              Caído
                            </span>
                          )}
                        </div>
                        <div className="mt-1 h-1.5 w-full max-w-[200px] rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-red-600 to-rose-500 transition-all duration-300"
                            style={{ width: `${hpPct}%` }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canHeal}
                        onClick={() => void healHeroAtShop(hero.id)}
                        className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-35 ${
                          isFallen
                            ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-400 hover:text-slate-950'
                            : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-400 hover:text-slate-950'
                        }`}
                      >
                        {isFull ? (
                          'HP Cheio'
                        ) : isFallen ? (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            Reviver 50% ({servicePrice}g)
                          </>
                        ) : (
                          <>
                            <Heart className="h-3.5 w-3.5" />
                            Curar +40% ({servicePrice}g)
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 bg-slate-900/85 px-6 py-4">
          <span className="text-[11px] text-slate-400">
            Todas as compras são salvas automaticamente no NeonDB.
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void leaveShop()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-5 py-2.5 text-sm font-black text-slate-950 hover:from-emerald-400 hover:to-teal-300 transition disabled:opacity-50"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                Sair da Loja <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ShopModal;
