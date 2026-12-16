import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Crosshair,
  Crown,
  Dices,
  Droplets,
  Feather,
  Flame,
  Footprints,
  Gem,
  Hammer,
  Heart,
  Loader2,
  Lock,
  MessageSquare,
  Moon,
  Package,
  RefreshCw,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Star,
  Store,
  Swords,
  Users,
  Vote,
  Zap,
} from 'lucide-react';
import {
  evaluateEventCondition,
  formatRequiredClassesLabel,
  getHeroControllerId,
  type EventDialogueChoice,
} from '@shared/types';
import {
  COMBAT_MODIFIER_LABELS,
  type EventChoice,
  type EventIconType,
} from '@shared/data/events';
import {
  EQUIPMENT_CATALOG,
  MATERIALS_CATALOG,
} from '@shared/data/itemsAndCrafting';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';
import { EvolutionModal } from './EvolutionModal';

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

const EQUIPMENT_BY_NAME = new Map(
  EQUIPMENT_CATALOG.map((item) => [item.name.toLowerCase(), item])
);
const MATERIAL_BY_NAME = new Map(
  MATERIALS_CATALOG.map((mat) => [mat.name.toLowerCase(), mat])
);

const SLOT_LABELS_PT: Record<string, string> = {
  capacete: 'Capacete',
  arma: 'Arma',
  peitoral: 'Peitoral',
  calca: 'Calça',
  bota: 'Bota',
  acessorio: 'Acessório',
};

function renderSlotIcon(slot: string | undefined, className = 'h-3.5 w-3.5') {
  switch (slot) {
    case 'capacete':
      return <Crown className={className} />;
    case 'arma':
      return <Swords className={className} />;
    case 'peitoral':
      return <Shield className={className} />;
    case 'calca':
      return <Package className={className} />;
    case 'bota':
      return <Footprints className={className} />;
    case 'acessorio':
      return <Gem className={className} />;
    default:
      return <Package className={className} />;
  }
}

function getConsequencePillStyle(tag: string): string {
  const lower = tag.toLowerCase();
  if (lower.startsWith('-')) {
    return 'border-rose-500/50 bg-rose-950/60 text-rose-200';
  }
  if (lower.includes('combate especial')) {
    return 'border-rose-400/65 bg-rose-950/75 text-rose-100';
  }
  if (lower.includes('próx. combate')) {
    return 'border-sky-400/50 bg-sky-950/55 text-sky-200';
  }
  if (lower.includes('ouro') || lower.includes('xp')) {
    return 'border-amber-400/50 bg-amber-950/50 text-amber-200';
  }
  return 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200';
}

