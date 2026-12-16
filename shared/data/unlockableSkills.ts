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
  // Original 14 statuses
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
  | 'zelo'
  // Expanded statuses for 10 classes + 20 evolutions
  | 'furtividade'
  | 'no_ar'
  | 'queimadura'
  | 'deterioracao'
  | 'cegueira'
  | 'roubo_vida'
  | 'eco_temporal'
  | 'cura_reduzida'
  | 'def_down'
  | 'atk_up'
  | 'coragem'
  | 'enfraquecido'
  | 'res_up'
  | 'armadilha'
  | 'crit_up'
  // Campaign 3-Act / 5-Biome enemy & boss statuses
  | 'enraizado'
  | 'atordoado'
  | 'vulneravel'
  | 'subterraneo'
  | 'enigma_sol'
  | 'miragem';

export type SharedSkillElement = 'fire' | 'ice' | 'lightning' | 'tri';

export interface SharedCombatSkill {
  id: string;
  name: string;
  manaCost: number;
  cooldown: number;
  targetType: SharedSkillTargetType;
  damageType: 'physical' | 'magic' | 'support';
  animationType: SharedSkillAnimationType;
  powerMultiplier: number;
  element?: SharedSkillElement;
  bonusCritChance?: number;
  ignoreDefPct?: number;
  ignoreResPct?: number;
  ignoreShield?: boolean;
  breaksShield?: boolean;
  vengeanceBonus?: number;
  stealthOrBleedBonus?: number;
  missingHpDamageRatio?: number;
  bonusPerDebuffPct?: number;
  executeBonus?: number;
  hexBonusDamagePct?: number;
  hexExtraStatus?: SharedStatusEffectType;
  detonateDots?: boolean;
  selfHpCostPct?: number;
  jumpDelay?: boolean;
  healMultiplier?: number;
  healMaxHpPct?: number;
  reviveHpPct?: number;
  selfHealMaxHpPct?: number;
  cleanseDebuff?: boolean;
  cleanseAllDebuffs?: boolean;
  dispelsOneBuff?: boolean;
  shieldFromMaxHpPct?: number;
  shieldFromMagMult?: number;
  shieldFromDefMult?: number;
  shieldLowestAllyFromDmgPct?: number;
  selfLifestealPct?: number;
  lifestealTeamPct?: number;
  manaRestoreOnCast?: number;
  manaRestoreOnKill?: number;
  reduceOwnCooldowns?: number;
  appliesStatus?: SharedStatusEffectType;
  appliesStatusChance?: number;
  secondaryStatus?: SharedStatusEffectType;
  selfStatus?: SharedStatusEffectType;
  statusTurns?: number;
  counterAtkMult?: number;
  isMilestone?: boolean;
  isEvolutionSkill?: boolean;
  originClassName?: HeroClassName;
  originSource?: 'mastery' | 'class_kit';
  scalingStat?: 'ATK' | 'MAG' | 'DEF' | 'Suporte';
  upgradeLevel?: number;
  vfxColor: string;
  description: string;
}

