import type { BranchingEvent } from '../../types/events.js';

/**
 * 8 Eventos exclusivos das Cavernas Cristalinas (Ato 2A — biomes: ['cavernas']).
 * Regra estrita: ZERO buffs permanentes.
 */
export const CAVE_EVENTS: BranchingEvent[] = [
  // =========================================================================
  // 19. VEIO DE CRISTAL PULSANTE
  // =========================================================================
  {
    id: 'veio_cristal_pulsante',
    title: 'Veio de Cristal Pulsante',
    subtitle: 'Cavernas Cristalinas • Extração Mineral',
    icon: 'gem',
    accentColor: '#22d3ee',
    backdropClass: 'from-cyan-950/90 via-indigo-950/95 to-slate-950/95',
    isBranching: true,
    biomes: ['cavernas'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Galeria Subterrânea',
        text: 'Uma parede inteira de basalto rasgado brilha com veios espessos de Cristal Abissal vibrando em azul-ciano. A rocha ao redor estala sob pressão — um golpe mal calculado pode provocar estilhaços cortantes.',
        choices: [
          {
            id: 'minerar_precisao_classe',
            label: '[Lanceiro / Berserker] Golpear a linha de fratura com precisão',
            sublabel: 'Exclusivo de Classe • +2 Cristal Abissal e +1 Fragmento Rúnico sem dano',
            tone: 'class',
            condition: { requiredClasses: ['lanceiro', 'berserker'] },
            outcomeText:
              'Um único golpe certeiro na junta mineral desprende duas grandes gemas intactas e um Fragmento Rúnico sem derrubar um único pedregulho!',
            finalEffects: {
              grantMaterials: [
                { materialId: 'cristal_abissal', quantity: 2 },
                { materialId: 'fragmento_runico', quantity: 1 },
              ],
            },
          },
          {
            id: 'minerar_sem_tecnica',
            label: 'Tentar arrancar um cristal grande à força',
            sublabel: 'Arriscado • 55% +1 Cristal Abissal sem dano / 45% estilhaços (-15% HP + 1 Cristal)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 55,
                outcomeText:
                  'Após muito esforço com as armas, um bloco de Cristal Abissal se solta limpo nas suas mãos!',
                effects: {
                  grantMaterial: { materialId: 'cristal_abissal', quantity: 1 },
                },
              },
              {
                weight: 45,
                outcomeText:
                  'A pressão interna explode em estilhaços afiados (-15% HP)! Apesar dos cortes, vocês recolhem um Cristal Abissal valioso.',
                effects: {
                  hpPercentDelta: -0.15,
                  grantMaterial: { materialId: 'cristal_abissal', quantity: 1 },
                },
              },
            ],
          },
          {
            id: 'recolher_lascas_soltas',
            label: 'Recolher apenas as lascas soltas no chão da galeria',
            sublabel: 'Seguro • +2 Minério de Ferro e +15 XP',
            tone: 'neutral',
            outcomeText:
              'Sem arriscar um desabamento, vocês enchem a bolsa com minério metálico já solto aos pés da parede.',
            finalEffects: {
              grantMaterial: { materialId: 'minerio_ferro', quantity: 2 },
              xpDelta: 15,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 20. CARRINHO DE MINA DESGOVERNADO
  // =========================================================================
  {
    id: 'carrinho_mina',
    title: 'Carrinho de Mina Desgovernado',
    subtitle: 'Cavernas Cristalinas • Trilhos Subterrâneos',
    icon: 'zap',
    accentColor: '#38bdf8',
    backdropClass: 'from-slate-900/95 via-cyan-950/90 to-zinc-950/95',
    isBranching: true,
    biomes: ['cavernas'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Entroncamento de Trilhos',
        text: 'Um estrondo metálico ecoa túnel acima! Um carrinho de mina antigo carregado de caixas seladas desce os trilhos em alta velocidade em direção a um desvio com duas alavancas: uma leva à oficina de armas e a outra ao depósito de minérios.',
        choices: [
          {
            id: 'desviar_oficina',
            label: 'Puxar a alavanca para o trilho da oficina',
            sublabel: 'Rápido • O carrinho para no amortecedor revelando +1 Equipamento Tier 2',
            tone: 'reward',
            outcomeText:
              'As faíscas voam quando o carrinho muda de trilho e freia contra sacos de areia na antiga oficina! A caixa principal se abre revelando um equipamento Tier 2 impecável.',
            finalEffects: {
              grantRandomEquipment: { tier: 2 },
            },
          },
          {
            id: 'desviar_deposito',
            label: 'Puxar a alavanca para o trilho do depósito mineral',
            sublabel: 'Seguro • +2 Minério de Ferro e +1 Cristal Abissal',
            tone: 'reward',
            outcomeText:
              'O carrinho entra no ramal do depósito e despeja sua carga mineral em segurança: lingotes puros de ferro e um belo Cristal Abissal!',
            finalEffects: {
              grantMaterials: [
                { materialId: 'minerio_ferro', quantity: 2 },
                { materialId: 'cristal_abissal', quantity: 1 },
              ],
            },
          },
          {
            id: 'deixar_passar',
            label: 'Afastar-se dos trilhos e deixar o carrinho passar',
            sublabel: 'Seguro • +25 XP',
            tone: 'neutral',
            outcomeText:
              'O carrinho passa zunindo e desaparece na escuridão do túnel principal. Vocês seguem ilesos e atentos.',
            finalEffects: {
              xpDelta: 25,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 21. TOCA DO COLECIONADOR CEGO
  // =========================================================================
  {
    id: 'toca_colecionador_cego',
    title: 'Toca do Colecionador Cego',
    subtitle: 'Cavernas Cristalinas • Ermitão das Profundezas',
    icon: 'eye',
    accentColor: '#818cf8',
    backdropClass: 'from-indigo-950/90 via-slate-950/95 to-purple-950/95',
    isBranching: true,
    biomes: ['cavernas'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Orin, o Colecionador',
        speakerRole: 'Ermitão Subterrâneo',
        text: 'Em uma alcova iluminada apenas por fungos azuis, um velho de olhos vendados organiza armaduras e cristais pelo tato. "Ouço passos de quem desceu fundo demais... Trago peças forjadas na rocha viva. O que têm para trocar?"',
        choices: [
          {
            id: 'comprar_armadura_t2',
            label: 'Trocar 40 Ouro por Peitoral ou Calça Tier 2',
            sublabel: '-40 Ouro • Escolher entre Peitoral Tier 2 ou Calça Tier 2',
            tone: 'reward',
            condition: { minGold: 40 },
            nextNodeId: 'escolher_peca',
          },
          {
            id: 'trocar_ferro_nucleo',
            label: 'Trocar 2 Minérios de Ferro por 1 Núcleo de Elite',
            sublabel: 'Requer 2x Minério de Ferro • +1 Núcleo de Elite',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'minerio_ferro', quantity: 2 },
            },
            outcomeText:
              'Orin testa o peso dos lingotes nas mãos e sorri: "Metal honesto. Leve este Núcleo de Elite — vai precisar contra o que dorme lá embaixo."',
            finalEffects: {
              costMaterial: { materialId: 'minerio_ferro', quantity: 2 },
              grantMaterial: { materialId: 'nucleo_elite', quantity: 1 },
            },
          },
          {
            id: 'conversar_receita',
            label: 'Sentar para conversar sobre as antigas forjas das cavernas',
            sublabel: 'Seguro • +1 Receita Desconhecida + 20 XP',
            tone: 'neutral',
            outcomeText:
              'Orin descreve de memória cada dobra e têmpera usada pelos antigos anões mineradores, revelando uma receita perdida para o grupo.',
            finalEffects: {
              grantRecipeId: 'random_unknown',
              xpDelta: 20,
            },
          },
        ],
      },
      escolher_peca: {
        id: 'escolher_peca',
        speaker: 'Orin, o Colecionador',
        speakerRole: 'Seleção de Armadura',
        text: '"Minhas duas melhores peças deste mês estão prontas. Prefere proteção para o torso ou para as pernas?"',
        choices: [
          {
            id: 'pegar_peitoral_t2',
            label: 'Escolher um Peitoral Tier 2 (40 Ouro)',
            sublabel: '-40 Ouro • +1 Peitoral Tier 2 aleatório',
            tone: 'reward',
            condition: { minGold: 40 },
            outcomeText:
              'Orin passa os dedos pelas fivelas uma última vez e entrega o peitoral polido.',
            finalEffects: {
              goldDelta: -40,
              grantRandomEquipment: { tier: 2, slot: 'peitoral' },
            },
          },
          {
            id: 'pegar_calca_t2',
            label: 'Escolher uma Calça Tier 2 (40 Ouro)',
            sublabel: '-40 Ouro • +1 Calça Tier 2 aleatória',
            tone: 'reward',
            condition: { minGold: 40 },
            outcomeText:
              'Você recebe grevas reforçadas perfeitas para absorver os impactos das profundezas.',
            finalEffects: {
              goldDelta: -40,
              grantRandomEquipment: { tier: 2, slot: 'calca' },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 22. LAGO FOSFORESCENTE
  // =========================================================================
  {
    id: 'lago_fosforescente',
    title: 'Lago Fosforescente',
    subtitle: 'Cavernas Cristalinas • Águas Luminescentes',
    icon: 'droplet',
    accentColor: '#06b6d4',
    backdropClass: 'from-cyan-950/90 via-blue-950/95 to-slate-950/95',
    isBranching: true,
    biomes: ['cavernas'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Espelho d’Água Subterrâneo',
        text: 'Um lago subterrâneo irradia luz azul-turquesa tão clara que revela o fundo rochoso a vários metros de profundidade. Um baú reforçado repousa entre corais minerais submersos, mas a água parece gelada e eletricamente carregada.',
        choices: [
          {
            id: 'mergulhar_lago',
            label: 'Mergulhar nas águas geladas rumo ao baú submerso',
            sublabel: '2 etapas • Pode trazer Equipamento Tier 2 (-15% HP) ou voltar com Poções',
            tone: 'risk',
            nextNodeId: 'fundo_lago',
          },
          {
            id: 'engarrafar_agua',
            label: 'Engarrafar a água fosforescente da margem',
            sublabel: 'Seguro • +2 Elixires de Mana',
            tone: 'reward',
            outcomeText:
              'A água concentrada brilha intensamente dentro dos frascos, formando dois Elixires de Mana puros!',
            finalEffects: {
              grantConsumable: { itemId: 'mana_potion', quantity: 2 },
            },
          },
          {
            id: 'testar_magia_classe',
            label: '[Mago / Curandeiro] Canalizar a energia do lago à distância',
            sublabel: 'Exclusivo de Classe • +40% Mana + 1 Essência Arcana + 1 Cristal Abissal',
            tone: 'class',
            condition: { requiredClasses: ['mago', 'curandeiro'] },
            outcomeText:
              'Você traça um círculo arcano sobre a margem! A corrente elétrica responde sem ferir ninguém, restaurando a mana da equipe e condensando cristais mágicos à superfície.',
            finalEffects: {
              manaPercentDelta: 0.4,
              grantMaterials: [
                { materialId: 'essencia_arcana', quantity: 1 },
                { materialId: 'cristal_abissal', quantity: 1 },
              ],
            },
          },
        ],
      },
      fundo_lago: {
        id: 'fundo_lago',
        speaker: 'Narrador',
        speakerRole: 'Fundo do Lago Gelado',
        text: 'O frio corta como lâminas e a pressão aperta o peito! Vocês alcançam o baú preso entre os cristais, enquanto dois frascos vedados flutuam presos na alça lateral.',
        choices: [
          {
            id: 'forcar_bau_fundo',
            label: 'Aguentar o frio extremo e abrir o baú completo',
            sublabel: '-15% HP em todos • +1 Equipamento Tier 2 aleatório',
            tone: 'risk',
            outcomeText:
              'Tremendo ao voltar à superfície (-15% HP), vocês comemoram ao abrir o pano impermeável: um equipamento Tier 2 perfeitamente preservado!',
            finalEffects: {
              hpPercentDelta: -0.15,
              grantRandomEquipment: { tier: 2 },
            },
          },
          {
            id: 'voltar_com_pocoes',
            label: 'Pegar apenas os frascos da alça e subir imediatamente',
            sublabel: 'Seguro • +1 Poção de Vida e +1 Elixir de Mana',
            tone: 'neutral',
            outcomeText:
              'Vocês emergem antes que o frio cause ferimentos, trazendo dois frascos restauradores intactos.',
            finalEffects: {
              grantConsumable: { itemId: 'health_potion', quantity: 1 },
              grantItemId: 'mana_potion',
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 23. ESTÁTUA DO REI MINERADOR
  // =========================================================================
  {
    id: 'estatua_rei_minerador',
    title: 'Estátua do Rei Minerador',
    subtitle: 'Cavernas Cristalinas • Altar de Pedra',
    icon: 'crown',
    accentColor: '#94a3b8',
    backdropClass: 'from-slate-900/95 via-indigo-950/90 to-zinc-950/95',
    isBranching: true,
    biomes: ['cavernas'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Salão do Monumento',
        text: 'Uma estátua colossal de um rei anão empunhando uma picareta domina o salão subterrâneo. Na palma aberta da estátua há um encaixe exato para lingotes de ferro, cercado por inscrições táticas gravadas na base.',
        choices: [
          {
            id: 'encaixar_ferro',
            label: 'Encaixar 1 Minério de Ferro na palma da estátua',
            sublabel: 'Requer 1x Minério de Ferro • +1 Arma Tier 2 e +1 Receita Desconhecida',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'minerio_ferro', quantity: 1 },
            },
            outcomeText:
              'Engrenagens milenares giram sob o pedestal! Um cofre secreto desliza revelando uma Arma Tier 2 reluzente e um rolo de forja real!',
            finalEffects: {
              costMaterial: { materialId: 'minerio_ferro', quantity: 1 },
              grantRandomEquipment: { tier: 2, slot: 'arma' },
              grantRecipeId: 'random_unknown',
            },
          },
          {
            id: 'inspecionar_inscricoes',
            label: 'Estudar as inscrições defensivas gravadas no pedestal',
            sublabel: 'Seguro • +35 XP e +20% DEF apenas na próxima luta',
            tone: 'neutral',
            outcomeText:
              'Os antigos relatos ensinam como posicionar escudos contra criaturas subterrâneas. A equipe ganha clareza e postura defensiva para o próximo combate!',
            finalEffects: {
              xpDelta: 35,
              nextCombatModifier: {
                id: 'muralha_rei_minerador',
                label: 'Postura do Rei Minerador (+20% DEF apenas na próxima luta)',
                playerDefMult: 1.2,
              },
            },
          },
          {
            id: 'recolher_oferendas_antigas',
            label: 'Recolher moedas antigas caídas ao pé do monumento',
            sublabel: 'Seguro • +25 Ouro',
            tone: 'neutral',
            outcomeText:
              'Vocês juntam moedas cuneiformes antigas ainda aceitas pelos mercadores da superfície.',
            finalEffects: {
              goldDelta: 25,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 24. CASULOS NO TETO DA GRUTA
  // =========================================================================
  {
    id: 'casulos_teto',
    title: 'Casulos no Teto da Gruta',
    subtitle: 'Cavernas Cristalinas • Teias Cristalinas',
    icon: 'bug',
    accentColor: '#a855f7',
    backdropClass: 'from-purple-950/90 via-slate-950/95 to-cyan-950/95',
    isBranching: true,
    biomes: ['cavernas'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Abóbada de Teias',
        text: 'Dezenas de casulos translúcidos pendem das estalactites acima. Dentro de um deles cintila uma armadura de viajante e uma bolsa de moedas, mas o fio de seda cristalina vibra ao menor toque.',
        choices: [
          {
            id: 'cortar_cordas_classe',
            label: '[Ladino / Arqueira] Cortar os fios exatos sem vibrar a teia principal',
            sublabel: 'Exclusivo de Classe • +1 Equipamento Tier 2 e +25 Ouro sem combate',
            tone: 'class',
            condition: { requiredClasses: ['ladino', 'arqueira'] },
            outcomeText:
              'Um disparo e um corte silencioso soltam o casulo direto nos seus braços sem acordar o ninho acima! Vocês resgatam um equipamento Tier 2 e 25 moedas.',
            finalEffects: {
              grantRandomEquipment: { tier: 2 },
              goldDelta: 25,
            },
          },
          {
            id: 'queimar_teias',
            label: 'Queimar os casulos baixos com uma tocha',
            sublabel: 'Seguro • Destrói o equipamento, mas rende +2 Tecido Sombrio e +15 XP',
            tone: 'neutral',
            outcomeText:
              'As chamas consomem os fios rapidamente e afastam as aranhas. O equipamento lá dentro derrete, mas vocês recolhem fibras resistentes de Tecido Sombrio.',
            finalEffects: {
              grantMaterial: { materialId: 'tecido_sombrio', quantity: 2 },
              xpDelta: 15,
            },
          },
          {
            id: 'puxar_forca_casulo',
            label: 'Puxar o casulo à força e encarar o que descer do teto!',
            sublabel: 'Combate Especial • Aranhas de Cristal -> Equipamento Tier 2 + 45 Ouro + 55 XP',
            tone: 'combat',
            outcomeText:
              'A teia inteira treme! Duas Aranhas de Cristal descem deslizando pelos fios com presas brilhantes!',
            finalEffects: {
              triggerSpecialCombat: {
                title: 'Ninho das Aranhas de Cristal',
                enemies: ['aranha_cristal', 'aranha_cristal'],
                difficulty: 'hard',
                bonusGold: 45,
                bonusXp: 55,
                grantRandomEquipmentOnVictory: { tier: 2 },
              },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 25. A GRUTA DOS ECOS
  // =========================================================================
  {
    id: 'gruta_ecos',
    title: 'A Gruta dos Ecos',
    subtitle: 'Cavernas Cristalinas • Câmara Acústica',
    icon: 'music',
    accentColor: '#c084fc',
    backdropClass: 'from-violet-950/90 via-indigo-950/95 to-slate-950/95',
    isBranching: true,
    biomes: ['cavernas'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Câmara Ressonante',
        text: 'Cada passo ecoa sete vezes em harmonia perfeita dentro desta cúpula natural cravejada de cristais. Uma rachadura estreita na parede vibra como se escondesse uma câmara selada por som.',
        choices: [
          {
            id: 'melodia_bardo',
            label: '[Bardo] Tocar uma sequência harmônica para ressoar os cristais',
            sublabel: 'Exclusivo de Classe • +1 Acessório Tier 2 e +1 Cristal Abissal',
            tone: 'class',
            condition: { requiredClasses: ['bardo'] },
            outcomeText:
              'Os cristais respondem em coro luminoso e a fenda se abre sem esforço! No nicho oculto repousavam um Acessório Tier 2 e um Cristal Abissal perfeito.',
            finalEffects: {
              grantRandomEquipment: { tier: 2, slot: 'acessorio' },
              grantMaterial: { materialId: 'cristal_abissal', quantity: 1 },
            },
          },
          {
            id: 'explorar_escuro',
            label: 'Explorar os desvios escuros da gruta',
            sublabel: 'Arriscado • 60% baú com Equipamento Tier 2 / 40% combate de caverna',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 60,
                outcomeText:
                  'Seguindo o reflexo fraco das tochas, vocês encontram uma caixa esquecida contendo um equipamento Tier 2!',
                effects: {
                  grantRandomEquipment: { tier: 2 },
                },
              },
              {
                weight: 40,
                outcomeText:
                  'O eco dos passos desperta predadores escondidos nas sombras! Preparem-se para lutar!',
                effects: {
                  triggerSpecialCombat: {
                    title: 'Emboscada na Gruta dos Ecos',
                    enemies: ['morcego_sonico', 'fungo_esporifero'],
                    difficulty: 'hard',
                    bonusGold: 40,
                    bonusXp: 50,
                    grantRandomEquipmentOnVictory: { tier: 2 },
                  },
                },
              },
            ],
          },
          {
            id: 'descansar_gruta',
            label: 'Descansar sob a vibração serena dos cristais',
            sublabel: 'Seguro • Restaura +45% Mana e +15% HP da equipe',
            tone: 'reward',
            outcomeText:
              'O zumbido suave realinha o foco mágico de toda a equipe, recuperando grande parte da mana.',
            finalEffects: {
              manaPercentDelta: 0.45,
              hpPercentDelta: 0.15,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 26. MINERADORES SOTERRADOS
  // =========================================================================
  {
    id: 'mineradores_soterrados',
    title: 'Mineradores Soterrados',
    subtitle: 'Cavernas Cristalinas • Pedido de Socorro',
    icon: 'users',
    accentColor: '#f59e0b',
    backdropClass: 'from-stone-900/95 via-cyan-950/90 to-slate-950/95',
    isBranching: true,
    biomes: ['cavernas'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Mestre Borin',
        speakerRole: 'Chefe dos Mineradores',
        text: 'Vozes abafadas vêm detrás de um desmoronamento recente! Por uma fresta estreita, olhos cansados suplicam ajuda: "Estamos presos aqui há meio dia! Se puderem remover as pedras ou ao menos passar uma poção pela fresta, pagamos com tudo que extraímos!"',
        choices: [
          {
            id: 'remover_escombros',
            label: 'Remover os escombros pesados em conjunto para libertá-los',
            sublabel: '-10% HP em todos • +1 Equipamento Tier 2 + 1 Receita Desconhecida',
            tone: 'reward',
            outcomeText:
              'Com esforço extenuante e alguns cortes nas mãos (-10% HP), vocês abrem passagem! Emocionados, os mineradores presenteiam o grupo com um equipamento Tier 2 e uma receita de forja subterrânea!',
            finalEffects: {
              hpPercentDelta: -0.1,
              grantRandomEquipment: { tier: 2 },
              grantRecipeId: 'random_unknown',
            },
          },
          {
            id: 'passar_pocao',
            label: 'Passar 1 Poção de Vida pela fresta para mantê-los firmes',
            sublabel: 'Requer Poção de Vida • +2 Cristal Abissal e +40 Ouro',
            tone: 'reward',
            condition: { requiredConsumableId: 'health_potion' },
            outcomeText:
              'Os mineradores agradecem aliviados: "Isso nos mantém vivos até a equipe de resgate chegar!" Pela mesma fresta, eles empurram dois Cristais Abissais e 40 moedas de ouro.',
            finalEffects: {
              grantMaterial: { materialId: 'cristal_abissal', quantity: 2 },
              goldDelta: 40,
            },
          },
          {
            id: 'seguir_viagem_mineradores',
            label: 'Prometer avisar a superfície e seguir viagem',
            sublabel: 'Sem risco • +10 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês marcam a galeria no mapa para futuras equipes e continuam a descida pelas cavernas.',
            finalEffects: {
              xpDelta: 10,
            },
          },
        ],
      },
    },
  },
];

