import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Coins,
  Compass,
  Crosshair,
  Crown,
  Dices,
  Flame,
  Hammer,
  HelpCircle,
  Home,
  Lock,
  RefreshCw,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Users,
  Vote,
  X,
} from 'lucide-react';
import {
  getHeroControllerId,
  type MapNode,
  type MapNodeDifficulty,
} from '@shared/types';
import {
  formatArtifactBonusesSummary,
  getActiveArtifactFromList,
  getAreaConfig,
} from '@shared/data/areas';
import { ArtifactIcon } from './ShopModal';
import {
  CRAFTING_RECIPES,
  STARTER_RECIPE_IDS,
} from '@shared/data/itemsAndCrafting';
import {
  getReachableNodeIds,
  inferNodeDifficulty,
  normalizeMapState,
} from '@shared/utils/mapGenerator';
import { useAuthStore } from '../store/authStore';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { getMapMaxRow } from '../utils/parchmentTexture';
import { sound } from '../utils/sound';
import {
  TabletopMapScene,
  type HoveredMapNodeInfo,
  type TabletopCameraCommand,
} from './TabletopMapScene';

function toRomanAct(num: number): string {
  const romans: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, num);
  let out = '';
  for (const [val, sym] of romans) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

interface NodeTooltipMeta {
  title: string;
  tagLabel: string;
  tagClass: string;
  bannerDotColor: string;
  rewards: string;
  description: string;
}

function getTooltipMeta(
  node: MapNode,
  bossName: string
): NodeTooltipMeta {
  const diff: MapNodeDifficulty | undefined = inferNodeDifficulty(node);

  if (node.type === 'start') {
    return {
      title: 'Acampamento Inicial',
      tagLabel: 'Início',
      tagClass: 'border-emerald-400/50 bg-emerald-950/85 text-emerald-200',
      bannerDotColor: '#34d399',
      rewards: 'Ponto de partida seguro',
      description: 'Base onde o grupo inicia a exploração desta área.',
    };
  }
  if (node.type === 'boss') {
    return {
      title: bossName,
      tagLabel: 'Chefe',
      tagClass: 'border-amber-400/80 bg-purple-950/90 text-amber-200',
      bannerDotColor: '#fbbf24',
      rewards: 'Relíquia de Chefe • Ouro Alto • Próxima Área',
      description:
        'Guardião supremo do Ato. Derrote-o para conquistar a área e avançar!',
    };
  }
  if (node.type === 'elite') {
    return {
      title: 'Combate de Elite',
      tagLabel: 'Elite',
      tagClass: 'border-rose-400/80 bg-rose-950/90 text-rose-100',
      bannerDotColor: '#dc2626',
      rewards: '1.8x XP • 2x Ouro • +1 Pt Status • Relíquia',
      description:
        'Bandeira Carmesim: inimigos com +35% HP e +20% ATK/MAG. Alto risco e grande recompensa.',
    };
  }
  if (node.type === 'combat' && diff === 'hard') {
    return {
      title: 'Combate Árduo',
      tagLabel: 'Difícil',
      tagClass: 'border-orange-400/80 bg-orange-950/90 text-amber-100',
      bannerDotColor: '#ea580c',
      rewards: '+25% XP • +25% Ouro',
      description:
        'Bandeira Laranja: patrulha agressiva com +15% HP, ATK e MAG.',
    };
  }
  if (node.type === 'combat') {
    return {
      title: 'Combate Padrão',
      tagLabel: 'Fácil',
      tagClass: 'border-emerald-500/60 bg-emerald-950/85 text-emerald-200',
      bannerDotColor: '#3f6246',
      rewards: 'XP & Ouro padrão da área',
      description:
        'Bandeira Musgo: patrulha comum da região para fortalecer o grupo.',
    };
  }
  if (node.type === 'campfire') {
    return {
      title: 'Fogueira',
      tagLabel: 'Acampamento',
      tagClass: 'border-orange-400/60 bg-orange-950/85 text-orange-200',
      bannerDotColor: '#f97316',
      rewards: 'Cura / Buff de Dano / XP Bônus',
      description:
        'Descanse ao fogo (+55% HP/100% Mana), afie armas (+18% ATK/MAG) ou ganhe XP em Vigília.',
    };
  }
  if (node.type === 'shop') {
    return {
      title: 'Mercador Itinerante',
      tagLabel: 'Loja',
      tagClass: 'border-yellow-400/60 bg-amber-950/85 text-yellow-200',
      bannerDotColor: '#eab308',
      rewards: 'Poções • Relíquia Passiva • Cura',
      description:
        'Troque seu Ouro por consumíveis táticos, relíquias raras ou serviços de cura.',
    };
  }
  return {
    title: 'Evento Misterioso',
    tagLabel: 'Evento',
    tagClass: 'border-fuchsia-400/65 bg-purple-950/85 text-fuchsia-200',
    bannerDotColor: '#a855f7',
    rewards: 'Escolhas Narrativas & Bênçãos',
    description:
      'Obelisco rúnico com decisões imprevisíveis, riscos e consequências permanentes na run.',
  };
}

