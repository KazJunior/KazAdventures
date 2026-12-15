import type {
  CharacterStats,
  HeroClassName,
  InventoryItem,
  PartyMemberState,
} from '../../../shared/types/index.js';

export interface ClassTemplate {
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

function cloneConsumables(): InventoryItem[] {
  return BASE_CONSUMABLES.map((i) => ({
    ...i,
    effect: i.effect ? { ...i.effect } : undefined,
  }));
}

export const CLASS_TEMPLATES: Record<HeroClassName, ClassTemplate> = {
  Cavaleiro: {
    className: 'Cavaleiro',
    defaultCompanionName: 'Sir Rowan',
    hp: 76,
    maxHp: 76,
    mana: 5,
    maxMana: 5,
    atk: 14,
    mag: 4,
    def: 16,
    res: 10,
    spd: 9,
    crit: 0.08,
    xpToNext: 30,
    gold: 30,
    inventory: cloneConsumables(),
  },
  Curandeiro: {
    className: 'Curandeiro',
    defaultCompanionName: 'Irmã Clara',
    hp: 60,
    maxHp: 60,
    mana: 8,
    maxMana: 8,
    atk: 7,
    mag: 15,
    def: 10,
    res: 15,
    spd: 11,
    crit: 0.08,
    xpToNext: 30,
    gold: 30,
    inventory: cloneConsumables(),
  },
  Arqueira: {
    className: 'Arqueira',
    defaultCompanionName: 'Lyra',
    hp: 56,
    maxHp: 56,
    mana: 6,
    maxMana: 6,
    atk: 17,
    mag: 6,
    def: 8,
    res: 8,
    spd: 16,
    crit: 0.2,
    xpToNext: 30,
    gold: 35,
    inventory: cloneConsumables(),
  },
  Mago: {
    className: 'Mago',
    defaultCompanionName: 'Aldric',
    hp: 48,
    maxHp: 48,
    mana: 9,
    maxMana: 9,
    atk: 5,
    mag: 20,
    def: 6,
    res: 14,
    spd: 12,
    crit: 0.12,
    xpToNext: 30,
    gold: 30,
    inventory: cloneConsumables(),
  },
};

export function normalizeClassName(raw: string): HeroClassName {
  if (raw === 'Cavaleiro' || raw === 'Guerreiro') return 'Cavaleiro';
  if (raw === 'Curandeiro') return 'Curandeiro';
  if (raw === 'Arqueira' || raw === 'Arqueiro' || raw === 'Ladino') return 'Arqueira';
  return 'Mago';
}

export function buildInitialPartyStats(
  partyClasses: HeroClassName[],
  username: string
): CharacterStats {
  const safeClasses: HeroClassName[] =
    partyClasses.length > 0 ? partyClasses.slice(0, 4) : ['Cavaleiro'];
  const classCounts = new Map<HeroClassName, number>();

  const party: PartyMemberState[] = safeClasses.map((cls, idx) => {
    const tpl = CLASS_TEMPLATES[cls];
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
      className: tpl.className,
      name: memberName,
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
