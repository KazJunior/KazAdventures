import type {
  HeroClassId,
  InventoryItem,
  StoryFlags,
} from './index.js';
import type { NarrativeEvent } from '../data/events.js';

export interface EventCondition {
  requiredClasses?: string[];
  minGold?: number;
  requiredFlag?: string;
  requireMissingHp?: boolean;
}

export interface EventCustomCombatModifier {
  id: string;
  label: string;
  enemyAtkMult?: number;
  enemyHpMult?: number;
  playerAtkMult?: number;
  playerDefMult?: number;
  rewardMult?: number;
}

export interface EventSpecialCombatSpec {
  title: string;
  enemies: string[];
  difficulty: 'hard' | 'elite';
  bonusGold: number;
  bonusXp: number;
  grantRelicOnVictory?: boolean;
}

export interface EventEffect {
  goldDelta?: number;
  xpDelta?: number;
  hpPercentDelta?: number; // e.g., +0.4 = +40% Max HP, -0.15 = -15% Max HP
  manaPercentDelta?: number; // e.g., +0.4 = +40% Max Mana, -0.2 = -20% Max Mana
  grantItemId?: string;
  grantRandomRelic?: boolean;
  grantStatPoint?: number;
  /** Recipe ID to unlock permanently for player(s), or 'random_unknown' */
  grantRecipeId?: string;
  /** Exclusive non-craftable equipment itemId to award to player(s) */
  grantExclusiveItemId?: string;
  setStoryFlag?: { key: string; value: boolean | string };
  nextCombatModifier?: EventCustomCombatModifier;
  triggerSpecialCombat?: EventSpecialCombatSpec;
}

export interface EventRandomOutcome {
  weight: number;
  outcomeText: string;
  effects: EventEffect;
}

export interface EventDialogueChoice {
  id: string;
  label: string;
  sublabel?: string;
  tone?: 'neutral' | 'risk' | 'reward' | 'combat' | 'class';
  condition?: EventCondition;
  immediateEffects?: EventEffect;
  nextNodeId?: string;
  outcomeText?: string;
  finalEffects?: EventEffect;
  randomOutcomes?: EventRandomOutcome[];
  /** Present only on normalized legacy flat events so engine can still resolve custom callbacks */
  legacyChoiceId?: string;
}

export interface EventDialogueNode {
  id: string;
  speaker?: string;
  speakerRole?: string;
  text: string;
  choices: EventDialogueChoice[];
}

export interface BranchingEvent {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  accentColor?: string;
  backdropClass?: string;
  isBranching: true;
  /** True when converted at runtime from a legacy flat NarrativeEvent */
  isLegacyAdapted?: boolean;
  minAct?: number;
  startNodeId: string;
  nodes: Record<string, EventDialogueNode>;
}

export interface EventDialogueHistoryEntry {
  nodeId: string;
  speaker?: string;
  text: string;
  chosenLabel: string;
  choiceId: string;
  effectsSummary?: string[];
}

export interface ActiveBranchingEventState {
  eventId: string;
  currentNodeId: string;
  stepIndex: number; // starts at 1
  dialogueHistory: EventDialogueHistoryEntry[];
  accumulatedEffectsSummary: string[];
  isFinished: boolean;
  finalOutcomeText?: string;
  pendingSpecialCombat?: EventSpecialCombatSpec | null;
  wasLastStepTie?: boolean;
  lastResolvedChoiceId?: string;
}

export const EVENT_CONSUMABLE_CATALOG: Record<string, InventoryItem> = {
  health_potion: {
    id: 'health_potion',
    name: 'Poção de Vida',
    type: 'consumable',
    description: 'Restaura 45 de HP do personagem ativo.',
    quantity: 1,
    effect: { hpRestore: 45 },
  },
  mana_potion: {
    id: 'mana_potion',
    name: 'Elixir de Mana',
    type: 'consumable',
    description: 'Restaura 5 de Mana instantaneamente.',
    quantity: 1,
    effect: { manaRestore: 5 },
  },
  smoke_bomb: {
    id: 'smoke_bomb',
    name: 'Bomba de Fumaça',
    type: 'consumable',
    description: 'Concede Escudo à equipe e aplica Hex aos inimigos.',
    quantity: 1,
  },
  acid_bomb: {
    id: 'acid_bomb',
    name: 'Bomba Ácida',
    type: 'consumable',
    description: 'Causa dano ácido e aplica -25% DEF/RES em todos os inimigos.',
    quantity: 1,
  },
  antidote_purifier: {
    id: 'antidote_purifier',
    name: 'Antídoto Purificador',
    type: 'consumable',
    description: 'Remove todos os debuffs negativos do herói e restaura 20% HP.',
    quantity: 1,
  },
};

