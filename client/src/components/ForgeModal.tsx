import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  BookOpen,
  CheckCircle2,
  Flame,
  Hammer,
  History,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  EQUIPMENT_SLOTS,
  buildRecipeSignature,
  type CraftingRecipeDefinition,
  type EquipmentItemDefinition,
  type EquipmentSlot,
  type RecipeIngredient,
} from '@shared/types';
import {
  CRAFTING_RECIPES,
  STARTER_RECIPE_IDS,
  getEquipmentDef,
  getMaterialDef,
} from '@shared/data/itemsAndCrafting';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';
import {
  formatEquipmentStatList,
  getRarityStyles,
} from './InventoryModal';

const SLOT_FILTER_LABELS: Array<{ value: 'all' | EquipmentSlot; label: string }> = [
  { value: 'all', label: 'Todas' },
  { value: 'capacete', label: 'Capacete' },
  { value: 'arma', label: 'Arma' },
  { value: 'peitoral', label: 'Peitoral' },
  { value: 'calca', label: 'Calça' },
  { value: 'bota', label: 'Bota' },
  { value: 'acessorio', label: 'Acessório' },
];

interface FailedAttemptRecord {
  id: string;
  signature: string;
  ingredientsSummary: string;
  hint: string;
}

type ExperimentBanner =
  | {
      kind: 'success';
      isNewDiscovery: boolean;
      itemDef: EquipmentItemDefinition | null;
      recipe: CraftingRecipeDefinition;
    }
  | {
      kind: 'fail';
      consumedMaterialName: string;
      hint: string;
    };

