import type {
  AllocatedStats,
  CharacterStats,
  HeroClassId,
  HeroClassName,
  HeroEquipmentSlots,
  InventoryItem,
  PartyMemberState,
  RelicDTO,
} from '../../../shared/types/index.js';
import { getArtifactStatBonuses } from '../../../shared/data/areas.js';
import {
  BASE_CLASSES,
  getClassIdFromName,
  normalizeClassName as sharedNormalizeClassName,
} from '../../../shared/data/classes.js';
import { findEvolutionById } from '../../../shared/data/evolutions.js';
import { sumHeroEquipmentStats } from '../../../shared/data/itemsAndCrafting.js';
import { getStarterClassSkillIds } from '../../../shared/utils/heroSkills.js';

export interface ClassTemplate {
  id: HeroClassId;
  className: HeroClassName;
  defaultCompanionName: string;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  atk: number;
  mag: number;
  def: number;
  res: number;
  spd: number;
  crit: number;
  xpToNext: number;
  gold: number;
  inventory: InventoryItem[];
}

const BASE_CONSUMABLES: InventoryItem[] = [
  {
    id: 'health_potion',
    name: 'Poção de Vida',
    type: 'consumable',
    description: 'Restaura 35 de HP do herói ativo.',
    quantity: 2,
    effect: { hpRestore: 35 },
  },
  {
    id: 'mana_potion',
    name: 'Elixir de Mana',
    type: 'consumable',
    description: 'Restaura 4 de Mana instantaneamente.',
    quantity: 2,
    effect: { manaRestore: 4 },
  },
  {
    id: 'smoke_bomb',
    name: 'Bomba de Fumaça',
    type: 'consumable',
    description:
      'Envolve a arena em névoa: concede Escudo à equipe e aplica Hex aos inimigos.',
    quantity: 1,
  },
];

export function cloneConsumables(): InventoryItem[] {
  return BASE_CONSUMABLES.map((i) => ({
    ...i,
    effect: i.effect ? { ...i.effect } : undefined,
  }));
}

export const CLASS_GROWTH: Record<
  HeroClassName,
  {
    hp: number;
    mana: number;
    atk: number;
    mag: number;
    def: number;
    res: number;
    spd: number;
  }
> = Object.fromEntries(
  BASE_CLASSES.map((c) => [c.name, { ...c.growth }])
) as Record<
  HeroClassName,
  {
    hp: number;
    mana: number;
    atk: number;
    mag: number;
    def: number;
    res: number;
    spd: number;
  }
>;

export const CLASS_TEMPLATES: Record<HeroClassName, ClassTemplate> =
  Object.fromEntries(
    BASE_CLASSES.map((c) => [
      c.name,
      {
        id: c.id,
        className: c.name,
        defaultCompanionName: c.defaultCompanionName,
        hp: c.base.hp,
        maxHp: c.base.hp,
        mana: c.base.mana,
        maxMana: c.base.mana,
        atk: c.base.atk,
        mag: c.base.mag,
        def: c.base.def,
        res: c.base.res,
        spd: c.base.spd,
        crit: c.base.crit,
        xpToNext: 30,
        gold: c.name === 'Arqueira' || c.name === 'Ladino' ? 35 : 30,
        inventory: cloneConsumables(),
      },
    ])
  ) as Record<HeroClassName, ClassTemplate>;

export function getServerXpToNext(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return 20 + lv * 10 + Math.floor(Math.pow(lv - 1, 2) * 5);
}