export function ExpeditionMap() {
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const isBusy = useBattleStore((s) => s.isBusy);
  const selectMapNode = useBattleStore((s) => s.selectMapNode);
  const openProgressionModal = useBattleStore((s) => s.openProgressionModal);
  const openInventoryModal = useBattleStore((s) => s.openInventoryModal);
  const openForgeModal = useBattleStore((s) => s.openForgeModal);
  const closeMapModal = useBattleStore((s) => s.closeMapModal);
  const unseenLootCount = useBattleStore((s) => s.unseenLootCount);
  const returnToMenu = useBattleStore((s) => s.returnToMenu);
  const discoveredRecipes = useAuthStore((s) => s.discoveredRecipes);

  // Multiplayer co-op state
  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoom = useMultiplayerStore((s) => s.room);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const pendingMapTransition = useMultiplayerStore(
    (s) => s.pendingMapTransition
  );
  const castVote = useMultiplayerStore((s) => s.castVote);
  const completePendingMapTransition = useMultiplayerStore(
    (s) => s.completePendingMapTransition
  );
  const leaveRoom = useMultiplayerStore((s) => s.leaveRoom);
  const manualSync = useMultiplayerStore((s) => s.manualSync);
  const pusherConfigured = useMultiplayerStore((s) => s.pusherConfigured);

  const isMultiplayer = mpMode === 'multiplayer' && Boolean(mpRoom);
  const myMember = useMemo(
    () =>
      isMultiplayer
        ? mpMembers.find((m) => m.playerId === myPlayerId) ?? null
        : null,
    [isMultiplayer, mpMembers, myPlayerId]
  );

  const [hoveredInfo, setHoveredInfo] = useState<HoveredMapNodeInfo | null>(null);
  const [cameraCommand, setCameraCommand] =
    useState<TabletopCameraCommand | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [tieBannerLabel, setTieBannerLabel] = useState<string | null>(null);
  const [forcedLeapTargetId, setForcedLeapTargetId] = useState<string | null>(
    null
  );

  const map = useMemo(
    () => (run?.mapStateJson ? normalizeMapState(run.mapStateJson) : null),
    [run?.mapStateJson]
  );

  const maxRow = useMemo(() => (map ? getMapMaxRow(map) : 12), [map]);

  const reachableIds = useMemo(
    () => new Set(getReachableNodeIds(map)),
    [map]
  );

  const completedSet = useMemo(
    () => new Set(map?.completedNodeIds ?? []),
    [map?.completedNodeIds]
  );

  const currentNode = useMemo(
    () => map?.nodes.find((n) => n.id === map.currentNodeId) ?? null,
    [map]
  );

  // When a co-op map vote resolves, show 1.8s tiebreaker notice (if tie) and trigger synchronized leap!
  useEffect(() => {
    if (!isMultiplayer || !pendingMapTransition || !map || !run) {
      setTieBannerLabel(null);
      setForcedLeapTargetId(null);
      return;
    }

    // Auto-close Inventory/Forge as soon as a map transition starts
    closeMapModal();

    const actNum = run.currentAct ?? map.act ?? 1;
    const areaCfg = getAreaConfig(
      actNum,
      map.biomeId ?? map.areaId ?? run.biome
    );
    const winningNode = map.nodes.find(
      (n) => n.id === pendingMapTransition.toNodeId
    );
    const winningTitle = winningNode
      ? getTooltipMeta(winningNode, areaCfg.boss.name).title
      : 'Próxima Casa';

    let timer: number | undefined;
    if (pendingMapTransition.wasTie) {
      sound.playDiceRoll();
      setTieBannerLabel(winningTitle);
      timer = window.setTimeout(() => {
        setTieBannerLabel(null);
        setForcedLeapTargetId(pendingMapTransition.toNodeId);
      }, 1800);
    } else {
      setTieBannerLabel(null);
      setForcedLeapTargetId(pendingMapTransition.toNodeId);
    }

    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [isMultiplayer, pendingMapTransition, map, run]);

  const myMemberMaterials = useMemo(
    () =>
      isMultiplayer
        ? myMember?.materialsJson ?? []
        : run?.materialsJson ?? [],
    [isMultiplayer, myMember?.materialsJson, run?.materialsJson]
  );

  const publicChestCount = isMultiplayer
    ? (mpRoom?.publicInventoryJson?.materials.length ?? 0) +
      (mpRoom?.publicInventoryJson?.equipment.length ?? 0)
    : 0;

  const inventoryBadgeCount = unseenLootCount + publicChestCount;

  const craftableKnownCount = useMemo(() => {
    const matMap = new Map<string, number>();
    for (const m of myMemberMaterials) {
      matMap.set(m.materialId, m.quantity);
    }
    const knownSet = new Set<string>([
      ...STARTER_RECIPE_IDS,
      ...discoveredRecipes,
    ]);
    let count = 0;
    for (const rec of CRAFTING_RECIPES) {
      if (!knownSet.has(rec.id)) continue;
      if (
        rec.ingredients.every(
          (ing) => (matMap.get(ing.materialId) ?? 0) >= ing.quantity
        )
      ) {
        count += 1;
      }
    }
    return count;
  }, [myMemberMaterials, discoveredRecipes]);

  const handleJumpCamera = useCallback((target: 'party' | 'boss') => {
    sound.playClick();
    setCameraCommand((prev) => ({ target, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleVoteNode = useCallback(
    (nodeId: string) => {
      if (!currentNode || pendingMapTransition) return;
      void castVote('map_node', currentNode.id, nodeId);
    },
    [currentNode, pendingMapTransition, castVote]
  );

  const handleForcedLeapComplete = useCallback(() => {
    setTransitioning(true);
    setForcedLeapTargetId(null);
    setTieBannerLabel(null);
    window.setTimeout(() => {
      completePendingMapTransition();
      setTransitioning(false);
    }, 180);
  }, [completePendingMapTransition]);

  const handleSelectNodeCommit = useCallback(
    (nodeId: string) => {
      closeMapModal();
      setTransitioning(true);
      void selectMapNode(nodeId).finally(() => {
        setTransitioning(false);
      });
    },
    [closeMapModal, selectMapNode]
  );

  if (!run || !map || !currentNode) return null;

  const act = run.currentAct ?? map.act ?? 1;
  const area = getAreaConfig(
    act,
    run.currentBiome ?? map.biomeId ?? map.areaId ?? run.biome
  );
  const activeArtifact = getActiveArtifactFromList(
    isMultiplayer ? myMember?.relicsJson : run.relicsJson
  );
  const activeArtifactBonuses = activeArtifact
    ? formatArtifactBonusesSummary(activeArtifact)
    : [];
  const displayGold = isMultiplayer ? (myMember?.gold ?? 0) : run.gold;
  const nextMods = run.nextCombatModifiersJson ?? {};
  const hasNextMod = Boolean(
    nextMods.partyDamageBonusPct ||
      nextMods.partyStartShieldPct ||
      nextMods.enemiesWeakenedPct ||
      nextMods.combatModifier ||
      nextMods.startCurse
  );

  const myHeroes = isMultiplayer
    ? allies.filter((a) => {
        const ctrlId = getHeroControllerId(a);
        return !ctrlId || ctrlId === myPlayerId;
      })
    : allies;
  const totalPendingPts = myHeroes.reduce((s, a) => s + a.unspentStatPoints, 0);
  const totalPendingSkills = myHeroes.reduce(
    (s, a) => s + (a.pendingRandomSkillOffers?.length ?? 0),
    0
  );
  const pendingBadge = totalPendingPts + totalPendingSkills;

  // Map voting progress for multiplayer top HUD
  const activeMapVote =
    isMultiplayer &&
    mpRoom?.voteStateJson?.topic === 'map_node' &&
    mpRoom.voteStateJson.contextId === currentNode.id
      ? mpRoom.voteStateJson
      : null;
  const votedCount = activeMapVote
    ? Object.keys(activeMapVote.votes ?? {}).length
    : 0;
  const totalVoters = Math.max(
    1,
    mpMembers.filter((m) => m.isPresent ?? true).length
  );
  const myVotedNodeId =
    activeMapVote && myPlayerId ? activeMapVote.votes?.[myPlayerId] : null;

  // Compute safe screen position for floating diegetic tooltip near pointer
  const tooltipStyle = hoveredInfo
    ? {
        left: Math.min(
          typeof window !== 'undefined' ? window.innerWidth - 280 : 900,
          Math.max(16, hoveredInfo.clientX + 18)
        ),
        top: Math.min(
          typeof window !== 'undefined' ? window.innerHeight - 190 : 540,
          Math.max(16, hoveredInfo.clientY - 24)
        ),
      }
    : undefined;

  const hoveredMeta = hoveredInfo
    ? getTooltipMeta(hoveredInfo.node, area.boss.name)
    : null;
  const hoveredStatus = hoveredInfo
    ? reachableIds.has(hoveredInfo.node.id)
      ? 'available'
      : hoveredInfo.node.id === map.currentNodeId
      ? 'current'
      : completedSet.has(hoveredInfo.node.id)
      ? 'completed'
      : 'locked'
    : null;

  return (
    <div
      className={`relative min-h-screen w-full transition-opacity duration-200 ${
        transitioning ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* ================================================================= */}
      {/* FULL-VIEWPORT 3D TABLETOP WAR MAP (85%+ UNOBSTRUCTED CANVAS)      */}
      {/* ================================================================= */}
      <TabletopMapScene
        map={map}
        reachableIds={reachableIds}
        locked={isBusy || transitioning || Boolean(pendingMapTransition)}
        cameraCommand={cameraCommand}
        onHoverNode={setHoveredInfo}
        onSelectNodeCommit={handleSelectNodeCommit}
        isMultiplayer={isMultiplayer}
        voteState={mpRoom?.voteStateJson ?? null}
        members={mpMembers}
        myPlayerId={myPlayerId}
        forcedLeapTargetId={forcedLeapTargetId}
        onVoteNode={handleVoteNode}
        onForcedLeapComplete={handleForcedLeapComplete}
      />

      {/* ================================================================= */}
      {/* CO-OP TIEBREAKER DRAMATIC BANNER (~1.8s BEFORE SYNCHRONIZED LEAP) */}
      {/* ================================================================= */}
      {tieBannerLabel && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-amber-400/90 bg-slate-950/92 px-7 py-5 text-center shadow-[0_0_60px_rgba(251,191,36,0.45)] backdrop-blur-xl animate-bounce">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-500/20 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-200">
              <Dices className="h-4 w-4 text-amber-300" />
              Sorteio do Destino
            </div>
            <p className="font-display text-lg sm:text-xl font-black text-white">
              🎲 Empate! O destino escolheu:{' '}
              <span className="text-amber-300">{tieBannerLabel}</span>
            </p>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* DIEGETIC FLOATING TOOLTIP NEAR CURSOR                             */}
      {/* ================================================================= */}
      {hoveredInfo && hoveredMeta && hoveredStatus && tooltipStyle && (
        <div
          style={tooltipStyle}
          className="pointer-events-none fixed z-50 w-64 rounded-xl border border-amber-400/45 bg-slate-950/92 p-3 shadow-[0_14px_36px_rgba(0,0,0,0.85)] backdrop-blur-xl"
        >
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/25"
                style={{ backgroundColor: hoveredMeta.bannerDotColor }}
              />
              <span className="font-display text-xs font-extrabold text-amber-100 leading-tight">
                {hoveredMeta.title}
              </span>
            </div>
            <span
              className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide ${hoveredMeta.tagClass}`}
            >
              {hoveredMeta.tagLabel}
            </span>
          </div>

          <p className="text-[11px] text-slate-300 leading-snug mb-2">
            {hoveredMeta.description}
          </p>

          <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-amber-200/95 mb-2">
            {hoveredMeta.rewards}
          </div>

          <div className="flex items-center justify-between text-[10px] font-bold">
            {hoveredStatus === 'available' ? (
              <span className="text-amber-300">
                {isMultiplayer
                  ? myVotedNodeId === hoveredInfo.node.id
                    ? '🗳 Seu voto está aqui — Clique outra casa para trocar'
                    : '🗳 Disponível — Clique para votar nesta rota'
                  : '▶ Disponível — Clique para avançar'}
              </span>
            ) : hoveredStatus === 'current' ? (
              <span className="text-emerald-300">● Posição Atual</span>
            ) : hoveredStatus === 'completed' ? (
              <span className="text-slate-400">✓ Concluído</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Lock className="h-3 w-3" /> Bloqueado
              </span>
            )}
            <span className="font-mono text-[9.5px] text-slate-500">
              Fileira {hoveredInfo.node.row}/{maxRow}
            </span>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SLIM EDGE HUD — TOP BAR                                           */}
      {/* ================================================================= */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4">
        {/* Top-Left: Area, Depth, Relics & Pending Buff */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div
            className="flex items-center gap-2.5 rounded-xl border bg-slate-950/82 px-3.5 py-1.5 backdrop-blur-md shadow-xl"
            style={{
              borderColor: `${area.accentColor}66`,
              boxShadow: `0 0 18px ${area.accentColor}22`,
            }}
            title={area.subtitle}
          >
            <Compass
              className="h-4 w-4 shrink-0"
              style={{ color: area.accentColor }}
            />
            <span className="font-display text-xs sm:text-sm font-extrabold tracking-wide text-amber-100">
              Ato {toRomanAct(act)} — {area.name}
            </span>
            <span
              className="rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold"
              style={{
                borderColor: `${area.accentColor}55`,
                backgroundColor: `${area.accentColor}20`,
                color: area.accentColor,
              }}
            >
              {currentNode.row}/{maxRow}
            </span>
          </div>

          {(activeArtifact || hasNextMod) && (
            <div className="flex flex-wrap items-center gap-1">
              {activeArtifact && (
                <div
                  title={`${activeArtifact.name} (Artefato Ativo 1/1)\n${activeArtifact.description}${
                    activeArtifactBonuses.length > 0
                      ? `\nBônus: ${activeArtifactBonuses.join(' • ')}`
                      : ''
                  }`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-950/80 px-2.5 py-0.5 text-[10px] font-bold text-amber-100 backdrop-blur-md cursor-help shadow"
                >
                  <ArtifactIcon
                    icon={activeArtifact.icon}
                    className="h-3 w-3 text-amber-300 shrink-0"
                  />
                  <span>{activeArtifact.name}</span>
                  <span className="rounded bg-amber-400/20 px-1 font-mono text-[9px] text-amber-300">
                    1/1
                  </span>
                </div>
              )}
              {hasNextMod && (
                <div className="inline-flex items-center gap-1 rounded-lg border border-sky-400/45 bg-sky-950/80 px-2 py-0.5 text-[10px] font-semibold text-sky-200 backdrop-blur-md">
                  <Sparkles className="h-2.5 w-2.5 text-sky-300" />
                  {nextMods.sourceNote ?? 'Bônus ativo no próximo combate'}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Center: Co-op Route Voting Progress Pill */}
        {isMultiplayer && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-slate-950/85 px-3.5 py-1.5 text-xs font-bold text-emerald-100 backdrop-blur-md shadow-xl">
            <Vote className="h-4 w-4 text-emerald-300 shrink-0" />
            <span>
              Votação de Rota:{' '}
              <span className="font-mono text-amber-300">
                {pendingMapTransition ? totalVoters : votedCount}/{totalVoters}
              </span>{' '}
              jogadores votaram
            </span>
            {myVotedNodeId && !pendingMapTransition && (
              <span className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] text-emerald-200">
                Voto registrado
              </span>
            )}
            {!pusherConfigured && (
              <button
                type="button"
                onClick={() => void manualSync()}
                title="Sincronizar sala"
                className="ml-1 inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-white/20"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {/* Top-Right: Gold, Inventário, Forja, Heróis/Status & Menu */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <span
            title={isMultiplayer ? 'Seu Ouro individual' : 'Ouro da expedição'}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-slate-950/78 px-2.5 py-1.5 font-mono text-xs font-bold text-amber-300 backdrop-blur-md shadow-lg"
          >
            <Coins className="h-3.5 w-3.5 text-amber-400" />
            {displayGold}
          </span>

          {!transitioning && !pendingMapTransition && (
            <>
              <button
                type="button"
                onClick={() => openInventoryModal('private')}
                title="Abrir Inventário e Equipamentos (disponível apenas no Mapa)"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold backdrop-blur-md shadow-lg transition ${
                  inventoryBadgeCount > 0
                    ? 'border-emerald-400/75 bg-emerald-950/85 text-emerald-100 hover:bg-emerald-900/90'
                    : 'border-emerald-400/35 bg-slate-950/78 text-emerald-100 hover:border-emerald-400/65 hover:bg-emerald-950/75'
                }`}
              >
                <Backpack className="h-3.5 w-3.5 text-emerald-300" />
                <span className="hidden sm:inline">Inventário</span>
                {inventoryBadgeCount > 0 && (
                  <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
                    {inventoryBadgeCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={openForgeModal}
                title="Abrir Forja de Criação (disponível apenas no Mapa)"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold backdrop-blur-md shadow-lg transition ${
                  craftableKnownCount > 0
                    ? 'border-amber-400/80 bg-orange-950/85 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.28)] hover:bg-orange-900/85'
                    : 'border-amber-500/35 bg-slate-950/78 text-amber-100 hover:border-amber-400/65 hover:bg-orange-950/70'
                }`}
              >
                <Hammer className="h-3.5 w-3.5 text-amber-300" />
                <span className="hidden sm:inline">Forja</span>
                {craftableKnownCount > 0 && (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
                    {craftableKnownCount}
                  </span>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={openProgressionModal}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold backdrop-blur-md shadow-lg transition ${
              pendingBadge > 0
                ? 'border-fuchsia-400/80 bg-fuchsia-950/85 text-fuchsia-100 animate-pulse'
                : 'border-white/15 bg-slate-950/78 text-slate-200 hover:border-amber-400/50'
            }`}
          >
            <Users className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">Heróis / Status</span>
            {pendingBadge > 0 && (
              <span className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
                {pendingBadge}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              if (isMultiplayer) {
                void leaveRoom();
              } else {
                returnToMenu();
              }
            }}
            title={isMultiplayer ? 'Sair da Sala' : 'Menu Principal'}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/78 px-2.5 py-1.5 text-xs font-bold text-slate-300 backdrop-blur-md shadow-lg hover:bg-slate-900/90 hover:text-white transition"
          >
            <Home className="h-3.5 w-3.5" />
            <span className="hidden md:inline">
              {isMultiplayer ? 'Sair' : 'Menu'}
            </span>
          </button>
        </div>
      </header>

      {/* ================================================================= */}
      {/* FLOATING RIGHT-EDGE CAMERA SHORTCUTS & COLLAPSIBLE LEGEND         */}
      {/* ================================================================= */}
      <aside className="pointer-events-none fixed right-3 top-1/2 -translate-y-1/2 z-30 flex flex-col items-end gap-2">
        <div className="pointer-events-auto flex flex-col gap-1.5 rounded-xl border border-white/12 bg-slate-950/78 p-1.5 backdrop-blur-md shadow-xl">
          <button
            type="button"
            onClick={() => handleJumpCamera('party')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-950/60 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-900/80 transition"
          >
            <Crosshair className="h-3.5 w-3.5 text-emerald-300" />
            Centralizar Party
          </button>
          <button
            type="button"
            onClick={() => handleJumpCamera('boss')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-purple-950/65 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-purple-900/85 transition"
          >
            <Crown className="h-3.5 w-3.5 text-amber-300" />
            Ver Chefe
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setLegendOpen((o) => !o);
            }}
            className="inline-flex items-center justify-between gap-1.5 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10 transition"
          >
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-amber-300" />
              Legenda
            </span>
            {legendOpen && <X className="h-3 w-3 text-slate-400" />}
          </button>
        </div>

        {/* Collapsible Compact 3D Pieces Legend */}
        {legendOpen && (
          <div className="pointer-events-auto w-56 rounded-xl border border-amber-400/30 bg-slate-950/88 p-3 text-[11px] backdrop-blur-xl shadow-2xl space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300/90 border-b border-white/10 pb-1">
              Peças da Mesa 3D
            </div>
            <div className="flex items-center gap-2 text-slate-200">
              <span className="h-2.5 w-2.5 rounded-full bg-[#3f6246] ring-1 ring-emerald-300/60" />
              <Swords className="h-3 w-3 text-emerald-300" />
              <span>Bandeira Musgo — Fácil</span>
            </div>
            <div className="flex items-center gap-2 text-slate-200">
              <span className="h-2.5 w-2.5 rounded-full bg-[#c2591a] ring-1 ring-amber-300/60" />
              <Swords className="h-3 w-3 text-orange-400" />
              <span>Bandeira Laranja — Árduo</span>
            </div>
            <div className="flex items-center gap-2 text-slate-200">
              <span className="h-2.5 w-2.5 rounded-full bg-[#991b1b] ring-1 ring-amber-400" />
              <Skull className="h-3 w-3 text-rose-400" />
              <span>Bandeira Carmesim — Elite</span>
            </div>
            <div className="flex items-center gap-2 text-slate-200">
              <Crown className="h-3.5 w-3.5 text-amber-300 ml-0.5" />
              <span>Estandarte Real — Chefe</span>
            </div>
            <div className="flex items-center gap-2 text-slate-200">
              <Flame className="h-3.5 w-3.5 text-orange-400 ml-0.5" />
              <span>Fogueira — Descanso / Buff</span>
            </div>
            <div className="flex items-center gap-2 text-slate-200">
              <ShoppingBag className="h-3.5 w-3.5 text-yellow-300 ml-0.5" />
              <span>Barraca — Mercador</span>
            </div>
            <div className="flex items-center gap-2 text-slate-200">
              <HelpCircle className="h-3.5 w-3.5 text-fuchsia-300 ml-0.5" />
              <span>Obelisco — Evento</span>
            </div>
            <p className="pt-1 border-t border-white/10 text-[9.5px] text-slate-400 leading-tight">
              Role o mouse ou clique e arraste na mesa para explorar as rotas até o Chefe.
            </p>
          </div>
        )}
      </aside>

      {/* ================================================================= */}
      {/* COMPACT BOTTOM PARTY STRIP (ULTRA-SLIM TO PRESERVE 3D VIEW)       */}
      {/* ================================================================= */}
      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-1 p-2.5 sm:p-3">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 max-w-4xl">
          {allies.map((hero) => {
            const hpPct = Math.max(
              0,
              Math.min(100, (hero.hp / Math.max(1, hero.maxHp)) * 100)
            );
            const mpPct = Math.max(
              0,
              Math.min(100, (hero.mana / Math.max(1, hero.maxMana)) * 100)
            );
            const lowHp = hpPct < 45;
            const ctrlId = getHeroControllerId(hero);
            const isMine = !isMultiplayer || !ctrlId || ctrlId === myPlayerId;

            return (
              <div
                key={hero.id}
                className={`w-36 sm:w-44 rounded-xl border px-2.5 py-1.5 backdrop-blur-md shadow-xl ${
                  lowHp
                    ? 'border-rose-500/60 bg-rose-950/75'
                    : isMultiplayer && isMine
                    ? 'border-emerald-400/55 bg-slate-950/82'
                    : 'border-white/12 bg-slate-950/76'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10.5px] mb-1">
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
                  </span>
                  <span className="rounded bg-white/10 px-1 py-0.2 font-mono text-[9px] font-bold text-amber-300 shrink-0">
                    Nv.{hero.level}
                  </span>
                </div>

                <div className="relative h-1.5 w-full rounded-full bg-slate-900 overflow-hidden mb-1">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 to-rose-500 transition-all duration-300"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono text-[8.5px] text-slate-300 leading-none mb-1">
                  <span>
                    HP {hero.hp}/{hero.maxHp}
                  </span>
                  <span className="text-sky-300">
                    MP {hero.mana}/{hero.maxMana}
                  </span>
                </div>
                <div className="relative h-1 w-full rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all duration-300"
                    style={{ width: `${mpPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Subtle one-line tabletop camera hint */}
        <span className="rounded-full bg-slate-950/55 px-3 py-0.5 text-[10px] text-slate-400/90 backdrop-blur-sm">
          {isMultiplayer
            ? 'Scroll para navegar • Arraste a mesa • Clique em uma peça com anel dourado para votar na próxima rota'
            : 'Scroll para navegar • Arraste para mover a mesa • Clique em uma peça com anel dourado para avançar'}
        </span>
      </footer>
    </div>
  );
}

export default ExpeditionMap;