function RewardConsequencePill({
  tag,
  detailed = false,
  compact = false,
}: {
  tag: string;
  detailed?: boolean;
  compact?: boolean;
}) {
  // 1. Equipamento / Transmutado / Exclusivo
  const equipMatch = tag.match(
    /^(?:⚔\s*Equipamento|✨\s*Transmutado|★\s*Exclusivo)\s*:\s*(.+)$/i
  );
  const genericEquipMatch = tag.match(
    /^(?:⚔\s*Equipamento\s*Tier\s*(\d)|✨\s*Equipamento\s*Transmutado)/i
  );
  if (equipMatch || genericEquipMatch) {
    const isExclusiveTag = tag.startsWith('★');
    const isTransmuted = tag.startsWith('✨');
    const itemName = equipMatch ? equipMatch[1].trim() : tag.replace(/^[⚔✨★]\s*/, '').trim();
    const def = EQUIPMENT_BY_NAME.get(itemName.toLowerCase());
    const isExclusive = isExclusiveTag || def?.isCraftable === false;
    const tierNum = def?.tier ?? (genericEquipMatch?.[1] ? Number(genericEquipMatch[1]) : isTransmuted ? 2 : 1);
    const rarityLabel = isExclusive ? '★ Exclusivo' : `Tier ${tierNum}`;
    const slotLabel = def?.slot ? SLOT_LABELS_PT[def.slot] : null;

    const cardColors = isExclusive
      ? 'border-amber-400/75 bg-gradient-to-r from-amber-950/80 via-yellow-950/60 to-amber-950/70 text-amber-100 shadow-amber-500/15'
      : tierNum >= 2
      ? 'border-fuchsia-400/65 bg-gradient-to-r from-purple-950/80 via-fuchsia-950/60 to-indigo-950/75 text-fuchsia-100'
      : 'border-cyan-400/60 bg-gradient-to-r from-cyan-950/75 via-sky-950/60 to-slate-900/80 text-cyan-100';

    const badgeColors = isExclusive
      ? 'bg-amber-400/25 border-amber-300/60 text-amber-200'
      : tierNum >= 2
      ? 'bg-fuchsia-500/25 border-fuchsia-300/50 text-fuchsia-200'
      : 'bg-cyan-500/25 border-cyan-300/50 text-cyan-200';

    if (compact) {
      return (
        <span
          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${cardColors}`}
        >
          {renderSlotIcon(def?.slot, 'h-2.5 w-2.5')}
          <span>{itemName}</span>
          <span className={`rounded px-1 text-[8.5px] border ${badgeColors}`}>
            {rarityLabel}
          </span>
        </span>
      );
    }

    return (
      <div
        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 shadow-sm ${cardColors}`}
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-black/30 border border-white/10">
          {renderSlotIcon(def?.slot, 'h-3.5 w-3.5')}
        </span>
        <div className="flex flex-col leading-tight">
          <div className="flex flex-wrap items-center gap-1.5">
            {slotLabel && (
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                {slotLabel}
              </span>
            )}
            <span className="font-sans text-xs font-extrabold">{itemName}</span>
            <span
              className={`rounded-full border px-1.5 py-0.2 font-mono text-[9.5px] font-black ${badgeColors}`}
            >
              {rarityLabel}
            </span>
          </div>
          {detailed && (
            <span className="text-[10px] font-medium opacity-80">
              Enviado para sua Mochila Privada
            </span>
          )}
        </div>
      </div>
    );
  }

  // 2. Receita de Forja
  const recipeMatch = tag.match(/^📜\s*(?:Nova\s*)?Receita(?:\s*Aprendida)?\s*:\s*(.+)$/i);
  if (recipeMatch || tag.includes('Nova Receita')) {
    const recipeTitle = recipeMatch ? recipeMatch[1].trim() : null;
    return (
      <span
        className={`inline-flex items-center gap-1.5 border border-amber-400/70 bg-gradient-to-r from-amber-950/80 to-yellow-950/65 text-amber-100 font-bold shadow-sm ${
          compact
            ? 'rounded px-1.5 py-0.5 text-[9.5px]'
            : 'rounded-xl px-3 py-1.5 text-xs'
        }`}
      >
        <ScrollText className={compact ? 'h-3 w-3 text-amber-300' : 'h-3.5 w-3.5 text-amber-300'} />
        <span>
          {recipeTitle
            ? `Nova Receita Aprendida: ${recipeTitle}`
            : 'Nova Receita Aprendida'}
        </span>
      </span>
    );
  }

  // 3. Buff Temporário (Próx. Combate)
  if (
    tag.toLowerCase().includes('próx. combate') ||
    tag.toLowerCase().includes('próximo combate') ||
    tag.toLowerCase().includes('próxima luta')
  ) {
    const cleanText = tag
      .replace(/^Próx\.\s*Combate:\s*/i, '')
      .replace(/\s*\(?(?:apenas\s*)?(?:no\s*próximo\s*combate|na\s*próxima\s*luta)\)?/gi, '')
      .trim();
    return (
      <span
        className={`inline-flex items-center gap-1.5 border border-sky-400/60 bg-sky-950/65 text-sky-100 font-bold shadow-sm ${
          compact
            ? 'rounded px-1.5 py-0.5 text-[9.5px]'
            : 'rounded-xl px-3 py-1.5 text-xs'
        }`}
      >
        <Zap className={compact ? 'h-3 w-3 text-sky-300' : 'h-3.5 w-3.5 text-sky-300'} />
        <span>{cleanText || tag}</span>
        <span className="rounded-full border border-sky-300/45 bg-sky-500/20 px-1.5 py-0.2 font-mono text-[9.5px] font-black text-sky-200">
          (Próx. Combate)
        </span>
      </span>
    );
  }

  // 4. Material (+N Nome / -N Nome)
  const matMatch = tag.match(/^([+-]\d+)\s+(.+)$/);
  if (matMatch) {
    const qtyToken = matMatch[1];
    const matName = matMatch[2].trim();
    const matDef = MATERIAL_BY_NAME.get(matName.toLowerCase());
    if (matDef) {
      const isCost = qtyToken.startsWith('-');
      const matColors = isCost
        ? 'border-rose-500/55 bg-rose-950/65 text-rose-200'
        : matDef.rarity === 'epic'
        ? 'border-fuchsia-400/60 bg-fuchsia-950/65 text-fuchsia-100'
        : matDef.rarity === 'rare'
        ? 'border-cyan-400/55 bg-cyan-950/60 text-cyan-100'
        : 'border-emerald-400/50 bg-emerald-950/55 text-emerald-100';
      return (
        <span
          className={`inline-flex items-center gap-1.5 border font-mono font-bold shadow-sm ${matColors} ${
            compact
              ? 'rounded px-1.5 py-0.5 text-[9.5px]'
              : 'rounded-xl px-3 py-1.5 text-xs'
          }`}
        >
          <Gem className={compact ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'} />
          <span>
            {qtyToken} {matDef.name}
          </span>
        </span>
      );
    }
  }

  // 5. Default (Ouro, XP, HP, Mana, Consumíveis, Combate Especial)
  return (
    <span
      className={`border font-mono font-bold shadow-sm ${getConsequencePillStyle(tag)} ${
        compact
          ? 'rounded px-1.5 py-0.5 text-[9.5px]'
          : detailed
          ? 'rounded-xl px-3 py-1.5 text-xs'
          : 'rounded-full px-2.5 py-0.5 text-[10px]'
      }`}
    >
      {tag}
    </span>
  );
}

export function EventModal() {
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const currentEvent = useBattleStore((s) => s.currentEvent);
  const currentBranchingEvent = useBattleStore((s) => s.currentBranchingEvent);
  const activeEventState = useBattleStore((s) => s.activeEventState);
  const currentUnlockEvent = useBattleStore((s) => s.currentUnlockEvent);
  const currentEvolutionEvent = useBattleStore((s) => s.currentEvolutionEvent);
  const lastEventResolution = useBattleStore((s) => s.lastEventResolution);
  const isBusy = useBattleStore((s) => s.isBusy);
  const errorMessage = useBattleStore((s) => s.errorMessage);
  const chooseEventOption = useBattleStore((s) => s.chooseEventOption);
  const chooseBranchingEventOption = useBattleStore(
    (s) => s.chooseBranchingEventOption
  );
  const launchSpecialCombatFromEvent = useBattleStore(
    (s) => s.launchSpecialCombatFromEvent
  );
  const acceptUnlockEventChallenge = useBattleStore(
    (s) => s.acceptUnlockEventChallenge
  );
  const avoidUnlockEventChallenge = useBattleStore(
    (s) => s.avoidUnlockEventChallenge
  );
  const proceedAfterEvent = useBattleStore((s) => s.proceedAfterEvent);
  const openProgressionModal = useBattleStore((s) => s.openProgressionModal);

  // Co-op multiplayer state
  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoom = useMultiplayerStore((s) => s.room);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const mpBusy = useMultiplayerStore((s) => s.isBusy);
  const mpError = useMultiplayerStore((s) => s.errorMessage);
  const pusherConfigured = useMultiplayerStore((s) => s.pusherConfigured);
  const castVote = useMultiplayerStore((s) => s.castVote);
  const toggleReadyCheck = useMultiplayerStore((s) => s.toggleReadyCheck);
  const manualSync = useMultiplayerStore((s) => s.manualSync);

  const isMultiplayer = mpMode === 'multiplayer' && Boolean(mpRoom);
  const myMember = useMemo(
    () =>
      isMultiplayer
        ? mpMembers.find((m) => m.playerId === myPlayerId) ?? null
        : null,
    [isMultiplayer, mpMembers, myPlayerId]
  );

  // Track whether we already played the dice-roll SFX for a tiebreaker on this event/step
  const lastTiePlayedRef = useRef<string | null>(null);
  const lastDialogueNodeRef = useRef<string | null>(null);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [tieInterstitial, setTieInterstitial] = useState<{
    choiceLabel: string;
  } | null>(null);

  const activeVotableEventId =
    currentBranchingEvent && activeEventState
      ? `${currentBranchingEvent.id}::${activeEventState.currentNodeId}`
      : currentEvent?.id ?? currentUnlockEvent?.id ?? null;
  const activeEventVote =
    isMultiplayer &&
    activeVotableEventId &&
    mpRoom?.voteStateJson?.topic === 'event_choice' &&
    mpRoom.voteStateJson.contextId === activeVotableEventId
      ? mpRoom.voteStateJson
      : null;

  const eventWasTie = Boolean(
    (lastEventResolution && activeEventVote?.wasTie) ||
      activeEventState?.wasLastStepTie
  );
  const tieKey =
    currentBranchingEvent && activeEventState
      ? `${currentBranchingEvent.id}::step-${activeEventState.stepIndex}::${activeEventState.isFinished}`
      : activeVotableEventId;

  // Collapse history when switching to a brand-new branching event
  useEffect(() => {
    setHistoryExpanded(false);
    setTieInterstitial(null);
    lastDialogueNodeRef.current = null;
  }, [currentBranchingEvent?.id]);

  // Soft page-turn SFX whenever branching dialogue advances to a new step or finishes
  useEffect(() => {
    if (!currentBranchingEvent || !activeEventState) return;
    const nodeSig = `${currentBranchingEvent.id}::${activeEventState.currentNodeId}::${activeEventState.isFinished}`;
    if (lastDialogueNodeRef.current === null) {
      lastDialogueNodeRef.current = nodeSig;
      return;
    }
    if (lastDialogueNodeRef.current !== nodeSig) {
      lastDialogueNodeRef.current = nodeSig;
      sound.playDialoguePage();
    }
  }, [
    currentBranchingEvent,
    activeEventState?.currentNodeId,
    activeEventState?.isFinished,
  ]);

  // Play dice roll & show 1.4s tiebreaker banner ("🎲 Empate! O destino escolheu: [Escolha]")
  useEffect(() => {
    if (!eventWasTie || !tieKey) return;
    if (lastTiePlayedRef.current === tieKey) return;
    lastTiePlayedRef.current = tieKey;
    sound.playDiceRoll();

    if (currentBranchingEvent && activeEventState?.wasLastStepTie) {
      const lastEntry =
        activeEventState.dialogueHistory[
          activeEventState.dialogueHistory.length - 1
        ];
      if (lastEntry?.chosenLabel) {
        setTieInterstitial({ choiceLabel: lastEntry.chosenLabel });
        const timer = window.setTimeout(() => {
          setTieInterstitial(null);
        }, 1450);
        return () => window.clearTimeout(timer);
      }
    }
  }, [eventWasTie, tieKey, currentBranchingEvent, activeEventState]);

  const { votersByChoiceId, totalVotesCast, myVotedChoiceId } = useMemo(() => {
    const byChoice = new Map<string, string[]>();
    let count = 0;
    let mine: string | null = null;
    if (activeEventVote) {
      const nameByPlayer = new Map(
        mpMembers.map((m) => [m.playerId, m.username])
      );
      for (const [playerId, choiceId] of Object.entries(
        activeEventVote.votes ?? {}
      )) {
        const list = byChoice.get(choiceId) ?? [];
        list.push(nameByPlayer.get(playerId) ?? 'Jogador');
        byChoice.set(choiceId, list);
        count++;
        if (playerId === myPlayerId) {
          mine = choiceId;
        }
      }
    }
    return {
      votersByChoiceId: byChoice,
      totalVotesCast: count,
      myVotedChoiceId: mine,
    };
  }, [activeEventVote, mpMembers, myPlayerId]);

  if (!run) return null;

  const effectiveBusy = isBusy || (isMultiplayer && mpBusy);
  const displayedError = errorMessage || (isMultiplayer ? mpError : null);
  const totalMembers = Math.max(
    1,
    mpMembers.filter((m) => m.isPresent ?? true).length
  );

  // =========================================================================
  // BRANCH A: MID-RUN EVOLUTION EVENT (Dedicated EvolutionModal)
  // =========================================================================
  if (currentEvolutionEvent) {
    return <EvolutionModal />;
  }

  // =========================================================================
  // BRANCH A2: MULTI-STEP BRANCHING DIALOGUE EVENT (Polished Tactical RPG UI)
  // =========================================================================
  if (currentBranchingEvent && activeEventState) {
    const currentNode =
      currentBranchingEvent.nodes[activeEventState.currentNodeId] ??
      currentBranchingEvent.nodes[currentBranchingEvent.startNodeId];
    const avgRoomGold = isMultiplayer
      ? Math.round(
          mpMembers.reduce((sum, m) => sum + m.gold, 0) /
            Math.max(1, mpMembers.length)
        )
      : run.gold;
    const effectiveGold = isMultiplayer
      ? Math.max(myMember?.gold ?? 0, avgRoomGold)
      : run.gold;
    const displayedGold = isMultiplayer ? myMember?.gold ?? 0 : run.gold;
    const branchReady =
      isMultiplayer && mpRoom?.readyChecksJson?.phase === 'event_result'
        ? mpRoom.readyChecksJson.readyPlayerIds ?? []
        : [];
    const amIReadyBranch = Boolean(
      myPlayerId && branchReady.includes(myPlayerId)
    );
    const pendingStatPts = allies.reduce(
      (sum, a) =>
        sum + a.unspentStatPoints + (a.pendingRandomSkillOffers?.length ?? 0),
      0
    );

    const aliveCount = allies.filter((a) => a.hp > 0).length;
    const totalPartyHp = allies.reduce((sum, a) => sum + Math.max(0, a.hp), 0);
    const totalPartyMaxHp = Math.max(
      1,
      allies.reduce((sum, a) => sum + a.maxHp, 0)
    );
    const partyHpPct = Math.round((totalPartyHp / totalPartyMaxHp) * 100);

    const lastHistoryEntry =
      activeEventState.dialogueHistory.length > 0
        ? activeEventState.dialogueHistory[
            activeEventState.dialogueHistory.length - 1
          ]
        : null;
    const totalDots = Math.max(3, activeEventState.stepIndex + (activeEventState.isFinished ? 0 : 1));
    const spec = activeEventState.pendingSpecialCombat;

    const getToneCardStyle = (tone: EventDialogueChoice['tone']) => {
      switch (tone) {
        case 'class':
          return 'border-fuchsia-400/55 bg-gradient-to-r from-fuchsia-950/50 via-slate-900/90 to-amber-950/35 hover:border-amber-300/85 hover:shadow-[0_0_20px_rgba(217,70,239,0.2)]';
        case 'combat':
          return 'border-rose-500/50 bg-gradient-to-r from-rose-950/45 via-slate-900/90 to-slate-950/90 hover:border-rose-400 hover:shadow-[0_0_18px_rgba(244,63,94,0.22)]';
        case 'reward':
          return 'border-emerald-400/40 bg-emerald-950/25 hover:border-emerald-300/80 hover:bg-emerald-950/45';
        case 'risk':
          return 'border-amber-400/45 bg-amber-950/25 hover:border-amber-300/80 hover:bg-amber-950/40';
        default:
          return 'border-emerald-400/18 bg-slate-900/82 hover:border-emerald-300/60 hover:bg-slate-900';
      }
    };

    const renderToneBadge = (choice: EventDialogueChoice) => {
      if (choice.tone === 'class') {
        const classLabel =
          choice.condition?.requiredClasses &&
          choice.condition.requiredClasses.length > 0
            ? `[${formatRequiredClassesLabel(choice.condition.requiredClasses)}]`
            : 'Especial de Classe';
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/60 bg-gradient-to-r from-fuchsia-500/25 to-amber-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200">
            <Star className="h-2.5 w-2.5 fill-amber-300 text-amber-300" />
            {classLabel}
          </span>
        );
      }
      if (choice.tone === 'combat') {
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/60 bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-200">
            <Swords className="h-2.5 w-2.5 text-rose-300" />
            Combate
          </span>
        );
      }
      if (choice.tone === 'risk') {
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/55 bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200">
            <AlertTriangle className="h-2.5 w-2.5 text-amber-300" />
            Risco
          </span>
        );
      }
      if (choice.tone === 'reward') {
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/55 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-200">
            <Sparkles className="h-2.5 w-2.5 text-emerald-300" />
            Recompensa
          </span>
        );
      }
      return null;
    };

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 py-7 bg-slate-950/78 backdrop-blur-md overflow-y-auto">
        <div className="relative w-full max-w-3xl my-auto overflow-hidden rounded-3xl border border-emerald-400/30 bg-slate-950/95 shadow-[0_24px_80px_rgba(0,0,0,0.92)]">
          {/* =========================================================== */}
          {/* 1. HEADER: Icon, Title, Chapter Progress + Party/Gold Strip */}
          {/* =========================================================== */}
          <div className="bg-gradient-to-r from-emerald-950/85 via-slate-950/95 to-slate-900/95 border-b border-emerald-400/20 px-6 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Left: Event Icon + Title + Chapter Dots */}
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border bg-slate-950/85 shadow-lg"
                  style={{
                    borderColor: `${currentBranchingEvent.accentColor ?? '#34d399'}60`,
                    boxShadow: `0 0 22px ${currentBranchingEvent.accentColor ?? '#34d399'}26`,
                  }}
                >
                  <EventIcon
                    type={currentBranchingEvent.icon as EventIconType}
                    color={currentBranchingEvent.accentColor ?? '#34d399'}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300/90 truncate">
                      {currentBranchingEvent.subtitle}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                      <span>
                        {activeEventState.isFinished
                          ? 'Epílogo'
                          : `Capítulo ${activeEventState.stepIndex}`}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {Array.from({ length: totalDots }).map((_, dIdx) => {
                          const stepNum = dIdx + 1;
                          const isCompleted =
                            activeEventState.isFinished ||
                            stepNum < activeEventState.stepIndex;
                          const isCurrent =
                            !activeEventState.isFinished &&
                            stepNum === activeEventState.stepIndex;
                          return (
                            <span
                              key={dIdx}
                              className={`h-1.5 w-1.5 rounded-full transition-all ${
                                isCurrent
                                  ? 'bg-amber-300 scale-125 shadow-[0_0_6px_rgba(252,211,77,0.9)]'
                                  : isCompleted
                                  ? 'bg-emerald-400'
                                  : 'bg-slate-600'
                              }`}
                            />
                          );
                        })}
                      </span>
                    </span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-black text-slate-100 leading-tight truncate">
                    {currentBranchingEvent.title}
                  </h2>
                </div>
              </div>

              {/* Right: Compact Party HP + Individual Gold Summary */}
              <div className="flex items-center gap-2 shrink-0">
                <div
                  title={`Grupo vivo: ${aliveCount}/${allies.length} • HP médio ${partyHpPct}%`}
                  className="hidden sm:flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/75 px-3 py-1.5"
                >
                  <Users className="h-3.5 w-3.5 text-emerald-400" />
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2 text-[9.5px] font-mono font-bold text-slate-300 leading-none">
                      <span>
                        {aliveCount}/{allies.length}
                      </span>
                      <span className="text-rose-300">{partyHpPct}% HP</span>
                    </div>
                    <div className="h-1 w-16 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-rose-500 to-emerald-400 transition-all duration-300"
                        style={{ width: `${partyHpPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <span
                  title={isMultiplayer ? 'Seu Ouro individual' : 'Ouro da expedição'}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-slate-950/80 px-3 py-1.5 font-mono text-xs font-bold text-amber-300"
                >
                  <Coins className="h-3.5 w-3.5 text-amber-400" />
                  {displayedGold}
                </span>

                {isMultiplayer && !pusherConfigured && (
                  <button
                    type="button"
                    onClick={() => void manualSync()}
                    title="Sincronizar diálogo"
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {displayedError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-950/75 px-3.5 py-2 text-xs text-rose-100">
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                {displayedError}
              </div>
            )}

            {/* =========================================================== */}
            {/* 2. COLLAPSIBLE HISTORY RECAP + INTERMEDIATE EFFECT TAGS     */}
            {/* =========================================================== */}
            {lastHistoryEntry && (
              <div className="space-y-2">
                <div className="rounded-2xl border border-emerald-400/20 bg-slate-900/60 px-3.5 py-2.5 backdrop-blur-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 text-xs text-slate-300">
                      <ScrollText className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">
                        Você escolheu:{' '}
                        <strong className="text-emerald-200">
                          "{lastHistoryEntry.chosenLabel}"
                        </strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setHistoryExpanded((v) => !v);
                      }}
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-[10.5px] font-bold text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200 transition"
                    >
                      📜 {historyExpanded ? 'Ocultar' : 'Ver histórico'} (
                      {activeEventState.dialogueHistory.length})
                      {historyExpanded ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  </div>

                  {/* Expanded Full Conversation Log */}
                  {historyExpanded && (
                    <div className="mt-3 pt-3 border-t border-white/10 space-y-2.5 max-h-48 overflow-y-auto pr-1">
                      {activeEventState.dialogueHistory.map((entry, idx) => (
                        <div
                          key={`${entry.nodeId}-${idx}`}
                          className="border-l-2 border-emerald-400/35 pl-3 space-y-1"
                        >
                          <div className="flex items-center gap-2 text-[10px] font-bold">
                            <span className="font-mono text-emerald-400/90">
                              Cap. {idx + 1}
                            </span>
                            {entry.speaker && (
                              <span className="text-amber-200/90">
                                • {entry.speaker}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 leading-snug">
                            {entry.text}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/12 border border-emerald-400/25 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                              ↳ {entry.chosenLabel}
                            </span>
                            {entry.effectsSummary?.map((tag, tIdx) => (
                              <RewardConsequencePill
                                key={tIdx}
                                tag={tag}
                                compact
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Floating Intermediate Effects Tags (during ongoing multi-step dialogue) */}
                {!activeEventState.isFinished &&
                  activeEventState.accumulatedEffectsSummary.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 px-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                        Efeitos aplicados:
                      </span>
                      {activeEventState.accumulatedEffectsSummary.map(
                        (tag, idx) => (
                          <RewardConsequencePill key={idx} tag={tag} />
                        )
                      )}
                    </div>
                  )}
              </div>
            )}

            {/* =========================================================== */}
            {/* MULTIPLAYER 1.4s TIEBREAKER INTERSTITIAL BANNER             */}
            {/* =========================================================== */}
            {tieInterstitial ? (
              <div className="animate-dialogue-reveal rounded-2xl border-2 border-amber-400/75 bg-gradient-to-r from-amber-950/85 via-slate-950/95 to-amber-950/85 px-6 py-8 text-center shadow-[0_0_40px_rgba(245,158,11,0.3)] space-y-2.5">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/60 bg-amber-500/20 text-amber-300 animate-bounce">
                  <Dices className="h-6 w-6" />
                </div>
                <div className="text-xs font-black uppercase tracking-[0.22em] text-amber-300">
                  🎲 Empate na Votação!
                </div>
                <p className="font-display text-lg font-extrabold text-amber-100">
                  O destino escolheu:{' '}
                  <span className="text-emerald-300">
                    "{tieInterstitial.choiceLabel}"
                  </span>
                </p>
              </div>
            ) : !activeEventState.isFinished && currentNode ? (
              /* ========================================================= */
              /* 3. ACTIVE DIALOGUE NODE + ENRICHED CONDITIONAL CHOICES    */
              /* ========================================================= */
              <div
                key={currentNode.id}
                className="animate-dialogue-reveal space-y-4"
              >
                {/* Main Speech Box with Speaker & Role Tag */}
                <div className="relative rounded-2xl border border-emerald-400/25 bg-gradient-to-b from-slate-900/92 to-slate-950/92 p-4 sm:p-5 shadow-inner">
                  {currentNode.speaker && (
                    <div className="flex flex-wrap items-center gap-2 mb-2.5 pb-2 border-b border-white/8">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-0.5 font-display text-xs sm:text-sm font-black text-emerald-200">
                        <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
                        {currentNode.speaker}
                      </span>
                      {currentNode.speakerRole && (
                        <span className="text-xs italic text-slate-400">
                          • {currentNode.speakerRole}
                        </span>
                      )}
                    </div>
                  )}
                  <p className="text-sm sm:text-[15px] leading-relaxed text-slate-100">
                    {currentNode.text}
                  </p>
                </div>

                {/* Multiplayer Per-Step Vote Progress Strip */}
                {isMultiplayer && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/30 bg-sky-950/35 px-3.5 py-2 text-xs text-sky-100">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Vote className="h-4 w-4 text-sky-300" />
                      Votação da etapa:
                    </span>
                    <span className="font-mono font-extrabold text-amber-200">
                      {totalVotesCast}/{totalMembers} jogadores votaram
                    </span>
                  </div>
                )}

                {/* Choice Buttons */}
                <div className="space-y-2.5">
                  {currentNode.choices.map((choice) => {
                    const cond = evaluateEventCondition(choice.condition, {
                      party: allies,
                      gold: effectiveGold,
                      storyFlags: run.storyFlagsJson ?? {},
                      materials: isMultiplayer
                        ? myMember?.materialsJson ?? []
                        : run.materialsJson ?? [],
                      inventory: isMultiplayer
                        ? myMember?.inventoryJson ?? []
                        : run.inventoryJson ?? [],
                      equipmentBag: isMultiplayer
                        ? myMember?.equipmentBagJson ?? []
                        : run.equipmentBagJson ?? [],
                    });
                    const voters = votersByChoiceId.get(choice.id) ?? [];
                    const isMyVote = myVotedChoiceId === choice.id;
                    const disabled = effectiveBusy || !cond.allowed;
                    const isBranchContinuation = Boolean(choice.nextNodeId);

                    return (
                      <button
                        key={choice.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          sound.playClick();
                          if (isMultiplayer) {
                            const ctxId = `${currentBranchingEvent.id}::${activeEventState.currentNodeId}`;
                            void castVote('event_choice', ctxId, choice.id);
                          } else {
                            void chooseBranchingEventOption(choice.id);
                          }
                        }}
                        className={`group w-full text-left rounded-2xl border p-3.5 transition-all ${
                          !cond.allowed
                            ? 'border-white/8 bg-slate-950/75 opacity-55 cursor-not-allowed'
                            : isMyVote
                            ? 'border-amber-300 bg-amber-950/45 ring-2 ring-amber-400/45 shadow-lg'
                            : getToneCardStyle(choice.tone)
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {!cond.allowed && (
                                <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              )}
                              <span
                                className={`text-sm font-bold leading-snug ${
                                  !cond.allowed
                                    ? 'text-slate-400'
                                    : 'text-slate-100 group-hover:text-white'
                                }`}
                              >
                                {choice.label}
                              </span>
                              {renderToneBadge(choice)}
                            </div>

                            {/* Sublabel or Locked Condition Reason */}
                            <div className="flex flex-wrap items-center gap-2">
                              {!cond.allowed && cond.reason ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-950/65 px-2 py-0.5 text-[10.5px] font-bold text-rose-200">
                                  <Lock className="h-2.5 w-2.5" />
                                  {cond.reason}
                                </span>
                              ) : (
                                choice.sublabel && (
                                  <p className="text-[11px] text-slate-400 leading-snug">
                                    {choice.sublabel}
                                  </p>
                                )
                              )}
                            </div>
                          </div>

                          {/* Continuation (💬 ▸) vs Terminal (✦) Marker */}
                          <span
                            title={
                              isBranchContinuation
                                ? 'Continua a conversa'
                                : 'Encerra o evento com desfecho'
                            }
                            className={`shrink-0 mt-0.5 rounded-lg border px-2 py-1 font-mono text-[11px] font-bold transition ${
                              !cond.allowed
                                ? 'border-white/10 bg-slate-900/70 text-slate-500'
                                : isBranchContinuation
                                ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300 group-hover:translate-x-0.5'
                                : 'border-amber-400/35 bg-amber-500/12 text-amber-300'
                            }`}
                          >
                            {isBranchContinuation ? '💬 ▸' : '✦'}
                          </span>
                        </div>

                        {/* Co-op Voter Badges */}
                        {isMultiplayer && voters.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-white/8 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold text-amber-300">
                              🗳 {voters.length}:
                            </span>
                            {voters.map((uname) => (
                              <span
                                key={uname}
                                className="rounded-md border border-amber-400/45 bg-amber-500/18 px-2 py-0.5 text-[10px] font-bold text-amber-100"
                              >
                                @{uname}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* ========================================================= */
              /* 4. FINAL OUTCOME SCREEN + CONSEQUENCES SUMMARY PANEL      */
              /* ========================================================= */
              <div className="animate-dialogue-reveal space-y-4">
                <div className="rounded-2xl border border-emerald-400/40 bg-gradient-to-b from-emerald-950/35 via-slate-900/90 to-slate-950/95 p-5 space-y-3 shadow-inner">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-[0.2em] text-emerald-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      Desfecho Final
                    </span>
                    {activeEventState.wasLastStepTie && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                        <Dices className="h-3 w-3" />
                        Decidido por sorteio
                      </span>
                    )}
                  </div>
                  <p className="text-sm sm:text-[15px] leading-relaxed text-slate-100">
                    {activeEventState.finalOutcomeText ||
                      lastEventResolution?.outcomeText}
                  </p>
                </div>

                {/* Resumo de Consequências (All Steps Accumulated) */}
                {activeEventState.accumulatedEffectsSummary.length > 0 && (
                  <div className="rounded-2xl border border-white/12 bg-slate-900/80 p-4 space-y-2.5">
                    <div className="text-[10.5px] font-black uppercase tracking-[0.18em] text-slate-300 flex items-center gap-1.5">
                      <ScrollText className="h-3.5 w-3.5 text-amber-300" />
                      Resumo de Consequências
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeEventState.accumulatedEffectsSummary.map(
                        (tag, idx) => (
                          <RewardConsequencePill
                            key={idx}
                            tag={tag}
                            detailed
                          />
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* Special Combat Preview Callout */}
                {spec && (
                  <div className="rounded-2xl border-2 border-rose-500/65 bg-gradient-to-r from-rose-950/75 via-slate-950/92 to-amber-950/50 p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-rose-300">
                        <Swords className="h-4 w-4" />
                        Combate Especial (
                        {spec.difficulty === 'elite' ? 'ELITE' : 'ÁRDUO'})
                      </div>
                      <div className="font-display text-lg font-black text-amber-100">
                        {spec.title}
                      </div>
                      <div className="text-[11px] text-amber-200/90 mt-0.5">
                        Recompensa Bônus: +{spec.bonusGold} Ouro • +{spec.bonusXp}{' '}
                        XP
                        {spec.grantRandomEquipmentOnVictory
                          ? ` • +1 Equipamento Tier ${spec.grantRandomEquipmentOnVictory.tier}!`
                          : ''}
                      </div>
                    </div>
                  </div>
                )}

                {/* Dynamic Final CTA Button */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {pendingStatPts > 0 && !spec ? (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        openProgressionModal();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/55 bg-amber-500/20 px-4 py-2.5 text-xs font-extrabold text-amber-100 hover:bg-amber-500/30 transition"
                    >
                      <ArrowUpCircle className="h-4 w-4 text-amber-300" />
                      Distribuir Pontos ({pendingStatPts})
                    </button>
                  ) : (
                    <div />
                  )}

                  {isMultiplayer ? (
                    <button
                      type="button"
                      disabled={effectiveBusy}
                      onClick={() => {
                        sound.playClick();
                        void toggleReadyCheck('event_result');
                      }}
                      className={`inline-flex items-center gap-2 rounded-xl px-6 py-3 font-display text-sm font-black transition ${
                        amIReadyBranch
                          ? 'border border-emerald-400/65 bg-emerald-500/25 text-emerald-100'
                          : spec
                          ? 'bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 text-slate-950 shadow-[0_0_24px_rgba(244,63,94,0.4)] hover:brightness-110'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] hover:brightness-110'
                      }`}
                    >
                      {spec ? (
                        <Swords className="h-4 w-4" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      {spec
                        ? `⚔ Pronto para Combate (${branchReady.length}/${totalMembers})`
                        : `Pronto para o Mapa (${branchReady.length}/${totalMembers})`}
                    </button>
                  ) : spec ? (
                    <button
                      type="button"
                      disabled={effectiveBusy}
                      onClick={() => void launchSpecialCombatFromEvent()}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 px-6 py-3 font-display text-sm font-black text-slate-950 shadow-[0_0_28px_rgba(244,63,94,0.45)] hover:brightness-110 transition"
                    >
                      <Swords className="h-4 w-4" />
                      ⚔ Preparar para Combate!
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={effectiveBusy}
                      onClick={() => void proceedAfterEvent()}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-6 py-3 font-display text-sm font-black text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] hover:brightness-110 transition"
                    >
                      Voltar ao Mapa
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // BRANCH B: PERMANENT CLASS UNLOCK SPECIAL EVENT
  // =========================================================================
  if (currentUnlockEvent) {
    const acceptVoters = votersByChoiceId.get('accept') ?? [];
    const avoidVoters = votersByChoiceId.get('avoid') ?? [];
    const unlockReady =
      isMultiplayer && mpRoom?.readyChecksJson?.phase === 'event_result'
        ? mpRoom.readyChecksJson.readyPlayerIds ?? []
        : [];
    const amIReadyUnlock = Boolean(myPlayerId && unlockReady.includes(myPlayerId));

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 py-8 bg-slate-950/70 backdrop-blur-sm overflow-y-auto">
        <div className="w-full max-w-2xl my-auto overflow-hidden rounded-2xl border border-amber-400/50 bg-slate-950/94 shadow-2xl shadow-black/90">
          <div
            className={`bg-gradient-to-br ${currentUnlockEvent.backdropClass} border-b border-white/10 px-6 py-5`}
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-slate-950/75 text-amber-300"
                style={{ boxShadow: `0 0 24px ${currentUnlockEvent.accentColor}45` }}
              >
                <Swords className="h-7 w-7" />
              </div>
              <div>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/55 bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 mb-1">
                  <Sparkles className="h-3 w-3" />
                  {currentUnlockEvent.subtitle}
                </span>
                <h2 className="font-display text-2xl font-black text-slate-100">
                  {currentUnlockEvent.title}
                </h2>
              </div>
            </div>
          </div>

          <div className="p-6">
            <p className="text-sm leading-relaxed text-slate-200">
              {currentUnlockEvent.description}
            </p>

            {isMultiplayer && !lastEventResolution && (
              <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-400/35 bg-emerald-950/30 px-3.5 py-2 text-xs font-bold text-emerald-200">
                <span className="inline-flex items-center gap-2">
                  <Vote className="h-4 w-4 text-emerald-300" />
                  Votação do Grupo: {totalVotesCast}/{totalMembers} votos
                </span>
                {!pusherConfigured && (
                  <button
                    type="button"
                    onClick={() => void manualSync()}
                    className="rounded border border-white/15 bg-white/10 p-1 text-slate-200"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            {!lastEventResolution ? (
              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  disabled={effectiveBusy}
                  onClick={() => {
                    sound.playClick();
                    if (isMultiplayer) {
                      void castVote('event_choice', currentUnlockEvent.id, 'accept');
                    } else {
                      void acceptUnlockEventChallenge();
                    }
                  }}
                  className={`w-full text-left rounded-xl border px-4 py-3.5 transition-all disabled:opacity-45 ${
                    myVotedChoiceId === 'accept'
                      ? 'border-emerald-400/80 bg-emerald-950/40'
                      : 'border-amber-400/50 bg-amber-950/30 hover:bg-amber-950/55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-amber-100">
                      ⚔ {currentUnlockEvent.acceptLabel}
                    </span>
                    {isMultiplayer && (
                      <span className="rounded border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                        {acceptVoters.length}/{totalMembers} votos
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                      {currentUnlockEvent.acceptRiskTag}
                    </span>
                    {acceptVoters.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {acceptVoters.map((u) => (
                          <span
                            key={u}
                            className="rounded-full border border-emerald-400/40 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-200"
                          >
                            🗳 @{u}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={effectiveBusy}
                  onClick={() => {
                    sound.playClick();
                    if (isMultiplayer) {
                      void castVote('event_choice', currentUnlockEvent.id, 'avoid');
                    } else {
                      void avoidUnlockEventChallenge();
                    }
                  }}
                  className={`w-full text-left rounded-xl border px-4 py-3.5 transition-all disabled:opacity-45 ${
                    myVotedChoiceId === 'avoid'
                      ? 'border-emerald-400/80 bg-emerald-950/40'
                      : 'border-white/12 bg-slate-900/75 hover:border-slate-400/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-200">
                      {currentUnlockEvent.avoidLabel}
                    </span>
                    {isMultiplayer && (
                      <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                        {avoidVoters.length}/{totalMembers} votos
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                      {currentUnlockEvent.avoidRiskTag}
                    </span>
                    {avoidVoters.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {avoidVoters.map((u) => (
                          <span
                            key={u}
                            className="rounded-full border border-emerald-400/40 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-200"
                          >
                            🗳 @{u}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-amber-400/30 bg-slate-900/85 p-4 text-sm text-slate-100">
                  {lastEventResolution.outcomeText}
                </div>
                <div className="flex justify-end">
                  {isMultiplayer ? (
                    <button
                      type="button"
                      disabled={effectiveBusy}
                      onClick={() => void toggleReadyCheck('event_result')}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-bold text-slate-950"
                    >
                      {amIReadyUnlock
                        ? `Pronto (${unlockReady.length}/${totalMembers})`
                        : `Continuar (${unlockReady.length}/${totalMembers} prontos)`}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void proceedAfterEvent()}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-bold text-slate-950"
                    >
                      Voltar ao Mapa
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!currentEvent) return null;

  const myHeroes = isMultiplayer
    ? allies.filter((a) => {
        const ctrlId = getHeroControllerId(a);
        return !ctrlId || ctrlId === myPlayerId;
      })
    : allies;
  const totalUnspentPoints = myHeroes.reduce(
    (sum, a) => sum + a.unspentStatPoints,
    0
  );
  const totalPendingMilestones = myHeroes.reduce(
    (sum, a) => sum + (a.pendingRandomSkillOffers?.length ?? 0),
    0
  );

  const displayGold = isMultiplayer ? (myMember?.gold ?? 0) : run.gold;

  const readyCheck =
    isMultiplayer && mpRoom?.readyChecksJson?.phase === 'event_result'
      ? mpRoom.readyChecksJson
      : null;
  const readyPlayerIds = readyCheck?.readyPlayerIds ?? [];
  const amIReady = Boolean(myPlayerId && readyPlayerIds.includes(myPlayerId));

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
                {displayGold} Ouro
              </span>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6">
          <p className="text-sm leading-relaxed text-slate-200">
            {currentEvent.description}
          </p>

          {displayedError && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              {displayedError}
            </div>
          )}

          {/* Co-op Voting Progress Header (before event resolves) */}
          {isMultiplayer && !lastEventResolution && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/35 bg-emerald-950/30 px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-emerald-200">
                <Vote className="h-4 w-4 text-emerald-300" />
                <span>
                  Votação do Grupo:{' '}
                  <span className="font-mono text-amber-300">
                    {totalVotesCast}/{totalMembers} votos
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span>
                  {myVotedChoiceId
                    ? 'Voto registrado (você pode trocar antes de todos votarem)'
                    : 'Escolha sua opção abaixo'}
                </span>
                {!pusherConfigured && (
                  <button
                    type="button"
                    onClick={() => void manualSync()}
                    className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-white/20"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Choices OR Outcome */}
          {!lastEventResolution ? (
            <div className="mt-5 space-y-2.5">
              {currentEvent.choices.map((choice) => {
                const lacksGold =
                  choice.requiresGold !== undefined &&
                  displayGold < choice.requiresGold;
                const lacksMana =
                  choice.requiresMana !== undefined &&
                  run.mana < choice.requiresMana;
                const disabled = effectiveBusy || lacksGold || lacksMana;
                const choiceVoters = votersByChoiceId.get(choice.id) ?? [];
                const isMyChoice = myVotedChoiceId === choice.id;

                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      sound.playClick();
                      if (isMultiplayer) {
                        void castVote('event_choice', currentEvent.id, choice.id);
                      } else {
                        void chooseEventOption(choice);
                      }
                    }}
                    className={`group w-full text-left rounded-xl border px-4 py-3.5 disabled:opacity-45 disabled:cursor-not-allowed transition-all ${
                      isMyChoice
                        ? 'border-emerald-400/80 bg-emerald-950/40 ring-1 ring-emerald-400/35'
                        : 'border-white/10 bg-slate-900/75 hover:border-amber-400/55 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-100 group-hover:text-amber-100 transition">
                        {choice.label}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isMultiplayer && (
                          <span
                            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                              choiceVoters.length > 0
                                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                                : 'border-white/10 bg-white/5 text-slate-400'
                            }`}
                          >
                            {choiceVoters.length}/{totalMembers} votos
                          </span>
                        )}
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
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${getRiskPillStyle(
                          choice.riskTone
                        )}`}
                      >
                        {choice.riskTag}
                      </span>

                      {isMultiplayer && choiceVoters.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          {choiceVoters.map((uname) => (
                            <span
                              key={uname}
                              className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-200"
                            >
                              🗳 @{uname}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}

              {effectiveBusy && (
                <div className="flex items-center justify-center gap-2 pt-2 text-xs text-amber-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {isMultiplayer
                    ? 'Sincronizando voto com o grupo...'
                    : 'Registrando escolha no NeonDB...'}
                </div>
              )}
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {/* Co-op Tiebreaker Notice */}
              {eventWasTie && (
                <div className="flex items-center gap-2.5 rounded-xl border border-amber-400/70 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-100 shadow-lg">
                  <Dices className="h-4 w-4 text-amber-300 shrink-0" />
                  <span>🎲 Empate! Escolha sorteada aleatoriamente pelo destino.</span>
                </div>
              )}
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
                  {isMultiplayer ? (
                    <button
                      type="button"
                      disabled={effectiveBusy}
                      onClick={() => void toggleReadyCheck('event_result')}
                      className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold shadow-lg transition disabled:opacity-50 ${
                        amIReady
                          ? 'border border-emerald-400/70 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                          : 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-amber-500/20 hover:from-amber-400 hover:to-orange-400'
                      }`}
                    >
                      {effectiveBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : amIReady ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          Pronto ({readyPlayerIds.length}/{totalMembers} prontos)
                        </>
                      ) : (
                        <>
                          Continuar ({readyPlayerIds.length}/{totalMembers} prontos)
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  ) : (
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
                  )}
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