export function recalculateServerHeroStats(
  className: HeroClassName,
  level: number,
  allocated: AllocatedStats,
  bonuses?: {
    maxHp?: number;
    maxMana?: number;
    atk?: number;
    mag?: number;
    def?: number;
    res?: number;
    spd?: number;
    crit?: number;
  },
  evolutionId?: string | null,
  equipment?: HeroEquipmentSlots | null,
  activeArtifact?: RelicDTO | null
) {
  const tpl = CLASS_TEMPLATES[className] ?? CLASS_TEMPLATES.Cavaleiro;
  const growth = CLASS_GROWTH[className] ?? CLASS_GROWTH.Cavaleiro;
  const evo = findEvolutionById(evolutionId);
  const evoBonus = evo?.statBonuses;
  const eq = sumHeroEquipmentStats(equipment);
  const art = getArtifactStatBonuses(activeArtifact);
  const lv = Math.max(0, Math.floor(level) - 1);

  const preEvoMaxHp = Math.max(
    20,
    tpl.maxHp +
      Math.floor(lv * growth.hp) +
      allocated.vit * 7 +
      allocated.str * 2 +
      (bonuses?.maxHp ?? 0)
  );
  const preArtifactMaxHp =
    (evoBonus?.maxHpPct
      ? Math.round(preEvoMaxHp * (1 + evoBonus.maxHpPct))
      : preEvoMaxHp) + eq.maxHp;
  const maxHp = Math.max(
    20,
    preArtifactMaxHp +
      art.maxHp +
      (art.maxHpPct ? Math.round(preArtifactMaxHp * art.maxHpPct) : 0)
  );

  const maxMana = Math.max(
    3,
    tpl.maxMana +
      Math.floor(lv * growth.mana) +
      Math.floor(allocated.int / 2) +
      (bonuses?.maxMana ?? 0) +
      (evoBonus?.maxMana ?? 0) +
      eq.maxMana +
      art.maxMana
  );
  const atk = Math.max(
    1,
    tpl.atk +
      Math.floor(lv * growth.atk) +
      allocated.str * 2 +
      (bonuses?.atk ?? 0) +
      (evoBonus?.atk ?? 0) +
      eq.atk +
      art.atk
  );
  const mag = Math.max(
    1,
    tpl.mag +
      Math.floor(lv * growth.mag) +
      allocated.int * 2 +
      (bonuses?.mag ?? 0) +
      (evoBonus?.mag ?? 0) +
      eq.mag +
      art.mag
  );
  const def = Math.max(
    0,
    tpl.def +
      Math.floor(lv * growth.def) +
      allocated.vit * 1 +
      allocated.fort * 2 +
      (bonuses?.def ?? 0) +
      (evoBonus?.def ?? 0) +
      eq.def +
      art.def
  );
  const res = Math.max(
    0,
    tpl.res +
      Math.floor(lv * growth.res) +
      allocated.int * 1 +
      allocated.fort * 2 +
      (bonuses?.res ?? 0) +
      (evoBonus?.res ?? 0) +
      eq.res +
      art.res
  );
  const spd = Math.max(
    1,
    tpl.spd +
      Math.floor(lv * growth.spd) +
      allocated.agi * 1 +
      (bonuses?.spd ?? 0) +
      (evoBonus?.spd ?? 0) +
      eq.spd +
      art.spd
  );
  const crit = Math.min(
    0.95,
    +(
      tpl.crit +
      allocated.agi * 0.01 +
      (bonuses?.crit ?? 0) +
      (evoBonus?.crit ?? 0) +
      eq.crit +
      art.crit
    ).toFixed(4)
  );

  return { maxHp, maxMana, atk, mag, def, res, spd, crit };
}

export function normalizeClassName(raw: string): HeroClassName {
  return sharedNormalizeClassName(raw);
}

