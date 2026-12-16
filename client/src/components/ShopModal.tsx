import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Backpack,
  BookOpen,
  Check,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  FlaskConical,
  Gem,
  Heart,
  Leaf,
  Loader2,
  Lock,
  RefreshCw,
  ScrollText,
  Shield,
  Sparkles,
  Store,
  Sword,
  X,
} from 'lucide-react';
import {
  getHeroControllerId,
  type EquipmentSlot,
  type EquipmentStats,
  type RelicDTO,
  type ShopOffer,
} from '@shared/types';
import {
  MAX_ARTIFACTS_PER_PLAYER,
  RELICS_CATALOG,
  formatArtifactBonusesSummary,
  getActiveArtifactFromList,
  getAreaConfig,
} from '@shared/data/areas';
import {
  getEquipmentDef,
  getMaterialDef,
  getRecipeDef,
} from '@shared/data/itemsAndCrafting';
import { useAuthStore } from '../store/authStore';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  capacete: 'Capacete',
  arma: 'Arma',
  peitoral: 'Peitoral',
  calca: 'Calça',
  bota: 'Botas',
  acessorio: 'Acessório',
};

function formatEquipmentStatsPills(stats: EquipmentStats): string[] {
  const pills: string[] = [];
  if (stats.maxHp) pills.push(`+${stats.maxHp} HP`);
  if (stats.maxMana) pills.push(`+${stats.maxMana} Mana`);
  if (stats.atk) pills.push(`+${stats.atk} ATK`);
  if (stats.mag) pills.push(`+${stats.mag} MAG`);
  if (stats.def) pills.push(`+${stats.def} DEF`);
  if (stats.res) pills.push(`+${stats.res} RES`);
  if (stats.spd) pills.push(`+${stats.spd} SPD`);
  if (stats.crit) pills.push(`+${Math.round(stats.crit * 100)}% CRIT`);
  return pills;
}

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
  const authUser = useAuthStore((s) => s.user);
  const discoveredRecipes = useAuthStore((s) => s.discoveredRecipes);

  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const shopStock = useBattleStore((s) => s.shopStock);
  const isBusy = useBattleStore((s) => s.isBusy);
  const buyShopOffer = useBattleStore((s) => s.buyShopOffer);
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

  const [pendingArtifactReplacement, setPendingArtifactReplacement] = useState<{
    offer: ShopOffer;
    newRelic: RelicDTO;
  } | null>(null);
  const [confirmingReplace, setConfirmingReplace] = useState(false);
  const [buyingOfferId, setBuyingOfferId] = useState<string | null>(null);
  const [localShopError, setLocalShopError] = useState<string | null>(null);

  const isMultiplayer = mpMode === 'multiplayer' && Boolean(mpRoom);
  const effectivePlayerId =
    (isMultiplayer ? myPlayerId : authUser?.id ?? run?.playerId) ?? null;

  const myMember = useMemo(
    () =>
      isMultiplayer
        ? mpMembers.find((m) => m.playerId === effectivePlayerId) ?? null
        : null,
    [isMultiplayer, mpMembers, effectivePlayerId]
  );

  const personalOffers: ShopOffer[] = useMemo(() => {
    if (isMultiplayer) {
      const stockMap = mpRoom?.syncStateJson?.shopState?.stockByPlayer;
      if (!stockMap || !effectivePlayerId) return [];
      return stockMap[effectivePlayerId] ?? [];
    }
    const soloMap = run?.mapStateJson?.shopState?.stockByPlayer;
    if (!soloMap) return [];
    if (effectivePlayerId && soloMap[effectivePlayerId]) {
      return soloMap[effectivePlayerId];
    }
    const firstKey = Object.keys(soloMap)[0];
    return firstKey ? soloMap[firstKey] : [];
  }, [
    isMultiplayer,
    mpRoom?.syncStateJson?.shopState,
    run?.mapStateJson?.shopState,
    effectivePlayerId,
  ]);

  if (!run) return null;

  const area = getAreaConfig(
    run.currentAct ?? 1,
    run.mapStateJson?.biomeId ?? run.mapStateJson?.areaId ?? run.biome
  );
  const displayGold = isMultiplayer ? (myMember?.gold ?? 0) : run.gold;
  const myMaterials = isMultiplayer
    ? (myMember?.materialsJson ?? [])
    : (run.materialsJson ?? []);
  const currentArtifact = getActiveArtifactFromList(
    isMultiplayer ? myMember?.relicsJson : run.relicsJson
  );
  const currentArtifactBonuses = currentArtifact
    ? formatArtifactBonusesSummary(currentArtifact)
    : [];

  const healPrice = shopStock?.healPrice ?? 12 + (area.act - 1) * 5;
  const revivePrice = shopStock?.revivePrice ?? 25 + (area.act - 1) * 10;

  const effectiveBusy =
    isBusy ||
    (isMultiplayer && mpBusy) ||
    confirmingReplace ||
    Boolean(buyingOfferId);

  const readyCheck =
    isMultiplayer && mpRoom?.readyChecksJson?.phase === 'shop'
      ? mpRoom.readyChecksJson
      : null;
  const readyPlayerIds = readyCheck?.readyPlayerIds ?? [];
  const amIReady = Boolean(
    effectivePlayerId && readyPlayerIds.includes(effectivePlayerId)
  );
  const totalMembers = Math.max(
    1,
    mpMembers.filter((m) => m.isPresent ?? true).length
  );

  const getOwnedMaterialQty = (materialId: string): number =>
    myMaterials.find((m) => m.materialId === materialId)?.quantity ?? 0;

  const executeBuyOffer = async (
    offer: ShopOffer,
    replaceExistingArtifact: boolean
  ) => {
    setLocalShopError(null);
    setBuyingOfferId(offer.offerId);
    try {
      if (isMultiplayer) {
        sound.playClick();
        const ok = await performPlayerAction({
          action: 'buy_shop_offer',
          offerId: offer.offerId,
          replaceExistingArtifact,
        });
        if (ok) {
          if (offer.kind === 'material') sound.playFocus();
          else sound.playLevelUp();
          setPendingArtifactReplacement(null);
        }
        return;
      }

      const res = await buyShopOffer(offer.offerId, replaceExistingArtifact);
      if (res.ok) {
        setPendingArtifactReplacement(null);
      } else if (res.requiresConfirmation && offer.kind === 'artifact') {
        const relic = RELICS_CATALOG.find((r) => r.id === offer.itemId);
        if (relic) {
          setPendingArtifactReplacement({ offer, newRelic: relic });
        }
      } else if (res.error) {
        setLocalShopError(res.error);
      }
    } finally {
      setBuyingOfferId(null);
    }
  };

  const handleClickOffer = async (offer: ShopOffer) => {
    if (offer.purchased || effectiveBusy) return;
    setLocalShopError(null);
    if (displayGold < offer.price) return;

    if (offer.kind === 'artifact') {
      const relic = RELICS_CATALOG.find((r) => r.id === offer.itemId);
      if (!relic) return;
      if (currentArtifact && currentArtifact.id === relic.id) return;

      // Player already equips 1 different artifact -> open replacement confirmation modal!
      if (currentArtifact) {
        sound.playClick();
        setPendingArtifactReplacement({ offer, newRelic: relic });
        return;
      }
    }

    await executeBuyOffer(offer, false);
  };

  const handleConfirmArtifactReplacement = async () => {
    if (!pendingArtifactReplacement || confirmingReplace) return;
    setConfirmingReplace(true);
    try {
      await executeBuyOffer(pendingArtifactReplacement.offer, true);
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
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-3 sm:p-4 py-5 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-6xl my-auto overflow-hidden rounded-2xl border border-amber-400/35 bg-slate-950/95 shadow-2xl shadow-black/90">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-amber-500/20 via-stone-900/85 to-emerald-950/35 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/15 text-amber-300 shadow-lg shrink-0">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-amber-100">
                  Mercador Itinerante
                </h2>
                <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                  Ato {area.act} • {area.name}
                </span>
              </div>
              <p className="text-xs text-slate-300/90 mt-0.5">
                {isMultiplayer
                  ? 'Estoque pessoal desta loja — cada aventureiro recebe 5 ofertas únicas'
                  : 'Estoque exclusivo desta parada — 5 ofertas sorteadas de equipamentos, receitas, materiais e relíquias.'}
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2 font-mono text-sm font-black text-amber-300 shadow"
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-900/75 px-5 sm:px-6 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="shrink-0 rounded-lg border border-purple-400/40 bg-purple-500/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-purple-200">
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
              ? 'Equipamentos e materiais vão direto para sua Mochila Privada'
              : 'Limite de artefato: 1 ativo por vez'}
          </span>
        </div>

        {/* Main Content */}
        <div className="space-y-5 p-5 sm:p-6 max-h-[66vh] overflow-y-auto">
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

          {/* 5 Personal Offers Showcase */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Sparkles className="h-3.5 w-3.5" /> Suas 5 Ofertas Exclusivas
              </h3>
              <span className="text-[11px] text-slate-400">
                {personalOffers.filter((o) => o.purchased).length}/
                {personalOffers.length || 5} compradas
              </span>
            </div>

            {personalOffers.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-8 text-center">
                <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
                <p className="text-xs text-slate-300">
                  Carregando suas 5 ofertas exclusivas desta loja...
                </p>
                {isMultiplayer && (
                  <button
                    type="button"
                    onClick={() => void manualSync()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Sincronizar Estoque
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {personalOffers.map((offer) => {
                  const isBuyingThis = buyingOfferId === offer.offerId;
                  const canAfford = displayGold >= offer.price;

                  if (offer.kind === 'equipment') {
                    const eqDef = getEquipmentDef(offer.itemId);
                    if (!eqDef) return null;
                    const statPills = formatEquipmentStatsPills(eqDef.stats);
                    const slotLabel = SLOT_LABELS[eqDef.slot];

                    return (
                      <div
                        key={offer.offerId}
                        className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                          offer.purchased
                            ? 'border-emerald-400/35 bg-emerald-950/20 opacity-75'
                            : eqDef.tier === 2
                            ? 'border-sky-400/50 bg-gradient-to-b from-sky-950/45 to-slate-900/90 shadow-lg shadow-sky-950/30'
                            : 'border-indigo-400/35 bg-gradient-to-b from-indigo-950/35 to-slate-900/90'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5 mb-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${
                                eqDef.tier === 2
                                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                                  : 'border-indigo-400/45 bg-indigo-500/20 text-indigo-200'
                              }`}
                            >
                              <Shield className="h-3 w-3" />
                              {slotLabel} • Tier {eqDef.tier}
                            </span>
                          </div>

                          <h4 className="font-display text-sm font-bold text-slate-100 leading-snug mb-2">
                            {eqDef.name}
                          </h4>

                          <div className="flex flex-wrap gap-1 mb-2.5">
                            {statPills.map((pill) => (
                              <span
                                key={pill}
                                className="rounded border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-200"
                              >
                                {pill}
                              </span>
                            ))}
                          </div>

                          <p className="text-[11px] text-slate-400 leading-relaxed mb-2.5">
                            {eqDef.description}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950/70 px-2 py-1 text-[10px] text-slate-300">
                            <Backpack className="h-3 w-3 shrink-0 text-sky-300" />
                            <span>Enviado para sua Mochila Privada</span>
                          </div>

                          <button
                            type="button"
                            disabled={offer.purchased || !canAfford || effectiveBusy}
                            onClick={() => void handleClickOffer(offer)}
                            className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-black transition disabled:opacity-45 ${
                              offer.purchased
                                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 cursor-not-allowed'
                                : 'border-sky-400/60 bg-sky-500/20 text-sky-100 hover:bg-sky-400 hover:text-slate-950'
                            }`}
                          >
                            {isBuyingThis ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : offer.purchased ? (
                              <>
                                <Check className="h-3.5 w-3.5" /> ✓ Adicionado
                              </>
                            ) : (
                              <>
                                <Coins className="h-3.5 w-3.5" /> {offer.price} Ouro
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  }

                  if (offer.kind === 'recipe') {
                    const recipe = getRecipeDef(offer.itemId);
                    const resultItem = recipe
                      ? getEquipmentDef(recipe.resultItemId)
                      : undefined;
                    if (!recipe || !resultItem) return null;
                    const statPills = formatEquipmentStatsPills(resultItem.stats);
                    const alreadyKnown =
                      !offer.purchased && discoveredRecipes.includes(recipe.id);

                    return (
                      <div
                        key={offer.offerId}
                        className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                          offer.purchased
                            ? 'border-emerald-400/35 bg-emerald-950/20 opacity-75'
                            : 'border-amber-400/45 bg-gradient-to-b from-amber-950/40 to-slate-900/90 shadow-lg shadow-amber-950/25'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5 mb-2">
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-amber-200">
                              <ScrollText className="h-3 w-3" />
                              📜 Receita de Craft
                            </span>
                            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-300">
                              T{recipe.tier}
                            </span>
                          </div>

                          <h4 className="font-display text-sm font-bold text-amber-100 leading-snug mb-1">
                            {resultItem.name}
                          </h4>
                          <div className="text-[10px] text-amber-300/85 font-semibold mb-2">
                            Desbloqueia {SLOT_LABELS[resultItem.slot]} na Forja
                          </div>

                          <div className="flex flex-wrap gap-1 mb-2.5">
                            {statPills.map((pill) => (
                              <span
                                key={pill}
                                className="rounded border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200"
                              >
                                {pill}
                              </span>
                            ))}
                          </div>

                          <div className="rounded-lg border border-white/10 bg-slate-950/75 p-2 mb-2.5">
                            <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                              Materiais da Forja:
                            </div>
                            <ul className="space-y-0.5">
                              {recipe.ingredients.map((ing) => {
                                const mat = getMaterialDef(ing.materialId);
                                const owned = getOwnedMaterialQty(ing.materialId);
                                const enough = owned >= ing.quantity;
                                return (
                                  <li
                                    key={ing.materialId}
                                    className="flex items-center justify-between gap-1 text-[10.5px]"
                                  >
                                    <span className="text-slate-200 truncate">
                                      {ing.quantity}x {mat?.name ?? ing.materialId}
                                    </span>
                                    <span
                                      className={`font-mono text-[9.5px] shrink-0 ${
                                        enough ? 'text-emerald-300' : 'text-slate-400'
                                      }`}
                                    >
                                      ({owned})
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={
                            offer.purchased ||
                            alreadyKnown ||
                            !canAfford ||
                            effectiveBusy
                          }
                          onClick={() => void handleClickOffer(offer)}
                          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-black transition disabled:opacity-45 ${
                            offer.purchased || alreadyKnown
                              ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 cursor-not-allowed'
                              : 'border-amber-400/60 bg-amber-500/20 text-amber-100 hover:bg-amber-400 hover:text-slate-950'
                          }`}
                        >
                          {isBuyingThis ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : offer.purchased ? (
                            <>
                              <Check className="h-3.5 w-3.5" /> ✓ Adicionado
                            </>
                          ) : alreadyKnown ? (
                            <>
                              <Check className="h-3.5 w-3.5" /> Já Conhecida
                            </>
                          ) : (
                            <>
                              <Coins className="h-3.5 w-3.5" /> {offer.price} Ouro
                            </>
                          )}
                        </button>
                      </div>
                    );
                  }

                  if (offer.kind === 'material') {
                    const mat = getMaterialDef(offer.itemId);
                    if (!mat) return null;
                    const ownedQty = getOwnedMaterialQty(mat.id);
                    const isRare = mat.rarity === 'rare' || mat.rarity === 'epic';

                    return (
                      <div
                        key={offer.offerId}
                        className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                          offer.purchased
                            ? 'border-emerald-400/35 bg-emerald-950/20 opacity-75'
                            : isRare
                            ? 'border-cyan-400/45 bg-gradient-to-b from-cyan-950/40 to-slate-900/90 shadow-lg shadow-cyan-950/25'
                            : 'border-emerald-400/35 bg-gradient-to-b from-emerald-950/35 to-slate-900/90'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5 mb-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${
                                isRare
                                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                                  : 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                              }`}
                            >
                              <FlaskConical className="h-3 w-3" />
                              ⚗ Material x{offer.quantity}
                            </span>
                            {isRare && (
                              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-cyan-200">
                                Raro
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 mb-2">
                            <span
                              className="h-3 w-3 rounded-full shrink-0 ring-2 ring-white/20"
                              style={{ backgroundColor: mat.accentColor }}
                            />
                            <h4 className="font-display text-sm font-bold text-slate-100 leading-snug">
                              {mat.name}
                            </h4>
                          </div>

                          <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
                            {mat.description}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-950/75 px-2.5 py-1.5 text-[11px]">
                            <span className="text-slate-400">
                              Pacote: <strong className="text-white">+{offer.quantity}</strong>
                            </span>
                            <span className="font-mono font-bold text-emerald-300">
                              Você tem: {ownedQty}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={offer.purchased || !canAfford || effectiveBusy}
                            onClick={() => void handleClickOffer(offer)}
                            className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-black transition disabled:opacity-45 ${
                              offer.purchased
                                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 cursor-not-allowed'
                                : isRare
                                ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-400 hover:text-slate-950'
                                : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-400 hover:text-slate-950'
                            }`}
                          >
                            {isBuyingThis ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : offer.purchased ? (
                              <>
                                <Check className="h-3.5 w-3.5" /> ✓ Adicionado
                              </>
                            ) : (
                              <>
                                <Coins className="h-3.5 w-3.5" /> {offer.price} Ouro
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  }

                  // offer.kind === 'artifact'
                  const relic = RELICS_CATALOG.find((r) => r.id === offer.itemId);
                  if (!relic) return null;
                  const isSameAsEquipped =
                    !offer.purchased && currentArtifact?.id === relic.id;
                  const willReplace =
                    !offer.purchased &&
                    Boolean(currentArtifact) &&
                    !isSameAsEquipped;
                  const bonusPills = formatArtifactBonusesSummary(relic);

                  return (
                    <div
                      key={offer.offerId}
                      className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                        offer.purchased || isSameAsEquipped
                          ? 'border-emerald-400/40 bg-emerald-950/20 opacity-80'
                          : 'border-purple-400/55 bg-gradient-to-b from-purple-950/45 via-amber-950/25 to-slate-900/90 shadow-lg shadow-purple-950/30'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5 mb-2">
                          <span className="inline-flex items-center gap-1 rounded-md border border-purple-400/55 bg-purple-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-purple-200">
                            <Gem className="h-3 w-3 text-amber-300" />
                            ✦ Artefato 1/1
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 mb-2">
                          <ArtifactIcon
                            icon={relic.icon}
                            className="h-4 w-4 text-amber-300 shrink-0"
                          />
                          <h4 className="font-display text-sm font-bold text-amber-100 leading-snug">
                            {relic.name}
                          </h4>
                        </div>

                        {bonusPills.length > 0 && (
                          <div className="flex flex-wrap gap-1 mb-2">
                            {bonusPills.map((pill) => (
                              <span
                                key={pill}
                                className="rounded border border-purple-400/40 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-bold text-purple-200"
                              >
                                {pill}
                              </span>
                            ))}
                          </div>
                        )}

                        <p className="text-[11px] text-slate-300 leading-relaxed mb-3">
                          {relic.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={
                          offer.purchased ||
                          isSameAsEquipped ||
                          !canAfford ||
                          effectiveBusy
                        }
                        onClick={() => void handleClickOffer(offer)}
                        className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-black transition disabled:opacity-45 ${
                          offer.purchased || isSameAsEquipped
                            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 cursor-not-allowed'
                            : willReplace
                            ? 'border-orange-400/65 bg-orange-500/20 text-orange-100 hover:bg-orange-400 hover:text-slate-950'
                            : 'border-purple-400/65 bg-purple-500/25 text-amber-100 hover:bg-amber-400 hover:text-slate-950'
                        }`}
                      >
                        {isBuyingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : offer.purchased ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> ✓ Adicionado
                          </>
                        ) : isSameAsEquipped ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Já Equipado
                          </>
                        ) : willReplace ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5" /> Substituir (
                            {offer.price}g)
                          </>
                        ) : (
                          <>
                            <Coins className="h-3.5 w-3.5" /> {offer.price} Ouro
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Traveling Healer Service (Compact Row) */}
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300 mb-2">
              <Heart className="h-3.5 w-3.5" /> Serviço do Curandeiro Ambulante
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-3">
              {allies.map((hero, idx) => {
                const isFallen = hero.hp <= 0;
                const isFull = !isFallen && hero.hp >= hero.maxHp;
                const servicePrice = isFallen ? revivePrice : healPrice;
                const ctrlId = getHeroControllerId(hero);
                const isMine =
                  !isMultiplayer ||
                  !ctrlId ||
                  ctrlId === effectivePlayerId;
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
                    className={`flex flex-col justify-between gap-2 rounded-lg border px-3 py-2 ${
                      isMultiplayer && isMine
                        ? 'border-emerald-400/30 bg-slate-950/80'
                        : 'border-white/8 bg-slate-950/75'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 text-xs">
                        <span className="font-bold text-slate-100 truncate">
                          {hero.name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {hero.hp}/{hero.maxHp}
                        </span>
                      </div>
                      {isMultiplayer && hero.ownerUsername && (
                        <div
                          className={`text-[10px] font-semibold ${
                            isMine ? 'text-emerald-300' : 'text-slate-500'
                          }`}
                        >
                          @{hero.ownerUsername}
                        </div>
                      )}
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-red-600 to-rose-500 transition-all duration-300"
                          style={{ width: `${hpPct}%` }}
                        />
                      </div>
                    </div>

                    {!isMine ? (
                      <span className="inline-flex items-center justify-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-400">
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
                        className={`w-full inline-flex items-center justify-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-35 ${
                          isFallen
                            ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-400 hover:text-slate-950'
                            : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-400 hover:text-slate-950'
                        }`}
                      >
                        {isFull ? (
                          'HP Cheio'
                        ) : isFallen ? (
                          <>
                            <Sparkles className="h-3 w-3" />
                            Reviver 50% ({servicePrice}g)
                          </>
                        ) : (
                          <>
                            <Heart className="h-3 w-3" />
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

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-slate-900/85 px-5 sm:px-6 py-4">
          <span className="text-[11px] text-slate-400">
            {isMultiplayer
              ? 'Compras usam seu Ouro individual e não alteram a vitrine dos amigos.'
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
                  Pronto para sair da Loja ({readyPlayerIds.length}/
                  {totalMembers})
                </>
              ) : (
                <>
                  Pronto para sair da Loja ({readyPlayerIds.length}/
                  {totalMembers})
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
      {pendingArtifactReplacement && currentArtifact && (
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
                onClick={() => setPendingArtifactReplacement(null)}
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
                      {pendingArtifactReplacement.offer.price} Ouro
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/45 bg-emerald-500/20 text-emerald-200 shrink-0">
                      <ArtifactIcon
                        icon={pendingArtifactReplacement.newRelic.icon}
                        className="h-4 w-4"
                      />
                    </div>
                    <span className="font-display text-sm font-bold text-emerald-100">
                      {pendingArtifactReplacement.newRelic.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {formatArtifactBonusesSummary(
                      pendingArtifactReplacement.newRelic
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
                    {pendingArtifactReplacement.newRelic.description}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-white/10 pt-4">
                <button
                  type="button"
                  disabled={confirmingReplace}
                  onClick={() => {
                    sound.playClick();
                    setPendingArtifactReplacement(null);
                  }}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10 transition disabled:opacity-40"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={confirmingReplace}
                  onClick={() => void handleConfirmArtifactReplacement()}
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
                      Confirmar Substituição (-
                      {pendingArtifactReplacement.offer.price} Ouro)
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
