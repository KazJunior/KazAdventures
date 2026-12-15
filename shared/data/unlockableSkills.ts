import type { HeroClassName } from '../types/index.js';

export type SharedSkillTargetType =
  | 'single_enemy'
  | 'all_enemies'
  | 'single_ally'
  | 'all_allies'
  | 'self';

export type SharedSkillAnimationType =
  | 'melee_slash'
  | 'heavy_slam'
  | 'arrow_shot'
  | 'arrow_rain'
  | 'magic_bolt'
  | 'magic_aoe'
  | 'heal_buff'
  | 'shield';

export type SharedStatusEffectType =
  | 'provocar'
  | 'veneno'
  | 'sangramento'
  | 'hex'
  | 'escudo'
  | 'foco'
  | 'atk_down'
  | 'def_up'
  | 'contra_ataque'
  | 'marcado'
  | 'guardiao'
  | 'regeneracao'
  | 'lento'
  | 'zelo';

export interface UnlockableMilestoneSkill {
  id: string;
  className: HeroClassName;
  name: string;
  manaCost: number;
  cooldown: number;
  targetType: SharedSkillTargetType;
  damageType: 'physical' | 'magic' | 'support';
  animationType: SharedSkillAnimationType;
  powerMultiplier: number;
  // Special milestone mechanics
  shieldFromDefMult?: number;        // Cavaleiro: Baluarte Inabalável (1.6x DEF)
  selfHealMaxHpPct?: number;         // Cavaleiro: Juramento do Guardião (20% HP máx)
  executeBonus?: number;             // Arqueira: Tiro de Execução (+45% & ignora Escudo se <40% HP ou Veneno/Sangramento)
  dispelsOneBuff?: boolean;          // Mago: Dreno Etéreo (remove 1 buff)
  manaRestoreOnCast?: number;        // Mago: Dreno Etéreo (+2 Mana) / Curandeiro: Bênção do Zelo (+2 Mana ao alvo)
  selfLifestealPct?: number;         // Mago: Dreno Etéreo (cura 30% do dano)
  manaRestoreOnKill?: number;        // Mago: Singularidade Arcana (+3 Mana se abater)
  hexBonusDamagePct?: number;        // Mago: Ruptura Elemental (+35% se alvo tiver Hex)
  hexExtraStatus?: SharedStatusEffectType; // Mago: Ruptura Elemental (-30% SPD / 'lento' por 2t)
  shieldLowestAllyFromDmgPct?: number; // Curandeiro: Lança de Luz (Escudo = 50% do dano no aliado com menor HP)
  healMultiplier?: number;           // Curandeiro: Prece da Alvorada (1.35x MAG)
  cleanseAllDebuffs?: boolean;       // Curandeiro: Prece da Alvorada
  appliesStatus?: SharedStatusEffectType;
  statusTurns?: number;
  vfxColor: string;
  description: string;
}

export const UNLOCKABLE_SKILLS_BY_CLASS: Record<
  HeroClassName,
  UnlockableMilestoneSkill[]