export function resolveEventItemById(itemId: string): InventoryItem | null {
  const item = EVENT_CONSUMABLE_CATALOG[itemId];
  return item ? { ...item, quantity: 1 } : null;
}

export interface EventConditionContext {
  party: Array<{
    hp: number;
    maxHp: number;
    className: string;
    baseClassId?: HeroClassId | string;
    evolutionId?: string | null;
  }>;
  gold: number; // Solo run gold OR voting player's gold / room eligible gold
  storyFlags?: StoryFlags;
}

export interface EventConditionResult {
  allowed: boolean;
  reason?: string;
}

function normalizeClassToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const CLASS_DISPLAY_MAP: Record<string, string> = {
  cavaleiro: 'Cavaleiro',
  arqueira: 'Arqueira',
  arqueiro: 'Arqueira',
  mago: 'Mago',
  curandeiro: 'Curandeiro',
  ladino: 'Ladino',
  lanceiro: 'Lanceiro',
  berserker: 'Berserker',
  bardo: 'Bardo',
  necromante: 'Necromante',
  alquimista: 'Alquimista',
};

export function formatRequiredClassesLabel(requiredClasses: string[]): string {
  return requiredClasses
    .map((c) => CLASS_DISPLAY_MAP[normalizeClassToken(c)] ?? c)
    .join('/');
}

/**
 * Evaluates EventCondition for both Solo and Co-op:
 * - requiredClasses: passes if ANY ALIVE hero in the party has that baseClassId (or evolution derived from it).
 * - minGold: passes if ctx.gold >= minGold.
 * - requiredFlag: passes if Boolean(storyFlags[requiredFlag]).
 * - requireMissingHp: passes if any alive hero has hp < maxHp.
 */
export function evaluateEventCondition(
  condition: EventCondition | undefined,
  ctx: EventConditionContext
): EventConditionResult {
  if (!condition) return { allowed: true };

  if (condition.requiredClasses && condition.requiredClasses.length > 0) {
    const allowedTokens = new Set(
      condition.requiredClasses.map(normalizeClassToken)
    );
    const hasMatchingAliveHero = ctx.party.some((h) => {
      if (h.hp <= 0) return false;
      const baseId: HeroClassId | string =
        h.baseClassId ?? normalizeClassToken(h.className);
      const classToken = normalizeClassToken(String(baseId));
      const nameToken = normalizeClassToken(String(h.className));
      return allowedTokens.has(classToken) || allowedTokens.has(nameToken);
    });
    if (!hasMatchingAliveHero) {
      const names = condition.requiredClasses.map(
        (c) => CLASS_DISPLAY_MAP[normalizeClassToken(c)] ?? c
      );
      const joined =
        names.length > 1
          ? `${names.slice(0, -1).join(', ')} ou ${names[names.length - 1]}`
          : names[0] ?? '';
      return {
        allowed: false,
        reason: `Requer ${joined} na party`,
      };
    }
  }

  if (condition.minGold !== undefined && ctx.gold < condition.minGold) {
    return {
      allowed: false,
      reason: `Requer ${condition.minGold} Ouro`,
    };
  }

  if (condition.requiredFlag) {
    const val = ctx.storyFlags?.[condition.requiredFlag];
    if (!val) {
      return {
        allowed: false,
        reason: `Requer condição de história (${condition.requiredFlag})`,
      };
    }
  }

  if (condition.requireMissingHp) {
    const anyMissing = ctx.party.some((h) => h.hp > 0 && h.hp < h.maxHp);
    if (!anyMissing) {
      return {
        allowed: false,
        reason: 'Todos os heróis já estão com HP cheio',
      };
    }
  }

  return { allowed: true };
}

/**
 * Selects a weighted random outcome deterministically given an rng() in [0, 1).
 */
