import type {
  EquipmentSlot,
  InventoryItem,
  RunDTO,
  StoryFlags,
} from '../types/index.js';

export type NextCombatModifier =
  | 'emboscada'
  | 'inimigos_enfraquecidos'
  | 'elite_recompensa_dobrada'
  | 'bencao_escudo';

export type EventIconType =
  | 'moon'
  | 'merchant'
  | 'fairy'
  | 'mushroom'
  | 'chest'
  | 'camp'
  | 'bridge'
  | 'altar'
  | 'spring'
  | 'spirit'
  | 'raven'
  | 'forge'
  | 'blessing'
  | 'wrath'
  | 'treasure';

export interface EventCondition {
  minStage?: number;
  maxStage?: number;
  requiredFlags?: Record<string, boolean | string | number>;
  forbiddenFlags?: string[];
  priority?: 'high' | 'normal';
}

export interface EventResolution {
  outcomeText: string;
  summaryTags: string[];
  hpDelta?: number;
  manaDelta?: number;
  goldDelta?: number;
  addItems?: InventoryItem[];
  grantMaterials?: Array<{ materialId: string; quantity: number }>;
  grantRandomEquipment?: { tier: 1 | 2; slot?: EquipmentSlot };
  grantRecipeId?: string | 'random_unknown';
  nextCombatModifier?: NextCombatModifier;
  startNextCombatWithCurse?: 'hex' | 'veneno';
  storyFlagsPatch?: StoryFlags;
}

export interface EventChoice {
  id: string;
  label: string;
  riskTag: string;
  riskTone?: 'neutral' | 'cost' | 'danger' | 'magic' | 'reward';
  requiresGold?: number;
  requiresMana?: number;
  resolve: (run: RunDTO) => EventResolution;
}

export interface NarrativeEvent {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  icon: EventIconType;
  accentColor: string;
  backdropClass: string;
  condition?: EventCondition;
  choices: EventChoice[];
}

export const COMBAT_MODIFIER_LABELS: Record<
  NextCombatModifier,
  { title: string; description: string; tone: 'danger' | 'buff' | 'elite' }
> = {
  emboscada: {
    title: 'Emboscada',
    description: 'Inimigos recebem +4 de Velocidade e +15% de Ataque no próximo combate.',
    tone: 'danger',
  },
  inimigos_enfraquecidos: {
    title: 'Inimigos Enfraquecidos',
    description: 'Inimigos iniciam com -20% de HP e afetados por Hex (2 turnos).',
    tone: 'buff',
  },
  elite_recompensa_dobrada: {
    title: 'Combate Elite (2x Recompensa)',
    description: 'Inimigos mais fortes (+25% HP, +15% ATQ), mas concedem o dobro de XP e Ouro.',
    tone: 'elite',
  },
  bencao_escudo: {
    title: 'Guarda da Clareira',
    description: 'Toda a equipe começa o próximo combate com Escudo ativo por 3 turnos.',
    tone: 'buff',
  },
};

const ITEM_HEALTH_POTION: InventoryItem = {
  id: 'health_potion',
  name: 'Poção de Vida',
  type: 'consumable',
  description: 'Restaura 45 de HP do personagem ativo.',
  quantity: 1,
  effect: { hpRestore: 45 },
};

const ITEM_MANA_POTION: InventoryItem = {
  id: 'mana_potion',
  name: 'Elixir de Mana',
  type: 'consumable',
  description: 'Restaura 5 de Mana instantaneamente.',
  quantity: 1,
  effect: { manaRestore: 5 },
};

const ITEM_SMOKE_BOMB: InventoryItem = {
  id: 'smoke_bomb',
  name: 'Bomba de Fumaça',
  type: 'consumable',
  description: 'Concede Escudo à equipe e aplica Hex aos inimigos.',
  quantity: 1,
};

