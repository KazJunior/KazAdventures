import type { BranchingEvent } from '../../types/events.js';

/**
 * 8 Eventos exclusivos do Deserto Solar (Ato 2B — biomes: ['deserto']).
 * Regra estrita: ZERO buffs permanentes.
 */
export const DESERT_EVENTS: BranchingEvent[] = [
  // =========================================================================
  // 27. OÁSIS SOB O SOL ESCALDANTE
  // =========================================================================
  {
    id: 'oasis_miragem',
    title: 'Oásis Sob o Sol Escaldante',
    subtitle: 'Deserto Solar • Ilusão ou Refúgio',
    icon: 'droplet',
    accentColor: '#f59e0b',
    backdropClass: 'from-amber-950/90 via-yellow-950/90 to-slate-950/95',
    isBranching: true,
    biomes: ['deserto'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Dunas Brilhantes',
        text: 'Entre ondas de calor intenso surge uma lagoa azul cercada por palmeiras verdes. O reflexo da água parece trêmulo demais para ser natural, mas a sede aperta a garganta de toda a expedição.',
        choices: [
          {
            id: 'dissipar_ilusao_classe',
            label: '[Mago / Curandeiro] Dissipar a miragem com pulso arcano',
            sublabel: 'Exclusivo de Classe • Revela baú oculto com Botas ou Acessório Tier 2',
            tone: 'class',
            condition: { requiredClasses: ['mago', 'curandeiro'] },
            randomOutcomes: [
              {
                weight: 50,
                outcomeText:
                  'A ilusão se desfaz em poeira dourada revelando um cofre enterrado na areia com um par de Botas Tier 2 intacto!',
                effects: {
                  grantRandomEquipment: { tier: 2, slot: 'bota' },
                  grantMaterial: { materialId: 'areia_dourada', quantity: 1 },
                },
              },
              {
                weight: 50,
                outcomeText:
                  'O véu mágico se rompe revelando um relicário solar com um Acessório Tier 2 e Areia Dourada!',
                effects: {
                  grantRandomEquipment: { tier: 2, slot: 'acessorio' },
                  grantMaterial: { materialId: 'areia_dourada', quantity: 1 },
                },
              },
            ],
          },
          {
            id: 'beber_direto',
            label: 'Ajoelhar-se e beber da água imediatamente',
            sublabel: 'Arriscado • 60% +35% HP e +35% Mana / 40% água contaminada (-15% HP + Areia Dourada)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 60,
                outcomeText:
                  'O oásis era real! A água fresca renova as forças físicas e arcanas de toda a equipe (+35% HP e Mana).',
                effects: {
                  hpPercentDelta: 0.35,
                  manaPercentDelta: 0.35,
                },
              },
              {
                weight: 40,
                outcomeText:
                  'O gosto metálico queima a garganta — era uma poça salobra envenenada (-15% HP)! Ainda assim, vocês recolhem Areia Dourada cintilante na margem.',
                effects: {
                  hpPercentDelta: -0.15,
                  grantMaterial: { materialId: 'areia_dourada', quantity: 2 },
                },
              },
            ],
          },
          {
            id: 'contornar_duna',
            label: 'Não confiar no oásis e contornar a duna',
            sublabel: 'Seguro • +20 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês mantêm a disciplina sob o sol escaldante e seguem pela crista firme da duna.',
            finalEffects: {
              xpDelta: 20,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 28. CÂMARA DA ESFINGE MENOR
  // =========================================================================
  {
    id: 'camara_esfinge_menor',
    title: 'Câmara da Esfinge Menor',
    subtitle: 'Deserto Solar • Enigma dos Três Símbolos',
    icon: 'sun',
    accentColor: '#fbbf24',
    backdropClass: 'from-amber-950/90 via-orange-950/90 to-stone-950/95',
    isBranching: true,
    biomes: ['deserto'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Esfinge de Arenito',
        speakerRole: 'Guardiã Menor',
        text: 'Uma estátua alada bloqueia a entrada de uma antecâmara dourada. Seus olhos acendem em âmbar: "Viajantes do calor, diante de vocês brilham três selos: o Sol, a Ampulheta e a Sombra. Somente quem responder ao meu enigma abrirá o cofre real."',
        choices: [
          {
            id: 'aceitar_enigma_esfinge',
            label: 'Ouvir o enigma da Esfinge Menor',
            sublabel: 'Etapa 2 • Acertar concede Capacete Tier 2 + Fragmento Solar',
            tone: 'reward',
            nextNodeId: 'enigma_simbolos',
          },
          {
            id: 'recusar_enigma_esfinge',
            label: 'Recuar respeitosamente e recolher areia dourada da entrada',
            sublabel: 'Seguro • +1 Areia Dourada e +15 XP',
            tone: 'neutral',
            outcomeText:
              'Os olhos da estátua se apagam lentamente enquanto vocês recolhem um punhado de Areia Dourada nos degraus.',
            finalEffects: {
              grantMaterial: { materialId: 'areia_dourada', quantity: 1 },
              xpDelta: 15,
            },
          },
        ],
      },
      enigma_simbolos: {
        id: 'enigma_simbolos',
        speaker: 'Esfinge de Arenito',
        speakerRole: 'Enigma dos Três Símbolos',
        text: '"Quanto mais o astro reina no alto, menor eu fico; quando a noite cai, eu devoro o deserto inteiro — mas sem luz eu jamais nasço. Qual selo devem pressionar?"',
        choices: [
          {
            id: 'selo_sol',
            label: 'Pressionar o selo do Sol',
            sublabel: 'Arriscado • Pode ativar a armadilha de areia',
            tone: 'risk',
            outcomeText:
              'Um jato escaldante dispara das paredes (-15% HP)! A estátua range em reprovação, mas a rajada expõe Areia Dourada no piso.',
            finalEffects: {
              hpPercentDelta: -0.15,
              grantMaterial: { materialId: 'areia_dourada', quantity: 2 },
            },
          },
          {
            id: 'selo_ampulheta',
            label: 'Pressionar o selo da Ampulheta',
            sublabel: 'Arriscado • Pode ativar a armadilha de areia',
            tone: 'risk',
            outcomeText:
              'Dardos de areia petrificada cortam o ar (-15% HP)! A resposta estava errada, mas vocês recolhem Areia Dourada antes de sair.',
            finalEffects: {
              hpPercentDelta: -0.15,
              grantMaterial: { materialId: 'areia_dourada', quantity: 2 },
            },
          },
          {
            id: 'selo_sombra',
            label: 'Pressionar o selo da Sombra',
            sublabel: 'Resposta do Enigma • +1 Capacete Tier 2 e +1 Fragmento Solar',
            tone: 'reward',
            outcomeText:
              '"Sabedoria digna dos antigos!" O altar se abre em silêncio revelando um Capacete Tier 2 polido e um Fragmento Solar radiante!',
            finalEffects: {
              grantRandomEquipment: { tier: 2, slot: 'capacete' },
              grantMaterial: { materialId: 'fragmento_solar', quantity: 1 },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 29. CARAVANA NÔMADE DAS DUNAS
  // =========================================================================
  {
    id: 'caravana_nomade',
    title: 'Caravana Nômade das Dunas',
    subtitle: 'Deserto Solar • Mercado Sob Tendas',
    icon: 'bag',
    accentColor: '#d97706',
    backdropClass: 'from-amber-950/90 via-stone-950/95 to-orange-950/95',
    isBranching: true,
    biomes: ['deserto'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Mercadora Zahira',
        speakerRole: 'Líder da Caravana',
        text: 'Tendas coloridas balançam ao vento quente enquanto camelos descansam à sombra. Zahira oferece chá de hortelã: "Viajantes armados sempre são bem-vindos! Trocamos materiais raros das dunas, vendemos equipamento temperado ou cedemos sombra para descanso."',
        choices: [
          {
            id: 'trocar_couro_deserto',
            label: 'Trocar 2 Couros Rústicos por Areia Dourada + Fragmento Solar',
            sublabel: 'Requer 2x Couro Rústico • +1 Areia Dourada e +1 Fragmento Solar',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'couro_rustico', quantity: 2 },
            },
            outcomeText:
              'Zahira examina o couro resistente e sorri satisfeita, entregando um frasco de Areia Dourada e um Fragmento Solar embrulhado em seda.',
            finalEffects: {
              costMaterial: { materialId: 'couro_rustico', quantity: 2 },
              grantMaterials: [
                { materialId: 'areia_dourada', quantity: 1 },
                { materialId: 'fragmento_solar', quantity: 1 },
              ],
            },
          },
          {
            id: 'trocar_ferro_deserto',
            label: 'Trocar 2 Minérios de Ferro por Areia Dourada + Fragmento Solar',
            sublabel: 'Requer 2x Minério de Ferro • +1 Areia Dourada e +1 Fragmento Solar',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'minerio_ferro', quantity: 2 },
            },
            outcomeText:
              '"Ferro bom vale o dobro no meio das dunas!" A caravana entrega em troca Areia Dourada e um Fragmento Solar reluzente.',
            finalEffects: {
              costMaterial: { materialId: 'minerio_ferro', quantity: 2 },
              grantMaterials: [
                { materialId: 'areia_dourada', quantity: 1 },
                { materialId: 'fragmento_solar', quantity: 1 },
              ],
            },
          },
          {
            id: 'comprar_equip_t2_nomade',
            label: 'Comprar Equipamento Tier 2 do baú da caravana (50 Ouro)',
            sublabel: '-50 Ouro • +1 Equipamento Tier 2 aleatório',
            tone: 'reward',
            condition: { minGold: 50 },
            outcomeText:
              'Zahira destranca o baú de viagem e entrega uma peça Tier 2 de primeira linha forjada nos oásis do sul.',
            finalEffects: {
              goldDelta: -50,
              grantRandomEquipment: { tier: 2 },
            },
          },
          {
            id: 'descansar_tenda',
            label: 'Descansar à sombra da tenda principal com chá gelado',
            sublabel: 'Seguro • Restaura +25% HP e +25% Mana',
            tone: 'neutral',
            outcomeText:
              'A sombra fresca e o chá revigorante aliviam o calor opressor do deserto.',
            finalEffects: {
              hpPercentDelta: 0.25,
              manaPercentDelta: 0.25,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 30. OSSADA COLOSSAL NAS DUNAS
  // =========================================================================
  {
    id: 'ossada_colossal',
    title: 'Ossada Colossal nas Dunas',
    subtitle: 'Deserto Solar • Esqueleto de Leviatã',
    icon: 'skull',
    accentColor: '#eab308',
    backdropClass: 'from-stone-900/95 via-amber-950/90 to-slate-950/95',
    isBranching: true,
    biomes: ['deserto'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Arco de Costelas Gigantes',
        text: 'Costelas brancas do tamanho de torres arqueiam sobre a areia como uma catedral antiga. Cravada no alto do crânio brilha uma arma de aço fino, enquanto escorpiões gigantes deslizam pelas sombras dos ossos.',
        choices: [
          {
            id: 'escalar_costelas',
            label: 'Escalar as costelas para resgatar a Arma Tier 2',
            sublabel: 'Arriscado • 55% pega sem luta / 45% combate contra Escorpiões com Arma Tier 2 na vitória',
            tone: 'combat',
            randomOutcomes: [
              {
                weight: 55,
                outcomeText:
                  'Vocês sobem com equilíbrio firme, arrancam a arma reluzente do crânio e descem antes que os predadores percebam!',
                effects: {
                  grantRandomEquipment: { tier: 2, slot: 'arma' },
                },
              },
              {
                weight: 45,
                outcomeText:
                  'O som do aço deslizando acorda o ninho! Escorpiões de Areia avançam pelas costelas — vençam para ficar com a Arma Tier 2!',
                effects: {
                  triggerSpecialCombat: {
                    title: 'Ninho da Ossada Colossal',
                    enemies: ['escorpiao_areia', 'escorpiao_areia'],
                    difficulty: 'hard',
                    bonusGold: 45,
                    bonusXp: 55,
                    grantRandomEquipmentOnVictory: { tier: 2, slot: 'arma' },
                  },
                },
              },
            ],
          },
          {
            id: 'coletar_materiais_ossada',
            label: 'Coletar presas petrificadas e areia encantada na base',
            sublabel: 'Seguro • +2 Presas Afiadas e +1 Areia Dourada',
            tone: 'reward',
            outcomeText:
              'Vocês recolhem presas serrilhadas intactas e um punhado de Areia Dourada acumulada sob as vértebras.',
            finalEffects: {
              grantMaterials: [
                { materialId: 'presa_afiada', quantity: 2 },
                { materialId: 'areia_dourada', quantity: 1 },
              ],
            },
          },
          {
            id: 'examinar_rastros_ossada',
            label: 'Examinar os rastros de caça ao redor das dunas',
            sublabel: 'Seguro • +30 XP e +15% ATK apenas no próximo combate',
            tone: 'neutral',
            outcomeText:
              'Estudando os padrões de ataque das criaturas locais, vocês preparam uma emboscada letal para o próximo encontro.',
            finalEffects: {
              xpDelta: 30,
              nextCombatModifier: {
                id: 'leitura_dunas_atk',
                label: 'Caçador das Dunas (+15% ATK apenas no próximo combate)',
                playerAtkMult: 1.15,
              },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 31. ABRIGO NA RUÍNA DE ARENITO
  // =========================================================================
  {
    id: 'abrigo_ruina_arenito',
    title: 'Abrigo na Ruína de Arenito',
    subtitle: 'Deserto Solar • Tempestade de Areia',
    icon: 'wind',
    accentColor: '#f59e0b',
    backdropClass: 'from-orange-950/90 via-stone-950/95 to-amber-950/95',
    isBranching: true,
    biomes: ['deserto'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Paredão de Arenito',
        text: 'Uma parede de areia dourada engole o horizonte! Vocês correm para dentro de uma ruína semi-enterrada onde o vento uiva lá fora. Conforme a tempestade passa, o grupo retoma o fôlego e nota uma fenda estreita no fundo do salão.',
        choices: [
          {
            id: 'aguardar_tempestade',
            label: 'Aguardar a tempestade passar e recuperar forças',
            sublabel: 'Restaura +30% HP e +30% Mana • Abre escolha da fenda oculta',
            tone: 'reward',
            immediateEffects: {
              hpPercentDelta: 0.3,
              manaPercentDelta: 0.3,
            },
            nextNodeId: 'fenda_ruina',
          },
        ],
      },
      fenda_ruina: {
        id: 'fenda_ruina',
        speaker: 'Narrador',
        speakerRole: 'Após a Tempestade',
        text: 'O vento enfim silencia lá fora. A luz oblíqua do sol revela uma fenda estreita que leva a um nicho de suprimentos antigos, mas o teto rachado pode soltar poeira se mexerem lá dentro.',
        choices: [
          {
            id: 'explorar_fenda',
            label: 'Rastejar pela fenda estreita até o nicho',
            sublabel: 'Recompensa • +1 Receita Desconhecida + 1 Poção de Vida + 1 Elixir de Mana',
            tone: 'reward',
            outcomeText:
              'Dentro do nicho selado há dois frascos de expedição perfeitamente conservados e um pergaminho de forja protegido em tubo de cobre!',
            finalEffects: {
              grantRecipeId: 'random_unknown',
              grantConsumable: { itemId: 'health_potion', quantity: 1 },
              grantItemId: 'mana_potion',
            },
          },
          {
            id: 'sair_logo_ruina',
            label: 'Sair imediatamente aproveitando o ar mais fresco',
            sublabel: 'Seguro • +25 XP',
            tone: 'neutral',
            outcomeText:
              'Descansados e sem correr riscos extras, vocês retomam a travessia pelas dunas recém-moldadas.',
            finalEffects: {
              xpDelta: 25,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 32. LÂMPADA DE BRONZE NA AREIA
  // =========================================================================
  {
    id: 'lampada_bronze',
    title: 'Lâmpada de Bronze na Areia',
    subtitle: 'Deserto Solar • Três Desejos Materiais',
    icon: 'sparkles',
    accentColor: '#fbbf24',
    backdropClass: 'from-yellow-950/90 via-amber-950/95 to-purple-950/95',
    isBranching: true,
    biomes: ['deserto'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Areia Cintilante',
        text: 'Meio enterrada no pé de uma duna reluz uma antiga lâmpada de bronze gravada com nuvens espirais. Um calor suave vibra em seu interior quando você limpa a areia da lateral.',
        choices: [
          {
            id: 'esfregar_lampada',
            label: 'Esfregar a lâmpada de bronze',
            sublabel: 'Invoca o espírito menor • Escolha 1 de 3 recompensas materiais',
            tone: 'reward',
            nextNodeId: 'desejos_lampada',
          },
          {
            id: 'vender_lampada_depois',
            label: 'Não arriscar magia antiga e apenas recolher Areia Dourada ao redor',
            sublabel: 'Seguro • +2 Areia Dourada e +20 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês deixam a lâmpada intacta e recolhem a Areia Dourada concentrada em torno dela.',
            finalEffects: {
              grantMaterial: { materialId: 'areia_dourada', quantity: 2 },
              xpDelta: 20,
            },
          },
        ],
      },
      desejos_lampada: {
        id: 'desejos_lampada',
        speaker: 'Espírito da Lâmpada',
        speakerRole: 'Concessor de Dádivas',
        text: 'Uma espiral de fumaça dourada toma forma no ar: "Não altero o destino nem o sangue dos mortais, mas posso materializar um único tesouro para sua jornada. Qual será o seu pedido?"',
        choices: [
          {
            id: 'desejo_poder_maos',
            label: '"Poder nas Mãos" — Uma Arma Tier 2 forjada em ouro-aço',
            sublabel: '+1 Arma Tier 2 aleatória',
            tone: 'reward',
            outcomeText:
              'Faíscas solares condensam uma arma Tier 2 reluzente diante de vocês antes que a lâmpada vire pó!',
            finalEffects: {
              grantRandomEquipment: { tier: 2, slot: 'arma' },
            },
          },
          {
            id: 'desejo_riqueza_dunas',
            label: '"Riqueza das Dunas" — Ouro e relíquia solar',
            sublabel: '+65 Ouro e +1 Fragmento Solar',
            tone: 'reward',
            outcomeText:
              'Uma chuva breve de moedas douradas e um Fragmento Solar puro caem sobre um tapete de luz!',
            finalEffects: {
              goldDelta: 65,
              grantMaterial: { materialId: 'fragmento_solar', quantity: 1 },
            },
          },
          {
            id: 'desejo_sustento',
            label: '"Sustento na Jornada" — Poções completas e Areia Dourada',
            sublabel: '+2 Poções de Vida, +2 Elixires de Mana e +1 Areia Dourada',
            tone: 'reward',
            outcomeText:
              'Quatro frascos brilhantes e uma bolsa de Areia Dourada se materializam impecavelmente lacrados!',
            finalEffects: {
              grantConsumable: { itemId: 'health_potion', quantity: 2 },
              grantItemId: 'mana_potion',
              grantMaterial: { materialId: 'areia_dourada', quantity: 1 },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 33. SAQUEADORES DE TUMBAS
  // =========================================================================
  {
    id: 'saqueadores_tumbas',
    title: 'Saqueadores de Tumbas',
    subtitle: 'Deserto Solar • Entrada da Cripta',
    icon: 'swords',
    accentColor: '#ef4444',
    backdropClass: 'from-amber-950/90 via-rose-950/90 to-slate-950/95',
    isBranching: true,
    biomes: ['deserto'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Líder dos Saqueadores',
        speakerRole: 'Escavadores Clandestinos',
        text: 'Um grupo armado acaba de içar um sarcófago dourado de uma tumba na areia. O chefe cospe no chão ao avistar vocês: "Chegaram tarde, heróis! Mas podemos negociar uma fatia do espólio... ou resolver na ponta da lâmina."',
        choices: [
          {
            id: 'dividir_espolio',
            label: 'Pagar 20 Ouro para escolher Calça ou Peitoral Tier 2 do espólio',
            sublabel: '-20 Ouro • +1 Calça ou Peitoral Tier 2 aleatório',
            tone: 'reward',
            condition: { minGold: 20 },
            randomOutcomes: [
              {
                weight: 50,
                outcomeText:
                  'O líder embolsa as moedas e entrega uma Calça Tier 2 intacta retirada do sarcófago.',
                effects: {
                  goldDelta: -20,
                  grantRandomEquipment: { tier: 2, slot: 'calca' },
                },
              },
              {
                weight: 50,
                outcomeText:
                  'Negócio fechado! Vocês saem com um Peitoral Tier 2 reluzente de ouro e aço.',
                effects: {
                  goldDelta: -20,
                  grantRandomEquipment: { tier: 2, slot: 'peitoral' },
                },
              },
            ],
          },
          {
            id: 'enfrentar_saqueadores_tumbas',
            label: 'Enfrentar o bando e tomar o tesouro da tumba!',
            sublabel: 'Combate Especial do Deserto • Equipamento Tier 2 + 65 Ouro + 60 XP',
            tone: 'combat',
            outcomeText:
              'Vocês avançam sobre o acampamento! Os saqueadores soltam suas criaturas do deserto para defender o saque!',
            finalEffects: {
              triggerSpecialCombat: {
                title: 'Bando dos Saqueadores de Tumbas',
                enemies: ['hiena_saqueadora', 'mumia_errante', 'vibora_solar'],
                difficulty: 'elite',
                bonusGold: 65,
                bonusXp: 60,
                grantRandomEquipmentOnVictory: { tier: 2 },
              },
            },
          },
          {
            id: 'comprar_mapas_tumbas',
            label: 'Comprar os mapas das patrulhas locais (15 Ouro)',
            sublabel: '-15 Ouro • +45 XP e inimigos -15% ATK apenas no próximo combate',
            tone: 'neutral',
            condition: { minGold: 15 },
            outcomeText:
              'Os esboços revelam os pontos cegos das patrulhas adiante, dando clara vantagem tática na próxima luta!',
            finalEffects: {
              goldDelta: -15,
              xpDelta: 45,
              nextCombatModifier: {
                id: 'mapas_deserto_fraqueza',
                label: 'Emboscada nas Dunas (Inimigos -15% ATK no próximo combate)',
                enemyAtkMult: 0.85,
              },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 34. OBELISCO DOURADO
  // =========================================================================
  {
    id: 'obelisco_solar',
    title: 'Obelisco Dourado',
    subtitle: 'Deserto Solar • Espelhos do Meio-Dia',
    icon: 'sun',
    accentColor: '#fbbf24',
    backdropClass: 'from-amber-950/90 via-yellow-950/90 to-zinc-950/95',
    isBranching: true,
    biomes: ['deserto'],
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Monumento Solar',
        text: 'Um obelisco revestido de ouro polido projeta raios concentrados sobre três espelhos giratórios de bronze. Um cofre selado repousa na base, aguardando o alinhamento exato da luz.',
        choices: [
          {
            id: 'alinhar_espelhos',
            label: 'Girar os espelhos de bronze para focalizar o cofre',
            sublabel: 'Etapa 2 • Abre cofre com Acessório ou Capacete Tier 2',
            tone: 'reward',
            nextNodeId: 'cofre_obelisco',
          },
          {
            id: 'absorver_calor_temporario',
            label: 'Canalizar o calor solar nas armas para o próximo combate',
            sublabel: 'Temporário • +20% ATK/MAG apenas no próximo combate + 20 XP',
            tone: 'neutral',
            outcomeText:
              'As armas e cajados brilham em brasa dourada! O encanto durará apenas até o fim da próxima batalha.',
            finalEffects: {
              xpDelta: 20,
              nextCombatModifier: {
                id: 'bencao_obelisco_solar',
                label: 'Chama do Obelisco (+20% ATK/MAG apenas no próximo combate)',
                playerAtkMult: 1.2,
              },
            },
          },
        ],
      },
      cofre_obelisco: {
        id: 'cofre_obelisco',
        speaker: 'Narrador',
        speakerRole: 'Cofre Solar Aberto',
        text: 'Os três feixes se cruzam no lacre de cristal e derretem o selo! A tampa se abre revelando dois compartimentos — mas o mecanismo começará a fechar em segundos. Só dá tempo de pegar um!',
        choices: [
          {
            id: 'pegar_acessorio_obelisco',
            label: 'Pegar o Acessório Tier 2 do compartimento esquerdo',
            sublabel: '+1 Acessório Tier 2 aleatório',
            tone: 'reward',
            outcomeText:
              'Você recolhe o acessório solar milésimos antes do cofre voltar a travar!',
            finalEffects: {
              grantRandomEquipment: { tier: 2, slot: 'acessorio' },
            },
          },
          {
            id: 'pegar_capacete_obelisco',
            label: 'Pegar o Capacete Tier 2 do compartimento direito',
            sublabel: '+1 Capacete Tier 2 aleatório',
            tone: 'reward',
            outcomeText:
              'Um elmo digno dos guardiões do sol agora protege sua expedição!',
            finalEffects: {
              grantRandomEquipment: { tier: 2, slot: 'capacete' },
            },
          },
        ],
      },
    },
  },
];

