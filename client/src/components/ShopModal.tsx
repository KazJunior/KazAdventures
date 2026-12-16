import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Gem,
  Heart,
  Leaf,
  Loader2,
  Lock,
  Package,
  RefreshCw,
  Shield,
  Sparkles,
  Store,
  Sword,
  X,
} from 'lucide-react';
import type { RelicDTO } from '@shared/types';
import {
  MAX_ARTIFACTS_PER_PLAYER,
  formatArtifactBonusesSummary,
  getActiveArtifactFromList,
  getAreaConfig,
} from '@shared/data/areas';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';

export function ArtifactIcon({
  icon,
  className = 'h-4 w-4',
}: {
  icon?: string;
  className?: string;
}) {
  switch (icon) {
    case 'heart':
      return <Heart className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'sword':
      return <Sword className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'leaf':
      return <Leaf className={className} />;
    case 'coins':
      return <Coins className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'flame':
      return <Flame className={className} />;
    default:
      return <Gem className={className} />;
  }
}

export function ShopModal() {
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const shopStock = useBattleStore((s) => s.shopStock);
  const isBusy = useBattleStore((s) => s.isBusy);
  const buyShopConsumable = useBattleStore((s) => s.buyShopConsumable);
  const buyShopRelic = useBattleStore((s) => s.buyShopRelic);
  const healHeroAtShop = useBattleStore((s) => s.healHeroAtShop);
  const leaveShop = useBattleStore((s) => s.leaveShop);

  // Co-op multiplayer individual economy & synchronized exit
  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoom = useMultiplayerStore((s) => s.room);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const mpBusy = useMultiplayerStore((s) => s.isBusy);
  const mpError = useMultiplayerStore((s) => s.errorMessage);
  const pusherConfigured = useMultiplayerStore((s) => s.pusherConfigured);
  const performPlayerAction = useMultiplayerStore((s) => s.performPlayerAction);
  const toggleReadyCheck = useMultiplayerStore((s) => s.toggleReadyCheck);
  const manualSync = useMultiplayerStore((s) => s.manualSync);

  const [pendingReplacement, setPendingReplacement] = useState<{
    newRelic: RelicDTO;
    price: number;
  } | null>(null);
  const [confirmingReplace, setConfirmingReplace] = useState(false);
  const [localShopError, setLocalShopError] = useState<string | null>(null);

  const isMultiplayer = mpMode === 'multiplayer' && Boolean(mpRoom);
  const myMember = useMemo(
    () =>
      isMultiplayer
        ? mpMembers.find((m) => m.playerId === myPlayerId) ?? null
        : null,
    [isMultiplayer, mpMembers, myPlayerId]
  );

  if (!run || !shopStock) return null;

  const area = getAreaConfig(
    run.currentAct ?? 1,
    run.mapStateJson?.biomeId ?? run.mapStateJson?.areaId ?? run.biome
  );
  const displayGold = isMultiplayer ? (myMember?.gold ?? 0) : run.gold;
  const displayInventory = isMultiplayer
    ? (myMember?.inventoryJson ?? [])
    : run.inventoryJson;
  const currentArtifact = getActiveArtifactFromList(
    isMultiplayer ? myMember?.relicsJson : run.relicsJson
  );
  const currentArtifactBonuses = currentArtifact
    ? formatArtifactBonusesSummary(currentArtifact)
    : [];
  const effectiveBusy = isBusy || (isMultiplayer && mpBusy) || confirmingReplace;

  const readyCheck =
    isMultiplayer && mpRoom?.readyChecksJson?.phase === 'shop'
      ? mpRoom.readyChecksJson
      : null;
  const readyPlayerIds = readyCheck?.readyPlayerIds ?? [];
  const amIReady = Boolean(myPlayerId && readyPlayerIds.includes(myPlayerId));
  const totalMembers = Math.max(1, mpMembers.length);

  const handleBuyConsumable = async (
    item: (typeof shopStock.consumables)[number]['item'],
    price: number
  ) => {
    setLocalShopError(null);
    if (isMultiplayer) {
      sound.playClick();
      const ok = await performPlayerAction({
        action: 'shop_buy_consumable',
        item,
        price,
      });
      if (ok) sound.playFocus();
      return;
    }
    await buyShopConsumable(item, price);
  };

  const executeArtifactPurchase = async (
    relic: RelicDTO,
    price: number,
    replaceExisting: boolean
  ) => {
    setLocalShopError(null);
    if (isMultiplayer) {
      sound.playClick();
      const ok = await performPlayerAction({
        action: 'shop_buy_relic',
        relicId: relic.id,
        price,
        replaceExisting,
      });
      if (ok) {
        sound.playLevelUp();
        setPendingReplacement(null);
      }
      return;
    }
    const res = await buyShopRelic(relic, price, replaceExisting);
    if (res.ok) {
      setPendingReplacement(null);
    } else if (res.requiresConfirmation) {
      setPendingReplacement({ newRelic: relic, price });
    } else if (res.error) {
      setLocalShopError(res.error);
    }
  };

  const handleClickBuyRelic = async (relic: RelicDTO, price: number) => {
    setLocalShopError(null);
    if (currentArtifact && currentArtifact.id === relic.id) return;
    if (displayGold < price) return;

    // If player already owns 1 different artifact -> open confirmation modal instead of buying immediately!
    if (currentArtifact) {
      sound.playClick();
      setPendingReplacement({ newRelic: relic, price });
      return;
    }

    await executeArtifactPurchase(relic, price, false);
  };

  const handleConfirmReplacement = async () => {
    if (!pendingReplacement || confirmingReplace) return;
    setConfirmingReplace(true);
    try {
      await executeArtifactPurchase(
        pendingReplacement.newRelic,
        pendingReplacement.price,
        true
      );
    } finally {
      setConfirmingReplace(false);
    }
  };

  const handleHealOrReviveHero = async (
    heroId: string,
    heroSlot: number,
    isFallen: boolean,
    price: number
  ) => {
    setLocalShopError(null);
    if (isMultiplayer) {
      sound.playClick();
      const ok = await performPlayerAction({
        action: isFallen ? 'shop_revive_hero' : 'shop_heal_hero',
        heroSlot,
        price,
      });
      if (ok) sound.playFocus();
      return;
    }
    await healHeroAtShop(heroId);
  };

  const displayedError = localShopError ?? (isMultiplayer ? mpError : null);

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
                Suprimentos de campanha, artefato individual (máx.{' '}
                {MAX_ARTIFACTS_PER_PLAYER}) e curandeiro ambulante.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isMultiplayer && !pusherConfigured && (
              <button
                type="button"
                onClick={() => void manualSync()}
                title="Sincronizar sala"
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
            <span
              title={
                isMultiplayer
                  ? 'Seu Ouro individual para compras na loja'
                  : 'Ouro da expedição'
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-4 py-2 font-mono text-sm font-black text-amber-300 shadow"
            >
              <Coins className="h-4 w-4 text-amber-400" />
              {displayGold} Ouro
              {isMultiplayer && (
                <span className="ml-1 text-[10px] font-semibold text-amber-200/80">
                  (Seu)
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Equipped Artifact Status Bar: "Seu Artefato Atual (0/1 ou 1/1)" */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-900/75 px-6 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-amber-200">
              Seu Artefato Atual ({currentArtifact ? 1 : 0}/
              {MAX_ARTIFACTS_PER_PLAYER})
            </span>
            {currentArtifact ? (
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-100">
                  <ArtifactIcon
                    icon={currentArtifact.icon}
                    className="h-3.5 w-3.5 text-amber-300 shrink-0"
                  />
                  {currentArtifact.name}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {currentArtifactBonuses.map((pill) => (
                    <span
                      key={pill}
                      className="rounded border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200"
                    >
                      {pill}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <span className="text-xs text-slate-400 italic">
                Nenhum artefato equipado
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-400">
            {isMultiplayer
              ? 'Aplica-se apenas aos seus heróis'
              : 'Limite: 1 artefato ativo por vez'}
          </span>
        </div>

        <div className="space-y-5 p-6 max-h-[64vh] overflow-y-auto">
          {displayedError && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
              <span className="inline-flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                {displayedError}
              </span>
              {localShopError && (
                <button
                  type="button"
                  onClick={() => setLocalShopError(null)}
                  className="rounded p-0.5 hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {/* 1. Consumables (4 procedural act-scaled items) */}
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300 mb-2.5">
              <Package className="h-3.5 w-3.5" /> Consumíveis de Expedição
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {shopStock.consumables.map(({ item, price }) => {
                const canAfford = displayGold >= price;
                const ownedQty =
                  displayInventory.find((i) => i.id === item.id)?.quantity ?? 0;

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
                      disabled={!canAfford || effectiveBusy}
                      onClick={() => void handleBuyConsumable(item, price)}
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

          {/* 2. Individual Passive Artifact + 3. Traveling Healer Service */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* 1 Passive Artifact Showcase */}
            <div className="lg:col-span-5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300 mb-2.5">
                <Gem className="h-3.5 w-3.5" /> Artefato da Loja (Máx. 1)
              </h3>
              {shopStock.relics.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4 text-xs text-slate-400">
                  Nenhum artefato adicional disponível nesta loja.
                </div>
              ) : (
                shopStock.relics.map(({ relic, price }) => {
                  const isSameAsEquipped = currentArtifact?.id === relic.id;
                  const willReplace =
                    Boolean(currentArtifact) && !isSameAsEquipped;
                  const canAfford = displayGold >= price && !isSameAsEquipped;
                  const bonusPills = formatArtifactBonusesSummary(relic);

                  return (
                    <div
                      key={relic.id}
                      className={`flex flex-col justify-between rounded-xl border p-4 h-[calc(100%-26px)] ${
                        isSameAsEquipped
                          ? 'border-emerald-400/40 bg-emerald-950/25 opacity-80'
                          : 'border-amber-400/40 bg-gradient-to-br from-amber-950/35 to-slate-900/90 shadow-lg'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-amber-100">
                            <ArtifactIcon
                              icon={relic.icon}
                              className="h-4 w-4 text-amber-300 shrink-0"
                            />
                            {relic.name}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              relic.rarity === 'rare'
                                ? 'bg-purple-500/25 text-purple-200 border border-purple-400/40'
                                : relic.rarity === 'boss'
                                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/45'
                                : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                            }`}
                          >
                            {relic.rarity === 'rare'
                              ? 'Raro'
                              : relic.rarity === 'boss'
                              ? 'Chefe'
                              : 'Comum'}
                          </span>
                        </div>

                        {bonusPills.length > 0 && (
                          <div className="flex flex-wrap gap-1 mb-2">
                            {bonusPills.map((pill) => (
                              <span
                                key={pill}
                                className="rounded border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200"
                              >
                                {pill}
                              </span>
                            ))}
                          </div>
                        )}

                        <p className="text-xs text-slate-300 leading-relaxed">
                          {relic.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford || effectiveBusy}
                        onClick={() => void handleClickBuyRelic(relic, price)}
                        className={`mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-black transition disabled:opacity-40 ${
                          isSameAsEquipped
                            ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200 cursor-not-allowed'
                            : willReplace
                            ? 'border-orange-400/65 bg-orange-500/20 text-orange-100 hover:bg-orange-400 hover:text-slate-950'
                            : 'border-amber-400/55 bg-amber-500/20 text-amber-100 hover:bg-amber-400 hover:text-slate-950'
                        }`}
                      >
                        {isSameAsEquipped ? (
                          <>
                            <Check className="h-4 w-4" /> Já Equipado
                          </>
                        ) : willReplace ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5" /> Substituir (
                            {price} Ouro)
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
                {allies.map((hero, idx) => {
                  const isFallen = hero.hp <= 0;
                  const isFull = !isFallen && hero.hp >= hero.maxHp;
                  const servicePrice = isFallen
                    ? shopStock.revivePrice
                    : shopStock.healPrice;
                  const isMine =
                    !isMultiplayer ||
                    !hero.ownerPlayerId ||
                    hero.ownerPlayerId === myPlayerId;
                  const heroSlot = hero.slot ?? idx;
                  const canHeal =
                    isMine &&
                    !isFull &&
                    displayGold >= servicePrice &&
                    !effectiveBusy;
                  const hpPct = Math.max(
                    0,
                    Math.min(100, (hero.hp / Math.max(1, hero.maxHp)) * 100)
                  );

                  return (
                    <div
                      key={hero.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                        isMultiplayer && isMine
                          ? 'border-emerald-400/35 bg-slate-950/80'
                          : 'border-white/8 bg-slate-950/75'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-slate-100 truncate">
                            {hero.name}
                          </span>
                          {isMultiplayer && hero.ownerUsername && (
                            <span
                              className={`text-[10px] font-semibold ${
                                isMine ? 'text-emerald-300' : 'text-slate-500'
                              }`}
                            >
                              @{hero.ownerUsername}
                            </span>
                          )}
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

                      {!isMine ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold text-slate-400">
                          <Lock className="h-3 w-3" /> Outro jogador
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canHeal}
                          onClick={() =>
                            void handleHealOrReviveHero(
                              hero.id,
                              heroSlot,
                              isFallen,
                              servicePrice
                            )
                          }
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
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-slate-900/85 px-6 py-4">
          <span className="text-[11px] text-slate-400">
            {isMultiplayer
              ? 'Compras usam seu Ouro individual. O grupo retorna junto ao mapa quando todos estiverem prontos.'
              : 'Todas as compras são salvas automaticamente no NeonDB.'}
          </span>
          {isMultiplayer ? (
            <button
              type="button"
              disabled={effectiveBusy}
              onClick={() => void toggleReadyCheck('shop')}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-black transition disabled:opacity-50 ${
                amIReady
                  ? 'border border-emerald-400/70 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 hover:from-emerald-400 hover:to-teal-300'
              }`}
            >
              {effectiveBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : amIReady ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Pronto para sair ({readyPlayerIds.length}/{totalMembers})
                </>
              ) : (
                <>
                  Pronto para sair ({readyPlayerIds.length}/{totalMembers})
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          ) : (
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
          )}
        </div>
      </div>

      {/* Centered Artifact Replacement Confirmation Modal (z-50 over ShopModal) */}
      {pendingReplacement && currentArtifact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-amber-400/55 bg-slate-950/96 shadow-2xl shadow-black/95">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-rose-950/70 via-slate-900 to-amber-950/60 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/20 text-amber-300">
                  <RefreshCw className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-black text-amber-100">
                    Substituir Artefato Equipado?
                  </h3>
                  <p className="text-xs text-slate-300">
                    Você já tem um artefato. Gostaria de substituí-lo pelo novo?
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={confirmingReplace}
                onClick={() => setPendingReplacement(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Current Artifact (will be lost/replaced) */}
                <div className="rounded-xl border border-rose-400/45 bg-rose-950/25 p-4">
                  <div className="text-[10px] font-black uppercase tracking-wider text-rose-300 mb-2">
                    Artefato Atual (será substituído)
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-400/40 bg-rose-500/15 text-rose-200 shrink-0">
                      <ArtifactIcon
                        icon={currentArtifact.icon}
                        className="h-4 w-4"
                      />
                    </div>
                    <span className="font-display text-sm font-bold text-rose-100">
                      {currentArtifact.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {formatArtifactBonusesSummary(currentArtifact).map(
                      (pill) => (
                        <span
                          key={pill}
                          className="rounded border border-rose-400/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 line-through decoration-rose-400/70"
                        >
                          {pill}
                        </span>
                      )
                    )}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {currentArtifact.description}
                  </p>
                </div>

                {/* New Artifact */}
                <div className="rounded-xl border border-emerald-400/55 bg-emerald-950/25 p-4 shadow-lg shadow-emerald-950/30">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                      Novo Artefato
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                      <Coins className="h-3 w-3 text-amber-300" />
                      {pendingReplacement.price} Ouro
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/45 bg-emerald-500/20 text-emerald-200 shrink-0">
                      <ArtifactIcon
                        icon={pendingReplacement.newRelic.icon}
                        className="h-4 w-4"
                      />
                    </div>
                    <span className="font-display text-sm font-bold text-emerald-100">
                      {pendingReplacement.newRelic.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {formatArtifactBonusesSummary(
                      pendingReplacement.newRelic
                    ).map((pill) => (
                      <span
                        key={pill}
                        className="rounded border border-emerald-400/45 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200"
                      >
                        {pill}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {pendingReplacement.newRelic.description}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-white/10 pt-4">
                <button
                  type="button"
                  disabled={confirmingReplace}
                  onClick={() => {
                    sound.playClick();
                    setPendingReplacement(null);
                  }}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10 transition disabled:opacity-40"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={confirmingReplace}
                  onClick={() => void handleConfirmReplacement()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 px-5 py-2.5 text-xs sm:text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:from-amber-400 hover:to-orange-400 transition disabled:opacity-50"
                >
                  {confirmingReplace ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Substituindo...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4" />
                      Confirmar Substituição (-{pendingReplacement.price} Ouro)
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ShopModal;
