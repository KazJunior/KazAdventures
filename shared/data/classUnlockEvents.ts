import type { HeroClassName, UnlockableClassId } from '../types/index.js';

export type UnlockEnemyArchetypeKey =
  | 'rei_bandido'
  | 'campeao_lanca'
  | 'chefe_barbaro'
  | 'fada_ladra'
  | 'acolito_lich'
  | 'golem_instavel'
  | 'rato'
  | 'pedrinha'
  | 'fada';

export interface UnlockCombatEnemySpec {
  archetypeKey: UnlockEnemyArchetypeKey;
  customName?: string;
  isMiniBoss?: boolean;
  hpMult?: number;
  dmgMult?: number;
}

export interface ClassUnlockEventDefinition {
  id: string;
  unlockClassId: UnlockableClassId;
  unlockClassName: HeroClassName;
  title: string;
  subtitle: string;
  description: string;
  accentColor: string;
  backdropClass: string;
  acceptLabel: string;
  acceptRiskTag: string;
  avoidLabel: string;
  avoidRiskTag: string;
  avoidOutcomeText: string;
  avoidHpLossPct?: number;
  avoidGoldLoss?: number;
  victoryBannerText: string;
  combatMetadata: {
    unlockClassId: UnlockableClassId;
    encounterTitle: string;
    enemies: UnlockCombatEnemySpec[];
    goldBonus: number;
    xpMult: number;
  };
}