export const EVENTS_CATALOG: NarrativeEvent[] = [
  // =========================================================================
  // 1. SANTUÁRIO DA LUA
  // =========================================================================
  {
    id: 'santuario_da_lua',
    title: 'Santuário da Lua',
    subtitle: 'Clareira Prateada',
    description:
      'Um arco de pedra coberto de musgo reflete um feixe de luar mesmo sob a copa fechada da floresta. Uma bacia de prata guarda água cintilante que pulsa com energia antiga.',
    icon: 'moon',
    accentColor: '#38bdf8',
    backdropClass: 'from-sky-950/90 via-slate-950/95 to-indigo-950/90',
    choices: [
      {
        id: 'beber_agua_lunar',
        label: 'Beber da bacia lunar',
        riskTag: 'Cura +32 HP e +4 Mana',
        riskTone: 'reward',
        resolve: () => ({
          outcomeText:
            'A água fria percorre suas veias como luz líquida. Suas feridas se fecham e sua mente desperta renovada para o próximo embate.',
          summaryTags: ['+32 HP', '+4 Mana', 'Flag: abencoado_pela_lua'],
          hpDelta: 32,
          manaDelta: 4,
          storyFlagsPatch: { abencoado_pela_lua: true },
        }),
      },
      {
        id: 'oferecer_ouro_lua',
        label: 'Depositar oferenda na fonte',
        riskTag: 'Pagar 15 de Ouro • +3 Magia e Guarda da Clareira',
        riskTone: 'cost',
        requiresGold: 15,
        resolve: () => ({
          outcomeText:
            'As moedas afundam emitindo um acorde cristalino. Um véu prateado envolve sua equipe com Escudo no próximo combate e revela Essências Arcanas na margem.',
          summaryTags: ['-15 Ouro', '+2 Essência Arcana', 'Próx. Combate: Guarda da Clareira'],
          goldDelta: -15,
          grantMaterials: [{ materialId: 'essencia_arcana', quantity: 2 }],
          nextCombatModifier: 'bencao_escudo',
          storyFlagsPatch: { oferenda_lunar: true },
        }),
      },
      {
        id: 'canalizar_runa_lua',
        label: 'Usar Magia para absorver o selo',
        riskTag: 'Usar 3 Mana • +2 Pó Feérico e Inimigos Enfraquecidos',
        riskTone: 'magic',
        requiresMana: 3,
        resolve: () => ({
          outcomeText:
            'Você entoa um cântico arcano e recolhe Pó Feérico luminoso. Os monstros à frente ficam desorientados pela claridade súbita.',
          summaryTags: ['-3 Mana', '+2 Pó Feérico', 'Próx. Combate: Inimigos Enfraquecidos'],
          manaDelta: -3,
          grantMaterials: [{ materialId: 'po_feerico', quantity: 2 }],
          nextCombatModifier: 'inimigos_enfraquecidos',
        }),
      },
    ],
  },

  // =========================================================================
  // 2. MERCADOR SOMBRIO (Início da Cadeia 3)
  // =========================================================================
  {
    id: 'mercador_sombrio',
    title: 'Mercador Sombrio',
    subtitle: 'Caravana sem Rosto',
    description:
      'Sob o brilho de uma lanterna violeta, uma figura encapuzada estende um manto cheio de frascos, adagas e amuletos proibidos. "Ouro compra sobrevivência, viajante... ou prefere tentar a sorte?"',
    icon: 'merchant',
    accentColor: '#a855f7',
    backdropClass: 'from-purple-950/90 via-slate-950/95 to-slate-900/95',
    condition: { maxStage: 6 },
    choices: [
      {
        id: 'comprar_pacote_mercador',
        label: 'Negociar com honestidade',
        riskTag: 'Pagar 20 de Ouro • +2 ATQ, +1 Poção de Vida e Aliado',
        riskTone: 'cost',
        requiresGold: 20,
        resolve: () => ({
          outcomeText:
            'O mercador inclina a cabeça em respeito e entrega uma Poção de Vida e um Equipamento Tier 1 bem forjado. "Nos veremos novamente antes da Cidadela."',
          summaryTags: ['-20 Ouro', '+1 Equipamento Tier 1', '+1 Poção de Vida', 'Flag: mercador_aliado'],
          goldDelta: -20,
          grantRandomEquipment: { tier: 1 },
          addItems: [{ ...ITEM_HEALTH_POTION }],
          storyFlagsPatch: { mercador_aliado: true },
        }),
      },
      {
        id: 'comprar_bomba_fumaca',
        label: 'Comprar arsenal alquímico',
        riskTag: 'Pagar 15 de Ouro • +1 Bomba de Fumaça e +1 Elixir de Mana',
        riskTone: 'cost',
        requiresGold: 15,
        resolve: () => ({
          outcomeText:
            'Você guarda uma Bomba de Fumaça e um Elixir de Mana cintilante. O mercador desaparece na névoa logo após guardar as moedas.',
          summaryTags: ['-15 Ouro', '+1 Bomba de Fumaça', '+1 Elixir de Mana', 'Flag: mercador_aliado'],
          goldDelta: -15,
          addItems: [{ ...ITEM_SMOKE_BOMB }, { ...ITEM_MANA_POTION }],
          storyFlagsPatch: { mercador_aliado: true },
        }),
      },
      {
        id: 'roubar_mercador',
        label: 'Roubar a bolsa do mercador',
        riskTag: 'Alto Risco • +45 Ouro, mas Emboscada no próximo combate',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'Você surrupia uma bolsa pesada de moedas e uma Bomba de Fumaça! Ao longe, o mercador assobia — sombras da floresta cercam sua trilha à frente.',
          summaryTags: ['+45 Ouro', '+1 Bomba de Fumaça', 'Próx. Combate: Emboscada', 'Flag: mercador_roubado'],
          goldDelta: 45,
          addItems: [{ ...ITEM_SMOKE_BOMB }],
          nextCombatModifier: 'emboscada',
          storyFlagsPatch: { mercador_roubado: true },
        }),
      },
    ],
  },

  // =========================================================================
  // 3. FADA ENCURRALADA (Início da Cadeia 1 — impacto no Chefe Final!)
  // =========================================================================
  {
    id: 'fada_encurralada',
    title: 'Fada Encurralada',
    subtitle: 'Gaiola de Espinhos Negros',
    description:
      'Uma pequena fada de núcleo azul luminoso debate suas asas translúcidas dentro de uma gaiola de cipós espinhosos. Ela implora por ajuda antes que a seiva sombria drene toda a sua luz.',
    icon: 'fairy',
    accentColor: '#38bdf8',
    backdropClass: 'from-cyan-950/90 via-slate-950/95 to-emerald-950/90',
    condition: { maxStage: 6 },
    choices: [
      {
        id: 'libertar_fada',
        label: 'Cortar os espinhos e libertá-la',
        riskTag: 'Arriscar -10 HP • Salva a Fada (consequência futura)',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'Os espinhos rasgam suas mãos (-10 HP), mas a gaiola se parte! A fada gira em torno de você deixando um rastro de pó azul: "Jamais esquecerei isso. Quando enfrentar o Guardião, eu voltarei!"',
          summaryTags: ['-10 HP', '+2 Mana', 'Flag: fada_salva'],
          hpDelta: -10,
          manaDelta: 2,
          storyFlagsPatch: { fada_salva: true },
        }),
      },
      {
        id: 'usar_magia_libertar',
        label: 'Usar Magia para dissolver a gaiola',
        riskTag: 'Usar 3 Mana • Salva sem ferimentos + Elixir de Mana',
        riskTone: 'magic',
        requiresMana: 3,
        resolve: () => ({
          outcomeText:
            'Um feixe arcano desfaz os cipós sem arranhar ninguém. Grata, a fada condensa parte do orvalho mágico em um Elixir e promete ajudá-lo diante do Chefe Final.',
          summaryTags: ['-3 Mana', '+1 Elixir de Mana', 'Flag: fada_salva'],
          manaDelta: -3,
          addItems: [{ ...ITEM_MANA_POTION }],
          storyFlagsPatch: { fada_salva: true },
        }),
      },
      {
        id: 'absorver_essencia_fada',
        label: 'Drenar a essência azul da fada',
        riskTag: 'Sombrio • +3 Essência Arcana e +1 Receita, mas Emboscada à frente',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'Você extrai o núcleo luminoso em 3 Essências Arcanas e uma Receita antiga. A floresta inteira ruge em desaprovação e criaturas furiosas correm para emboscar seu grupo!',
          summaryTags: ['+3 Essência Arcana', '📜 Nova Receita', 'Próx. Combate: Emboscada', 'Flag: fada_absorvida'],
          grantMaterials: [{ materialId: 'essencia_arcana', quantity: 3 }],
          grantRecipeId: 'random_unknown',
          nextCombatModifier: 'emboscada',
          storyFlagsPatch: { fada_absorvida: true },
        }),
      },
    ],
  },

  // =========================================================================
  // 4. COGUMELOS LUMINOSOS
  // =========================================================================
  {
    id: 'cogumelos_luminosos',
    title: 'Cogumelos Luminosos',
    subtitle: 'Círculo de Esporos',
    description:
      'Cogumelos gigantes vermelhos e azulados irradiam névoa fosforescente ao redor de um tronco oco. O aroma é doce, mas esporos pulsantes flutuam no ar.',
    icon: 'mushroom',
    accentColor: '#f43f5e',
    backdropClass: 'from-rose-950/85 via-slate-950/95 to-emerald-950/90',
    choices: [
      {
        id: 'comer_cogumelo_vermelho',
        label: 'Provar o cogumelo vermelho',
        riskTag: 'Arriscado • +15 HP Máx ou Veneno temporário',
        riskTone: 'danger',
        resolve: (run) => {
          const lucky = (run.currentStage + run.gold) % 2 === 0 || run.className === 'Ladino';
          if (lucky) {
            return {
              outcomeText:
                'O sabor terroso explode em calor revitalizante! Seu vigor é restaurado (+30 HP) e você colhe 1 Poção de Vida natural.',
              summaryTags: ['+30 HP', '+1 Poção de Vida'],
              hpDelta: 30,
              addItems: [{ ...ITEM_HEALTH_POTION }],
              storyFlagsPatch: { cogumelo_tolerancia: true },
            };
          }
          return {
            outcomeText:
              'Os esporos queimam sua garganta (-8 HP e Veneno no próximo combate), mas você consegue extrair 2 Essências Arcanas do fungo!',
            summaryTags: ['-8 HP', '+2 Essência Arcana', 'Maldição: Veneno próx. combate'],
            hpDelta: -8,
            grantMaterials: [{ materialId: 'essencia_arcana', quantity: 2 }],
            startNextCombatWithCurse: 'veneno',
          };
        },
      },
      {
        id: 'colher_esporos_alquimia',
        label: 'Extrair seiva para frascos',
        riskTag: 'Seguro • +1 Poção de Vida e +1 Elixir de Mana',
        riskTone: 'reward',
        resolve: () => ({
          outcomeText:
            'Com cautela, você filtra a seiva brilhante em dois frascos prontos para combate.',
          summaryTags: ['+1 Poção de Vida', '+1 Elixir de Mana'],
          addItems: [{ ...ITEM_HEALTH_POTION }, { ...ITEM_MANA_POTION }],
        }),
      },
      {
        id: 'jogar_esporos_trilha',
        label: 'Espalhar esporos soníferos na trilha',
        riskTag: 'Tático • Inimigos Enfraquecidos no próximo combate',
        riskTone: 'neutral',
        resolve: () => ({
          outcomeText:
            'O vento carrega a nuvem azulada diretamente para o covil à frente. Os monstros estarão sonolentos quando você chegar.',
          summaryTags: ['Próx. Combate: Inimigos Enfraquecidos'],
          nextCombatModifier: 'inimigos_enfraquecidos',
        }),
      },
    ],
  },

  // =========================================================================
  // 5. BAÚ ACORDADO
  // =========================================================================
  {
    id: 'bau_acordado',
    title: 'Baú Acordado',
    subtitle: 'Madeira que Respira',
    description:
      'Um baú reforçado com bronze repousa sobre pedras musgosas — mas a tampa treme levemente e um par de olhos amarelos espreita pela fresta da fechadura.',
    icon: 'chest',
    accentColor: '#f59e0b',
    backdropClass: 'from-amber-950/90 via-slate-950/95 to-stone-950/95',
    choices: [
      {
        id: 'forcar_bau_mimico',
        label: 'Arrancar o tesouro antes que morda',
        riskTag: 'Arriscar -14 HP • +55 Ouro e +2 Ataque',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'O mímico abocanha seu braço (-14 HP), mas você enfia a arma na dobradiça e saqueia 55 de ouro junto de um Equipamento Tier 1!',
          summaryTags: ['-14 HP', '+55 Ouro', '+1 Equipamento Tier 1'],
          hpDelta: -14,
          goldDelta: 55,
          grantRandomEquipment: { tier: 1 },
          storyFlagsPatch: { bau_domado: true },
        }),
      },
      {
        id: 'alimentar_bau_ouro',
        label: 'Jogar moedas como distração',
        riskTag: 'Pagar 10 de Ouro • +1 Bomba de Fumaça e +2 Minério de Ferro',
        riskTone: 'cost',
        requiresGold: 10,
        resolve: () => ({
          outcomeText:
            'Enquanto o baú mastiga as moedas satisfeito, você recolhe 2 Minérios de Ferro e uma Bomba de Fumaça ao lado dele.',
          summaryTags: ['-10 Ouro', '+2 Minério de Ferro', '+1 Bomba de Fumaça'],
          goldDelta: -10,
          grantMaterials: [{ materialId: 'minerio_ferro', quantity: 2 }],
          addItems: [{ ...ITEM_SMOKE_BOMB }],
        }),
      },
      {
        id: 'despertar_bau_elite',
        label: 'Provocar o guardião do tesouro',
        riskTag: 'Combate Elite (2x XP e Ouro) + +25 Ouro agora',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'O baú ruge e atrai monstros poderosos da região! Você pega 25 moedas da pilha e se prepara para um Combate Elite com recompensas dobradas.',
          summaryTags: ['+25 Ouro', 'Próx. Combate: Elite (2x Recompensa)'],
          goldDelta: 25,
          nextCombatModifier: 'elite_recompensa_dobrada',
        }),
      },
    ],
  },

  // =========================================================================
  // 6. ACAMPAMENTO ABANDONADO
  // =========================================================================
  {
    id: 'acampamento_abandonado',
    title: 'Acampamento Abandonado',
    subtitle: 'Brasas Ainda Mornas',
    description:
      'Tendas rasgadas cercam uma fogueira recém-apagada. Mochilas de exploradores anteriores permanecem intactas, junto a um mapa marcado com símbolos de perigo.',
    icon: 'camp',
    accentColor: '#fb923c',
    backdropClass: 'from-orange-950/85 via-slate-950/95 to-slate-900/95',
    choices: [
      {
        id: 'descansar_fogueira',
        label: 'Reacender a fogueira e descansar',
        riskTag: 'Seguro • Recupera +40 HP e +4 Mana',
        riskTone: 'reward',
        resolve: () => ({
          outcomeText:
            'O calor das brasas restaura completamente o fôlego do grupo. Vocês retomam a trilha com energia renovada.',
          summaryTags: ['+40 HP', '+4 Mana'],
          hpDelta: 40,
          manaDelta: 4,
        }),
      },
      {
        id: 'vasculhar_mochilas',
        label: 'Vasculhar as mochilas',
        riskTag: 'Saque • +25 Ouro e +1 Poção de Vida',
        riskTone: 'neutral',
        resolve: () => ({
          outcomeText:
            'Entre pergaminhos encharcados, você encontra 25 peças de ouro e uma Poção de Vida selada com cera.',
          summaryTags: ['+25 Ouro', '+1 Poção de Vida'],
          goldDelta: 25,
          addItems: [{ ...ITEM_HEALTH_POTION }],
        }),
      },
      {
        id: 'seguir_mapa_elite',
        label: 'Seguir o atalho do mapa marcado',
        riskTag: 'Combate Elite (2x XP e Ouro) + +2 Presa Afiada',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'O mapa leva a um ninho de criaturas de elite guardando espólios raros. No caminho você recolhe 2 Presas Afiadas para a forja.',
          summaryTags: ['+2 Presa Afiada', 'Próx. Combate: Elite (2x Recompensa)'],
          grantMaterials: [{ materialId: 'presa_afiada', quantity: 2 }],
          nextCombatModifier: 'elite_recompensa_dobrada',
        }),
      },
    ],
  },

  // =========================================================================
  // 7. PONTE QUEBRADA
  // =========================================================================
  {
    id: 'ponte_quebrada',
    title: 'Ponte Quebrada',
    subtitle: 'Abismo das Raízes',
    description:
      'As tábuas da antiga ponte sobre o desfiladeiro cederam. Um barqueiro fantasmagórico espera na margem de baixo, enquanto pilares rúnicos ainda flutuam sobre o abismo.',
    icon: 'bridge',
    accentColor: '#94a3b8',
    backdropClass: 'from-slate-900/95 via-slate-950/95 to-cyan-950/90',
    choices: [
      {
        id: 'saltar_pilares',
        label: 'Saltar pelos pilares partidos',
        riskTag: 'Arriscar -10 HP • +1 Bota Tier 1',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'Uma pedra despenca sob seu pé e você se arranha ao agarrar a borda (-10 HP), mas alcança uma Bota Tier 1 esquecida no pilar!',
          summaryTags: ['-10 HP', '+1 Bota Tier 1'],
          hpDelta: -10,
          grantRandomEquipment: { tier: 1, slot: 'bota' },
        }),
      },
      {
        id: 'pagar_barqueiro',
        label: 'Pagar a travessia ao barqueiro',
        riskTag: 'Pagar 15 de Ouro • Guarda da Clareira no próximo combate',
        riskTone: 'cost',
        requiresGold: 15,
        resolve: () => ({
          outcomeText:
            'O barqueiro aceita as moedas em silêncio e guia você pela névoa protetora, cobrindo a equipe com um Escudo espiritual.',
          summaryTags: ['-15 Ouro', 'Próx. Combate: Guarda da Clareira'],
          goldDelta: -15,
          nextCombatModifier: 'bencao_escudo',
        }),
      },
      {
        id: 'ponte_arcana',
        label: 'Usar Magia para erguer uma ponte de luz',
        riskTag: 'Usar 2 Mana • +2 Fragmento Rúnico e +15 Ouro no outro lado',
        riskTone: 'magic',
        requiresMana: 2,
        resolve: () => ({
          outcomeText:
            'Degraus luminosos se formam sob seus passos. Do outro lado, você alcança um nicho inacessível com 15 de ouro e 2 Fragmentos Rúnicos.',
          summaryTags: ['-2 Mana', '+2 Fragmento Rúnico', '+15 Ouro'],
          manaDelta: -2,
          goldDelta: 15,
          grantMaterials: [{ materialId: 'fragmento_runico', quantity: 2 }],
        }),
      },
    ],
  },

  // =========================================================================
  // 8. ALTAR DE SANGUE (Início da Cadeia 2 — impacto no Estágio 6!)
  // =========================================================================
  {
    id: 'altar_de_sangue',
    title: 'Altar de Sangue',
    subtitle: 'Monólito Carmesim',
    description:
      'Um obelisco negro pulsa com veias rubras no coração da mata. Inscrições antigas prometem força devastadora a quem profanar o selo — mas alertam que os guardiões do Estágio 6 cobrarão o preço.',
    icon: 'altar',
    accentColor: '#ef4444',
    backdropClass: 'from-red-950/90 via-slate-950/95 to-stone-950/95',
    condition: { maxStage: 5 },
    choices: [
      {
        id: 'profanar_altar',
        label: 'Profanar o Altar pelo poder proibido',
        riskTag: 'Arriscar -12 HP • +1 Arma Tier 2, mas Estágio 6 mais difícil!',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'Você estilhaça o selo de proteção e arranca uma Arma Tier 2 do altar, enquanto um eco sombrio desperta a fúria das criaturas no Estágio 6!',
          summaryTags: ['-12 HP', '+1 Arma Tier 2', 'Flag: altar_profanado'],
          hpDelta: -12,
          grantRandomEquipment: { tier: 2, slot: 'arma' },
          storyFlagsPatch: { altar_profanado: true },
        }),
      },
      {
        id: 'purificar_altar',
        label: 'Usar Magia para purificar o monólito',
        riskTag: 'Usar 3 Mana • +20 HP, +1 Peitoral Tier 1 e benção no Estágio 6',
        riskTone: 'magic',
        requiresMana: 3,
        resolve: () => ({
          outcomeText:
            'As veias rubras se transformam em luz dourada. A floresta agradece com vigor (+20 HP), um Peitoral Tier 1 e enfraquecerá as sombras do Estágio 6.',
          summaryTags: ['-3 Mana', '+20 HP', '+1 Peitoral Tier 1', 'Flag: altar_purificado'],
          manaDelta: -3,
          hpDelta: 20,
          grantRandomEquipment: { tier: 1, slot: 'peitoral' },
          storyFlagsPatch: { altar_purificado: true },
        }),
      },
      {
        id: 'recusar_altar',
        label: 'Afastar-se sem tocar no selo',
        riskTag: 'Seguro • +1 Poção de Vida deixada por peregrinos',
        riskTone: 'neutral',
        resolve: () => ({
          outcomeText:
            'Você evita o pacto sombrio e encontra uma Poção de Vida intacta entre os degraus de pedra.',
          summaryTags: ['+1 Poção de Vida'],
          addItems: [{ ...ITEM_HEALTH_POTION }],
        }),
      },
    ],
  },

  // =========================================================================
  // 9. FONTE RÚNICA
  // =========================================================================
  {
    id: 'fonte_runica',
    title: 'Fonte Rúnica',
    subtitle: 'Nascente Cristalina',
    description:
      'Águas azul-celeste jorram de uma estátua coberta de heras. Runas brilhantes flutuam sobre a superfície espelhada.',
    icon: 'spring',
    accentColor: '#06b6d4',
    backdropClass: 'from-cyan-950/85 via-slate-950/95 to-blue-950/90',
    choices: [
      {
        id: 'expandir_mana',
        label: 'Meditar sob a cascata',
        riskTag: 'Restaura Mana total + 2 Essência Arcana',
        riskTone: 'reward',
        resolve: (run) => ({
          outcomeText:
            'Sua reserva arcana é totalmente restaurada e você coleta 2 Essências Arcanas condensadas na cascata.',
          summaryTags: ['Mana Restaurada', '+2 Essência Arcana'],
          manaDelta: run.maxMana,
          grantMaterials: [{ materialId: 'essencia_arcana', quantity: 2 }],
        }),
      },
      {
        id: 'engarrafar_agua',
        label: 'Encher frascos com água rúnica',
        riskTag: 'Itens • +2 Elixires de Mana',
        riskTone: 'neutral',
        resolve: () => ({
          outcomeText:
            'Você enche dois frascos com o líquido cintilante para usar nas batalhas seguintes.',
          summaryTags: ['+2 Elixir de Mana'],
          addItems: [{ ...ITEM_MANA_POTION, quantity: 2 }],
        }),
      },
    ],
  },

  // =========================================================================
  // 10. ESPÍRITO DO CAÇADOR
  // =========================================================================
  {
    id: 'espirito_do_cacador',
    title: 'Espírito do Caçador',
    subtitle: 'Sentinela Espectral',
    description:
      'Um arqueiro translúcido vigia do alto de um galho retorcido. Ele aponta duas trilhas: uma armadilha pronta contra os monstros à frente, ou a toca de feras alfa.',
    icon: 'spirit',
    accentColor: '#22c55e',
    backdropClass: 'from-emerald-950/90 via-slate-950/95 to-teal-950/90',
    choices: [
      {
        id: 'ativar_armadilhas',
        label: 'Acionar as armadilhas do caçador',
        riskTag: 'Tático • Inimigos Enfraquecidos no próximo combate',
        riskTone: 'reward',
        resolve: () => ({
          outcomeText:
            'Dardos rúnicos disparam contra o acampamento inimigo adiante! Os monstros começam a batalha feridos e sob Hex.',
          summaryTags: ['Próx. Combate: Inimigos Enfraquecidos'],
          nextCombatModifier: 'inimigos_enfraquecidos',
        }),
      },
      {
        id: 'aceitar_cacada_elite',
        label: 'Aceitar o desafio da Caçada Elite',
        riskTag: 'Combate Elite (2x XP e Ouro) + +1 Arma Tier 1',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'O espírito sorri e oferece uma Arma Tier 1 para a caçada. Criaturas de elite surgem na trilha, guardando tesouros em dobro!',
          summaryTags: ['+1 Arma Tier 1', 'Próx. Combate: Elite (2x Recompensa)'],
          grantRandomEquipment: { tier: 1, slot: 'arma' },
          nextCombatModifier: 'elite_recompensa_dobrada',
        }),
      },
    ],
  },

  // =========================================================================
  // 11. CORVO MENSAGEIRO
  // =========================================================================
  {
    id: 'corvo_mensageiro',
    title: 'Corvo Mensageiro',
    subtitle: 'Presságio das Sombras',
    description:
      'Um corvo de três olhos pousa diante de você segurando um pergaminho selado e uma bolsa brilhante. Ele exige algo em troca de sua visão profética.',
    icon: 'raven',
    accentColor: '#818cf8',
    backdropClass: 'from-indigo-950/90 via-slate-950/95 to-slate-900/95',
    choices: [
      {
        id: 'trocar_ouro_corvo',
        label: 'Oferecer moedas ao corvo',
        riskTag: 'Pagar 12 de Ouro • +1 Bomba de Fumaça e Inimigos Enfraquecidos',
        riskTone: 'cost',
        requiresGold: 12,
        resolve: () => ({
          outcomeText:
            'O corvo solta uma Bomba de Fumaça e voa para cegar os inimigos à frente antes do combate.',
          summaryTags: ['-12 Ouro', '+1 Bomba de Fumaça', 'Próx. Combate: Inimigos Enfraquecidos'],
          goldDelta: -12,
          addItems: [{ ...ITEM_SMOKE_BOMB }],
          nextCombatModifier: 'inimigos_enfraquecidos',
        }),
      },
      {
        id: 'ler_pergaminho_corvo',
        label: 'Decifrar o pergaminho arcano',
        riskTag: 'Usar 2 Mana • +1 Receita de Forja e +20 Ouro',
        riskTone: 'magic',
        requiresMana: 2,
        resolve: () => ({
          outcomeText:
            'Os glifos revelam uma Receita de Forja antiga e a localização de 20 moedas escondidas sob as raízes.',
          summaryTags: ['-2 Mana', '📜 Nova Receita', '+20 Ouro'],
          manaDelta: -2,
          goldDelta: 20,
          grantRecipeId: 'random_unknown',
        }),
      },
      {
        id: 'espantar_corvo',
        label: 'Espantar a ave e seguir alerta',
        riskTag: 'Seguro • +1 Couro Rústico e +10 Ouro',
        riskTone: 'neutral',
        resolve: () => ({
          outcomeText:
            'Você não confia em presságios sombrios e recolhe 10 moedas e Couro Rústico pelo caminho.',
          summaryTags: ['+10 Ouro', '+1 Couro Rústico'],
          goldDelta: 10,
          grantMaterials: [{ materialId: 'couro_rustico', quantity: 1 }],
        }),
      },
    ],
  },

  // =========================================================================
  // 12. FORJA ANTIGA
  // =========================================================================
  {
    id: 'forja_antiga',
    title: 'Forja dos Anões Exilados',
    subtitle: 'Bigorna Incandescente',
    description:
      'Brasas encantadas ainda pulsam em uma bigorna esquecida entre os rochedos. O metal rúnico responde ao calor da floresta.',
    icon: 'forge',
    accentColor: '#f97316',
    backdropClass: 'from-orange-950/90 via-slate-950/95 to-amber-950/90',
    choices: [
      {
        id: 'temperar_arma',
        label: 'Temperar sua arma nas brasas',
        riskTag: 'Forja • +1 Arma Tier 2',
        riskTone: 'reward',
        resolve: () => ({
          outcomeText:
            'O aço canta sob o martelo e ganha forma em uma Arma Tier 2 impecável!',
          summaryTags: ['+1 Arma Tier 2'],
          grantRandomEquipment: { tier: 2, slot: 'arma' },
        }),
      },
      {
        id: 'reforcar_armadura',
        label: 'Forjar placas na armadura',
        riskTag: 'Forja • +1 Peitoral Tier 1 e +15 HP',
        riskTone: 'reward',
        resolve: () => ({
          outcomeText:
            'Placas rúnicas formam um Peitoral Tier 1 e o calor restaura parte do seu vigor (+15 HP).',
          summaryTags: ['+1 Peitoral Tier 1', '+15 HP'],
          hpDelta: 15,
          grantRandomEquipment: { tier: 1, slot: 'peitoral' },
        }),
      },
      {
        id: 'forjar_amuleto_risco',
        label: 'Pegar a brasa viva com as mãos',
        riskTag: 'Arriscar -10 HP • +2 Fragmento Rúnico, +1 Receita e +20 Ouro',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'O calor queima sua palma (-10 HP), mas a brasa revela 2 Fragmentos Rúnicos, 1 Receita de Forja e 20 moedas!',
          summaryTags: ['-10 HP', '+2 Fragmento Rúnico', '📜 Nova Receita', '+20 Ouro'],
          hpDelta: -10,
          goldDelta: 20,
          grantMaterials: [{ materialId: 'fragmento_runico', quantity: 2 }],
          grantRecipeId: 'random_unknown',
        }),
      },
    ],
  },

  // =========================================================================
  // 13. CADEIA 1 (CONSEQUÊNCIA): RETORNO DA FADA SALVA (antes do Chefe Final!)
  // =========================================================================
  {
    id: 'bencao_da_fada_salva',
    title: 'Retorno da Fada Grata',
    subtitle: 'Consequência: Fada Salva',
    description:
      'Antes que você alcance o domínio do Guardião Ancião, um redemoinho de luz azul ilumina a clareira! A fada que você libertou retorna acompanhada de espíritos da floresta, pronta para retribuir sua bondade.',
    icon: 'blessing',
    accentColor: '#38bdf8',
    backdropClass: 'from-sky-950/90 via-cyan-950/90 to-emerald-950/90',
    condition: {
      minStage: 7,
      requiredFlags: { fada_salva: true },
      priority: 'high',
    },
    choices: [
      {
        id: 'aceitar_bencao_completa',
        label: 'Receber a Bênção Completa da Floresta',
        riskTag: 'Recompensa de Cadeia • Cura Total, +4 ATQ/MAG e Escudo no Chefe',
        riskTone: 'reward',
        resolve: (run) => ({
          outcomeText:
            'Um coro luminoso envolve sua equipe! Seu HP e Mana são totalmente restaurados, seus golpes ganham brilho feérico (+4 ATQ, +4 MAG) e um Escudo ancestral protegerá vocês contra o Chefe Final!',
          summaryTags: [
            'HP & Mana 100%',
            '+1 Equipamento Tier 2',
            'Próx. Combate: Guarda da Clareira',
            'Flag: bencao_chefe_final',
          ],
          hpDelta: run.maxHp,
          manaDelta: run.maxMana,
          grantRandomEquipment: { tier: 2 },
          nextCombatModifier: 'bencao_escudo',
          storyFlagsPatch: { bencao_chefe_final: true },
        }),
      },
      {
        id: 'pedir_fada_enfraquecer_chefe',
        label: 'Pedir que ela enfraqueça o Guardião',
        riskTag: 'Tático • Cura +50 HP e Chefe começa Enfraquecido',
        riskTone: 'magic',
        resolve: () => ({
          outcomeText:
            'A fada cura seus ferimentos (+50 HP) e voa à frente para desfazer parte da couraça cristalina do Guardião Ancião!',
          summaryTags: ['+50 HP', '+5 Mana', 'Próx. Combate: Inimigos Enfraquecidos'],
          hpDelta: 50,
          manaDelta: 5,
          nextCombatModifier: 'inimigos_enfraquecidos',
          storyFlagsPatch: { chefe_enfraquecido_fada: true },
        }),
      },
    ],
  },

  // =========================================================================
  // 14. CADEIA 2 (CONSEQUÊNCIA): IRA DO ALTAR PROFANADO (Estágio 6!)
  // =========================================================================
  {
    id: 'ira_do_altar',
    title: 'Eco do Altar Profanado',
    subtitle: 'Consequência: Altar de Sangue',
    description:
      'Ao entrar no Estágio 6, o ar fica pesado e rubi. A marca da profanação do Altar de Sangue brilha em sua mão — os monstros à frente foram tomados por fúria carmesim!',
    icon: 'wrath',
    accentColor: '#ef4444',
    backdropClass: 'from-red-950/95 via-slate-950/95 to-purple-950/90',
    condition: {
      minStage: 6,
      maxStage: 6,
      requiredFlags: { altar_profanado: true },
      priority: 'high',
    },
    choices: [
      {
        id: 'abracar_furia_elite',
        label: 'Abraçar a fúria do Altar',
        riskTag: 'Estágio 6 Elite (2x Recompensa) • +1 Equipamento Tier 2',
        riskTone: 'danger',
        resolve: () => ({
          outcomeText:
            'Você aceita o desafio sangrento e conquista um Equipamento Tier 2 forjado em fúria, mas o próximo combate será um brutal Combate Elite com recompensas dobradas.',
          summaryTags: ['+1 Equipamento Tier 2', 'Próx. Combate: Elite (2x Recompensa)'],
          grantRandomEquipment: { tier: 2 },
          nextCombatModifier: 'elite_recompensa_dobrada',
          storyFlagsPatch: { furia_estagio_6_ativa: true },
        }),
      },
      {
        id: 'conter_maldicao_mana',
        label: 'Selar parte da ira com Mana',
        riskTag: 'Usar 4 Mana • Evita Elite, mas sofre Emboscada',
        riskTone: 'magic',
        requiresMana: 4,
        resolve: () => ({
          outcomeText:
            'Você contém a explosão carmesim a tempo, evitando monstros Elite — mas as feras ainda atacam de surpresa.',
          summaryTags: ['-4 Mana', 'Próx. Combate: Emboscada'],
          manaDelta: -4,
          nextCombatModifier: 'emboscada',
        }),
      },
    ],
  },

  // =========================================================================
  // 15. CADEIA 3 (CONSEQUÊNCIA): REENCONTRO DO MERCADOR ALIADO
  // =========================================================================
  {
    id: 'tesouro_do_mercador',
    title: 'Cofre Secreto do Mercador',
    subtitle: 'Consequência: Mercador Aliado',
    description:
      'A lanterna violeta reaparece entre as árvores! "Um cliente de palavra merece acesso ao meu estoque privado", murmura o Mercador Sombrio, abrindo um cofre reluzente.',
    icon: 'treasure',
    accentColor: '#c084fc',
    backdropClass: 'from-purple-950/90 via-indigo-950/90 to-slate-950/95',
    condition: {
      minStage: 5,
      requiredFlags: { mercador_aliado: true },
      priority: 'high',
    },
    choices: [
      {
        id: 'comprar_reliquia_desconto',
        label: 'Adquirir Relíquia com desconto de aliado',
        riskTag: 'Pagar 20 de Ouro • +4 ATQ, +3 DEF e +1 Poção de Vida',
        riskTone: 'cost',
        requiresGold: 20,
        resolve: () => ({
          outcomeText:
            'O mercador entrega um Equipamento Tier 2 raro por uma fração do preço real e ainda inclui 1 Poção de Vida!',
          summaryTags: ['-20 Ouro', '+1 Equipamento Tier 2', '+1 Poção de Vida'],
          goldDelta: -20,
          grantRandomEquipment: { tier: 2 },
          addItems: [{ ...ITEM_HEALTH_POTION }],
          storyFlagsPatch: { reliquia_mercador: true },
        }),
      },
      {
        id: 'aceitar_presente_mercador',
        label: 'Aceitar suprimentos gratuitos de cortesia',
        riskTag: 'Grátis • +1 Poção de Vida, +1 Bomba de Fumaça e +25 HP',
        riskTone: 'reward',
        resolve: () => ({
          outcomeText:
            'O mercador oferece um tônico quente (+25 HP) e suprimentos táticos para a reta final da sua jornada.',
          summaryTags: ['+25 HP', '+1 Poção de Vida', '+1 Bomba de Fumaça'],
          hpDelta: 25,
          addItems: [{ ...ITEM_HEALTH_POTION }, { ...ITEM_SMOKE_BOMB }],
        }),
      },
    ],
  },
];

