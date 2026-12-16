import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Backpack,
  Crown,
  Footprints,
  Gem,
  Hammer,
  Package,
  Shield,
  Sparkles,
  Star,
  Sword,
  Users,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  EQUIPMENT_SLOTS,
  getHeroControllerId,
  type EquipmentItemDefinition,
  type EquipmentSlot,
  type EquipmentStats,
} from '@shared/types';
import {
  getEquipmentDef,
  getMaterialDef,
  sumHeroEquipmentStats,
} from '@shared/data/itemsAndCrafting';
import {
  formatArtifactBonusesSummary,
  getActiveArtifactFromList,
} from '@shared/data/areas';
import { ArtifactIcon } from './ShopModal';
import { ApiError, api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useBattleStore, type BattleCombatant } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';

const SLOT_META: Record<
  EquipmentSlot,
  { label: string; shortLabel: string; emoji: string }
> = {
  capacete: { label: 'Capacete', shortLabel: 'Cabeça', emoji: '🪖' },
  arma: { label: 'Arma', shortLabel: 'Mão Dir.', emoji: '⚔️' },
  peitoral: { label: 'Peitoral', shortLabel: 'Torso', emoji: '🛡️' },
  calca: { label: 'Calça', shortLabel: 'Pernas', emoji: '👖' },
  bota: { label: 'Bota', shortLabel: 'Pés', emoji: '🥾' },
  acessorio: { label: 'Acessório', shortLabel: 'Amuleto', emoji: '💍' },
};

const STAT_LABELS: Array<{
  key: keyof EquipmentStats;
  label: string;
  isPct?: boolean;
}> = [
  { key: 'maxHp', label: 'HP' },
  { key: 'maxMana', label: 'MP' },
  { key: 'atk', label: 'ATK' },
  { key: 'mag', label: 'MAG' },
  { key: 'def', label: 'DEF' },
  { key: 'res', label: 'RES' },
  { key: 'spd', label: 'SPD' },
  { key: 'crit', label: 'CRIT', isPct: true },
];

export function formatEquipmentStatList(stats: EquipmentStats): string[] {
  const parts: string[] = [];
  for (const s of STAT_LABELS) {
    const val = stats[s.key];
    if (!val) continue;
    if (s.isPct) {
      parts.push(`${val > 0 ? '+' : ''}${Math.round(val * 100)}% ${s.label}`);
    } else {
      parts.push(`${val > 0 ? '+' : ''}${val} ${s.label}`);
    }
  }
  return parts;
}

export function getRarityStyles(def: EquipmentItemDefinition | undefined): {
  border: string;
  bg: string;
  badge: string;
  badgeText: string;
  titleColor: string;
} {
  if (!def) {
    return {
      border: 'border-white/10',
      bg: 'bg-slate-900/60',
      badge: 'bg-slate-800 text-slate-300',
      badgeText: 'Vazio',
      titleColor: 'text-slate-400',
    };
  }
  if (!def.isCraftable || def.rarity === 'exclusive' || def.tier === 3) {
    return {
      border:
        'border-amber-400/80 shadow-[0_0_20px_rgba(251,191,36,0.28)] hover:border-amber-300',
      bg: 'bg-gradient-to-br from-amber-950/65 via-slate-900/90 to-yellow-950/50',
      badge:
        'bg-amber-400/20 text-amber-200 border border-amber-300/50',
      badgeText: '★ EXCLUSIVO',
      titleColor: 'text-amber-200',
    };
  }
  if (def.tier === 2 || def.rarity === 'rare') {
    return {
      border:
        'border-violet-400/55 shadow-[0_0_16px_rgba(139,92,246,0.18)] hover:border-violet-300/80',
      bg: 'bg-gradient-to-br from-violet-950/45 via-slate-900/85 to-sky-950/40',
      badge:
        'bg-violet-500/20 text-violet-200 border border-violet-400/40',
      badgeText: 'Tier 2',
      titleColor: 'text-violet-100',
    };
  }
  return {
    border: 'border-emerald-400/35 hover:border-emerald-300/60',
    bg: 'bg-slate-900/80',
    badge:
      'bg-emerald-500/15 text-emerald-200 border border-emerald-400/30',
    badgeText: 'Tier 1',
    titleColor: 'text-emerald-100',
  };
}