export interface UnlockableMilestoneSkill extends SharedCombatSkill {
  className: HeroClassName;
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
  Ladino: [
    {
      id: 'po_cegante',
      className: 'Ladino',
      name: 'Pó Cegante',
      manaCost: 2,
      cooldown: 2,
      targetType: 'all_enemies',
      damageType: 'physical',
      animationType: 'melee_slash',
      powerMultiplier: 0.65,
      appliesStatus: 'cegueira',
      statusTurns: 2,
      vfxColor: '#94a3b8',
      description:
        '0.65x ATK em todos os inimigos e aplica Cegueira (35% de chance de errar) por 2 turnos.',
    },
    {
      id: 'danca_adagas',
      className: 'Ladino',
      name: 'Dança das Adagas',
      manaCost: 3,
      cooldown: 3,
      targetType: 'all_enemies',
      damageType: 'physical',
      animationType: 'melee_slash',
      powerMultiplier: 0.75,
      bonusCritChance: 0.15,
      appliesStatus: 'sangramento',
      statusTurns: 2,
      vfxColor: '#f43f5e',
      description:
        '0.75x ATK em todos os inimigos (+15% CRIT) aplicando Sangramento por 2 turnos.',
    },
    {
      id: 'passo_fantasma',
      className: 'Ladino',
      name: 'Passo Fantasma',
      manaCost: 3,
      cooldown: 3,
      targetType: 'single_enemy',
      damageType: 'physical',
      animationType: 'melee_slash',
      powerMultiplier: 1.5,
      ignoreDefPct: 0.35,
      selfStatus: 'furtividade',
      statusTurns: 1,
      vfxColor: '#6366f1',
      description:
        '1.5x ATK ignorando 35% DEF e entra em Furtividade por 1 turno após o golpe.',
    },
  ],
  Lanceiro: [
    {
      id: 'lanca_trovao',
      className: 'Lanceiro',
      name: 'Lança do Trovão',
      manaCost: 3,
      cooldown: 2,
      targetType: 'single_enemy',
      damageType: 'physical',
      animationType: 'melee_slash',
      powerMultiplier: 1.5,
      ignoreDefPct: 0.3,
      appliesStatus: 'lento',
      statusTurns: 2,
      vfxColor: '#38bdf8',
      description:
        '1.5x ATK ignorando 30% DEF e aplica Lento (-30% SPD) por 2 turnos.',
    },
    {
      id: 'formacao_aco',
      className: 'Lanceiro',
      name: 'Formação de Aço',
      manaCost: 3,
      cooldown: 3,
      targetType: 'all_allies',
      damageType: 'support',
      animationType: 'shield',
      powerMultiplier: 0,
      shieldFromDefMult: 1.0,
      appliesStatus: 'def_up',
      statusTurns: 2,
      vfxColor: '#60a5fa',
      description:
        'Concede Escudo igual a 1.0x DEF e +30% DEF para toda a equipe por 2 turnos.',
    },
    {
      id: 'empalamento_cruel',
      className: 'Lanceiro',
      name: 'Empalamento Cruel',
      manaCost: 3,
      cooldown: 3,
      targetType: 'single_enemy',
      damageType: 'physical',
      animationType: 'melee_slash',
      powerMultiplier: 1.45,
      breaksShield: true,
      appliesStatus: 'sangramento',
      statusTurns: 2,
      vfxColor: '#ef4444',
      description:
        'Destrói Escudo, causa 1.45x ATK e aplica Sangramento por 2 turnos.',
    },
  ],
  Berserker: [
    {
      id: 'frenesi_incontrolavel',
      className: 'Berserker',
      name: 'Frenesi Incontrolável',
      manaCost: 2,
      cooldown: 3,
      targetType: 'self',
      damageType: 'support',
      animationType: 'heal_buff',
      powerMultiplier: 0,
      selfHpCostPct: 0.1,
      appliesStatus: 'zelo',
      secondaryStatus: 'roubo_vida',
      statusTurns: 2,
      vfxColor: '#dc2626',
      description:
        'Sacrifica 10% do HP atual para ganhar Zelo (+30% ATK/MAG, +4 SPD) e Roubo de Vida 25% por 2 turnos.',
    },
    {
      id: 'golpe_catastrofico',
      className: 'Berserker',
      name: 'Golpe Catastrófico',
      manaCost: 4,
      cooldown: 3,
      targetType: 'all_enemies',
      damageType: 'physical',
      animationType: 'heavy_slam',
      powerMultiplier: 0.85,
      appliesStatus: 'def_down',
      statusTurns: 2,
      vfxColor: '#ea580c',
      description:
        '0.85x ATK em todos os inimigos reduzindo a DEF deles em 25% por 2 turnos.',
    },
    {
      id: 'corte_carniceiro',
      className: 'Berserker',
      name: 'Corte do Carniceiro',
      manaCost: 3,
      cooldown: 2,
      targetType: 'single_enemy',
      damageType: 'physical',
      animationType: 'melee_slash',
      powerMultiplier: 1.55,
      selfLifestealPct: 0.35,
      appliesStatus: 'cura_reduzida',
      statusTurns: 2,
      vfxColor: '#b91c1c',
      description:
        '1.55x ATK, cura 35% do dano causado e aplica Cura Reduzida (-50% cura) por 2 turnos.',
    },
  ],
  Bardo: [
    {
      id: 'hino_renovacao',
      className: 'Bardo',
      name: 'Hino da Renovação',
      manaCost: 3,
      cooldown: 3,
      targetType: 'all_allies',
      damageType: 'support',
      animationType: 'heal_buff',
      powerMultiplier: 0,
      healMultiplier: 0.85,
      cleanseDebuff: true,
      appliesStatus: 'regeneracao',
      statusTurns: 2,
      vfxColor: '#34d399',
      description:
        'Cura toda a equipe em 0.85x MAG, remove 1 debuff e aplica Regeneração por 2 turnos.',
    },
    {
      id: 'aria_cortante',
      className: 'Bardo',
      name: 'Ária Cortante',
      manaCost: 3,
      cooldown: 2,
      targetType: 'all_enemies',
      damageType: 'magic',
      animationType: 'magic_aoe',
      powerMultiplier: 0.75,
      appliesStatus: 'marcado',
      statusTurns: 2,
      vfxColor: '#ec4899',
      description:
        '0.75x MAG em todos os inimigos e aplica Marcado (+30% dano recebido) por 2 turnos.',
    },
    {
      id: 'marcha_veloz',
      className: 'Bardo',
      name: 'Marcha Veloz',
      manaCost: 2,
      cooldown: 3,
      targetType: 'all_allies',
      damageType: 'support',
      animationType: 'heal_buff',
      powerMultiplier: 0,
      manaRestoreOnCast: 1,
      appliesStatus: 'zelo',
      statusTurns: 2,
      vfxColor: '#f59e0b',
      description:
        'Concede Zelo (+30% ATK/MAG, +4 SPD) por 2 turnos e +1 Mana para toda a equipe.',
    },
  ],
  Necromante: [
    {
      id: 'grilhoes_osseo',
      className: 'Necromante',
      name: 'Grilhões Ósseos',
      manaCost: 2,
      cooldown: 2,
      targetType: 'single_enemy',
      damageType: 'magic',
      animationType: 'magic_bolt',
      powerMultiplier: 1.25,
      appliesStatus: 'lento',
      secondaryStatus: 'cura_reduzida',
      statusTurns: 2,
      vfxColor: '#a855f7',
      description:
        '1.25x MAG e aplica Lento (-30% SPD) e Cura Reduzida (-50% cura) por 2 turnos.',
    },
    {
      id: 'pacto_sombras',
      className: 'Necromante',
      name: 'Pacto das Sombras',
      manaCost: 2,
      cooldown: 3,
      targetType: 'self',
      damageType: 'support',
      animationType: 'shield',
      powerMultiplier: 0,
      shieldFromMagMult: 1.25,
      manaRestoreOnCast: 3,
      vfxColor: '#7c3aed',
      description:
        'Ganha Escudo igual a 1.25x MAG por 2 turnos e recupera +3 de Mana imediatamente.',
    },
    {
      id: 'nevoa_cadaverica',
      className: 'Necromante',
      name: 'Névoa Cadavérica',
      manaCost: 4,
      cooldown: 3,
      targetType: 'all_enemies',
      damageType: 'magic',
      animationType: 'magic_aoe',
      powerMultiplier: 0.7,
      appliesStatus: 'deterioracao',
      secondaryStatus: 'hex',
      statusTurns: 2,
      vfxColor: '#4c1d95',
      description:
        '0.7x MAG em todos os inimigos aplicando Deterioração (6% HP/t) e Hex (-25% DEF/RES) por 2 turnos.',
    },
  ],
  Alquimista: [
    {
      id: 'elixir_volatil',
      className: 'Alquimista',
      name: 'Elixir Volátil',
      manaCost: 3,
      cooldown: 2,
      targetType: 'single_enemy',
      damageType: 'magic',
      animationType: 'magic_bolt',
      powerMultiplier: 1.4,
      appliesStatus: 'queimadura',
      secondaryStatus: 'cegueira',
      statusTurns: 2,
      vfxColor: '#f97316',
      description:
        '1.4x MAG e aplica Queimadura (6% HP/t) e Cegueira (35% chance de erro) por 2 turnos.',
    },
    {
      id: 'soro_regenerador',
      className: 'Alquimista',
      name: 'Soro Regenerador',
      manaCost: 3,
      cooldown: 3,
      targetType: 'all_allies',
      damageType: 'support',
      animationType: 'heal_buff',
      powerMultiplier: 0,
      healMultiplier: 0.9,
      cleanseDebuff: true,
      appliesStatus: 'res_up',
      statusTurns: 2,
      vfxColor: '#10b981',
      description:
        'Cura toda a equipe em 0.9x MAG, remove 1 debuff e concede +25% DEF/RES por 2 turnos.',
    },
    {
      id: 'catalisador_letal',
      className: 'Alquimista',
      name: 'Catalisador Letal',
      manaCost: 3,
      cooldown: 3,
      targetType: 'single_enemy',
      damageType: 'magic',
      animationType: 'magic_bolt',
      powerMultiplier: 1.25,
      detonateDots: true,
      vfxColor: '#84cc16',
      description:
        '1.25x MAG e detona efeitos de Veneno, Queimadura e Deterioração no alvo causando dano extra por efeito ativo.',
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
