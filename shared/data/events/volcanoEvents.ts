import type { BranchingEvent } from '../../types/events.js';

/**
 * 8 Eventos exclusivos do Vulcão de Magma (Ato 3B — biomes: ['vulcao']).
 * Regra estrita: ZERO buffs permanentes.
 */
export const VOLCANO_EVENTS: BranchingEvent[] = [
  // =========================================================================
  // 43. PONTE DE BASALTO INSTÁVEL
  // =========================================================================
  {
    id: 'ponte_basalto',
    title: 'Ponte de Basalto Instável',
    subtitle: 'Vulcão de Magma • Travessia Sobre Lava',
    icon: 'flame',
    accentColor: '#ef4444',
    backdropClass: 'from-red-950/90 via-orange-950/95 to-stone-950/95',
    isBranching: true,
    biomes: ['vulcao'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Arco Vulcânico',
        text: 'Uma ponte estreita de rocha basáltica estala sobre um rio de magma incandescente. Em uma saliência lateral, quase lambida pelas chamas, brilha um baú de ferro temperado.',
        choices: [
          {
            id: 'usar_corda_classe',
            label: '[Arqueira / Ladino] Laçar e puxar o baú com corda sem pisar na saliência',
            sublabel: 'Exclusivo de Classe • Sem dano: Arma ou Peitoral Tier 2',
            tone: 'class',
            condition: { requiredClasses: ['arqueira', 'ladino'] },
            randomOutcomes: [
              {
                weight: 50,
                outcomeText:
                  'Com pontaria impecável, o gancho prende na alça e iça o baú em segurança revelando uma Arma Tier 2!',
                effects: {
                  grantRandomEquipment: { tier: 2, slot: 'arma' },
                },
              },
              {
                weight: 50,
                outcomeText:
                  'A corda desliza firme e traz o baú sem que ninguém se queime — dentro repousa um Peitoral Tier 2!',
                effects: {
                  grantRandomEquipment: { tier: 2, slot: 'peitoral' },
                },
              },
            ],
          },
          {
            id: 'desviar_saliencia',
            label: 'Desviar até a saliência quente para pegar o baú',
            sublabel: '-12% HP em todos • +1 Arma ou Peitoral Tier 2',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 50,
                outcomeText:
                  'O calor abrasador queima a pele (-12% HP), mas vocês voltam à ponte principal com uma Arma Tier 2 reluzente!',
                effects: {
                  hpPercentDelta: -0.12,
                  grantRandomEquipment: { tier: 2, slot: 'arma' },
                },
              },
              {
                weight: 50,
                outcomeText:
                  'Apesar das queimaduras leves (-12% HP), vocês resgatam um Peitoral Tier 2 forjado em aço vulcânico!',
                effects: {
                  hpPercentDelta: -0.12,
                  grantRandomEquipment: { tier: 2, slot: 'peitoral' },
                },
              },
            ],
          },
          {
            id: 'cruzar_direto_ponte',
            label: 'Cruzar a ponte direto antes que os pilares cedam',
            sublabel: 'Seguro • +35 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês atravessam em ritmo firme antes que um bloco de basalto desabe na lava atrás de vocês.',
            finalEffects: {
              xpDelta: 35,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 44. A BIGORNA DE MAGMA
  // =========================================================================
  {
    id: 'bigorna_magma',
    title: 'A Bigorna de Magma',
    subtitle: 'Vulcão de Magma • Forja Primordial',
    icon: 'anvil',
    accentColor: '#f97316',
    backdropClass: 'from-orange-950/95 via-red-950/90 to-zinc-950/95',
    isBranching: true,
    biomes: ['vulcao'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Forja Natural',
        text: 'Em uma câmara aquecida por um filete constante de lava, uma bigorna de obsidiana negra pulsa como se estivesse viva. O calor aqui é capaz de fundir materiais raros em equipamento perfeito instantaneamente.',
        choices: [
          {
            id: 'forjar_escama_magma',
            label: 'Entregar 1 Escama de Magma para forjar Equipamento Tier 2 na hora',
            sublabel: 'Requer 1x Escama de Magma • +1 Equipamento Tier 2 garantido',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'escama_magma', quantity: 1 },
            },
            outcomeText:
              'O calor vulcânico molda a Escama de Magma sem nenhuma falha! Vocês retiram um Equipamento Tier 2 brilhando em brasa!',
            finalEffects: {
              costMaterial: { materialId: 'escama_magma', quantity: 1 },
              grantRandomEquipment: { tier: 2 },
            },
          },
          {
            id: 'forjar_nucleo_elite',
            label: 'Entregar 1 Núcleo de Elite para forjar Equipamento Tier 2 na hora',
            sublabel: 'Requer 1x Núcleo de Elite • +1 Equipamento Tier 2 garantido',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'nucleo_elite', quantity: 1 },
            },
            outcomeText:
              'O Núcleo de Elite derrete em aço impecável sobre a bigorna, formando um Equipamento Tier 2 pronto para uso!',
            finalEffects: {
              costMaterial: { materialId: 'nucleo_elite', quantity: 1 },
              grantRandomEquipment: { tier: 2 },
            },
          },
          {
            id: 'coletar_brasas_bigorna',
            label: 'Coletar brasas cristalizadas e aquecer as armas atuais',
            sublabel: 'Seguro • +1 Escama de Magma e +15% ATK apenas na próxima luta',
            tone: 'neutral',
            outcomeText:
              'Vocês recolhem uma Escama de Magma solta e temperam temporariamente suas armas para o próximo confronto!',
            finalEffects: {
              grantMaterial: { materialId: 'escama_magma', quantity: 1 },
              nextCombatModifier: {
                id: 'tempera_magma_atk',
                label: 'Têmpera da Bigorna (+15% ATK apenas no próximo combate)',
                playerAtkMult: 1.15,
              },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 45. NINHO NA CRATERA
  // =========================================================================
  {
    id: 'ninho_cratera',
    title: 'Ninho na Cratera',
    subtitle: 'Vulcão de Magma • Covil de Brasas',
    icon: 'flame',
    accentColor: '#fb923c',
    backdropClass: 'from-red-950/90 via-stone-950/95 to-amber-950/95',
    isBranching: true,
    biomes: ['vulcao'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Borda da Cratera',
        text: 'Em uma depressão cercada por cinzas quentes há um ninho de criaturas ígneas forrado com escamas brilhantes e pertences de antigos aventureiros.',
        choices: [
          {
            id: 'aproximar_silencio_classe',
            label: '[Ladino / Arqueira] Aproximar-se em silêncio e retirar o espólio',
            sublabel: 'Exclusivo de Classe • Sem combate: Acessório Tier 2 + Escama de Magma',
            tone: 'class',
            condition: { requiredClasses: ['ladino', 'arqueira'] },
            outcomeText:
              'Movendo-se contra o vento de cinzas, você desliza até o ninho e retorna com um Acessório Tier 2 e uma Escama de Magma sem acordar os guardiões!',
            finalEffects: {
              grantRandomEquipment: { tier: 2, slot: 'acessorio' },
              grantMaterial: { materialId: 'escama_magma', quantity: 1 },
            },
          },
          {
            id: 'pegar_rapido_ninho',
            label: 'Correr para saquear o ninho de uma vez',
            sublabel: 'Arriscado • 45% Acessório Tier 2 / 55% combate contra Salamandra + Falcão com loot dobrado',
            tone: 'combat',
            randomOutcomes: [
              {
                weight: 45,
                outcomeText:
                  'Vocês agarram o espólio em velocidade máxima antes que os predadores voltem do voo!',
                effects: {
                  grantRandomEquipment: { tier: 2, slot: 'acessorio' },
                  grantMaterial: { materialId: 'escama_magma', quantity: 1 },
                },
              },
              {
                weight: 55,
                outcomeText:
                  'Gritos incandescentes rasgam o céu! Uma Salamandra de Magma e um Falcão de Brasa mergulham sobre o grupo!',
                effects: {
                  grantMaterial: { materialId: 'escama_magma', quantity: 2 },
                  triggerSpecialCombat: {
                    title: 'Guardiões do Ninho da Cratera',
                    enemies: ['salamandra_magma', 'falcao_brasa'],
                    difficulty: 'elite',
                    bonusGold: 80,
                    bonusXp: 80,
                    grantRandomEquipmentOnVictory: { tier: 2 },
                  },
                },
              },
            ],
          },
          {
            id: 'recuar_cratera',
            label: 'Recuar silenciosamente antes de chamar atenção',
            sublabel: 'Seguro • +30 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês contornam a cratera sem despertar os predadores vulcânicos.',
            finalEffects: {
              xpDelta: 30,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 46. COLOSSO DE BASALTO ADORMECIDO
  // =========================================================================
  {
    id: 'colosso_adormecido',
    title: 'Colosso de Basalto Adormecido',
    subtitle: 'Vulcão de Magma • Gigante Inerte',
    icon: 'shield',
    accentColor: '#f59e0b',
    backdropClass: 'from-stone-900/95 via-red-950/90 to-zinc-950/95',
    isBranching: true,
    biomes: ['vulcao'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Passagem do Gigante',
        text: 'Um colosso de rocha vulcânica jaz semi-enterrado nas cinzas com o peito emitindo apenas um brilho alaranjado fraco. Placas resistentes de armadura e seu núcleo frio estão ao alcance das mãos.',
        choices: [
          {
            id: 'remover_placas_colosso',
            label: 'Remover as placas soltas de armadura do gigante',
            sublabel: '65% Calça ou Peitoral Tier 2 + 2 Ferro / 35% acorda o Colosso em combate especial!',
            tone: 'combat',
            randomOutcomes: [
              {
                weight: 35,
                outcomeText:
                  'As placas cedem sem acordar o gigante! Vocês recuperam uma Calça Tier 2 e dois lingotes de ferro.',
                effects: {
                  grantRandomEquipment: { tier: 2, slot: 'calca' },
                  grantMaterial: { materialId: 'minerio_ferro', quantity: 2 },
                },
              },
              {
                weight: 30,
                outcomeText:
                  'Com cuidado extremo, vocês destacam um Peitoral Tier 2 e dois Minérios de Ferro sem perturbar o núcleo!',
                effects: {
                  grantRandomEquipment: { tier: 2, slot: 'peitoral' },
                  grantMaterial: { materialId: 'minerio_ferro', quantity: 2 },
                },
              },
              {
                weight: 35,
                outcomeText:
                  'Os olhos do colosso se acendem em magma furioso! Ele se ergue rugindo ao lado de diabretes de cinzas!',
                effects: {
                  grantMaterial: { materialId: 'minerio_ferro', quantity: 2 },
                  triggerSpecialCombat: {
                    title: 'Despertar do Colosso de Basalto',
                    enemies: ['golem_basalto', 'diabrete_cinzas'],
                    difficulty: 'elite',
                    bonusGold: 75,
                    bonusXp: 80,
                    grantRandomEquipmentOnVictory: { tier: 2, slot: 'peitoral' },
                  },
                },
              },
            ],
          },
          {
            id: 'extrair_nucleo_frio',
            label: 'Extrair apenas o núcleo frio da junta do ombro',
            sublabel: 'Seguro • +1 Núcleo de Elite e +25 XP',
            tone: 'reward',
            outcomeText:
              'Você solta a trava externa com precisão e recolhe um Núcleo de Elite sem perturbar o sono da criatura.',
            finalEffects: {
              grantMaterial: { materialId: 'nucleo_elite', quantity: 1 },
              xpDelta: 25,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 47. FONTES TERMAIS SULFUROSAS
  // =========================================================================
  {
    id: 'fontes_termais',
    title: 'Fontes Termais Sulfurosas',
    subtitle: 'Vulcão de Magma • Vapor Revitalizante',
    icon: 'droplet',
    accentColor: '#14b8a6',
    backdropClass: 'from-teal-950/90 via-stone-950/95 to-orange-950/95',
    isBranching: true,
    biomes: ['vulcao'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Bacia Termal',
        text: 'Uma nascente de água quente rica em minerais borbulha longe da lava principal. Sais curativos cristalizam nas bordas enquanto o vapor alivia o cansaço da subida vulcânica.',
        choices: [
          {
            id: 'ambos_fontes_classe',
            label: '[Alquimista / Curandeiro] Preparar banho medicinal e extrair os sais puros',
            sublabel: 'Exclusivo de Classe • +45% HP/Mana + 2 Poções de Vida + 1 Escama de Magma',
            tone: 'class',
            condition: { requiredClasses: ['alquimista', 'curandeiro'] },
            outcomeText:
              'Você equilibra a temperatura e purifica os sais! Toda a equipe descansa plenamente enquanto enche dois frascos de Poção de Vida e recolhe uma Escama de Magma mineralizada.',
            finalEffects: {
              hpPercentDelta: 0.45,
              manaPercentDelta: 0.45,
              grantConsumable: { itemId: 'health_potion', quantity: 2 },
              grantMaterial: { materialId: 'escama_magma', quantity: 1 },
            },
          },
          {
            id: 'descansar_fontes',
            label: 'Descansar nas águas termais para recuperar toda a expedição',
            sublabel: 'Seguro • Restaura +45% HP e +45% Mana',
            tone: 'reward',
            outcomeText:
              'As águas aquecidas relaxam músculos tensos e restauram quase metade da vitalidade e mana de toda a equipe.',
            finalEffects: {
              hpPercentDelta: 0.45,
              manaPercentDelta: 0.45,
            },
          },
          {
            id: 'coletar_sais_minerais',
            label: 'Coletar os sais minerais das bordas',
            sublabel: 'Seguro • +2 Poções de Vida e +1 Escama de Magma',
            tone: 'reward',
            outcomeText:
              'Os cristais minerais rendem duas Poções de Vida potentes e uma Escama de Magma resfriada na margem.',
            finalEffects: {
              grantConsumable: { itemId: 'health_potion', quantity: 2 },
              grantMaterial: { materialId: 'escama_magma', quantity: 1 },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 48. FENDA NO TESOURO DE IGNIS
  // =========================================================================
  {
    id: 'tesouro_ignis',
    title: 'Fenda no Tesouro de Ignis',
    subtitle: 'Vulcão de Magma • Câmara em Colapso',
    icon: 'crown',
    accentColor: '#fbbf24',
    backdropClass: 'from-amber-950/95 via-red-950/95 to-stone-950/95',
    isBranching: true,
    biomes: ['vulcao'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Tesouro Subterrâneo',
        text: 'Um tremor abre uma fenda temporária na parede revelando uma antecâmara do tesouro de Ignis! A rocha já começa a fechar novamente — vocês só têm tempo para agarrar UM prêmio antes de saltar para trás!',
        choices: [
          {
            id: 'pegar_capacete_ignis',
            label: 'Agarrar o Capacete Tier 2 brilhando no pedestal',
            sublabel: '+1 Capacete Tier 2 aleatório',
            tone: 'reward',
            outcomeText:
              'Você salta de volta com o Capacete Tier 2 nos braços no exato instante em que a fenda se fecha com um estrondo!',
            finalEffects: {
              grantRandomEquipment: { tier: 2, slot: 'capacete' },
            },
          },
          {
            id: 'pegar_arma_ignis',
            label: 'Agarrar a Arma Tier 2 cravada no cofre',
            sublabel: '+1 Arma Tier 2 aleatória',
            tone: 'reward',
            outcomeText:
              'A lâmina se solta a tempo e vocês recuam seguros com uma Arma Tier 2 de alto calibre!',
            finalEffects: {
              grantRandomEquipment: { tier: 2, slot: 'arma' },
            },
          },
          {
            id: 'pegar_ouro_escamas_ignis',
            label: 'Varrer a pilha de ouro e escamas na entrada',
            sublabel: '+75 Ouro e +2 Escamas de Magma',
            tone: 'reward',
            outcomeText:
              'Vocês enchem o saco com 75 moedas douradas e duas Escamas de Magma antes que a rocha se feche por completo!',
            finalEffects: {
              goldDelta: 75,
              grantMaterial: { materialId: 'escama_magma', quantity: 2 },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 49. EXPLORADOR QUEIMADO
  // =========================================================================
  {
    id: 'explorador_queimado',
    title: 'Explorador Queimado',
    subtitle: 'Vulcão de Magma • Sobrevivente das Encostas',
    icon: 'heart',
    accentColor: '#f97316',
    backdropClass: 'from-stone-900/95 via-orange-950/90 to-slate-950/95',
    isBranching: true,
    biomes: ['vulcao'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Batedor Renzo',
        speakerRole: 'Sobrevivente Ferido',
        text: 'Encostado atrás de uma rocha fria, um explorador com a capa chamuscada respira com dificuldade: "O calor do covil acabou comigo... Se tiverem uma Poção de Vida sobrando, fiquem com meu equipamento reserva e o mapa de forja que encontrei!"',
        choices: [
          {
            id: 'doar_pocao_explorador',
            label: 'Entregar 1 Poção de Vida para salvá-lo',
            sublabel: 'Requer Poção de Vida • +1 Equipamento Tier 2 e +1 Receita Desconhecida',
            tone: 'reward',
            condition: { requiredConsumableId: 'health_potion' },
            outcomeText:
              'Renzo bebe a poção e recupera a cor imediatamente! Em gratidão eterna, ele entrega seu Equipamento Tier 2 reserva e uma receita rara de forja.',
            finalEffects: {
              grantRandomEquipment: { tier: 2 },
              grantRecipeId: 'random_unknown',
            },
          },
          {
            id: 'ajudar_descansar_explorador',
            label: 'Dividir água e ajudá-lo a se abrigar em uma fenda segura',
            sublabel: 'Seguro • +35 XP e +1 Escama de Magma',
            tone: 'neutral',
            outcomeText:
              'Você protege o batedor do vento quente e ele compartilha uma Escama de Magma encontrada mais cedo.',
            finalEffects: {
              xpDelta: 35,
              grantMaterial: { materialId: 'escama_magma', quantity: 1 },
            },
          },
          {
            id: 'seguir_viagem_explorador',
            label: 'Seguir viagem para não perder tempo antes da erupção',
            sublabel: 'Sem custo • +15 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês marcam a posição dele no mapa e continuam subindo rumo ao núcleo do vulcão.',
            finalEffects: {
              xpDelta: 15,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 50. ESPADA CRAVADA NA OBSIDIANA
  // =========================================================================
  {
    id: 'espada_obsidiana',
    title: 'Espada Cravada na Obsidiana',
    subtitle: 'Vulcão de Magma • Lâmina de Antigo Campeão',
    icon: 'sword',
    accentColor: '#ef4444',
    backdropClass: 'from-zinc-950/95 via-red-950/95 to-orange-950/95',
    isBranching: true,
    biomes: ['vulcao'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Rocha Vitrificada',
        text: 'Uma espada magnífica está cravada até metade da lâmina em um bloco espesso de obsidiana negra. O metal ainda irradia calor próprio, mas a rocha ao redor é afiada como navalha.',
        choices: [
          {
            id: 'puxar_forca_classe',
            label: '[Berserker / Cavaleiro / Lanceiro] Arrancar a espada com força bruta',
            sublabel: 'Exclusivo de Classe • Sem dano: Arma Tier 2 + 35 XP',
            tone: 'class',
            condition: {
              requiredClasses: ['berserker', 'cavaleiro', 'lanceiro'],
            },
            outcomeText:
              'A obsidiana estala sob sua força e a lâmina se liberta intacta em um arco brilhante! Uma Arma Tier 2 digna do último ato.',
            finalEffects: {
              grantRandomEquipment: { tier: 2, slot: 'arma' },
              xpDelta: 35,
            },
          },
          {
            id: 'derreter_base_classe',
            label: '[Mago / Alquimista] Derreter a base da obsidiana com magia precisa',
            sublabel: 'Exclusivo de Classe • Sem dano: Arma Tier 2 + 1 Essência Arcana',
            tone: 'class',
            condition: { requiredClasses: ['mago', 'alquimista'] },
            outcomeText:
              'Um feixe térmico dissolve apenas o vidro ao redor da lâmina, liberando uma Arma Tier 2 perfeita e condensando Essência Arcana!',
            finalEffects: {
              grantRandomEquipment: { tier: 2, slot: 'arma' },
              grantMaterial: { materialId: 'essencia_arcana', quantity: 1 },
            },
          },
          {
            id: 'tentar_sem_especialidade',
            label: 'Tentar soltar a espada mesmo sem técnica especializada',
            sublabel: 'Arriscado • -15% HP: 60% Arma Tier 2 / 40% Arma Tier 1 + Fragmento Rúnico',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 60,
                outcomeText:
                  'As lascas de obsidiana cortam as luvas (-15% HP), mas a espada enfim cede revelando uma Arma Tier 2!',
                effects: {
                  hpPercentDelta: -0.15,
                  grantRandomEquipment: { tier: 2, slot: 'arma' },
                },
              },
              {
                weight: 40,
                outcomeText:
                  'A pedra lasca machucando a equipe (-15% HP), mas vocês ainda resgatam uma Arma Tier 1 e um Fragmento Rúnico preso na base.',
                effects: {
                  hpPercentDelta: -0.15,
                  grantRandomEquipment: { tier: 1, slot: 'arma' },
                  grantMaterial: { materialId: 'fragmento_runico', quantity: 1 },
                },
              },
            ],
          },
        ],
      },
    },
  },
];