export function buildInitialPartyStats(
  partyClasses: HeroClassName[],
  username: string
): CharacterStats {
  const safeClasses: HeroClassName[] =
    partyClasses.length > 0 ? partyClasses.slice(0, 4) : ['Cavaleiro'];
  const classCounts = new Map<HeroClassName, number>();

  const party: PartyMemberState[] = safeClasses.map((cls, idx) => {
    const tpl = CLASS_TEMPLATES[cls] ?? CLASS_TEMPLATES.Cavaleiro;
    const seen = (classCounts.get(cls) ?? 0) + 1;
    classCounts.set(cls, seen);

    const memberName =
      idx === 0
        ? username
        : seen > 1
        ? `${tpl.defaultCompanionName} ${seen} (${tpl.className})`
        : `${tpl.defaultCompanionName} (${tpl.className})`;

    return {
      slot: idx,
      baseClassId: getClassIdFromName(tpl.className),
      className: tpl.className,
      name: memberName,
      evolutionId: null,
      evolutionName: null,
      evolutionPassiveId: null,
      evolutionPassiveDesc: null,
      learnedClassSkillIds: getStarterClassSkillIds(tpl.className),
      recentlyAutoLearnedSkillIds: [],
      masterySkillIds: [],
      pendingRandomSkillOffers: [],
      level: 1,
      xp: 0,
      xpToNext: 30,
      unspentStatPoints: 0,
      allocatedStats: { vit: 0, str: 0, int: 0, fort: 0, agi: 0 },
      unlockedSkillIds: [],
      upgradedSkillIds: [],
      pendingSkillMilestones: [],
      hp: tpl.hp,
      maxHp: tpl.maxHp,
      mana: tpl.mana,
      maxMana: tpl.maxMana,
      atk: tpl.atk,
      mag: tpl.mag,
      def: tpl.def,
      res: tpl.res,
      spd: tpl.spd,
      crit: tpl.crit,
    };
  });

  const leader = party[0];

  return {
    atk: leader.atk,
    mag: leader.mag,
    def: leader.def,
    res: leader.res,
    spd: leader.spd,
    crit: leader.crit,
    turns: 0,
    monstersDefeated: 0,
    party,
  };
}

export function buildCoopPartyStats(
  selections: Array<{
    ownerPlayerId: string;
    ownerUsername: string;
    className: HeroClassName;
  }>
): CharacterStats {
  const safeSelections = selections.slice(0, 4);
  const ownerCounts = new Map<string, number>();

  const party: PartyMemberState[] = safeSelections.map((entry, idx) => {
    const tpl = CLASS_TEMPLATES[entry.className] ?? CLASS_TEMPLATES.Cavaleiro;
    const seenForOwner = (ownerCounts.get(entry.ownerPlayerId) ?? 0) + 1;
    ownerCounts.set(entry.ownerPlayerId, seenForOwner);

    const heroName =
      seenForOwner === 1
        ? `${entry.ownerUsername} (${tpl.className})`
        : `${entry.ownerUsername} #${seenForOwner} (${tpl.className})`;

    return {
      slot: idx,
      baseClassId: getClassIdFromName(tpl.className),
      className: tpl.className,
      name: heroName,
      ownerPlayerId: entry.ownerPlayerId,
      ownerUsername: entry.ownerUsername,
      controllerPlayerId: entry.ownerPlayerId,
      controllerUsername: entry.ownerUsername,
      evolutionId: null,
      evolutionName: null,
      evolutionPassiveId: null,
      evolutionPassiveDesc: null,
      learnedClassSkillIds: getStarterClassSkillIds(tpl.className),
      recentlyAutoLearnedSkillIds: [],
      masterySkillIds: [],
      pendingRandomSkillOffers: [],
      level: 1,
      xp: 0,
      xpToNext: 30,
      unspentStatPoints: 0,
      allocatedStats: { vit: 0, str: 0, int: 0, fort: 0, agi: 0 },
      unlockedSkillIds: [],
      upgradedSkillIds: [],
      pendingSkillMilestones: [],
      hp: tpl.hp,
      maxHp: tpl.maxHp,
      mana: tpl.mana,
      maxMana: tpl.maxMana,
      atk: tpl.atk,
      mag: tpl.mag,
      def: tpl.def,
      res: tpl.res,
      spd: tpl.spd,
      crit: tpl.crit,
    };
  });

  const leader = party[0];
  return {
    atk: leader.atk,
    mag: leader.mag,
    def: leader.def,
    res: leader.res,
    spd: leader.spd,
    crit: leader.crit,
    turns: 0,
    monstersDefeated: 0,
    party,
  };
}
