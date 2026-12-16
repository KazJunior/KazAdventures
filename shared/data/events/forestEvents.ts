import type { BranchingEvent } from '../../types/events.js';

/**
 * 8 Eventos exclusivos da Floresta (Ato 1 — biomes: ['floresta']).
 * Regra estrita: ZERO buffs permanentes.
 */
export const FOREST_EVENTS: BranchingEvent[] = [
  // =========================================================================
  // 11. NINHO NA COPA DAS ÁRVORES
  // =========================================================================
  {
    id: 'ninho_copa_arvores',
    title: 'Ninho na Copa das Árvores',
    subtitle: 'Floresta Ancestral • Tesouro nas Alturas',
    icon: 'feather',
    accentColor: '#22c55e',
    backdropClass: 'from-emerald-950/90 via-slate-950/95 to-green-950/95',
    isBranching: true,
    biomes: ['floresta'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Clareira Alta',
        text: 'No topo de um carvalho centenário, um ninho enorme entrelaçado com fios brilhantes reluz sob o sol filtrado pelas folhas. Penas luminosas e objetos metálicos despontam da borda, mas ramos espinhosos guardam a subida.',
        choices: [
          {
            id: 'escalar_classe',
            label: '[Arqueira / Ladino] Escalar silenciosamente até a copa',
            sublabel: 'Exclusivo de Classe • +1 Acessório Tier 1 e +2 Pó Feérico',
            tone: 'class',
            condition: { requiredClasses: ['arqueira', 'ladino'] },
            outcomeText:
              'Saltando de galho em galho com agilidade impecável, você alcança o ninho sem acordar os predadores da copa e retorna com um acessório brilhante e punhados de Pó Feérico!',
            finalEffects: {
              grantRandomEquipment: { tier: 1, slot: 'acessorio' },
              grantMaterial: { materialId: 'po_feerico', quantity: 2 },
            },
          },
          {
            id: 'derrubar_galho',
            label: 'Derrubar o galho com pedras e cordas',
            sublabel: 'Combate da Floresta • Loot bônus: +35 Ouro, +40 XP e Equipamento Tier 1',
            tone: 'combat',
            outcomeText:
              'O galho despenca com um estrondo ensurdecedor! Criaturas territoriais da mata surgem imediatamente para defender o território!',
            finalEffects: {
              triggerSpecialCombat: {
                title: 'Guardiões da Copa',
                enemies: ['fada_ilusoria', 'lobo_musgoso'],
                difficulty: 'hard',
                bonusGold: 35,
                bonusXp: 40,
                grantRandomEquipmentOnVictory: { tier: 1 },
              },
            },
          },
          {
            id: 'recolher_penas_chao',
            label: 'Recolher apenas as penas e peles caídas no chão',
            sublabel: 'Seguro • +2 Couro Rústico e +20 XP',
            tone: 'neutral',
            outcomeText:
              'Sem perturbar o alto da árvore, vocês recolhem couros bem preservados e rastros úteis na base do tronco.',
            finalEffects: {
              grantMaterial: { materialId: 'couro_rustico', quantity: 2 },
              xpDelta: 20,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 12. CABANA DO LENHADOR DESAPARECIDO
  // =========================================================================
  {
    id: 'cabana_lenhador',
    title: 'Cabana do Lenhador Desaparecido',
    subtitle: 'Floresta Ancestral • Oficina Abandonada',
    icon: 'home',
    accentColor: '#d97706',
    backdropClass: 'from-amber-950/90 via-stone-950/95 to-emerald-950/95',
    isBranching: true,
    biomes: ['floresta'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Cabana de Troncos',
        text: 'Uma cabana de madeira robusta surge entre samambaias altas. A porta está encostada, uma bancada de ferramentas cheira a óleo de afiar e um diário aberto repousa sobre a mesa ao lado de uma lareira apagada.',
        choices: [
          {
            id: 'investigar_oficina',
            label: 'Investigar a oficina nos fundos da cabana',
            sublabel: '60% Arma Tier 1 pronta / 40% +3 Minério de Ferro',
            tone: 'reward',
            randomOutcomes: [
              {
                weight: 60,
                outcomeText:
                  'Sob um pano oleado na bancada repousa uma arma bem equilibrada, afiada e pronta para entrar em combate!',
                effects: {
                  grantRandomEquipment: { tier: 1, slot: 'arma' },
                },
              },
              {
                weight: 40,
                outcomeText:
                  'As armas já foram levadas, mas o estoque de ferro bruto do lenhador continua intacto debaixo da bigorna.',
                effects: {
                  grantMaterial: { materialId: 'minerio_ferro', quantity: 3 },
                },
              },
            ],
          },
          {
            id: 'ler_diario',
            label: 'Ler o diário aberto sobre a mesa',
            sublabel: 'Seguro • +1 Receita Desconhecida + 25 XP',
            tone: 'neutral',
            outcomeText:
              'As páginas descrevem o avanço das raízes sombrias pela mata e trazem no verso um esquema completo de forja desenhado à carvão!',
            finalEffects: {
              grantRecipeId: 'random_unknown',
              xpDelta: 25,
            },
          },
          {
            id: 'descansar_cabana',
            label: 'Trancar a porta e descansar um pouco no abrigo',
            sublabel: 'Seguro • Restaura +25% HP da equipe',
            tone: 'reward',
            outcomeText:
              'Longe da umidade da mata, a equipe troca curativos e recupera o fôlego com tranquilidade.',
            finalEffects: {
              hpPercentDelta: 0.25,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 13. CÍRCULO DE COGUMELOS
  // =========================================================================
  {
    id: 'circulo_cogumelos',
    title: 'Círculo de Cogumelos',
    subtitle: 'Floresta Ancestral • Anel Feérico',
    icon: 'sparkles',
    accentColor: '#34d399',
    backdropClass: 'from-teal-950/90 via-emerald-950/95 to-slate-950/95',
    isBranching: true,
    biomes: ['floresta'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Clareira Luminescente',
        text: 'Cogumelos azul-esverdeados formam um círculo perfeito sobre o musgo macio. Uma melodia quase inaudível vibra no ar, e esporos cintilantes flutuam como vaga-lumes ao redor do anel.',
        choices: [
          {
            id: 'harmonizar_bardo',
            label: '[Bardo] Acompanhar a melodia feérica com seu instrumento',
            sublabel: 'Exclusivo de Classe • +2 Pó Feérico e +1 Acessório Tier 1',
            tone: 'class',
            condition: { requiredClasses: ['bardo'] },
            outcomeText:
              'Suas notas entram em ressonância perfeita com o anel! Pequenas luzes dançam ao redor do grupo e depositam um acessório encantado e Pó Feérico reluzente aos seus pés.',
            finalEffects: {
              grantMaterial: { materialId: 'po_feerico', quantity: 2 },
              grantRandomEquipment: { tier: 1, slot: 'acessorio' },
            },
          },
          {
            id: 'colher_cogumelos',
            label: 'Colher os cogumelos luminosos para preparo rápido',
            sublabel: 'Arriscado • 65% +2 Poções / 35% esporos tóxicos (-12% HP + 1 Poção)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 65,
                outcomeText:
                  'Os chapéus se soltam sem romper os esporos! Vocês preparam rapidamente duas poções restauradoras.',
                effects: {
                  grantConsumable: { itemId: 'health_potion', quantity: 1 },
                  grantItemId: 'mana_potion',
                },
              },
              {
                weight: 35,
                outcomeText:
                  'Ao cortar o caule, uma nuvem roxa explode sobre o grupo (-12% HP)! Ainda assim, vocês aproveitam o extrato restante para encher uma poção.',
                effects: {
                  hpPercentDelta: -0.12,
                  grantConsumable: { itemId: 'health_potion', quantity: 1 },
                },
              },
            ],
          },
          {
            id: 'contornar_com_respeito',
            label: 'Contornar o círculo sem pisar dentro do anel',
            sublabel: 'Seguro • +20 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês respeitam as antigas tradições da floresta. A brisa sopra suave às suas costas enquanto retomam a trilha.',
            finalEffects: {
              xpDelta: 20,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 14. POÇO COBERTO DE MUSGO
  // =========================================================================
  {
    id: 'poco_musgo',
    title: 'Poço Coberto de Musgo',
    subtitle: 'Floresta Ancestral • Águas Antigas',
    icon: 'droplet',
    accentColor: '#06b6d4',
    backdropClass: 'from-cyan-950/90 via-emerald-950/95 to-slate-950/95',
    isBranching: true,
    biomes: ['floresta'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Poço de Pedra',
        text: 'Um poço circular coberto de hera e musgo guarda água cristalina lá no fundo. Uma corda gasta ainda está amarrada na roldana, e algo metálico reflete a luz em uma saliência a meio caminho da descida.',
        choices: [
          {
            id: 'jogar_moedas',
            label: 'Jogar 15 moedas de ouro no poço como oferenda',
            sublabel: '-15 Ouro • 70% Equipamento Tier 1 / 30% +2 Fragmentos Rúnicos',
            tone: 'reward',
            condition: { minGold: 15 },
            randomOutcomes: [
              {
                weight: 70,
                outcomeText:
                  'A água borbulha em luz azulada e o balde sobe sozinho trazendo um equipamento intacto envolto em algas prateadas!',
                effects: {
                  goldDelta: -15,
                  grantRandomEquipment: { tier: 1 },
                },
              },
              {
                weight: 30,
                outcomeText:
                  'As moedas afundam emitindo um brilho rúnico; na borda de pedra surgem dois Fragmentos Rúnicos perfeitamente lapidados!',
                effects: {
                  goldDelta: -15,
                  grantMaterial: { materialId: 'fragmento_runico', quantity: 2 },
                },
              },
            ],
          },
          {
            id: 'descer_corda',
            label: 'Descer pela corda até a saliência interna',
            sublabel: '2 etapas • Baú com Calça ou Bota Tier 1 lá embaixo',
            tone: 'risk',
            nextNodeId: 'saliencia_poco',
          },
          {
            id: 'beber_agua_poco',
            label: 'Puxar um balde de água límpida e beber',
            sublabel: 'Seguro • Restaura +25% Mana da equipe',
            tone: 'neutral',
            outcomeText:
              'A água gelada revigora a mente de toda a expedição, restaurando a reserva arcana.',
            finalEffects: {
              manaPercentDelta: 0.25,
            },
          },
        ],
      },
      saliencia_poco: {
        id: 'saliencia_poco',
        speaker: 'Narrador',
        speakerRole: 'Interior do Poço',
        text: 'A corda estala sob o peso, mas vocês alcançam o nicho úmido na parede de pedra! Há um pequeno baú enferrujado contendo botas e calças de viagem, porém a corda parece prestes a arrebentar se demorarem.',
        choices: [
          {
            id: 'pegar_bota_poco',
            label: 'Agarrar as Botas do baú e subir rápido',
            sublabel: '75% sem dano / 25% arranhões (-10% HP) • +1 Bota Tier 1',
            tone: 'reward',
            randomOutcomes: [
              {
                weight: 75,
                outcomeText:
                  'Vocês içam as botas e sobem antes que o nó ceda! Um ótimo reforço para a marcha.',
                effects: {
                  grantRandomEquipment: { tier: 1, slot: 'bota' },
                },
              },
              {
                weight: 25,
                outcomeText:
                  'A corda escapa nos últimos metros e vocês ralam os braços nas pedras (-10% HP), mas saem com as botas em mãos!',
                effects: {
                  hpPercentDelta: -0.1,
                  grantRandomEquipment: { tier: 1, slot: 'bota' },
                },
              },
            ],
          },
          {
            id: 'pegar_calca_poco',
            label: 'Agarrar a Calça reforçada do baú e subir rápido',
            sublabel: '75% sem dano / 25% arranhões (-10% HP) • +1 Calça Tier 1',
            tone: 'reward',
            randomOutcomes: [
              {
                weight: 75,
                outcomeText:
                  'Subida limpa e segura! A calça reforçada está seca e pronta para equipar.',
                effects: {
                  grantRandomEquipment: { tier: 1, slot: 'calca' },
                },
              },
              {
                weight: 25,
                outcomeText:
                  'Um degrau de pedra solta faz vocês escorregarem (-10% HP), mas a calça reforçada é resgatada sem um rasgo.',
                effects: {
                  hpPercentDelta: -0.1,
                  grantRandomEquipment: { tier: 1, slot: 'calca' },
                },
              },
            ],
          },
          {
            id: 'recuar_poco',
            label: 'Não arriscar a corda e subir de mãos vazias',
            sublabel: 'Seguro • +15 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês sobem com cautela antes que a corda ceda, preferindo preservar a equipe inteira.',
            finalEffects: {
              xpDelta: 15,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 15. CAÇADOR NA ARMADILHA
  // =========================================================================
  {
    id: 'cacador_armadilha',
    title: 'Caçador na Armadilha',
    subtitle: 'Floresta Ancestral • Resgate ou Ganância',
    icon: 'footprints',
    accentColor: '#84cc16',
    backdropClass: 'from-lime-950/90 via-slate-950/95 to-stone-950/95',
    isBranching: true,
    biomes: ['floresta'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Garrick, o Caçador',
        speakerRole: 'Batedor Preso',
        text: 'Um caçador está com a bota presa em uma armadilha de urso enferrujada à margem da trilha. "Ei! Por favor, me ajudem a abrir essas presas de ferro antes que os lobos sintam o cheiro de sangue! Posso recompensar vocês!"',
        choices: [
          {
            id: 'ajudar_cacador',
            label: 'Abrir a armadilha e ajudar o caçador a se levantar',
            sublabel: 'Altruísmo • Escolher entre Botas do Caçador ou Receita Desconhecida + 25 XP',
            tone: 'reward',
            nextNodeId: 'gratidao_cacador',
          },
          {
            id: 'exigir_pagamento',
            label: 'Exigir pagamento adiantado antes de soltá-lo',
            sublabel: 'Negócio duro • +30 Ouro e +2 Presas Afiadas',
            tone: 'neutral',
            outcomeText:
              'Garrick range os dentes, joga a bolsa de moedas e presas de caça no chão e vocês abrem a armadilha. Ele manca para longe sem olhar para trás.',
            finalEffects: {
              goldDelta: 30,
              grantMaterial: { materialId: 'presa_afiada', quantity: 2 },
            },
          },
          {
            id: 'saquear_mochila',
            label: 'Aproveitar que ele está preso e saquear sua mochila',
            sublabel: 'Cruel • +25 Ouro, +2 Couro Rústico e +1 Poção de Vida',
            tone: 'risk',
            outcomeText:
              'Ignorando os protestos do caçador, vocês esvaziam a mochila caída ao lado dele e seguem viagem mais abastecidos — porém com a consciência pesada.',
            finalEffects: {
              goldDelta: 25,
              grantMaterial: { materialId: 'couro_rustico', quantity: 2 },
              grantConsumable: { itemId: 'health_potion', quantity: 1 },
              setStoryFlag: { key: 'cacador_saqueado', value: true },
            },
          },
        ],
      },
      gratidao_cacador: {
        id: 'gratidao_cacador',
        speaker: 'Garrick, o Caçador',
        speakerRole: 'Grato pelo Resgate',
        text: 'Livre das garras de ferro, Garrick amarra uma atadura e abre seu alforje com um sorriso sincero: "Vocês salvaram minha pele! Escolham o que for mais útil para a expedição: meu par reserva de Botas do Caçador ou um diagrama de forja que encontrei nas ruínas."',
        choices: [
          {
            id: 'receber_botas_cacador',
            label: 'Aceitar as Botas do Caçador',
            sublabel: '+Botas do Caçador (Tier 1) + 25 XP',
            tone: 'reward',
            outcomeText:
              'Garrick entrega as botas de couro leve perfeitamente ajustadas e deseja boa caçada pela floresta!',
            finalEffects: {
              grantEquipmentItemId: 'botas_cacador',
              xpDelta: 25,
            },
          },
          {
            id: 'receber_receita_cacador',
            label: 'Aceitar o diagrama de forja desconhecido',
            sublabel: '+1 Receita Desconhecida + 25 XP',
            tone: 'reward',
            outcomeText:
              'Você guarda o pergaminho no grimório da equipe. Garrick acena agradecido antes de desaparecer entre as árvores.',
            finalEffects: {
              grantRecipeId: 'random_unknown',
              xpDelta: 25,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 16. COLMEIA GIGANTE
  // =========================================================================
  {
    id: 'colmeia_gigante',
    title: 'Colmeia Gigante',
    subtitle: 'Floresta Ancestral • Mel Dourado',
    icon: 'flame',
    accentColor: '#f59e0b',
    backdropClass: 'from-amber-950/90 via-yellow-950/90 to-slate-950/95',
    isBranching: true,
    biomes: ['floresta'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Tronco Oco',
        text: 'Uma colmeia colossal pende de um galho baixo, gotejando mel espesso com propriedades restauradoras. Um enxame agitado de vespas gigantes patrulha a entrada.',
        choices: [
          {
            id: 'fumaca_classe',
            label: '[Alquimista / Mago] Usar fumaça calmante para adormecer o enxame',
            sublabel: 'Exclusivo de Classe • +2 Poções de Vida e +1 Elixir de Mana sem dano',
            tone: 'class',
            condition: { requiredClasses: ['alquimista', 'mago'] },
            outcomeText:
              'Uma névoa aromática envolve a colmeia e acalma instantaneamente as vespas. Vocês colhem o mel puro e preparam três frascos restauradores de primeira qualidade!',
            finalEffects: {
              grantConsumable: { itemId: 'health_potion', quantity: 2 },
              grantItemId: 'mana_potion',
            },
          },
          {
            id: 'arrancar_favo',
            label: 'Arrancar um grande favo na corrida',
            sublabel: 'Doloroso • -15% HP, mas rende +2 Poções de Vida e +25 Ouro',
            tone: 'risk',
            outcomeText:
              'As ferroadas ardem enquanto vocês correm pela mata (-15% HP), mas o mel dourado rende duas poções frescas e âmbar valioso preso à cera!',
            finalEffects: {
              hpPercentDelta: -0.15,
              grantConsumable: { itemId: 'health_potion', quantity: 2 },
              goldDelta: 25,
            },
          },
          {
            id: 'evitar_arvore',
            label: 'Evitar a árvore e contornar em silêncio',
            sublabel: 'Seguro • +10 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês passam longe do zumbido furioso, preservando energia para os combates adiante.',
            finalEffects: {
              xpDelta: 10,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 17. PEDRA RÚNICA MUSGOSA
  // =========================================================================
  {
    id: 'pedra_runica_musgosa',
    title: 'Pedra Rúnica Musgosa',
    subtitle: 'Floresta Ancestral • Monólito Silvestre',
    icon: 'gem',
    accentColor: '#14b8a6',
    backdropClass: 'from-teal-950/90 via-slate-950/95 to-emerald-950/95',
    isBranching: true,
    biomes: ['floresta'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Monólito Antigo',
        text: 'Um obelisco coberto de musgo verde-escuro pulsa suavemente com glifos turquesa. Na base há um pequeno receptáculo de oferendas esculpido em pedra.',
        choices: [
          {
            id: 'oferecer_couro',
            label: 'Oferecer 2 Couros Rústicos no altar do monólito',
            sublabel: 'Requer 2x Couro Rústico • +2 Fragmentos Rúnicos',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'couro_rustico', quantity: 2 },
            },
            outcomeText:
              'A pedra absorve a oferenda em um clarão esmeralda e cristaliza dois Fragmentos Rúnicos reluzentes sobre o pedestal!',
            finalEffects: {
              costMaterial: { materialId: 'couro_rustico', quantity: 2 },
              grantMaterial: { materialId: 'fragmento_runico', quantity: 2 },
            },
          },
          {
            id: 'oferecer_ferro',
            label: 'Oferecer 2 Minérios de Ferro no altar do monólito',
            sublabel: 'Requer 2x Minério de Ferro • +2 Fragmentos Rúnicos',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'minerio_ferro', quantity: 2 },
            },
            outcomeText:
              'Os lingotes se dissolvem em faíscas turquesa, deixando para trás dois Fragmentos Rúnicos de alta pureza!',
            finalEffects: {
              costMaterial: { materialId: 'minerio_ferro', quantity: 2 },
              grantMaterial: { materialId: 'fragmento_runico', quantity: 2 },
            },
          },
          {
            id: 'meditar_pedra',
            label: 'Meditar diante das runas brilhantes',
            sublabel: 'Seguro • +40% Mana e +15% DEF/RES apenas na próxima luta',
            tone: 'neutral',
            outcomeText:
              'A energia rúnica acalma a mente da equipe e tece uma película protetora temporária que durará até o fim do próximo confronto.',
            finalEffects: {
              manaPercentDelta: 0.4,
              nextCombatModifier: {
                id: 'protecao_monolito_res',
                label: 'Égide Rúnica (+15% DEF/RES apenas no próximo combate)',
                playerDefMult: 1.15,
              },
            },
          },
          {
            id: 'raspar_musgo',
            label: 'Raspar o musgo cristalizado da base',
            sublabel: 'Seguro • +2 materiais silvestres aleatórios',
            tone: 'neutral',
            randomOutcomes: [
              {
                weight: 50,
                outcomeText:
                  'Sob o musgo você recolhe punhados de Pó Feérico condensado!',
                effects: {
                  grantMaterial: { materialId: 'po_feerico', quantity: 2 },
                },
              },
              {
                weight: 50,
                outcomeText:
                  'Entre as fendas da pedra havia lascas de Casca Ancestral petrificada!',
                effects: {
                  grantMaterial: { materialId: 'casca_ancestral', quantity: 1 },
                  xpDelta: 15,
                },
              },
            ],
          },
        ],
      },
    },
  },

  // =========================================================================
  // 18. SAQUEADORES NA CLAREIRA
  // =========================================================================
  {
    id: 'saqueadores_clareira',
    title: 'Saqueadores na Clareira',
    subtitle: 'Floresta Ancestral • Emboscada ou Acordo',
    icon: 'swords',
    accentColor: '#ef4444',
    backdropClass: 'from-rose-950/90 via-stone-950/95 to-emerald-950/95',
    isBranching: true,
    biomes: ['floresta'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Borda da Clareira',
        text: 'Um bando de saqueadores acompanhados de um lobo adestrado divide suprimentos roubados em torno de uma carroça pequena. Vocês têm a vantagem do terreno alto e podem decidir como agir.',
        choices: [
          {
            id: 'emboscar_saqueadores',
            label: 'Emboscar os saqueadores de surpresa!',
            sublabel: 'Combate Especial • Equipamento Tier 1 + materiais + 40 Ouro + 45 XP',
            tone: 'combat',
            outcomeText:
              'Vocês descem a encosta de surpresa! Os saqueadores largam os sacos e avançam para defender o espólio!',
            finalEffects: {
              grantMaterials: [
                { materialId: 'couro_rustico', quantity: 1 },
                { materialId: 'presa_afiada', quantity: 1 },
              ],
              triggerSpecialCombat: {
                title: 'Bando da Clareira',
                enemies: ['lobo_musgoso', 'rato_clareira', 'brotinho_carnivoro'],
                difficulty: 'hard',
                bonusGold: 40,
                bonusXp: 45,
                grantRandomEquipmentOnVictory: { tier: 1 },
              },
            },
          },
          {
            id: 'negociar_saqueadores',
            label: 'Aproximar-se e negociar suprimentos por 20 Ouro',
            sublabel: '-20 Ouro • +1 Poção de Vida, +1 Elixir de Mana e +2 Couro Rústico',
            tone: 'neutral',
            condition: { minGold: 20 },
            outcomeText:
              'O líder do bando ri ao ver as moedas: "Ouro sem derramar sangue é o melhor negócio!" Ele entrega poções frescas e dois fardos de couro.',
            finalEffects: {
              goldDelta: -20,
              grantConsumable: { itemId: 'health_potion', quantity: 1 },
              grantItemId: 'mana_potion',
              grantMaterial: { materialId: 'couro_rustico', quantity: 2 },
            },
          },
          {
            id: 'passar_furtivo',
            label: 'Contornar a clareira em silêncio absoluto',
            sublabel: 'Seguro • Sem combate (+15 XP)',
            tone: 'neutral',
            outcomeText:
              'Aproveitando a folhagem densa, vocês cruzam a borda da clareira sem disparar nenhum alarme.',
            finalEffects: {
              xpDelta: 15,
            },
          },
        ],
      },
    },
  },
];