> = {
  Cavaleiro: [
    {
      id: 'baluarte_inabalavel',
      className: 'Cavaleiro',
      name: 'Baluarte Inabalável',
      manaCost: 3,
      cooldown: 3,
      targetType: 'self',
      damageType: 'support',
      animationType: 'shield',
      powerMultiplier: 0,
      shieldFromDefMult: 1.6,
      appliesStatus: 'contra_ataque',
      statusTurns: 2,
      vfxColor: '#38bdf8',
      description:
        'Cria Escudo igual a 1.6x DEF e ativa Contra-ataque (devolve 60% do dano recebido por 2 turnos).',
    },
    {
      id: 'juramento_guardiao',
      className: 'Cavaleiro',
      name: 'Juramento do Guardião',
      manaCost: 2,
      cooldown: 2,
      targetType: 'single_ally',
      damageType: 'support',
      animationType: 'heal_buff',
      powerMultiplier: 0,
      selfHealMaxHpPct: 0.2,
      appliesStatus: 'guardiao',
      statusTurns: 2,
      vfxColor: '#fbbf24',
      description:
        'Redireciona 50% do dano sofrido pelo aliado escolhido para o Cavaleiro por 2 turnos e cura 20% do próprio HP Máx.',
    },
    {
      id: 'investida_sismica',
      className: 'Cavaleiro',
      name: 'Investida Sísmica',
      manaCost: 3,
      cooldown: 3,
      targetType: 'all_enemies',
      damageType: 'physical',
      animationType: 'heavy_slam',
      powerMultiplier: 0.8,
      appliesStatus: 'atk_down',
      statusTurns: 2,
      vfxColor: '#f97316',
      description:
        'Impacto em área de 0.8x ATK em todos os inimigos e reduz o ATK deles em 20% por 2 turnos.',
    },
  ],
  Arqueira: [
    {
      id: 'marca_cacadora',
      className: 'Arqueira',
      name: 'Marca da Caçadora',
      manaCost: 2,
      cooldown: 2,
      targetType: 'single_enemy',
      damageType: 'physical',
      animationType: 'magic_bolt',
      powerMultiplier: 0.8,
      appliesStatus: 'marcado',
      statusTurns: 3,
      vfxColor: '#f43f5e',
      description:
        '0.8x ATK e aplica Marcado por 3 turnos (+30% de dano recebido e +25% de chance crítica contra o alvo).',
    },
    {
      id: 'tiro_execucao',
      className: 'Arqueira',
      name: 'Tiro de Execução',
      manaCost: 3,
      cooldown: 3,
      targetType: 'single_enemy',
      damageType: 'physical',
      animationType: 'arrow_shot',
      powerMultiplier: 1.55,
      executeBonus: 0.45,
      vfxColor: '#ef4444',
      description:
        '1.55x ATK; causa +45% de dano e ignora Escudo se o alvo estiver abaixo de 40% HP ou com Veneno/Sangramento.',
    },
    {
      id: 'saraivada_toxica',
      className: 'Arqueira',
      name: 'Saraivada Tóxica',
      manaCost: 4,
      cooldown: 3,
      targetType: 'all_enemies',
      damageType: 'physical',
      animationType: 'arrow_rain',
      powerMultiplier: 0.65,
      appliesStatus: 'veneno',
      statusTurns: 2,
      vfxColor: '#84cc16',
      description:
        '0.65x ATK em todos os inimigos e aplica Veneno (8% HP Máx/turno por 2 turnos).',
    },
  ],
  Mago: [
    {
      id: 'dreno_etereo',
      className: 'Mago',
      name: 'Dreno Etéreo',
      manaCost: 2,
      cooldown: 2,
      targetType: 'single_enemy',
      damageType: 'magic',
      animationType: 'magic_bolt',
      powerMultiplier: 1.2,
      dispelsOneBuff: true,
      manaRestoreOnCast: 2,
      selfLifestealPct: 0.3,
      vfxColor: '#c084fc',
      description:
        '1.2x MAG, remove 1 buff do inimigo, recupera +2 Mana e cura o Mago em 30% do dano causado.',
    },
    {
      id: 'singularidade_arcana',
      className: 'Mago',
      name: 'Singularidade Arcana',
      manaCost: 5,
      cooldown: 3,
      targetType: 'single_enemy',
      damageType: 'magic',
      animationType: 'magic_bolt',
      powerMultiplier: 2.15,
      manaRestoreOnKill: 3,
      vfxColor: '#6366f1',
      description:
        '2.15x MAG em alvo único; se abater o inimigo, recupera imediatamente +3 de Mana.',
    },
    {
      id: 'ruptura_elemental',
      className: 'Mago',
      name: 'Ruptura Elemental',
      manaCost: 4,
      cooldown: 3,
      targetType: 'all_enemies',
      damageType: 'magic',
      animationType: 'magic_aoe',
      powerMultiplier: 0.75,
      hexBonusDamagePct: 0.3,
      hexExtraStatus: 'lento',
      statusTurns: 2,
      vfxColor: '#38bdf8',
      description:
        '0.75x MAG em todos os inimigos; alvos sob Hex sofrem +30% de dano e ficam Lentos (-30% SPD por 2 turnos).',
    },
  ],
  Curandeiro: [
    {
      id: 'bencao_zelo',
      className: 'Curandeiro',
      name: 'Bênção do Zelo',
      manaCost: 2,
      cooldown: 3,
      targetType: 'single_ally',
      damageType: 'support',
      animationType: 'heal_buff',
      powerMultiplier: 0,
      manaRestoreOnCast: 2,
      appliesStatus: 'zelo',
      statusTurns: 3,
      vfxColor: '#facc15',
      description:
        'O aliado escolhido ganha Zelo (+30% ATK/MAG e +4 SPD por 3 turnos) e recupera +2 de Mana.',
    },
    {
      id: 'lanca_luz',
      className: 'Curandeiro',
      name: 'Lança de Luz',
      manaCost: 3,
      cooldown: 2,
      targetType: 'single_enemy',
      damageType: 'magic',
      animationType: 'magic_bolt',
      powerMultiplier: 1.65,
      shieldLowestAllyFromDmgPct: 0.5,
      vfxColor: '#fde047',
      description:
        '1.65x MAG em um inimigo e cria um Escudo de 50% do dano causado no aliado com menor HP.',
    },
    {
      id: 'prece_alvorada',
      className: 'Curandeiro',
      name: 'Prece da Alvorada',
      manaCost: 4,
      cooldown: 3,
      targetType: 'all_allies',
      damageType: 'support',
      animationType: 'heal_buff',
      powerMultiplier: 0,
      healMultiplier: 1.05,
      cleanseAllDebuffs: true,
      appliesStatus: 'regeneracao',
      statusTurns: 2,
      vfxColor: '#34d399',
      description:
        'Cura todos os aliados em 1.05x MAG, remove debuffs negativos e aplica Regeneração (10% HP/turno por 2 turnos).',
    },
  ],
};

export function getUnlockableSkillsForClass(
  className: HeroClassName
): UnlockableMilestoneSkill[] {
  return UNLOCKABLE_SKILLS_BY_CLASS[className] ?? [];
}

export function findUnlockableSkillById(
  skillId: string
): UnlockableMilestoneSkill | undefined {
  for (const list of Object.values(UNLOCKABLE_SKILLS_BY_CLASS)) {
    const found = list.find((s) => s.id === skillId);
    if (found) return found;
  }
  return undefined;
}