export const CLASS_UNLOCK_EVENTS: ClassUnlockEventDefinition[] = [
  {
    id: 'unlock_ladino',
    unlockClassId: 'ladino',
    unlockClassName: 'Ladino',
    title: 'Emboscada do Rei Bandido',
    subtitle: 'Evento de Desbloqueio • Classe Ladino',
    description:
      'Adagas brilham entre os galhos retorcidos. Um fora-da-lei usando uma coroa de sucata dourada e capa esfarrapada vermelha bloqueia a trilha ao lado de seus batedores: "Deixem o ouro ou enfrentem a corte das sombras!"',
    accentColor: '#a855f7',
    backdropClass: 'from-purple-950/85 via-slate-900/90 to-rose-950/60',
    acceptLabel: 'Enfrentar o Rei Bandido',
    acceptRiskTag: 'Combate Especial (Elite) • Desbloqueia Ladino permanentemente',
    avoidLabel: 'Jogar moedas e recuar pelas sombras',
    avoidRiskTag: 'Seguro • Perde 15 Ouro e segue viagem',
    avoidOutcomeText:
      'Vocês arremessam algumas moedas na névoa e escapam antes que o cerco se feche. O Rei Bandido gargalha ao longe — o segredo dos Ladinos ficará para outra jornada.',
    avoidGoldLoss: 15,
    victoryBannerText:
      'O Rei Bandido cai derrotado e entrega o manto da guilda! A classe LADINO foi desbloqueada permanentemente na sua conta!',
    combatMetadata: {
      unlockClassId: 'ladino',
      encounterTitle: 'Corte do Rei Bandido',
      enemies: [
        { archetypeKey: 'rato', customName: 'Capanga Rato' },
        {
          archetypeKey: 'rei_bandido',
          customName: 'Rei Bandido',
          isMiniBoss: true,
          hpMult: 1.25,
          dmgMult: 1.15,
        },
        { archetypeKey: 'rato', customName: 'Batedor das Sombras' },
      ],
      goldBonus: 45,
      xpMult: 1.5,
    },
  },
  {
    id: 'unlock_lanceiro',
    unlockClassId: 'lanceiro',
    unlockClassName: 'Lanceiro',
    title: 'Ponte do Guarda Caído',
    subtitle: 'Evento de Desbloqueio • Classe Lanceiro',
    description:
      'Sobre uma ponte de pedra quebrada, um guerreiro em armadura de bronze escurecido mantém sua lança cerimonial erguida. Seu visor brilha em ciano espectral: "Apenas quem atravessar minha postura merece herdar a Ordem da Lança."',
    accentColor: '#06b6d4',
    backdropClass: 'from-cyan-950/85 via-slate-900/90 to-blue-950/70',
    acceptLabel: 'Aceitar o Duelo na Ponte',
    acceptRiskTag: 'Combate Especial (Mini-Chefe) • Desbloqueia Lanceiro permanentemente',
    avoidLabel: 'Contornar pelo desfiladeiro lamacento',
    avoidRiskTag: 'Evitar combate • -8% HP por exaustão na travessia',
    avoidOutcomeText:
      'Vocês descem o barranco escorregadio para evitar a lança do sentinela. O grupo chega ao outro lado arranhado, mas intacto.',
    avoidHpLossPct: 0.08,
    victoryBannerText:
      'O Campeão inclina a lança em respeito antes de se dissipar em luz azul! A classe LANCEIRO foi desbloqueada permanentemente!',
    combatMetadata: {
      unlockClassId: 'lanceiro',
      encounterTitle: 'Duelo do Campeão da Lança',
      enemies: [
        {
          archetypeKey: 'campeao_lanca',
          customName: 'Campeão da Lança',
          isMiniBoss: true,
          hpMult: 1.55,
          dmgMult: 1.2,
        },
      ],
      goldBonus: 50,
      xpMult: 1.5,
    },
  },
  {
    id: 'unlock_berserker',
    unlockClassId: 'berserker',
    unlockClassName: 'Berserker',
    title: 'Arena dos Clãs Sangrentos',
    subtitle: 'Evento de Desbloqueio • Classe Berserker',
    description:
      'Tambores de guerra ecoam de uma clareira cercada por estandartes rasgados. Um chefe bárbaro gigantesco com elmo de chifres bate sua clava colossal no chão e aponta para vocês exigindo um julgamento de sangue.',
    accentColor: '#ef4444',
    backdropClass: 'from-red-950/85 via-slate-900/90 to-orange-950/65',
    acceptLabel: 'Entrar na Arena e Desafiar o Chefe',
    acceptRiskTag: 'Combate Especial (Mini-Chefe) • Desbloqueia Berserker permanentemente',
    avoidLabel: 'Recusar o desafio e marchar sob vaias',
    avoidRiskTag: 'Evitar combate • Sem dano, segue adiante',
    avoidOutcomeText:
      'Os guerreiros dos clãs batem nos escudos com desprezo enquanto vocês seguem pela estrada lateral. A fúria dos Berserkers aguarda um grupo mais ousado.',
    victoryBannerText:
      'O Chefe Bárbaro cai de joelhos e ergue o punho em honra à sua força! A classe BERSERKER foi desbloqueada permanentemente!',
    combatMetadata: {
      unlockClassId: 'berserker',
      encounterTitle: 'Julgamento do Chefe Bárbaro',
      enemies: [
        {
          archetypeKey: 'chefe_barbaro',
          customName: 'Chefe Bárbaro',
          isMiniBoss: true,
          hpMult: 1.65,
          dmgMult: 1.22,
        },
      ],
      goldBonus: 55,
      xpMult: 1.55,
    },
  },
  {
    id: 'unlock_bardo',
    unlockClassId: 'bardo',
    unlockClassName: 'Bardo',
    title: 'A Caravana Silenciada',
    subtitle: 'Evento de Desbloqueio • Classe Bardo',
    description:
      'Uma carroça de artistas itinerantes está imóvel em silêncio absoluto. Três Fadas Ladras de Voz dançam ao redor de um alaúde dourado, aprisionando as melodias da caravana em orbes cintilantes.',
    accentColor: '#f472b6',
    backdropClass: 'from-pink-950/80 via-slate-900/90 to-indigo-950/70',
    acceptLabel: 'Enfrentar as Fadas e Libertar a Música',
    acceptRiskTag: 'Combate Especial (3 Fadas Aprimoradas) • Desbloqueia Bardo permanentemente',
    avoidLabel: 'Afastar-se antes de atrair o feitiço',
    avoidRiskTag: 'Seguro • Sem penalidade',
    avoidOutcomeText:
      'Vocês tapam os ouvidos e passam longe da caravana enfeitiçada. O silêncio inquietante permanece sobre a clareira.',
    victoryBannerText:
      'As canções retornam em uma onda dourada e o mestre menestrel oferece sua arte! A classe BARDO foi desbloqueada permanentemente!',
    combatMetadata: {
      unlockClassId: 'bardo',
      encounterTitle: 'Coro das Fadas Ladras de Voz',
      enemies: [
        {
          archetypeKey: 'fada_ladra',
          customName: 'Fada Ladra de Voz I',
          hpMult: 1.15,
          dmgMult: 1.12,
        },
        {
          archetypeKey: 'fada_ladra',
          customName: 'Maestrina Feérica',
          isMiniBoss: true,
          hpMult: 1.35,
          dmgMult: 1.18,
        },
        {
          archetypeKey: 'fada_ladra',
          customName: 'Fada Ladra de Voz II',
          hpMult: 1.15,
          dmgMult: 1.12,
        },
      ],
      goldBonus: 45,
      xpMult: 1.5,
    },
  },
  {
    id: 'unlock_necromante',
    unlockClassId: 'necromante',
    unlockClassName: 'Necromante',
    title: 'Cripta do Pacto Profano',
    subtitle: 'Evento de Desbloqueio • Classe Necromante',
    description:
      'Um portal de pedras antigas exala névoa violeta. Flutuando sobre um círculo rúnico, um Acólito Lich com seu grimório aberto protege os segredos proibidos da morte ao lado de um golem guardião.',
    accentColor: '#8b5cf6',
    backdropClass: 'from-violet-950/85 via-slate-950/92 to-emerald-950/55',
    acceptLabel: 'Invadir a Cripta e Tomar o Grimório',
    acceptRiskTag: 'Combate Especial (Elite) • Desbloqueia Necromante permanentemente',
    avoidLabel: 'Selar a entrada e seguir o caminho',
    avoidRiskTag: 'Evitar combate • -6% HP pelo frio espectral',
    avoidOutcomeText:
      'O grupo recua enquanto sussurros fúnebres drenam parte do calor de seus corpos. A cripta volta a adormecer nas trevas.',
    avoidHpLossPct: 0.06,
    victoryBannerText:
      'O grimório proibido se abre diante de vocês! A classe NECROMANTE foi desbloqueada permanentemente na sua conta!',
    combatMetadata: {
      unlockClassId: 'necromante',
      encounterTitle: 'Santuário do Acólito Lich',
      enemies: [
        {
          archetypeKey: 'acolito_lich',
          customName: 'Acólito Lich',
          isMiniBoss: true,
          hpMult: 1.35,
          dmgMult: 1.2,
        },
        {
          archetypeKey: 'pedrinha',
          customName: 'Guardião da Cripta',
          hpMult: 1.15,
          dmgMult: 1.1,
        },
      ],
      goldBonus: 50,
      xpMult: 1.55,
    },
  },
  {
    id: 'unlock_alquimista',
    unlockClassId: 'alquimista',
    unlockClassName: 'Alquimista',
    title: 'Laboratório em Chamas',
    subtitle: 'Evento de Desbloqueio • Classe Alquimista',
    description:
      'Fumaça verde e laranja escapa de uma cabana repleta de retortas quebradas. Dois Golens Instáveis, rachados de energia alquímica superaquecida, avançam fora de controle ameaçando destruir os manuscritos do laboratório.',
    accentColor: '#14b8a6',
    backdropClass: 'from-teal-950/85 via-slate-900/90 to-amber-950/65',
    acceptLabel: 'Conter os Golens Instáveis',
    acceptRiskTag: 'Combate Especial (2 Golens Instáveis) • Desbloqueia Alquimista permanentemente',
    avoidLabel: 'Evacuar antes da explosão',
    avoidRiskTag: 'Seguro • Sem penalidade',
    avoidOutcomeText:
      'Vocês correm para longe antes que os frascos estourem em uma nuvem ácida. As fórmulas mestras se perdem na fumaça desta vez.',
    victoryBannerText:
      'Os núcleos instáveis se apagam e vocês salvam a bolsa de fórmulas secretas! A classe ALQUIMISTA foi desbloqueada permanentemente!',
    combatMetadata: {
      unlockClassId: 'alquimista',
      encounterTitle: 'Núcleos em Colapso',
      enemies: [
        {
          archetypeKey: 'golem_instavel',
          customName: 'Golem Instável Alfa',
          isMiniBoss: true,
          hpMult: 1.2,
          dmgMult: 1.15,
        },
        {
          archetypeKey: 'golem_instavel',
          customName: 'Golem Instável Beta',
          isMiniBoss: true,
          hpMult: 1.2,
          dmgMult: 1.15,
        },
      ],
      goldBonus: 55,
      xpMult: 1.55,
    },
  },
];

export function findClassUnlockEventById(
  eventId: string | null | undefined
): ClassUnlockEventDefinition | undefined {
  if (!eventId) return undefined;
  return CLASS_UNLOCK_EVENTS.find((ev) => ev.id === eventId);
}

export function findClassUnlockEventForClass(
  classId: UnlockableClassId
): ClassUnlockEventDefinition | undefined {
  return CLASS_UNLOCK_EVENTS.find((ev) => ev.unlockClassId === classId);
}