export function pickWeightedRandomOutcome(
  outcomes: EventRandomOutcome[],
  rng: () => number = Math.random
): EventRandomOutcome {
  const totalWeight = outcomes.reduce(
    (sum, o) => sum + Math.max(0.001, o.weight),
    0
  );
  let roll = rng() * totalWeight;
  for (const outcome of outcomes) {
    roll -= Math.max(0.001, outcome.weight);
    if (roll <= 0) return outcome;
  }
  return outcomes[outcomes.length - 1];
}

/**
 * Builds human-readable summary pills for an EventEffect (for dialogue history & outcome badges).
 */
export function summarizeEventEffect(
  effect: EventEffect | undefined,
  grantedRelicName?: string | null,
  extraLabels?: { recipeName?: string | null; exclusiveItemName?: string | null }
): string[] {
  if (!effect) return [];
  const tags: string[] = [];

  if (effect.goldDelta) {
    tags.push(
      effect.goldDelta > 0
        ? `+${effect.goldDelta} Ouro`
        : `${effect.goldDelta} Ouro`
    );
  }
  if (effect.xpDelta) {
    tags.push(
      effect.xpDelta > 0 ? `+${effect.xpDelta} XP` : `${effect.xpDelta} XP`
    );
  }
  if (effect.hpPercentDelta) {
    const pct = Math.round(effect.hpPercentDelta * 100);
    tags.push(pct > 0 ? `+${pct}% HP` : `${pct}% HP`);
  }
  if (effect.manaPercentDelta) {
    const pct = Math.round(effect.manaPercentDelta * 100);
    tags.push(pct > 0 ? `+${pct}% Mana` : `${pct}% Mana`);
  }
  if (effect.grantItemId) {
    const item = resolveEventItemById(effect.grantItemId);
    tags.push(`+1 ${item?.name ?? effect.grantItemId}`);
  }
  if (effect.grantRandomRelic) {
    tags.push(
      grantedRelicName ? `Relíquia: ${grantedRelicName}` : '+1 Relíquia Aleatória'
    );
  }
  if (effect.grantRecipeId) {
    tags.push(
      extraLabels?.recipeName
        ? `📜 Receita: ${extraLabels.recipeName}`
        : '📜 Nova Receita de Forja'
    );
  }
  if (effect.grantExclusiveItemId) {
    tags.push(
      extraLabels?.exclusiveItemName
        ? `★ Exclusivo: ${extraLabels.exclusiveItemName}`
        : `★ Item Exclusivo`
    );
  }
  if (effect.grantStatPoint) {
    tags.push(`+${effect.grantStatPoint} Pt Status (Grupo)`);
  }
  if (effect.nextCombatModifier) {
    tags.push(`Próx. Combate: ${effect.nextCombatModifier.label}`);
  }
  if (effect.triggerSpecialCombat) {
    tags.push(`Combate Especial: ${effect.triggerSpecialCombat.title}`);
  }

  return tags;
}

/**
 * Backward-compatibility adapter: converts any legacy flat NarrativeEvent
 * into a 1-node BranchingEvent (`startNodeId: 'root'`) at runtime.
 */
export function normalizeToBranchingEvent(
  event: BranchingEvent | NarrativeEvent
): BranchingEvent {
  if ('isBranching' in event && event.isBranching === true) {
    return event;
  }
  const legacy = event as NarrativeEvent;

  const mapTone = (
    riskTone?: 'neutral' | 'cost' | 'danger' | 'magic' | 'reward'
  ): EventDialogueChoice['tone'] => {
    if (riskTone === 'danger' || riskTone === 'cost') return 'risk';
    if (riskTone === 'reward') return 'reward';
    if (riskTone === 'magic') return 'class';
    return 'neutral';
  };

  return {
    id: legacy.id,
    title: legacy.title,
    subtitle: legacy.subtitle,
    icon: legacy.icon,
    accentColor: legacy.accentColor,
    backdropClass: legacy.backdropClass,
    isBranching: true,
    isLegacyAdapted: true,
    startNodeId: 'root',
    nodes: {
      root: {
        id: 'root',
        text: legacy.description,
        choices: legacy.choices.map((ch) => ({
          id: ch.id,
          label: ch.label,
          sublabel: ch.riskTag,
          tone: mapTone(ch.riskTone),
          condition: ch.requiresGold ? { minGold: ch.requiresGold } : undefined,
          legacyChoiceId: ch.id,
        })),
      },
    },
  };
}
