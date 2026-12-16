import type { BranchingEvent } from '../../types/events.js';

/**
 * 8 Eventos exclusivos do Abismo do Vazio (Ato 3A — biomes: ['abismo']).
 * Regra estrita: ZERO buffs permanentes.
 */
export const ABYSS_EVENTS: BranchingEvent[] = [
  // =========================================================================
  // 35. FENDA DIMENSIONAL DE ESPÓLIOS
  // =========================================================================
  {
    id: 'fenda_espolios',
    title: 'Fenda Dimensional de Espólios',
    subtitle: 'Abismo do Vazio • Rasgo no Espaço',
    icon: 'sparkles',
    accentColor: '#a855f7',
    backdropClass: 'from-purple-950/95 via-slate-950/95 to-fuchsia-950/95',
    isBranching: true,
    biomes: ['abismo'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Fenda Instável',
        text: 'Uma fenda violeta rasga o ar acima do chão de obsidiana, expelindo relâmpagos silenciosos. Através do portal vê-se uma pilha flutuante de relíquias perdidas de eras passadas.',
        choices: [
          {
            id: 'estabilizar_fenda_classe',
            label: '[Mago / Necromante] Estabilizar a fenda e puxar o melhor espólio',
            sublabel: 'Exclusivo de Classe • Sem dano: Equipamento Tier 2 ou Olho do Oráculo (Exclusivo)',
            tone: 'class',
            condition: { requiredClasses: ['mago', 'necromante'] },
            randomOutcomes: [
              {
                weight: 70,
                outcomeText:
                  'Suas runas mantêm o portal firme enquanto você retira um equipamento Tier 2 impecável do outro lado!',
                effects: {
                  grantRandomEquipment: { tier: 2 },
                },
              },
              {
                weight: 30,
                outcomeText:
                  'No centro exato da fenda flutuava uma relíquia única! Você extrai o Olho do Oráculo intacto!',
                effects: {
                  grantExclusiveItemId: 'olho_do_oraculo',
                },
              },
            ],
          },
          {
            id: 'puxar_fenda_forca',
            label: 'Enfiar o braço na fenda e puxar tudo antes que feche',
            sublabel: 'Doloroso • -18% HP em todos, mas garante Equipamento Tier 2 + Essência do Vazio',
            tone: 'risk',
            outcomeText:
              'A descarga dimensional rasga a energia vital da equipe (-18% HP), mas vocês arrancam um equipamento Tier 2 e uma Essência do Vazio pura!',
            finalEffects: {
              hpPercentDelta: -0.18,
              grantRandomEquipment: { tier: 2 },
              grantMaterial: { materialId: 'essencia_vazio', quantity: 1 },
            },
          },
          {
            id: 'fechar_fenda',
            label: 'Selar a fenda com segurança usando pedras rúnicas',
            sublabel: 'Seguro • +40 XP e +2 Fragmentos Rúnicos',
            tone: 'neutral',
            outcomeText:
              'O rasgo se fecha em um sopro suave, cristalizando dois Fragmentos Rúnicos no solo.',
            finalEffects: {
              xpDelta: 40,
              grantMaterial: { materialId: 'fragmento_runico', quantity: 2 },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 36. O ARQUIVISTA DO VAZIO
  // =========================================================================
  {
    id: 'arquivista_vazio',
    title: 'O Arquivista do Vazio',
    subtitle: 'Abismo do Vazio • Biblioteca Flutuante',
    icon: 'book',
    accentColor: '#c084fc',
    backdropClass: 'from-violet-950/95 via-indigo-950/95 to-slate-950/95',
    isBranching: true,
    biomes: ['abismo'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Vesper, o Arquivista',
        speakerRole: 'Guardião dos Registros',
        text: 'Cercado por tomos que giram lentamente no ar, uma figura encapuzada de manto estrelado folheia páginas sem peso. "Tudo que foi esquecido termina aqui. Trazem ouro, vitalidade ou apenas curiosidade?"',
        choices: [
          {
            id: 'pagar_arquivista',
            label: 'Pagar 45 Ouro por uma Receita desconhecida + Essência do Vazio',
            sublabel: '-45 Ouro • +1 Receita Desconhecida e +1 Essência do Vazio',
            tone: 'reward',
            condition: { minGold: 45 },
            outcomeText:
              'O Arquivista assina um pergaminho com tinta luminosa e entrega um frasco de Essência do Vazio pura.',
            finalEffects: {
              goldDelta: -45,
              grantRecipeId: 'random_unknown',
              grantMaterial: { materialId: 'essencia_vazio', quantity: 1 },
            },
          },
          {
            id: 'doar_vitalidade_arquivista',
            label: 'Oferecer 15% HP em troca de um Acessório ou Capacete Tier 2',
            sublabel: '-15% HP • +1 Acessório ou Capacete Tier 2',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 50,
                outcomeText:
                  'Uma névoa roxa drena parte do vigor da equipe (-15% HP) e materializa um Acessório Tier 2 sobre o púlpito.',
                effects: {
                  hpPercentDelta: -0.15,
                  grantRandomEquipment: { tier: 2, slot: 'acessorio' },
                },
              },
              {
                weight: 50,
                outcomeText:
                  'O preço é pago (-15% HP), e o Arquivista entrega um Capacete Tier 2 forjado no silêncio do abismo.',
                effects: {
                  hpPercentDelta: -0.15,
                  grantRandomEquipment: { tier: 2, slot: 'capacete' },
                },
              },
            ],
          },
          {
            id: 'consultar_anotacoes',
            label: 'Consultar as anotações sobre as fraquezas das criaturas do Abismo',
            sublabel: 'Seguro • +50 XP e +15% dano causado apenas na próxima luta',
            tone: 'neutral',
            outcomeText:
              'Os diagramas revelam fissuras nas barreiras arcanas dos inimigos à frente, facilitando o próximo combate!',
            finalEffects: {
              xpDelta: 50,
              nextCombatModifier: {
                id: 'arquivista_brecha_abismo',
                label: 'Estudo do Arquivista (+15% ATK/MAG na próxima luta)',
                playerAtkMult: 1.15,
              },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 37. O TRONO DE OBSIDIANA
  // =========================================================================
  {
    id: 'trono_obsidiana',
    title: 'O Trono de Obsidiana',
    subtitle: 'Abismo do Vazio • Assento Vazio',
    icon: 'crown',
    accentColor: '#9333ea',
    backdropClass: 'from-zinc-950/95 via-purple-950/95 to-slate-950/95',
    isBranching: true,
    biomes: ['abismo'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Salão de Obsidiana',
        text: 'No centro de um estrado flutuante ergue-se um trono esculpido em vidro vulcânico negro. Sobre o assento repousam uma arma e um elmo sombrio, enquanto cristais rúnicos brotam ao pé dos degraus.',
        choices: [
          {
            id: 'pegar_tesouro_trono',
            label: 'Subir os degraus e tomar o equipamento sobre o trono',
            sublabel: '50% Equipamento Tier 2 imediato / 50% Cavaleiro do Vazio (Equipamento Tier 2 + Essência do Vazio)',
            tone: 'combat',
            randomOutcomes: [
              {
                weight: 50,
                outcomeText:
                  'O salão permanece imóvel! Vocês recolhem o equipamento Tier 2 sem despertar nenhum guardião.',
                effects: {
                  grantRandomEquipment: { tier: 2 },
                },
              },
              {
                weight: 50,
                outcomeText:
                  'Sombras condensam diante do estrado! Um Cavaleiro do Vazio ergue sua lâmina negra — vençam para conquistar o espólio completo!',
                effects: {
                  grantMaterial: { materialId: 'essencia_vazio', quantity: 1 },
                  triggerSpecialCombat: {
                    title: 'Sentinela do Trono de Obsidiana',
                    enemies: ['cavaleiro_vazio', 'olho_abissal'],
                    difficulty: 'elite',
                    bonusGold: 60,
                    bonusXp: 70,
                    grantRandomEquipmentOnVictory: { tier: 2 },
                  },
                },
              },
            ],
          },
          {
            id: 'recolher_cristais_base',
            label: 'Evitar o assento e recolher os cristais da base',
            sublabel: 'Seguro • +2 Fragmentos Rúnicos e +25 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês respeitam o silêncio do trono e recolhem dois Fragmentos Rúnicos nos degraus inferiores.',
            finalEffects: {
              grantMaterial: { materialId: 'fragmento_runico', quantity: 2 },
              xpDelta: 25,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 38. FANTASMA DO FERREIRO CAÍDO
  // =========================================================================
  {
    id: 'fantasma_ferreiro',
    title: 'Fantasma do Ferreiro Caído',
    subtitle: 'Abismo do Vazio • Forja Espectral',
    icon: 'anvil',
    accentColor: '#818cf8',
    backdropClass: 'from-indigo-950/95 via-slate-950/95 to-purple-950/95',
    isBranching: true,
    biomes: ['abismo'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Espírito de Thorgar',
        speakerRole: 'Mestre Ferreiro Espectral',
        text: 'Marteladas silenciosas produzem faíscas azuladas sobre uma bigorna translúcida. O espectro de um velho ferreiro olha para sua expedição: "Ainda posso forjar uma última obra-prima se me trouxerem matéria-prima... ou posso passar adiante meu último esquema."',
        choices: [
          {
            id: 'forjar_com_ferro_fantasma',
            label: 'Entregar 2 Minérios de Ferro para forja imediata gratuita',
            sublabel: 'Requer 2x Minério de Ferro • +1 Equipamento Tier 2 pronto!',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'minerio_ferro', quantity: 2 },
            },
            outcomeText:
              'Em três golpes espectrais, o ferro comum se transforma em um Equipamento Tier 2 impecável! Thorgar sorri em paz e se dissipa em luz.',
            finalEffects: {
              costMaterial: { materialId: 'minerio_ferro', quantity: 2 },
              grantRandomEquipment: { tier: 2 },
            },
          },
          {
            id: 'forjar_com_fragmento_fantasma',
            label: 'Entregar 2 Fragmentos Rúnicos para forja imediata gratuita',
            sublabel: 'Requer 2x Fragmento Rúnico • +1 Equipamento Tier 2 pronto!',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'fragmento_runico', quantity: 2 },
            },
            outcomeText:
              'As runas fundem-se no aço etéreo com perfeição absoluta! Vocês recebem um Equipamento Tier 2 recém-temperado.',
            finalEffects: {
              costMaterial: { materialId: 'fragmento_runico', quantity: 2 },
              grantRandomEquipment: { tier: 2 },
            },
          },
          {
            id: 'ouvir_ensinamentos_ferreiro',
            label: 'Ouvir os últimos ensinamentos de forja de Thorgar',
            sublabel: 'Seguro • +1 Receita Desconhecida e +45 XP',
            tone: 'neutral',
            outcomeText:
              'Thorgar desenha no ar o segredo de sua têmpera mais avançada antes de descansar finalmente.',
            finalEffects: {
              grantRecipeId: 'random_unknown',
              xpDelta: 45,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 39. AMPULHETA DO FIM
  // =========================================================================
  {
    id: 'ampulheta_fim',
    title: 'Ampulheta do Fim',
    subtitle: 'Abismo do Vazio • Areia Suspensa',
    icon: 'hourglass',
    accentColor: '#e879f9',
    backdropClass: 'from-fuchsia-950/90 via-purple-950/95 to-slate-950/95',
    isBranching: true,
    biomes: ['abismo'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Monumento Temporal',
        text: 'Uma ampulheta gigantesca flutua sem suporte; seus grãos roxos caem para cima, desafiando a gravidade. Seu núcleo pulsa com energia arcana condensada.',
        choices: [
          {
            id: 'desmontar_nucleo_ampulheta',
            label: 'Desmontar o núcleo central da ampulheta',
            sublabel: 'Arriscado • -12% HP, mas rende +2 Essência Arcana e +1 Acessório Tier 2',
            tone: 'risk',
            outcomeText:
              'O vidro estala liberando uma onda temporal (-12% HP), mas vocês recuperam um Acessório Tier 2 e duas Essências Arcanas puras!',
            finalEffects: {
              hpPercentDelta: -0.12,
              grantMaterial: { materialId: 'essencia_arcana', quantity: 2 },
              grantRandomEquipment: { tier: 2, slot: 'acessorio' },
            },
          },
          {
            id: 'tocar_areia_sombria',
            label: 'Tocar a areia sombria para acelerar o foco da equipe',
            sublabel: 'Temporário • +50% Mana e +15% ATK/MAG apenas na próxima luta',
            tone: 'reward',
            outcomeText:
              'O tempo parece desacelerar ao redor do grupo! A mana se renova e seus golpes ficarão letais no próximo combate.',
            finalEffects: {
              manaPercentDelta: 0.5,
              nextCombatModifier: {
                id: 'aceleracao_ampulheta',
                label: 'Eco Temporal (+15% ATK/MAG apenas no próximo combate)',
                playerAtkMult: 1.15,
              },
            },
          },
          {
            id: 'preservar_ampulheta',
            label: 'Não perturbar o fluxo temporal e apenas observar',
            sublabel: 'Seguro • +45 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês deixam o artefato intacto e seguem adiante com a mente afiada.',
            finalEffects: {
              xpDelta: 45,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 40. CORO DOS PERDIDOS
  // =========================================================================
  {
    id: 'coro_perdidos',
    title: 'Coro dos Perdidos',
    subtitle: 'Abismo do Vazio • Sussurros Etéreos',
    icon: 'music',
    accentColor: '#a855f7',
    backdropClass: 'from-purple-950/95 via-indigo-950/95 to-zinc-950/95',
    isBranching: true,
    biomes: ['abismo'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Vozes do Coro',
        speakerRole: 'Ecos de Antigas Expedições',
        text: 'Dezenas de vozes melancólicas ecoam entre pilares suspensos, prometendo revelar cofres abandonados a quem parar para escutar até o último verso.',
        choices: [
          {
            id: 'contracanto_classe',
            label: '[Curandeiro / Bardo] Entoar um contracanto de paz para libertar os ecos',
            sublabel: 'Exclusivo de Classe • +1 Equipamento Tier 2 e +30% HP restaurado',
            tone: 'class',
            condition: { requiredClasses: ['curandeiro', 'bardo'] },
            outcomeText:
              'O contracanto transforma a dissonância em harmonia luminosa! As vozes agradecem deixando um Equipamento Tier 2 e restaurando o vigor da equipe.',
            finalEffects: {
              grantRandomEquipment: { tier: 2 },
              hpPercentDelta: 0.3,
            },
          },
          {
            id: 'ouvir_vozes_coro',
            label: 'Escutar as vozes até o fim em busca do tesouro',
            sublabel: 'Arriscado • 55% +60 Ouro / 45% combate do Abismo com +60 Ouro e Equipamento Tier 2',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 55,
                outcomeText:
                  'As vozes guiam vocês até um nicho escondido repleto de moedas antigas (+60 Ouro)!',
                effects: {
                  goldDelta: 60,
                },
              },
              {
                weight: 45,
                outcomeText:
                  'Era uma armadilha psíquica! Criaturas do Abismo emergem dos pilares cercando a equipe!',
                effects: {
                  triggerSpecialCombat: {
                    title: 'Ecos Famintos do Abismo',
                    enemies: ['devorador_mentes', 'sombra_rastejante'],
                    difficulty: 'hard',
                    bonusGold: 60,
                    bonusXp: 65,
                    grantRandomEquipmentOnVictory: { tier: 2 },
                  },
                },
              },
            ],
          },
          {
            id: 'tapar_ouvidos_avancar',
            label: 'Tapar os ouvidos e atravessar o corredor rapidamente',
            sublabel: 'Seguro • +30 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês ignoram os sussurros sedutores e mantêm a sanidade intacta para os desafios finais.',
            finalEffects: {
              xpDelta: 30,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 41. PRISIONEIRO DA JAULA DIMENSIONAL
  // =========================================================================
  {
    id: 'jaula_dimensional',
    title: 'Prisioneiro da Jaula Dimensional',
    subtitle: 'Abismo do Vazio • Selo Quebrável',
    icon: 'lock',
    accentColor: '#c084fc',
    backdropClass: 'from-violet-950/95 via-slate-950/95 to-rose-950/95',
    isBranching: true,
    biomes: ['abismo'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Figura Aprisionada',
        speakerRole: 'Prisioneiro das Correntes Violetas',
        text: 'Suspensa sobre o vazio dentro de uma gaiola de energia roxa, uma figura de manto rasgado estende a mão: "Libertem-me antes que Malakor drene o resto da minha essência! Eu lhes darei tudo o que escondi antes de ser capturado!"',
        choices: [
          {
            id: 'quebrar_selo_direto',
            label: 'Quebrar o selo da jaula imediatamente',
            sublabel: '65% Equipamento Tier 2 ou Exclusivo / 35% emboscada do Abismo com alto loot',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 45,
                outcomeText:
                  'O prisioneiro era um explorador real! Aliviado, ele entrega seu melhor equipamento Tier 2 antes de abrir um portal de fuga.',
                effects: {
                  grantRandomEquipment: { tier: 2 },
                  xpDelta: 35,
                },
              },
              {
                weight: 20,
                outcomeText:
                  'Grato pela vida, o prisioneiro entrega uma relíquia raríssima: as Botas do Passo Fantasma!',
                effects: {
                  grantExclusiveItemId: 'botas_passo_fantasma',
                  xpDelta: 35,
                },
              },
              {
                weight: 35,
                outcomeText:
                  'A figura gargalha enquanto sua forma se dissolve em sombras famintas! Era uma armadilha do Vazio!',
                effects: {
                  triggerSpecialCombat: {
                    title: 'Impostor da Jaula Dimensional',
                    enemies: ['sanguessuga_eterea', 'olho_abissal', 'sombra_rastejante'],
                    difficulty: 'elite',
                    bonusGold: 75,
                    bonusXp: 80,
                    grantRandomEquipmentOnVictory: { tier: 2 },
                  },
                },
              },
            ],
          },
          {
            id: 'conversar_avaliar',
            label: 'Conversar primeiro para avaliar se é confiável',
            sublabel: 'Etapa 2 • Permite decidir com mais segurança',
            tone: 'neutral',
            nextNodeId: 'interrogatorio_jaula',
          },
          {
            id: 'ignorar_jaula',
            label: 'Não confiar em nada no Abismo e seguir caminho',
            sublabel: 'Seguro • +30 XP',
            tone: 'neutral',
            outcomeText:
              'Os gritos se apagam atrás de vocês enquanto a equipe avança com prudência.',
            finalEffects: {
              xpDelta: 30,
            },
          },
        ],
      },
      interrogatorio_jaula: {
        id: 'interrogatorio_jaula',
        speaker: 'Figura Aprisionada',
        speakerRole: 'Sob Escrutínio',
        text: 'Você faz perguntas sobre a superfície e sobre as cavernas acima. O prisioneiro responde com detalhes exatos das estradas, mas suas sombras tremem levemente nos cantos da jaula.',
        choices: [
          {
            id: 'libertar_apos_conversa',
            label: 'Libertar o prisioneiro com as armas prontas',
            sublabel: '75% Equipamento Tier 2 + 1 Essência do Vazio / 25% combate',
            tone: 'reward',
            randomOutcomes: [
              {
                weight: 75,
                outcomeText:
                  'Ele cumpre a palavra! Antes de partir, deixa um Equipamento Tier 2 e uma Essência do Vazio para ajudar contra Malakor.',
                effects: {
                  grantRandomEquipment: { tier: 2 },
                  grantMaterial: { materialId: 'essencia_vazio', quantity: 1 },
                },
              },
              {
                weight: 25,
                outcomeText:
                  'Apesar do disfarce convincente, a criatura ataca assim que as barras caem — mas vocês já estavam de guarda erguida!',
                effects: {
                  triggerSpecialCombat: {
                    title: 'Emboscada da Jaula',
                    enemies: ['sanguessuga_eterea', 'olho_abissal'],
                    difficulty: 'hard',
                    bonusGold: 65,
                    bonusXp: 70,
                    grantRandomEquipmentOnVictory: { tier: 2 },
                  },
                },
              },
            ],
          },
          {
            id: 'recuar_apos_conversa',
            label: 'Não arriscar e deixar o selo fechado',
            sublabel: 'Seguro • +35 XP',
            tone: 'neutral',
            outcomeText:
              'Você agradece as informações obtidas e segue viagem sem romper o selo.',
            finalEffects: {
              xpDelta: 35,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 42. BALANÇA DO ABISMO
  // =========================================================================
  {
    id: 'balanca_abismo',
    title: 'Balança do Abismo',
    subtitle: 'Abismo do Vazio • Transmutação Equivalente',
    icon: 'scale',
    accentColor: '#d946ef',
    backdropClass: 'from-fuchsia-950/90 via-slate-950/95 to-purple-950/95',
    isBranching: true,
    biomes: ['abismo'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Altar da Balança',
        text: 'Uma balança colossal de prata escura flutua perfeitamente nivelada sobre um abismo sem fundo. Uma inscrição brilhante anuncia: "Deposite o que sobra em sua mochila e o Vazio devolverá uma forma superior de outro destino."',
        choices: [
          {
            id: 'transmutar_equipamento_mochila',
            label: 'Depositar 1 equipamento sobrando na mochila para transmutação',
            sublabel: 'Requer equipamento na Mochila Privada • Troca por 1 Equipamento Tier 2 aleatório de outro slot!',
            tone: 'reward',
            condition: { requireAnyBagEquipment: true },
            outcomeText:
              'O prato desce em silêncio e o equipamento antigo se dissolve em faíscas magenta — no outro prato surge um Equipamento Tier 2 recém-forjado de outra categoria!',
            finalEffects: {
              transmuteBagEquipment: { targetTier: 2 },
            },
          },
          {
            id: 'oferecer_ouro_balanca',
            label: 'Oferecer 35 Ouro no prato da balança',
            sublabel: '-35 Ouro • +2 Essências do Vazio',
            tone: 'reward',
            condition: { minGold: 35 },
            outcomeText:
              'As moedas desaparecem em fumaça violeta, devolvendo duas Essências do Vazio perfeitamente condensadas.',
            finalEffects: {
              goldDelta: -35,
              grantMaterial: { materialId: 'essencia_vazio', quantity: 2 },
            },
          },
          {
            id: 'recusar_pacto_balanca',
            label: 'Recusar a troca e seguir adiante',
            sublabel: 'Seguro • +30 XP',
            tone: 'neutral',
            outcomeText:
              'A balança permanece imóvel enquanto vocês cruzam a passarela de obsidiana.',
            finalEffects: {
              xpDelta: 30,
            },
          },
        ],
      },
    },
  },
];