function matchesCondition(
  event: NarrativeEvent,
  run: Pick<RunDTO, 'currentStage' | 'storyFlagsJson'>
): boolean {
  const cond = event.condition;
  if (!cond) return true;

  if (cond.minStage !== undefined && run.currentStage < cond.minStage) {
    return false;
  }
  if (cond.maxStage !== undefined && run.currentStage > cond.maxStage) {
    return false;
  }
  const flags = run.storyFlagsJson ?? {};
  if (cond.requiredFlags) {
    for (const [key, expected] of Object.entries(cond.requiredFlags)) {
      if (flags[key] !== expected) return false;
    }
  }
  if (cond.forbiddenFlags) {
    for (const key of cond.forbiddenFlags) {
      if (flags[key]) return false;
    }
  }
  return true;
}

/**
 * Selects the next unvisited event for the current run.
 * - Never repeats any event ID present in `run.visitedEventsJson`.
 * - Prioritizes triggered story-chain follow-up events (`priority: 'high'`).
 */
export function selectNextEvent(
  run: Pick<RunDTO, 'currentStage' | 'storyFlagsJson' | 'visitedEventsJson'>
): NarrativeEvent | null {
  const visited = new Set(run.visitedEventsJson ?? []);
  const eligible = EVENTS_CATALOG.filter(
    (ev) => !visited.has(ev.id) && matchesCondition(ev, run)
  );

  if (eligible.length === 0) {
    // Fallback: any unvisited event ignoring stage window (still strictly never repeating!)
    const anyUnvisited = EVENTS_CATALOG.filter(
      (ev) => !visited.has(ev.id) && !ev.condition?.requiredFlags
    );
    if (anyUnvisited.length === 0) return null;
    return anyUnvisited[Math.floor(Math.random() * anyUnvisited.length)];
  }

  const highPriority = eligible.filter((ev) => ev.condition?.priority === 'high');
  if (highPriority.length > 0) {
    return highPriority[0];
  }

  return eligible[Math.floor(Math.random() * eligible.length)];
}