function getSlotIcon(slot: EquipmentSlot) {
  switch (slot) {
    case 'capacete':
      return <Crown className="h-4 w-4" />;
    case 'arma':
      return <Sword className="h-4 w-4" />;
    case 'peitoral':
      return <Shield className="h-4 w-4" />;
    case 'bota':
      return <Footprints className="h-4 w-4" />;
    case 'acessorio':
      return <Gem className="h-4 w-4" />;
    default:
      return <Package className="h-4 w-4" />;
  }
}

function computeStatDiff(
  candidate: EquipmentStats,
  equipped: EquipmentStats | undefined
): Array<{ label: string; delta: number; formatted: string }> {
  const diffs: Array<{ label: string; delta: number; formatted: string }> = [];
  for (const s of STAT_LABELS) {
    const nextVal = candidate[s.key] ?? 0;
    const prevVal = equipped?.[s.key] ?? 0;
    const delta = nextVal - prevVal;
    if (Math.abs(delta) < 0.0001) continue;
    const formatted = s.isPct
      ? `${delta > 0 ? '+' : ''}${Math.round(delta * 100)}% ${s.label}`
      : `${delta > 0 ? '+' : ''}${delta} ${s.label}`;
    diffs.push({ label: s.label, delta, formatted });
  }
  return diffs;
}