export function ForgeModal() {
  const screenPhase = useBattleStore((s) => s.screenPhase);
  const mapModalOpen = useBattleStore((s) => s.mapModalOpen);
  const closeMapModal = useBattleStore((s) => s.closeMapModal);
  const openInventoryModal = useBattleStore((s) => s.openInventoryModal);
  const syncSoloInventoryRun = useBattleStore((s) => s.syncSoloInventoryRun);
  const run = useBattleStore((s) => s.run);

  const mpMode = useMultiplayerStore((s) => s.mode);
  const roomCode = useMultiplayerStore((s) => s.roomCode);
  const room = useMultiplayerStore((s) => s.room);
  const members = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const applyRoomUpdate = useMultiplayerStore((s) => s.applyRoomUpdate);

  const authUser = useAuthStore((s) => s.user);
  const discoveredRecipes = useAuthStore((s) => s.discoveredRecipes);
  const setDiscoveredRecipes = useAuthStore((s) => s.setDiscoveredRecipes);

  const isMultiplayer = mpMode === 'multiplayer' && Boolean(roomCode);
  const resolvedPlayerId = myPlayerId ?? authUser?.id ?? null;

  const [activeTab, setActiveTab] = useState<'known' | 'experimental'>('known');
  const [slotFilter, setSlotFilter] = useState<'all' | EquipmentSlot>('all');
  const [anvilSlots, setAnvilSlots] = useState<RecipeIngredient[]>([]);
  const [isForging, setIsForging] = useState(false);
  const [forgingRecipeId, setForgingRecipeId] = useState<string | null>(null);
  const [craftBanner, setCraftBanner] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [experimentBanner, setExperimentBanner] =
    useState<ExperimentBanner | null>(null);
  const [failedHistory, setFailedHistory] = useState<FailedAttemptRecord[]>([]);

  // Refresh discovered recipes quietly when opening Forge
  useEffect(() => {
    if (screenPhase !== 'map' || mapModalOpen !== 'forge') return;
    if (!run?.id && !roomCode) return;
    void api
      .getInventoryState(
        isMultiplayer && roomCode ? { roomCode } : { runId: run?.id }
      )
      .then((res) => {
        if (Array.isArray(res.discoveredRecipeIds)) {
          setDiscoveredRecipes(res.discoveredRecipeIds);
        }
      })
      .catch(() => {});
  }, [screenPhase, mapModalOpen, isMultiplayer, roomCode, run?.id, setDiscoveredRecipes]);

  const myMember = isMultiplayer
    ? members.find((m) => m.playerId === resolvedPlayerId) ?? null
    : null;

  const privateMaterials = useMemo(
    () =>
      isMultiplayer
        ? myMember?.materialsJson ?? []
        : run?.materialsJson ?? [],
    [isMultiplayer, myMember?.materialsJson, run?.materialsJson]
  );

  const materialCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const st of privateMaterials) {
      map.set(st.materialId, st.quantity);
    }
    return map;
  }, [privateMaterials]);

  const knownRecipeSet = useMemo(() => {
    return new Set<string>([...STARTER_RECIPE_IDS, ...discoveredRecipes]);
  }, [discoveredRecipes]);

  const knownRecipes = useMemo(() => {
    return CRAFTING_RECIPES.filter((rec) => knownRecipeSet.has(rec.id)).filter(
      (rec) => {
        if (slotFilter === 'all') return true;
        const item = getEquipmentDef(rec.resultItemId);
        return item?.slot === slotFilter;
      }
    );
  }, [knownRecipeSet, slotFilter]);

  const publicTotalCount =
    (room?.publicInventoryJson?.materials.length ?? 0) +
    (room?.publicInventoryJson?.equipment.length ?? 0);

  if (screenPhase !== 'map' || mapModalOpen !== 'forge') {
    return null;
  }

  const totalAnvilUnits = anvilSlots.reduce((acc, s) => acc + s.quantity, 0);
  const currentAnvilSignature = buildRecipeSignature(anvilSlots);
  const alreadyTriedFailure = failedHistory.find(
    (h) => h.signature === currentAnvilSignature
  );

  function addMaterialToAnvil(materialId: string) {
    if (isForging) return;
    const owned = materialCountMap.get(materialId) ?? 0;
    if (owned <= 0) return;

    setAnvilSlots((prev) => {
      const total = prev.reduce((a, s) => a + s.quantity, 0);
      if (total >= 6) return prev;
      const idx = prev.findIndex((s) => s.materialId === materialId);
      if (idx >= 0) {
        if (prev[idx].quantity >= owned) return prev;
        sound.playClick();
        return prev.map((s, i) =>
          i === idx ? { ...s, quantity: s.quantity + 1 } : s
        );
      }
      if (prev.length >= 3) return prev;
      sound.playClick();
      return [...prev, { materialId, quantity: 1 }];
    });
  }

  function adjustAnvilSlot(materialId: string, delta: number) {
    if (isForging) return;
    const owned = materialCountMap.get(materialId) ?? 0;
    setAnvilSlots((prev) => {
      const total = prev.reduce((a, s) => a + s.quantity, 0);
      return prev
        .map((s) => {
          if (s.materialId !== materialId) return s;
          if (delta > 0 && (s.quantity >= owned || total >= 6)) return s;
          return { ...s, quantity: s.quantity + delta };
        })
        .filter((s) => s.quantity > 0);
    });
    sound.playClick();
  }

  async function handleCraftKnown(recipe: CraftingRecipeDefinition) {
    if (isForging || forgingRecipeId) return;
    setForgingRecipeId(recipe.id);
    setCraftBanner(null);
    sound.playForgeHammer();

    try {
      // Short dramatic anvil beat before resolving
      await new Promise((r) => setTimeout(r, 420));
      const res = await api.craftKnownRecipe({
        roomCode: isMultiplayer && roomCode ? roomCode : undefined,
        runId: !isMultiplayer ? run?.id : undefined,
        recipeId: recipe.id,
      });

      sound.playForgeSuccess(false);
      if (Array.isArray(res.discoveredRecipeIds)) {
        setDiscoveredRecipes(res.discoveredRecipeIds);
      }
      if (isMultiplayer && res.room && res.members) {
        applyRoomUpdate(res.room, res.members, res.run ?? run);
      } else if (res.run) {
        syncSoloInventoryRun(res.run);
      }

      setCraftBanner({
        tone: 'ok',
        text: `⚒ ${res.itemDef?.name ?? 'Equipamento'} forjado com sucesso e guardado na sua mochila!`,
      });
    } catch (err) {
      sound.playForgeFail();
      setCraftBanner({
        tone: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível forjar este item.',
      });
    } finally {
      setForgingRecipeId(null);
    }
  }

  async function handleExperimentalForge() {
    if (isForging || anvilSlots.length === 0 || totalAnvilUnits < 2) return;

    setIsForging(true);
    setExperimentBanner(null);
    sound.playForgeHammer();

    const submittedSlots = anvilSlots.map((s) => ({ ...s }));
    const submittedSig = buildRecipeSignature(submittedSlots);

    try {
      await new Promise((r) => setTimeout(r, 560));
      const res = await api.experimentForge({
        roomCode: isMultiplayer && roomCode ? roomCode : undefined,
        runId: !isMultiplayer ? run?.id : undefined,
        ingredients: submittedSlots,
      });

      if (isMultiplayer && res.room && res.members) {
        applyRoomUpdate(res.room, res.members, res.run ?? run);
      } else if (res.run) {
        syncSoloInventoryRun(res.run);
      }

      if (res.success) {
        sound.playForgeSuccess(res.discoveredNewRecipe);
        if (Array.isArray(res.discoveredRecipeIds)) {
          setDiscoveredRecipes(res.discoveredRecipeIds);
        }
        setAnvilSlots([]);
        setExperimentBanner({
          kind: 'success',
          isNewDiscovery: res.discoveredNewRecipe,
          itemDef: res.itemDef,
          recipe: res.recipe,
        });
      } else {
        sound.playForgeFail();
        const consumedDef = getMaterialDef(res.consumedMaterialId);
        const summary = submittedSlots
          .map((s) => {
            const m = getMaterialDef(s.materialId);
            return `${s.quantity}x ${m?.name ?? s.materialId}`;
          })
          .join(' + ');

        setFailedHistory((prev) => {
          const withoutDup = prev.filter((x) => x.signature !== submittedSig);
          return [
            {
              id: `${Date.now()}-${Math.random()}`,
              signature: submittedSig,
              ingredientsSummary: summary,
              hint: res.hint,
            },
            ...withoutDup,
          ].slice(0, 12);
        });

        // Trim anvil slots if player ran out of the consumed material
        const nextMatMap = new Map<string, number>();
        for (const st of res.materials) {
          nextMatMap.set(st.materialId, st.quantity);
        }
        setAnvilSlots((prev) =>
          prev
            .map((s) => ({
              ...s,
              quantity: Math.min(s.quantity, nextMatMap.get(s.materialId) ?? 0),
            }))
            .filter((s) => s.quantity > 0)
        );

        setExperimentBanner({
          kind: 'fail',
          consumedMaterialName: consumedDef?.name ?? res.consumedMaterialId,
          hint: res.hint,
        });
      }
    } catch (err) {
      sound.playForgeFail();
      setExperimentBanner({
        kind: 'fail',
        consumedMaterialName: 'Nenhum',
        hint:
          err instanceof Error
            ? err.message
            : 'Erro ao fundir materiais na forja.',
      });
    } finally {
      setIsForging(false);
    }
  }

  const discoveredTotalCount = Math.min(
    CRAFTING_RECIPES.length,
    knownRecipeSet.size
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-3 sm:p-6 backdrop-blur-md">
      <div className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-amber-500/35 bg-gradient-to-b from-stone-950/98 via-slate-950/98 to-orange-950/85 shadow-[0_24px_85px_rgba(0,0,0,0.82)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/20 bg-gradient-to-r from-orange-950/55 via-stone-950/85 to-slate-950/85 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/50 bg-gradient-to-br from-amber-500/25 to-orange-600/25 text-amber-300 shadow-[0_0_18px_rgba(245,158,11,0.3)]">
              <Hammer className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-wide text-amber-100">
                Forja de Campanha
              </h2>
              <p className="text-xs text-amber-200/70">
                Forje equipamentos conhecidos ou teste combinações na bigorna para
                descobrir receitas ocultas.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-950/45 px-3 py-1.5 text-xs font-bold text-amber-200 sm:inline-flex">
              <BookOpen className="h-3.5 w-3.5 text-amber-400" />
              Receitas Descobertas: {discoveredTotalCount} /{' '}
              {CRAFTING_RECIPES.length}
            </div>
            <button
              type="button"
              onClick={() => openInventoryModal('private')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <Backpack className="h-3.5 w-3.5" />
              Inventário
            </button>
            <button
              type="button"
              onClick={closeMapModal}
              className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-300 transition hover:bg-white/15 hover:text-white"
              aria-label="Fechar forja"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body Grid: Main Forge Area (8 cols) + Private Materials Sidebar (4 cols) */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-12">
          {/* LEFT / MAIN FORGE WORKSPACE */}
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/20 bg-slate-950/70 p-4 lg:col-span-8">
            {/* Forge Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setActiveTab('known');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                    activeTab === 'known'
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.18)]'
                      : 'border-white/10 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Receitas Conhecidas ({discoveredTotalCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setActiveTab('experimental');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                    activeTab === 'experimental'
                      ? 'border-orange-400/75 bg-gradient-to-r from-orange-500/25 to-amber-500/20 text-orange-100 shadow-[0_0_18px_rgba(249,115,22,0.22)]'
                      : 'border-white/10 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  Forja Experimental
                </button>
              </div>

              <span className="text-[11px] font-semibold text-amber-300/80 sm:hidden">
                {discoveredTotalCount}/{CRAFTING_RECIPES.length} receitas
              </span>
            </div>

            {activeTab === 'known' ? (
              /* TAB 1 — KNOWN RECIPES */
              <div className="flex flex-col gap-3">
                {/* Slot Filter Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {SLOT_FILTER_LABELS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setSlotFilter(f.value);
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        slotFilter === f.value
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                          : 'border-white/10 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {craftBanner && (
                  <div
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                      craftBanner.tone === 'ok'
                        ? 'border-emerald-400/45 bg-emerald-950/60 text-emerald-200'
                        : 'border-rose-400/45 bg-rose-950/70 text-rose-200'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {craftBanner.tone === 'ok' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                      )}
                      {craftBanner.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCraftBanner(null)}
                      className="rounded p-0.5 hover:bg-white/10"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {knownRecipes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 bg-slate-900/50 px-4 py-10 text-center text-xs text-slate-400">
                    Nenhuma receita conhecida para esta categoria ainda. Experimente
                    combinar materiais na aba{' '}
                    <button
                      type="button"
                      onClick={() => setActiveTab('experimental')}
                      className="font-bold text-orange-300 underline"
                    >
                      Forja Experimental
                    </button>
                    !
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {knownRecipes.map((recipe) => {
                      const itemDef = getEquipmentDef(recipe.resultItemId);
                      if (!itemDef) return null;
                      const styles = getRarityStyles(itemDef);
                      const statsList = formatEquipmentStatList(itemDef.stats);

                      const canCraft = recipe.ingredients.every(
                        (ing) =>
                          (materialCountMap.get(ing.materialId) ?? 0) >=
                          ing.quantity
                      );
                      const isThisForging = forgingRecipeId === recipe.id;

                      return (
                        <div
                          key={recipe.id}
                          className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${styles.border} ${styles.bg}`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div
                                  className={`text-sm font-black ${styles.titleColor}`}
                                >
                                  {itemDef.name}
                                </div>
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                  {
                                    SLOT_FILTER_LABELS.find(
                                      (x) => x.value === itemDef.slot
                                    )?.label
                                  }
                                </div>
                              </div>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${styles.badge}`}
                              >
                                {styles.badgeText}
                              </span>
                            </div>

                            <div className="mt-2 flex flex-wrap gap-1">
                              {statsList.map((st) => (
                                <span
                                  key={st}
                                  className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300"
                                >
                                  {st}
                                </span>
                              ))}
                            </div>

                            <p className="mt-1.5 text-[11px] text-slate-400">
                              {itemDef.description}
                            </p>

                            {/* Required Ingredients with Green/Red counters */}
                            <div className="mt-3 space-y-1 border-t border-white/10 pt-2">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Ingredientes
                              </div>
                              {recipe.ingredients.map((ing) => {
                                const matDef = getMaterialDef(ing.materialId);
                                const have =
                                  materialCountMap.get(ing.materialId) ?? 0;
                                const enough = have >= ing.quantity;
                                return (
                                  <div
                                    key={ing.materialId}
                                    className="flex items-center justify-between text-xs"
                                  >
                                    <span className="flex items-center gap-1.5 text-slate-200">
                                      <span
                                        className="h-2 w-2 rounded-full"
                                        style={{
                                          backgroundColor:
                                            matDef?.accentColor ?? '#fbbf24',
                                        }}
                                      />
                                      {matDef?.name ?? ing.materialId}
                                    </span>
                                    <span
                                      className={`font-extrabold ${
                                        enough
                                          ? 'text-emerald-400'
                                          : 'text-rose-400'
                                      }`}
                                    >
                                      {have}/{ing.quantity}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!canCraft || Boolean(forgingRecipeId)}
                            onClick={() => void handleCraftKnown(recipe)}
                            className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-black transition ${
                              canCraft
                                ? 'border-amber-400/70 bg-gradient-to-r from-amber-500/30 to-orange-500/30 text-amber-100 hover:from-amber-500/45 hover:to-orange-500/45 shadow-[0_0_16px_rgba(245,158,11,0.2)]'
                                : 'cursor-not-allowed border-white/10 bg-slate-900/60 text-slate-500'
                            }`}
                          >
                            <Hammer
                              className={`h-3.5 w-3.5 ${
                                isThisForging ? 'animate-bounce' : ''
                              }`}
                            />
                            {isThisForging
                              ? 'Forjando...'
                              : canCraft
                                ? '⚒ Forjar Item'
                                : 'Materiais Insuficientes'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* TAB 2 — EXPERIMENTAL FORGE (TRY YOUR LUCK) */
              <div className="flex flex-col gap-4">
                <div className="rounded-xl border border-orange-400/30 bg-orange-950/35 px-3.5 py-2.5 text-xs leading-relaxed text-orange-100/90">
                  <strong className="text-amber-300">Regra da Bigorna:</strong>{' '}
                  Combine 2 ou 3 materiais (2 a 6 unidades totais) para tentar
                  descobrir uma receita oculta. Em caso de falha,{' '}
                  <strong className="text-orange-200">
                    apenas 1 material é consumido
                  </strong>
                  , você recebe <em>Cinza de Forja</em> e uma pista valiosa!
                </div>

                {/* 3-Slot Anvil Surface */}
                <div
                  className={`relative rounded-2xl border p-4 transition-all ${
                    isForging
                      ? 'border-amber-400 bg-gradient-to-b from-orange-950/75 via-amber-950/55 to-stone-950/90 shadow-[0_0_40px_rgba(251,146,60,0.4)]'
                      : 'border-amber-500/30 bg-gradient-to-b from-stone-900/85 to-slate-950/90'
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-200">
                      <Flame
                        className={`h-4 w-4 text-orange-400 ${
                          isForging ? 'animate-ping' : ''
                        }`}
                      />
                      Bigorna de Fusão ({totalAnvilUnits}/6 unidades)
                    </span>
                    {anvilSlots.length > 0 && (
                      <button
                        type="button"
                        disabled={isForging}
                        onClick={() => {
                          sound.playClick();
                          setAnvilSlots([]);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-white/10"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Limpar
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {[0, 1, 2].map((slotIdx) => {
                      const entry = anvilSlots[slotIdx];
                      const matDef = entry
                        ? getMaterialDef(entry.materialId)
                        : undefined;
                      const owned = entry
                        ? materialCountMap.get(entry.materialId) ?? 0
                        : 0;

                      return (
                        <div
                          key={slotIdx}
                          className={`flex min-h-[112px] flex-col items-center justify-center rounded-2xl border-2 border-dashed p-3 text-center transition ${
                            entry
                              ? 'border-amber-400/65 bg-amber-950/35'
                              : 'border-white/15 bg-slate-950/50'
                          }`}
                        >
                          {entry && matDef ? (
                            <>
                              <div
                                className="h-4 w-4 rounded-full shadow-md"
                                style={{ backgroundColor: matDef.accentColor }}
                              />
                              <div className="mt-1.5 text-xs font-bold text-amber-100">
                                {matDef.name}
                              </div>
                              <div className="mt-2 flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isForging}
                                  onClick={() =>
                                    adjustAnvilSlot(entry.materialId, -1)
                                  }
                                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-200 hover:bg-white/10"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="min-w-[2.2rem] text-sm font-black text-amber-300">
                                  x{entry.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={
                                    isForging ||
                                    entry.quantity >= owned ||
                                    totalAnvilUnits >= 6
                                  }
                                  onClick={() =>
                                    adjustAnvilSlot(entry.materialId, 1)
                                  }
                                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-200 hover:bg-white/10 disabled:opacity-40"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                              <div className="mt-1 text-[10px] text-slate-400">
                                Disponível: {owned}
                              </div>
                            </>
                          ) : (
                            <>
                              <span className="text-xs font-bold text-slate-500">
                                Slot {slotIdx + 1}
                              </span>
                              <span className="mt-1 text-[10px] text-slate-500">
                                Clique em um material ao lado
                              </span>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {alreadyTriedFailure && (
                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-950/50 px-3 py-2 text-[11px] font-semibold text-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      Você já testou esta combinação exata e ela falhou nesta sessão!
                    </div>
                  )}

                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      disabled={isForging || totalAnvilUnits < 2}
                      onClick={() => void handleExperimentalForge()}
                      className={`inline-flex items-center gap-2 rounded-2xl border-2 px-6 py-2.5 text-sm font-black tracking-wide transition ${
                        totalAnvilUnits >= 2 && !isForging
                          ? 'border-amber-300/80 bg-gradient-to-r from-orange-600 via-amber-500 to-orange-600 text-slate-950 shadow-[0_0_28px_rgba(249,115,22,0.45)] hover:brightness-110'
                          : 'cursor-not-allowed border-white/10 bg-slate-900 text-slate-500'
                      }`}
                    >
                      <Flame
                        className={`h-4 w-4 ${isForging ? 'animate-spin' : ''}`}
                      />
                      {isForging
                        ? 'Martelando na Bigorna...'
                        : '🔥 Fundir Materiais'}
                    </button>
                  </div>
                </div>

                {/* Experiment Result Banner */}
                {experimentBanner && (
                  <div
                    className={`rounded-2xl border-2 p-4 ${
                      experimentBanner.kind === 'success'
                        ? 'border-amber-400 bg-gradient-to-br from-amber-950/90 via-yellow-950/75 to-slate-950/95 shadow-[0_0_32px_rgba(251,191,36,0.35)]'
                        : 'border-orange-500/45 bg-slate-900/90'
                    }`}
                  >
                    {experimentBanner.kind === 'success' ? (
                      <div className="flex flex-col gap-2">
                        <div className="inline-flex items-center gap-2 text-sm font-black text-amber-300">
                          <Sparkles className="h-4 w-4 animate-pulse" />
                          {experimentBanner.isNewDiscovery
                            ? '✨ NOVA RECEITA DESCOBERTA!'
                            : '⚒ ITEM FORJADO NA BIGORNA!'}
                        </div>
                        {experimentBanner.itemDef && (
                          <div className="rounded-xl border border-amber-400/35 bg-slate-950/65 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-amber-100">
                                {experimentBanner.itemDef.name}
                              </span>
                              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                                Guardado na Mochila
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {formatEquipmentStatList(
                                experimentBanner.itemDef.stats
                              ).map((st) => (
                                <span
                                  key={st}
                                  className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300"
                                >
                                  {st}
                                </span>
                              ))}
                            </div>
                            <p className="mt-1.5 text-xs text-slate-300">
                              {experimentBanner.itemDef.description}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2 text-xs font-black text-orange-300">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          A fusão falhou — 1x {experimentBanner.consumedMaterialName}{' '}
                          consumido (+1 Cinza de Forja)
                        </div>
                        <p className="text-xs leading-relaxed text-amber-100">
                          💡 <strong>Pista da Forja:</strong>{' '}
                          {experimentBanner.hint}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Failed Experiments Session History */}
                {failedHistory.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <History className="h-3.5 w-3.5" />
                      Combinações já tentadas nesta sessão ({failedHistory.length})
                    </div>
                    <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                      {failedHistory.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-white/5 bg-slate-950/60 px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="font-bold text-slate-300">
                            {item.ingredientsSummary}
                          </div>
                          <div className="text-[10px] text-amber-300/80">
                            {item.hint}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* RIGHT SIDEBAR — Player's Private Materials + Co-op Public Chest Shortcut */}
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/20 bg-slate-950/75 p-4 lg:col-span-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-200">
                  Seus Materiais
                </h3>
                <p className="text-[10px] text-slate-400">
                  {activeTab === 'experimental'
                    ? 'Clique para colocar na bigorna'
                    : 'Materiais disponíveis na sua mochila'}
                </p>
              </div>
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                {privateMaterials.reduce((a, m) => a + m.quantity, 0)} un.
              </span>
            </div>

            {isMultiplayer && (
              <button
                type="button"
                onClick={() => openInventoryModal('public')}
                className="inline-flex w-full items-center justify-between rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-100 transition hover:bg-amber-500/25"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-amber-300" />
                  Abrir Baú Público
                </span>
                <span className="rounded-full bg-amber-400/25 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                  {publicTotalCount} itens
                </span>
              </button>
            )}

            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {privateMaterials.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 bg-slate-900/50 px-3 py-8 text-center text-xs text-slate-400">
                  Você ainda não coletou materiais. Abata monstros com golpe
                  final para obter ingredientes!
                </div>
              ) : (
                privateMaterials.map((stack) => {
                  const mat = getMaterialDef(stack.materialId);
                  const inAnvil =
                    anvilSlots.find((s) => s.materialId === stack.materialId)
                      ?.quantity ?? 0;
                  const canAddMore =
                    activeTab === 'experimental' &&
                    !isForging &&
                    inAnvil < stack.quantity &&
                    totalAnvilUnits < 6 &&
                    (inAnvil > 0 || anvilSlots.length < 3);

                  return (
                    <button
                      key={stack.materialId}
                      type="button"
                      disabled={activeTab !== 'experimental' || !canAddMore}
                      onClick={() => addMaterialToAnvil(stack.materialId)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition ${
                        activeTab === 'experimental' && canAddMore
                          ? 'border-amber-400/30 bg-slate-900/80 hover:border-amber-400/70 hover:bg-amber-950/40 cursor-pointer'
                          : 'border-white/10 bg-slate-900/55 cursor-default'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor: mat?.accentColor ?? '#fbbf24',
                            }}
                          />
                          <span className="truncate text-xs font-bold text-slate-100">
                            {mat?.name ?? stack.materialId}
                          </span>
                        </div>
                        {mat?.description && (
                          <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">
                            {mat.description}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {inAnvil > 0 && activeTab === 'experimental' && (
                          <span className="rounded bg-orange-500/25 px-1.5 py-0.5 text-[10px] font-bold text-orange-200">
                            +{inAnvil}
                          </span>
                        )}
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                          x{stack.quantity}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Slot Reference */}
            <div className="border-t border-white/10 pt-2 text-[10px] text-slate-400">
              <span className="font-semibold text-slate-300">
                {EQUIPMENT_SLOTS.length} categorias forjáveis:
              </span>{' '}
              Capacete, Arma, Peitoral, Calça, Bota e Acessório.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ForgeModal;