export function InventoryModal() {
  const screenPhase = useBattleStore((s) => s.screenPhase);
  const mapModalOpen = useBattleStore((s) => s.mapModalOpen);
  const initialTab = useBattleStore((s) => s.inventoryTab);
  const closeMapModal = useBattleStore((s) => s.closeMapModal);
  const openForgeModal = useBattleStore((s) => s.openForgeModal);
  const syncSoloInventoryRun = useBattleStore((s) => s.syncSoloInventoryRun);
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);

  const mpMode = useMultiplayerStore((s) => s.mode);
  const roomCode = useMultiplayerStore((s) => s.roomCode);
  const room = useMultiplayerStore((s) => s.room);
  const members = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const isHost = useMultiplayerStore((s) => s.isHost);
  const applyRoomUpdate = useMultiplayerStore((s) => s.applyRoomUpdate);
  const manualSync = useMultiplayerStore((s) => s.manualSync);

  const authUser = useAuthStore((s) => s.user);
  const setDiscoveredRecipes = useAuthStore((s) => s.setDiscoveredRecipes);

  const isMultiplayer = mpMode === 'multiplayer' && Boolean(roomCode);
  const resolvedPlayerId = myPlayerId ?? authUser?.id ?? null;

  const [activeTab, setActiveTab] = useState<'private' | 'public'>(initialTab);
  const [selectedHeroIdx, setSelectedHeroIdx] = useState(0);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    setActiveTab(isMultiplayer ? initialTab : 'private');
  }, [initialTab, isMultiplayer, mapModalOpen]);

  // Refresh discovered recipes quietly when opening Inventory
  useEffect(() => {
    if (screenPhase !== 'map' || mapModalOpen !== 'inventory') return;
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

  // Filter heroes controlled by this player (all in Solo, own + delegated heroes in Co-op)
  const ownedHeroes: BattleCombatant[] = useMemo(() => {
    if (!isMultiplayer) return allies;
    const mine = allies.filter((h) => {
      const ctrlId = getHeroControllerId(h);
      if (!ctrlId) return isHost;
      return ctrlId === resolvedPlayerId;
    });
    return mine.length > 0 ? mine : allies;
  }, [allies, isMultiplayer, isHost, resolvedPlayerId]);

  useEffect(() => {
    if (selectedHeroIdx >= ownedHeroes.length) {
      setSelectedHeroIdx(0);
    }
  }, [ownedHeroes.length, selectedHeroIdx]);

  if (screenPhase !== 'map' || mapModalOpen !== 'inventory') {
    return null;
  }

  const selectedHero = ownedHeroes[selectedHeroIdx] ?? ownedHeroes[0] ?? null;

  const myMember = isMultiplayer
    ? members.find((m) => m.playerId === resolvedPlayerId) ?? null
    : null;

  const privateMaterials = isMultiplayer
    ? myMember?.materialsJson ?? []
    : run?.materialsJson ?? [];
  const privateEquipment = isMultiplayer
    ? myMember?.equipmentBagJson ?? []
    : run?.equipmentBagJson ?? [];
  const publicInventory = isMultiplayer
    ? room?.publicInventoryJson ?? { materials: [], equipment: [] }
    : { materials: [], equipment: [] };

  const publicTotalCount =
    publicInventory.materials.length + publicInventory.equipment.length;

  const equippedBonus = sumHeroEquipmentStats(selectedHero?.equipment);

  async function handleEquip(
    slot: EquipmentSlot,
    instanceId: string | null
  ) {
    if (!selectedHero || busyKey) return;
    const key = `equip-${slot}-${instanceId ?? 'none'}`;
    setBusyKey(key);
    setFeedback(null);

    try {
      const heroIdParam =
        typeof selectedHero.slot === 'number'
          ? selectedHero.slot
          : selectedHero.id;
      const res = await api.equipHeroItem({
        roomCode: isMultiplayer && roomCode ? roomCode : undefined,
        runId: !isMultiplayer ? run?.id : undefined,
        heroId: heroIdParam,
        slot,
        instanceId,
      });

      sound.playClick();
      if (isMultiplayer && res.room && res.members) {
        applyRoomUpdate(res.room, res.members, res.run);
      } else if (res.run) {
        syncSoloInventoryRun(res.run);
      }
      setFeedback({
        tone: 'ok',
        text: instanceId
          ? `Equipamento vestido em ${selectedHero.name}!`
          : `Slot ${SLOT_META[slot].label} desequipado.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && isMultiplayer) {
        await manualSync();
      }
      setFeedback({
        tone: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível alterar equipamento.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleTransfer(
    direction: 'to_public' | 'to_private',
    kind: 'material' | 'equipment',
    itemIdOrInstanceId: string,
    quantity?: number
  ) {
    if (!isMultiplayer || !roomCode || busyKey) return;
    const key = `xfer-${direction}-${kind}-${itemIdOrInstanceId}-${quantity ?? 'all'}`;
    setBusyKey(key);
    setFeedback(null);

    try {
      const res = await api.transferInventoryItem({
        roomCode,
        direction,
        kind,
        itemIdOrInstanceId,
        quantity,
      });
      sound.playClick();
      applyRoomUpdate(res.room, res.members, run);
      setFeedback({
        tone: 'ok',
        text:
          direction === 'to_public'
            ? 'Item enviado ao Baú do Grupo!'
            : 'Item recolhido para sua mochila!',
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        await manualSync();
        setFeedback({
          tone: 'warn',
          text: 'Outro jogador pegou ou moveu esse item antes de você. Baú atualizado!',
        });
      } else {
        setFeedback({
          tone: 'err',
          text:
            err instanceof Error
              ? err.message
              : 'Erro ao transferir item.',
        });
      }
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/78 p-3 sm:p-6 backdrop-blur-md">
      <div className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-emerald-400/30 bg-gradient-to-b from-slate-900/98 via-slate-950/98 to-emerald-950/95 shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-950/60 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
              <Backpack className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-wide text-amber-100">
                Inventário &amp; Equipamentos
              </h2>
              <p className="text-xs text-slate-400">
                {isMultiplayer
                  ? 'Equipe seus heróis ou compartilhe materiais e peças no Baú do Grupo em tempo real.'
                  : 'Gerencie os 6 slots de equipamento de cada herói e seus materiais de forja.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(() => {
              const myActiveArtifact = getActiveArtifactFromList(
                isMultiplayer ? myMember?.relicsJson : run?.relicsJson
              );
              const artBonuses = myActiveArtifact
                ? formatArtifactBonusesSummary(myActiveArtifact)
                : [];
              return myActiveArtifact ? (
                <div
                  title={`${myActiveArtifact.name} (Artefato Ativo 1/1)\n${myActiveArtifact.description}${
                    artBonuses.length > 0
                      ? `\nBônus: ${artBonuses.join(' • ')}`
                      : ''
                  }`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-950/60 px-3 py-1.5 text-xs font-bold text-amber-100 cursor-help"
                >
                  <ArtifactIcon
                    icon={myActiveArtifact.icon}
                    className="h-3.5 w-3.5 text-amber-300 shrink-0"
                  />
                  <span className="max-w-[140px] truncate">
                    {myActiveArtifact.name}
                  </span>
                  <span className="rounded bg-amber-400/20 px-1 font-mono text-[9.5px] text-amber-300">
                    1/1
                  </span>
                </div>
              ) : (
                <div
                  title="Você pode equipar até 1 artefato passivo na Loja."
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-400"
                >
                  <Gem className="h-3.5 w-3.5 text-slate-500" />
                  Artefato 0/1
                </div>
              );
            })()}
            <button
              type="button"
              onClick={openForgeModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
            >
              <Hammer className="h-3.5 w-3.5" />
              Ir para a Forja
            </button>
            <button
              type="button"
              onClick={closeMapModal}
              className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-300 transition hover:bg-white/15 hover:text-white"
              aria-label="Fechar inventário"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`mx-5 mt-3 flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              feedback.tone === 'ok'
                ? 'border-emerald-400/35 bg-emerald-950/60 text-emerald-200'
                : feedback.tone === 'warn'
                  ? 'border-amber-400/45 bg-amber-950/65 text-amber-200'
                  : 'border-rose-400/45 bg-rose-950/70 text-rose-200'
            }`}
          >
            <span className="flex items-center gap-2">
              {feedback.tone !== 'ok' && (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              )}
              {feedback.text}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded p-0.5 hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Main 2-Panel Layout */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-12">
          {/* LEFT PANEL — Hero Equipment Paper Doll (6 Slots) */}
          <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-900/65 p-4 lg:col-span-5">
            {/* Hero Tabs (if player controls multiple heroes) */}
            {ownedHeroes.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {ownedHeroes.map((hero, idx) => {
                  const active = idx === selectedHeroIdx;
                  return (
                    <button
                      key={hero.id}
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setSelectedHeroIdx(idx);
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 shadow-sm'
                          : 'border-white/10 bg-slate-950/50 text-slate-400 hover:border-white/25 hover:text-slate-200'
                      }`}
                    >
                      {hero.evolutionName ?? hero.className} Nv.{hero.level}
                      {isMultiplayer &&
                        hero.controllerPlayerId &&
                        hero.ownerPlayerId &&
                        hero.controllerPlayerId !== hero.ownerPlayerId && (
                          <span className="ml-1.5 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-200">
                            @{hero.ownerUsername} (Assumido)
                          </span>
                        )}
                    </button>
                  );
                })}
              </div>
            )}

            {selectedHero ? (
              <>
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div>
                    <div className="text-sm font-black text-amber-100">
                      {selectedHero.name}
                    </div>
                    <div className="text-[11px] font-medium text-emerald-300/90">
                      {selectedHero.evolutionName ?? selectedHero.className} • Nível{' '}
                      {selectedHero.level}
                    </div>
                    {isMultiplayer &&
                      selectedHero.controllerPlayerId &&
                      selectedHero.ownerPlayerId &&
                      selectedHero.controllerPlayerId !==
                        selectedHero.ownerPlayerId && (
                        <div className="mt-1 inline-flex items-center rounded-md border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                          @{selectedHero.ownerUsername} (Assumido por{' '}
                          {selectedHero.controllerPlayerId === resolvedPlayerId
                            ? '@Você'
                            : `@${selectedHero.controllerUsername ?? 'Host'}`}
                          )
                        </div>
                      )}
                  </div>
                  <div className="text-right text-[11px] text-slate-400">
                    <div>
                      HP{' '}
                      <span className="font-bold text-rose-300">
                        {selectedHero.hp}/{selectedHero.maxHp}
                      </span>
                    </div>
                    <div>
                      MP{' '}
                      <span className="font-bold text-sky-300">
                        {selectedHero.mana}/{selectedHero.maxMana}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 6 Equipment Slots Paper Doll Grid */}
                <div className="grid grid-cols-2 gap-2.5">
                  {EQUIPMENT_SLOTS.map((slot) => {
                    const equippedInstance = selectedHero.equipment?.[slot] ?? null;
                    const itemDef = equippedInstance
                      ? getEquipmentDef(equippedInstance.itemId)
                      : undefined;
                    const styles = getRarityStyles(itemDef);
                    const statsList = itemDef
                      ? formatEquipmentStatList(itemDef.stats)
                      : [];
                    const isSlotBusy = busyKey?.startsWith(`equip-${slot}`);

                    return (
                      <div
                        key={slot}
                        className={`group relative flex flex-col justify-between rounded-xl border p-2.5 transition ${styles.border} ${styles.bg}`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {getSlotIcon(slot)}
                            {SLOT_META[slot].label}
                          </span>
                          {itemDef && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${styles.badge}`}
                            >
                              {styles.badgeText}
                            </span>
                          )}
                        </div>

                        {itemDef ? (
                          <>
                            <div className="mt-1.5">
                              <div
                                className={`truncate text-xs font-bold ${styles.titleColor}`}
                                title={itemDef.name}
                              >
                                {itemDef.name}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {statsList.map((st) => (
                                  <span
                                    key={st}
                                    className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300"
                                  >
                                    {st}
                                  </span>
                                ))}
                              </div>
                              {itemDef.passiveDescription && (
                                <div className="mt-1.5 rounded-lg border border-amber-400/30 bg-amber-950/40 px-2 py-1 text-[10px] leading-snug text-amber-200">
                                  <span className="font-bold">
                                    ★ {itemDef.passiveName ?? 'Passiva'}:
                                  </span>{' '}
                                  {itemDef.passiveDescription}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => void handleEquip(slot, null)}
                              className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/70 py-1 text-[10px] font-bold text-slate-300 transition hover:border-rose-400/50 hover:bg-rose-950/50 hover:text-rose-200 disabled:opacity-50"
                            >
                              {isSlotBusy ? 'Removendo...' : 'Desequipar'}
                            </button>
                          </>
                        ) : (
                          <div className="my-3 flex flex-col items-center justify-center text-center">
                            <span className="text-lg opacity-35">
                              {SLOT_META[slot].emoji}
                            </span>
                            <span className="mt-0.5 text-[10px] text-slate-500">
                              Slot vazio
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Total Hero Attributes Summary with Green Equipment Bonuses */}
                <div className="mt-auto rounded-xl border border-white/10 bg-slate-950/70 p-3">
                  <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Atributos Totais</span>
                    <span className="text-emerald-400">Bônus de Equip. em verde</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    {[
                      {
                        label: 'HP Máx',
                        val: selectedHero.maxHp,
                        bonus: equippedBonus.maxHp ?? 0,
                      },
                      {
                        label: 'Mana',
                        val: selectedHero.maxMana,
                        bonus: equippedBonus.maxMana ?? 0,
                      },
                      {
                        label: 'ATK',
                        val: selectedHero.atk,
                        bonus: equippedBonus.atk ?? 0,
                      },
                      {
                        label: 'MAG',
                        val: selectedHero.mag,
                        bonus: equippedBonus.mag ?? 0,
                      },
                      {
                        label: 'DEF',
                        val: selectedHero.def,
                        bonus: equippedBonus.def ?? 0,
                      },
                      {
                        label: 'RES',
                        val: selectedHero.res,
                        bonus: equippedBonus.res ?? 0,
                      },
                      {
                        label: 'SPD',
                        val: selectedHero.spd,
                        bonus: equippedBonus.spd ?? 0,
                      },
                      {
                        label: 'CRIT',
                        val: `${Math.round(selectedHero.crit * 100)}%`,
                        bonus: equippedBonus.crit
                          ? `${Math.round(equippedBonus.crit * 100)}%`
                          : null,
                      },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-lg border border-white/5 bg-slate-900/80 px-2 py-1.5 text-center"
                      >
                        <div className="text-[10px] font-semibold text-slate-400">
                          {stat.label}
                        </div>
                        <div className="mt-0.5 font-bold text-slate-100">
                          {stat.val}
                          {stat.bonus && stat.bonus !== 0 ? (
                            <span className="ml-1 text-[10px] font-extrabold text-emerald-400">
                              (+{stat.bonus})
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-sm text-slate-400">
                Nenhum herói disponível.
              </div>
            )}
          </div>

          {/* RIGHT PANEL — Private Backpack & Shared Public Chest */}
          <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-900/65 p-4 lg:col-span-7">
            {/* Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setActiveTab('private');
                }}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  activeTab === 'private'
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                    : 'border-white/10 bg-slate-950/50 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Backpack className="h-3.5 w-3.5" />
                Minha Mochila (Privado)
                <span className="rounded-full bg-slate-900/80 px-1.5 py-0.5 text-[10px] text-emerald-300">
                  {privateEquipment.length + privateMaterials.length}
                </span>
              </button>

              {isMultiplayer && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setActiveTab('public');
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                    activeTab === 'public'
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                      : 'border-white/10 bg-slate-950/50 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Baú do Grupo (Público)
                  <span className="rounded-full bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                    {publicTotalCount}
                  </span>
                </button>
              )}
            </div>

            {activeTab === 'private' ? (
              <div className="flex flex-col gap-4 overflow-y-auto pr-1">
                {/* Private Equipment Section */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-wider text-amber-200/90">
                      Equipamentos na Mochila ({privateEquipment.length})
                    </h3>
                    {selectedHero && (
                      <span className="text-[11px] text-slate-400">
                        Comparando com{' '}
                        <strong className="text-emerald-300">
                          {selectedHero.name}
                        </strong>
                      </span>
                    )}
                  </div>

                  {privateEquipment.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 bg-slate-950/40 px-4 py-6 text-center text-xs text-slate-400">
                      Nenhum equipamento sobrando na mochila. Forje novos itens na{' '}
                      <button
                        type="button"
                        onClick={openForgeModal}
                        className="font-bold text-amber-300 underline hover:text-amber-200"
                      >
                        Forja
                      </button>{' '}
                      ou derrote Elites e Chefes!
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {privateEquipment.map((inst) => {
                        const def = getEquipmentDef(inst.itemId);
                        if (!def) return null;
                        const styles = getRarityStyles(def);
                        const statsList = formatEquipmentStatList(def.stats);
                        const currentlyEquipped =
                          selectedHero?.equipment?.[def.slot] ?? null;
                        const equippedDef = currentlyEquipped
                          ? getEquipmentDef(currentlyEquipped.itemId)
                          : undefined;
                        const diffs = computeStatDiff(
                          def.stats,
                          equippedDef?.stats
                        );

                        return (
                          <div
                            key={inst.instanceId}
                            className={`flex flex-col justify-between rounded-xl border p-3 transition ${styles.border} ${styles.bg}`}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div
                                    className={`truncate text-xs font-bold ${styles.titleColor}`}
                                  >
                                    {def.name}
                                  </div>
                                  <div className="text-[10px] font-semibold text-slate-400">
                                    {SLOT_META[def.slot].emoji}{' '}
                                    {SLOT_META[def.slot].label}
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${styles.badge}`}
                                >
                                  {def.isCraftable
                                    ? styles.badgeText
                                    : '★ NÃO CRAFTÁVEL'}
                                </span>
                              </div>

                              <div className="mt-2 flex flex-wrap gap-1">
                                {statsList.map((st) => (
                                  <span
                                    key={st}
                                    className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200"
                                  >
                                    {st}
                                  </span>
                                ))}
                              </div>

                              {def.passiveDescription && (
                                <div className="mt-1.5 flex items-start gap-1 rounded-lg border border-amber-400/30 bg-amber-950/45 px-2 py-1 text-[10px] text-amber-200">
                                  <Star className="mt-0.5 h-3 w-3 shrink-0 fill-amber-300 text-amber-300" />
                                  <span>
                                    <strong>{def.passiveName}:</strong>{' '}
                                    {def.passiveDescription}
                                  </span>
                                </div>
                              )}

                              {/* Comparison diff preview vs currently equipped item */}
                              {selectedHero && diffs.length > 0 && (
                                <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-white/10 pt-1.5">
                                  <span className="text-[10px] text-slate-400">
                                    vs atual:
                                  </span>
                                  {diffs.map((d) => (
                                    <span
                                      key={d.label}
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                        d.delta > 0
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : 'bg-rose-500/20 text-rose-300'
                                      }`}
                                    >
                                      {d.formatted}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="mt-2.5 flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!selectedHero || Boolean(busyKey)}
                                onClick={() =>
                                  void handleEquip(def.slot, inst.instanceId)
                                }
                                className="flex-1 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100 transition hover:bg-emerald-500/30 disabled:opacity-50"
                              >
                                Equipar
                              </button>
                              {isMultiplayer && (
                                <button
                                  type="button"
                                  disabled={Boolean(busyKey)}
                                  onClick={() =>
                                    void handleTransfer(
                                      'to_public',
                                      'equipment',
                                      inst.instanceId
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-1.5 text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                                  title="Enviar este equipamento para o Baú do Grupo"
                                >
                                  <ArrowRight className="h-3 w-3" />
                                  Público
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Private Materials Section */}
                <div>
                  <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-emerald-300/90">
                    Materiais de Forja ({privateMaterials.length})
                  </h3>
                  {privateMaterials.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 bg-slate-950/40 px-4 py-5 text-center text-xs text-slate-400">
                      Derrote monstros com o golpe final para coletar materiais de
                      forja.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {privateMaterials.map((stack) => {
                        const mat = getMaterialDef(stack.materialId);
                        return (
                          <div
                            key={stack.materialId}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/65 p-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{
                                    backgroundColor:
                                      mat?.accentColor ?? '#34d399',
                                  }}
                                />
                                <span className="truncate text-xs font-bold text-slate-100">
                                  {mat?.name ?? stack.materialId}
                                </span>
                                <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                                  x{stack.quantity}
                                </span>
                              </div>
                              {mat?.description && (
                                <p className="mt-1 line-clamp-2 text-[10px] text-slate-400">
                                  {mat.description}
                                </p>
                              )}
                            </div>

                            {isMultiplayer && (
                              <div className="flex shrink-0 flex-col gap-1">
                                <button
                                  type="button"
                                  disabled={Boolean(busyKey)}
                                  onClick={() =>
                                    void handleTransfer(
                                      'to_public',
                                      'material',
                                      stack.materialId,
                                      1
                                    )
                                  }
                                  className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                                >
                                  → 1
                                </button>
                                {stack.quantity > 1 && (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyKey)}
                                    onClick={() =>
                                      void handleTransfer(
                                        'to_public',
                                        'material',
                                        stack.materialId,
                                        stack.quantity
                                      )
                                    }
                                    className="rounded-lg border border-amber-400/25 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
                                  >
                                    → Tudo
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* PUBLIC CHEST TAB (Multiplayer Real-Time Shared Chest) */
              <div className="flex flex-col gap-4 overflow-y-auto pr-1">
                <div className="flex items-center justify-between rounded-xl border border-amber-400/25 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-100">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
                    <span>
                      Baú compartilhado em tempo real via Pusher — qualquer
                      membro da sala pode depositar ou retirar itens no mapa.
                    </span>
                  </div>
                </div>

                {/* Public Equipment */}
                <div>
                  <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-amber-200">
                    Equipamentos no Baú ({publicInventory.equipment.length})
                  </h3>
                  {publicInventory.equipment.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 bg-slate-950/40 px-4 py-5 text-center text-xs text-slate-400">
                      Nenhum equipamento depositado no Baú do Grupo no momento.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {publicInventory.equipment.map((inst) => {
                        const def = getEquipmentDef(inst.itemId);
                        if (!def) return null;
                        const styles = getRarityStyles(def);
                        const statsList = formatEquipmentStatList(def.stats);
                        return (
                          <div
                            key={inst.instanceId}
                            className={`flex flex-col justify-between rounded-xl border p-3 ${styles.border} ${styles.bg}`}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div
                                    className={`text-xs font-bold ${styles.titleColor}`}
                                  >
                                    {def.name}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {SLOT_META[def.slot].emoji}{' '}
                                    {SLOT_META[def.slot].label}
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
                                    className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200"
                                  >
                                    {st}
                                  </span>
                                ))}
                              </div>
                              {def.passiveDescription && (
                                <div className="mt-1.5 text-[10px] text-amber-200">
                                  ★ {def.passiveName}: {def.passiveDescription}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() =>
                                void handleTransfer(
                                  'to_private',
                                  'equipment',
                                  inst.instanceId
                                )
                              }
                              className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 py-1.5 text-[11px] font-bold text-emerald-100 transition hover:bg-emerald-500/30 disabled:opacity-50"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" />
                              Pegar para Mim
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Public Materials */}
                <div>
                  <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-emerald-300">
                    Materiais no Baú ({publicInventory.materials.length})
                  </h3>
                  {publicInventory.materials.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 bg-slate-950/40 px-4 py-5 text-center text-xs text-slate-400">
                      Nenhum material depositado no Baú do Grupo.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {publicInventory.materials.map((stack) => {
                        const mat = getMaterialDef(stack.materialId);
                        return (
                          <div
                            key={stack.materialId}
                            className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-slate-950/70 p-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{
                                    backgroundColor:
                                      mat?.accentColor ?? '#fbbf24',
                                  }}
                                />
                                <span className="truncate text-xs font-bold text-slate-100">
                                  {mat?.name ?? stack.materialId}
                                </span>
                                <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                                  x{stack.quantity}
                                </span>
                              </div>
                              {mat?.description && (
                                <p className="mt-1 line-clamp-1 text-[10px] text-slate-400">
                                  {mat.description}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 flex-col gap-1">
                              <button
                                type="button"
                                disabled={Boolean(busyKey)}
                                onClick={() =>
                                  void handleTransfer(
                                    'to_private',
                                    'material',
                                    stack.materialId,
                                    1
                                  )
                                }
                                className="rounded-lg border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-100 transition hover:bg-emerald-500/30 disabled:opacity-50"
                              >
                                ← Pegar 1
                              </button>
                              {stack.quantity > 1 && (
                                <button
                                  type="button"
                                  disabled={Boolean(busyKey)}
                                  onClick={() =>
                                    void handleTransfer(
                                      'to_private',
                                      'material',
                                      stack.materialId,
                                      stack.quantity
                                    )
                                  }
                                  className="rounded-lg border border-emerald-400/25 bg-slate-900 px-2.5 py-1 text-[10px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
                                >
                                  ← Tudo
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default InventoryModal;
