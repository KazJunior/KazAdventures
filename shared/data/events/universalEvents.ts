import type { BranchingEvent } from '../../types/events.js';

/**
 * 10 Eventos Universais (sem restrição de bioma — aparecem em qualquer Ato/Bioma).
 * Regra estrita: ZERO buffs permanentes; foco em equipamentos, materiais, receitas,
 * consumíveis, ouro, XP, cura e modificadores temporários de 1 combate.
 */
export const UNIVERSAL_EVENTS: BranchingEvent[] = [
  // =========================================================================
  // 1. CARROÇA TOMBADA DO FERREIRO
  // =========================================================================
  {
    id: 'carroca_ferreiro',
    title: 'Carroça Tombada do Ferreiro',
    subtitle: 'Estrada Mercantil • Espólios de Forja',
    icon: 'anvil',
    accentColor: '#f59e0b',
    backdropClass: 'from-amber-950/90 via-stone-950/95 to-slate-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Estrada Abandonada',
        text: 'Uma carroça de ferreiro jaz tombada à beira da trilha com o eixo partido. Fardos de couro, barras de ferro e uma caixa trancada escaparam da lona rasgada. O cocheiro fugiu há horas, deixando o rastro de cinzas ainda morno.',
        choices: [
          {
            id: 'recuperar_materiais',
            label: 'Recolher os fardos soltos da carroça',
            sublabel: 'Seguro • +2 Minério de Ferro e +2 Couro Rústico',
            tone: 'reward',
            outcomeText:
              'Vocês organizam rapidamente os suprimentos espalhados na lama, salvando lingotes de ferro limpo e rolos de couro bem curtido antes que a chuva os estrague.',
            finalEffects: {
              grantMaterials: [
                { materialId: 'minerio_ferro', quantity: 2 },
                { materialId: 'couro_rustico', quantity: 2 },
              ],
            },
          },
          {
            id: 'erguer_roda_forca_classe',
            label: '[Berserker / Cavaleiro] Erguer o eixo pesado de uma vez',
            sublabel: 'Exclusivo de Classe • Sem dano + Equipamento Tier 1 aleatório',
            tone: 'class',
            condition: { requiredClasses: ['berserker', 'cavaleiro'] },
            outcomeText:
              'Com firmeza impressionante, a carroça é erguida sem esforço aparente! Debaixo da roda quebrada estava um baú reforçado com uma peça recém-temperada intacta.',
            finalEffects: {
              grantRandomEquipment: { tier: 1 },
              xpDelta: 15,
            },
          },
          {
            id: 'erguer_roda_comum',
            label: 'Forçar a roda pesada para alcançar o baú preso',
            sublabel: 'Esforço físico • -10% HP em todos, mas garante Equipamento Tier 1',
            tone: 'risk',
            nextNodeId: 'debaixo_roda',
          },
          {
            id: 'procurar_banco',
            label: 'Vasculhar o compartimento sob o banco do cocheiro',
            sublabel: 'Seguro • +1 Receita Desconhecida + 15 XP',
            tone: 'neutral',
            outcomeText:
              'Sob o assento de madeira vocês encontram um caderno impermeável repleto de esquemas de forja anotados à mão. Uma nova receita foi adicionada ao grimório da expedição!',
            finalEffects: {
              grantRecipeId: 'random_unknown',
              xpDelta: 15,
            },
          },
        ],
      },
      debaixo_roda: {
        id: 'debaixo_roda',
        speaker: 'Narrador',
        speakerRole: 'Sob o Eixo Partido',
        text: 'A madeira range e o peso esmaga os ombros do grupo (-10% HP), mas o baú finalmente desliza para fora. Dentro dele há um equipamento pronto e um saco de rebites brilhantes.',
        choices: [
          {
            id: 'pegar_equipamento_bau',
            label: 'Levar o equipamento forjado',
            sublabel: '-10% HP • +1 Equipamento Tier 1 aleatório',
            tone: 'reward',
            outcomeText:
              'Apesar dos hematomas e arranhões, o esforço valeu: vocês resgatam um equipamento de excelente acabamento pronto para uso.',
            finalEffects: {
              hpPercentDelta: -0.1,
              grantRandomEquipment: { tier: 1 },
            },
          },
          {
            id: 'pegar_ouro_materiais',
            label: 'Preferir o estojo de moedas e ferro de reserva',
            sublabel: '-10% HP • +30 Ouro e +2 Minério de Ferro',
            tone: 'neutral',
            outcomeText:
              'Vocês deixam o peso extra para trás e embolsam as moedas de pagamento da encomenda junto com dois lingotes extras.',
            finalEffects: {
              hpPercentDelta: -0.1,
              goldDelta: 30,
              grantMaterial: { materialId: 'minerio_ferro', quantity: 2 },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 2. O ESCRIBA AMBULANTE
  // =========================================================================
  {
    id: 'escriba_ambulante',
    title: 'O Escriba Ambulante',
    subtitle: 'Caravana de Pergaminhos • Conhecimento Tático',
    icon: 'scroll',
    accentColor: '#38bdf8',
    backdropClass: 'from-sky-950/90 via-slate-950/95 to-indigo-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Mestre Calvino',
        speakerRole: 'Escriba Itinerante',
        text: 'Um estudioso carregando uma mochila abarrotada de rolos de pergaminho e frascos de tinta azul acena de longe: "Saudações, viajantes! Troco diagramas raros por ouro, testo a perspicácia de estrategistas ou vendo elixires que mantêm minha mente acesa na estrada."',
        choices: [
          {
            id: 'comprar_receita',
            label: 'Comprar um diagrama de forja selado (25 Ouro)',
            sublabel: '-25 Ouro • +1 Receita Desconhecida',
            tone: 'reward',
            condition: { minGold: 25 },
            outcomeText:
              'Calvino quebra o lacre de cera e entrega um pergaminho detalhado com medidas exatas. "Use na forja assim que encontrar os ingredientes!"',
            finalEffects: {
              goldDelta: -25,
              grantRecipeId: 'random_unknown',
            },
          },
          {
            id: 'aceitar_teste_tatico',
            label: 'Aceitar o desafio tático do escriba',
            sublabel: '2 etapas • Receita Desconhecida + 35 XP em jogo',
            tone: 'neutral',
            nextNodeId: 'pergunta_1',
          },
          {
            id: 'comprar_mana',
            label: 'Comprar 2 Elixires de Mana (20 Ouro)',
            sublabel: '-20 Ouro • +2 Elixires de Mana',
            tone: 'neutral',
            condition: { minGold: 20 },
            outcomeText:
              'O escriba retira dois frascos safira do bolso interno. "Destilados para longas noites de estudo — ou longas batalhas."',
            finalEffects: {
              goldDelta: -20,
              grantConsumable: { itemId: 'mana_potion', quantity: 2 },
            },
          },
          {
            id: 'seguir_viagem',
            label: 'Agradecer e seguir viagem',
            sublabel: 'Sem custo • +10 XP',
            tone: 'neutral',
            outcomeText:
              'Calvino faz uma reverência cortês e anota o encontro em seu diário enquanto vocês seguem pela estrada.',
            finalEffects: {
              xpDelta: 10,
            },
          },
        ],
      },
      pergunta_1: {
        id: 'pergunta_1',
        speaker: 'Mestre Calvino',
        speakerRole: 'Teste Tático — Etapa 1/2',
        text: '"Primeira questão: quando um inimigo pesado ergue um escudo espesso e prepara um golpe devastador no próximo turno, qual é a resposta mais sábia de uma expedição disciplinada?"',
        choices: [
          {
            id: 'dica_mago_bardo',
            label: '[Mago / Bardo] Analisar as entrelinhas do tratado de Calvino',
            sublabel: 'Dica Extra de Classe • Avança direto com vantagem',
            tone: 'class',
            condition: { requiredClasses: ['mago', 'bardo'] },
            immediateEffects: { xpDelta: 15 },
            nextNodeId: 'pergunta_2_dica',
          },
          {
            id: 'resp_quebrar_ritmo',
            label: '"Quebrar o escudo ou reduzir o dano antes do impacto com foco coordenado."',
            sublabel: 'Resposta tática precisa • Avança para a Etapa 2',
            tone: 'reward',
            nextNodeId: 'pergunta_2',
          },
          {
            id: 'resp_ignorar_escudo',
            label: '"Guardar todas as habilidades e torcer para o golpe errar."',
            sublabel: 'Resposta imprudente • Encerra o teste',
            tone: 'risk',
            outcomeText:
              'Calvino balança a cabeça com um sorriso cansado: "A sorte abandona quem ignora os sinais. Levem ao menos um frasco para a estrada."',
            finalEffects: {
              grantConsumable: { itemId: 'mana_potion', quantity: 1 },
              xpDelta: 10,
            },
          },
        ],
      },
      pergunta_2: {
        id: 'pergunta_2',
        speaker: 'Mestre Calvino',
        speakerRole: 'Teste Tático — Etapa 2/2',
        text: '"Muito bem! Segunda e última questão: em uma campanha longa de três atos, o que separa um grupo que cai no primeiro chefe daquele que sobrevive até o fim?"',
        choices: [
          {
            id: 'resp_sinergia_recursos',
            label: '"Gerenciar consumíveis, forjar equipamentos certos e respeitar o ritmo de cada bioma."',
            sublabel: 'Resposta Correta • +1 Receita Desconhecida + 35 XP',
            tone: 'reward',
            outcomeText:
              '"Brilhante!" Calvino aplaude e presenteia vocês com um de seus pergaminhos mais raros, além de anotações valiosas de combate.',
            finalEffects: {
              grantRecipeId: 'random_unknown',
              xpDelta: 35,
            },
          },
          {
            id: 'resp_apenas_forca_bruta',
            label: '"Apenas golpear o mais forte possível sem olhar para trás."',
            sublabel: 'Resposta incompleta • +20 XP e 1 Poção de Vida',
            tone: 'neutral',
            outcomeText:
              '"Força bruta vence escaramuças, mas não campanhas inteiras. Ainda assim, aprecio a coragem." Ele entrega uma poção de consolação.',
            finalEffects: {
              xpDelta: 20,
              grantConsumable: { itemId: 'health_potion', quantity: 1 },
            },
          },
        ],
      },
      pergunta_2_dica: {
        id: 'pergunta_2_dica',
        speaker: 'Mestre Calvino',
        speakerRole: 'Teste Tático — Etapa Final (Com Dica)',
        text: 'Seu conhecimento acadêmico reconhece o estilo do tratado de Calvino: ele valoriza preparação, forja e controle de recursos acima de bravatas. Ele sorri: "Então me digam — qual é o segredo para atravessar os três atos vivos?"',
        choices: [
          {
            id: 'resp_perfeita_dica',
            label: '"Preparação na forja, leitura dos inimigos e controle rigoroso de recursos."',
            sublabel: 'Resposta Perfeita • +1 Receita Desconhecida + 35 XP + 1 Elixir de Mana',
            tone: 'class',
            outcomeText:
              'Calvino arregala os olhos impressionado: "Palavras dignas da Academia Real! Levem este diagrama e um elixir por conta da casa!"',
            finalEffects: {
              grantRecipeId: 'random_unknown',
              xpDelta: 35,
              grantConsumable: { itemId: 'mana_potion', quantity: 1 },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 3. O BAÚ ORNAMENTADO
  // =========================================================================
  {
    id: 'bau_ornamentado',
    title: 'O Baú Ornamentado',
    subtitle: 'Relicário Selado • Armadilha ou Tesouro',
    icon: 'chest',
    accentColor: '#eab308',
    backdropClass: 'from-yellow-950/85 via-slate-950/95 to-stone-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Pedestal Esquecido',
        text: 'Um baú de bronze trabalhado com filigranas douradas repousa sobre um pedestal intacto no meio do caminho. A fechadura tem ranhuras finas demais — um claro indício de mecanismo de defesa — enquanto fragmentos úteis brilham pelo chão ao redor.',
        choices: [
          {
            id: 'desarmar_ladino',
            label: '[Ladino] Desarmar o mecanismo oculto com gazuas',
            sublabel: 'Exclusivo de Classe • Equipamento Tier 1–2 + 20 Ouro sem risco',
            tone: 'class',
            condition: { requiredClasses: ['ladino'] },
            randomOutcomes: [
              {
                weight: 55,
                outcomeText:
                  'Um estalo seco neutraliza a mola envenenada! O baú se abre revelando um equipamento impecável e uma bolsinha com 20 moedas de ouro.',
                effects: {
                  grantRandomEquipment: { tier: 1 },
                  goldDelta: 20,
                },
              },
              {
                weight: 45,
                outcomeText:
                  'Com destreza cirúrgica, o mecanismo duplo é desativado e revela um compartimento secreto com um equipamento raro Tier 2 e 20 moedas!',
                effects: {
                  grantRandomEquipment: { tier: 2 },
                  goldDelta: 20,
                },
              },
            ],
          },
          {
            id: 'abrir_forca',
            label: 'Forçar a tranca do baú com uma alavanca',
            sublabel: 'Arriscado • Pode ativar guardiões do pedestal',
            tone: 'risk',
            nextNodeId: 'alarme_bau',
          },
          {
            id: 'examinar_volta',
            label: 'Ignorar a tranca e coletar os materiais ao redor',
            sublabel: 'Seguro • +2 Couro Rústico e +1 Minério de Ferro',
            tone: 'neutral',
            outcomeText:
              'Sem arriscar os dedos na armadilha, vocês recolhem placas metálicas soltas e tiras de couro reforçado deixadas por saqueadores menos cuidadosos.',
            finalEffects: {
              grantMaterials: [
                { materialId: 'couro_rustico', quantity: 2 },
                { materialId: 'minerio_ferro', quantity: 1 },
              ],
            },
          },
        ],
      },
      alarme_bau: {
        id: 'alarme_bau',
        speaker: 'Narrador',
        speakerRole: 'Selo Rompido!',
        text: 'A tranca estala alto e um zumbido metálico ecoa pela área! O som atraiu saqueadores armados que patrulhavam a região, mas a tampa do baú já está entreaberta revelando aço de alta qualidade lá dentro.',
        choices: [
          {
            id: 'enfrentar_guardioes_bau',
            label: 'Manter posição e enfrentar os invasores pelo tesouro!',
            sublabel: 'Combate Especial • Equipamento Tier 2 + materiais + 40 Ouro na vitória',
            tone: 'combat',
            outcomeText:
              'Vocês fecham formação em frente ao baú enquanto os atacantes avançam de armas erguidas!',
            finalEffects: {
              grantMaterials: [
                { materialId: 'minerio_ferro', quantity: 1 },
                { materialId: 'fragmento_runico', quantity: 1 },
              ],
              triggerSpecialCombat: {
                title: 'Guardiões do Relicário',
                enemies: ['rei_bandido', 'rato_clareira'],
                difficulty: 'hard',
                bonusGold: 40,
                bonusXp: 45,
                grantRandomEquipmentOnVictory: { tier: 2 },
              },
            },
          },
          {
            id: 'recuar_bau',
            label: 'Recuar antes que o cerco se feche',
            sublabel: 'Seguro • Escapa sem combate (+10 Ouro caído no chão)',
            tone: 'neutral',
            outcomeText:
              'Vocês agarram algumas moedas soltas na borda do pedestal e somem pela trilha antes que os saqueadores cheguem.',
            finalEffects: {
              goldDelta: 10,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 4. O JOGO DAS TRÊS TAÇAS
  // =========================================================================
  {
    id: 'jogo_tres_tacas',
    title: 'O Jogo das Três Taças',
    subtitle: 'Tabuleiro Improvisado • Aposta em 2 Rodadas',
    icon: 'dice',
    accentColor: '#c084fc',
    backdropClass: 'from-purple-950/90 via-slate-950/95 to-fuchsia-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Lucca, o Saltimbanco',
        speakerRole: 'Apostador de Estrada',
        text: 'Sobre um barril virado, um sujeito de chapéu emplumado desliza três taças de cobre com velocidade hipnótica. "Quinze moedas para entrar, heróis! Acha a gema escondida e pode levar prêmios... ou dobrar a aposta pelo grande prêmio!"',
        choices: [
          {
            id: 'apostar_rodada_1',
            label: 'Apostar 15 Ouro na primeira rodada',
            sublabel: '-15 Ouro • Chance de avançar para a 2ª rodada ou perder',
            tone: 'risk',
            condition: { minGold: 15 },
            immediateEffects: { goldDelta: -15 },
            nextNodeId: 'rodada_1',
          },
          {
            id: 'observar_ladino_bardo',
            label: '[Ladino / Bardo] Acompanhar o truque de punho antes de apostar',
            sublabel: 'Exclusivo de Classe • -15 Ouro, mas garante acerto na 1ª rodada',
            tone: 'class',
            condition: { requiredClasses: ['ladino', 'bardo'], minGold: 15 },
            immediateEffects: { goldDelta: -15 },
            nextNodeId: 'vitoria_rodada_1',
          },
          {
            id: 'recusar_jogo',
            label: 'Ignorar a banca e economizar seu ouro',
            sublabel: 'Sem risco • Seguir viagem',
            tone: 'neutral',
            outcomeText:
              'Lucca dá de ombros com um sorriso malandro: "Cautela nunca encheu os bolsos de ninguém, mas boa sorte na estrada!"',
            finalEffects: {
              xpDelta: 10,
            },
          },
        ],
      },
      rodada_1: {
        id: 'rodada_1',
        speaker: 'Lucca, o Saltimbanco',
        speakerRole: 'Rodada 1 — Escolha a Taça',
        text: 'As taças giram em círculos vertiginosos e param alinhadas. "Onde está a pedra de vidro, campeões? Esquerda, centro ou direita?"',
        choices: [
          {
            id: 'taca_esquerda',
            label: 'Apontar a taça da esquerda',
            sublabel: '60% vitória (abre Rodada 2 ou prêmio) / 40% derrota',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 60,
                outcomeText:
                  'A taça sobe e a gema brilha! Lucca assobia admirado: "Olhos afiados! Levem 30 Ouro e duas poções pelo triunfo!"',
                effects: {
                  goldDelta: 30,
                  grantConsumable: { itemId: 'health_potion', quantity: 2 },
                },
              },
              {
                weight: 40,
                outcomeText:
                  'Nada além de fuligem! Lucca cai na gargalhada: "Hahaha! A mão é mais rápida que a espada! Levem esta cinza de lembrança!"',
                effects: {
                  grantMaterial: { materialId: 'cinza_forja', quantity: 1 },
                },
              },
            ],
          },
          {
            id: 'taca_centro',
            label: 'Apontar a taça do centro e dobrar a pressão',
            sublabel: 'Avança se confiante • Pode dobrar pelo Equipamento',
            tone: 'reward',
            nextNodeId: 'vitoria_rodada_1',
          },
        ],
      },
      vitoria_rodada_1: {
        id: 'vitoria_rodada_1',
        speaker: 'Lucca, o Saltimbanco',
        speakerRole: 'Rodada 1 Vencida!',
        text: 'Você ergue a taça certa e a gema cintila! Lucca estreita os olhos: "Nada mal! Podem parar agora e levar um prêmio seguro de consumíveis e moedas, ou arriscar o tudo ou nada na rodada final por um equipamento de primeira!"',
        choices: [
          {
            id: 'parar_levar_consumiveis',
            label: 'Parar por aqui e garantir o prêmio seguro',
            sublabel: 'Seguro • +25 Ouro + 1 Poção de Vida + 1 Elixir de Mana',
            tone: 'reward',
            outcomeText:
              'Lucca paga o prometido com um aceno respeitoso: "Sabem a hora de levantar da mesa. É raro ver isso!"',
            finalEffects: {
              goldDelta: 25,
              grantConsumable: { itemId: 'health_potion', quantity: 1 },
              grantItemId: 'mana_potion',
            },
          },
          {
            id: 'dobrar_rodada_2',
            label: 'Dobrar a aposta na Rodada Final!',
            sublabel: '55% Equipamento Tier 2 + 20 Ouro / 45% perde e leva Cinza de Forja',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 55,
                outcomeText:
                  'Você crava o dedo na taça exata! Lucca suspira derrotado e abre seu baú de prêmios: "Nunca mais jogo contra aventureiros! Levem este equipamento e as moedas!"',
                effects: {
                  grantRandomEquipment: { tier: 2 },
                  goldDelta: 20,
                },
              },
              {
                weight: 45,
                outcomeText:
                  'A taça revela apenas um punhado de cinza! Lucca gargalha limpando as lágrimas: "Ganância é minha melhor cliente! Fiquem com a cinza de brinde!"',
                effects: {
                  grantMaterial: { materialId: 'cinza_forja', quantity: 1 },
                },
              },
            ],
          },
        ],
      },
    },
  },

  // =========================================================================
  // 5. FOGUEIRA AINDA MORNA
  // =========================================================================
  {
    id: 'fogueira_morna',
    title: 'Fogueira Ainda Morna',
    subtitle: 'Acampamento Recente • Descanso ou Espólio',
    icon: 'flame',
    accentColor: '#fb923c',
    backdropClass: 'from-orange-950/90 via-slate-950/95 to-stone-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Clareira de Cinzas',
        text: 'Brasas alaranjadas ainda crepitam dentro de um círculo de pedras. Duas mochilas ficaram apoiadas em um tronco caído, sem nenhum sinal de quem acampou aqui minutos atrás.',
        choices: [
          {
            id: 'revistar_mochilas',
            label: 'Revistar as mochilas abandonadas',
            sublabel: 'Arriscado • 65% Botas/Capacete Tier 1 / 35% emboscada',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 35,
                outcomeText:
                  'Dentro da mochila maior vocês encontram um par de botas bem conservadas prontas para a marcha!',
                effects: {
                  grantRandomEquipment: { tier: 1, slot: 'bota' },
                },
              },
              {
                weight: 30,
                outcomeText:
                  'Enrolado em um cobertor de lã havia um capacete reforçado esquecido na pressa da partida!',
                effects: {
                  grantRandomEquipment: { tier: 1, slot: 'capacete' },
                },
              },
              {
                weight: 35,
                outcomeText:
                  'Era uma isca! Saqueadores saltam dos arbustos cercando a fogueira — preparem-se para o combate!',
                effects: {
                  triggerSpecialCombat: {
                    title: 'Emboscada na Fogueira',
                    enemies: ['lobo_musgoso', 'rato_clareira', 'rato_clareira'],
                    difficulty: 'hard',
                    bonusGold: 30,
                    bonusXp: 35,
                    grantRandomEquipmentOnVictory: { tier: 1 },
                  },
                },
              },
            ],
          },
          {
            id: 'descansar_fogueira',
            label: 'Aproveitar o calor e descansar em turnos de vigia',
            sublabel: 'Seguro • Restaura +30% HP e +30% Mana da equipe',
            tone: 'reward',
            outcomeText:
              'O calor das brasas alivia a fadiga dos músculos e reanima o foco mágico de toda a expedição.',
            finalEffects: {
              hpPercentDelta: 0.3,
              manaPercentDelta: 0.3,
            },
          },
          {
            id: 'coletar_sobras',
            label: 'Coletar apenas suprimentos e materiais sobrando ao redor',
            sublabel: 'Seguro • +1 Poção de Vida + Couro Rústico + Tecido Sombrio',
            tone: 'neutral',
            outcomeText:
              'Sem mexer nas mochilas principais, vocês recolhem um frasco lacrado junto às pedras e retalhos úteis de equipamento.',
            finalEffects: {
              grantConsumable: { itemId: 'health_potion', quantity: 1 },
              grantMaterials: [
                { materialId: 'couro_rustico', quantity: 1 },
                { materialId: 'tecido_sombrio', quantity: 1 },
              ],
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 6. O SUCATEIRO MISTERIOSO
  // =========================================================================
  {
    id: 'sucateiro_misterioso',
    title: 'O Sucateiro Misterioso',
    subtitle: 'Carroça de Relíquias • Escambo e Barganha',
    icon: 'bag',
    accentColor: '#a855f7',
    backdropClass: 'from-violet-950/90 via-slate-950/95 to-zinc-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Velho Zarek',
        speakerRole: 'Sucateiro de Estrada',
        text: 'Sob um capuz costurado com dezenas de retalhos, um mercador tilinta correntes e frascos raros pendurados em sua carroça. "Lixo para uns, ouro para outros! Aceito cinza de forja, ferro bruto ou moedas boas pelos meus achados."',
        choices: [
          {
            id: 'trocar_cinza',
            label: 'Trocar 1 Cinza de Forja por 1 Fragmento Rúnico',
            sublabel: 'Requer 1x Cinza de Forja • +1 Fragmento Rúnico',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'cinza_forja', quantity: 1 },
            },
            outcomeText:
              'Zarek cheira a cinza com prazer estranho: "Ah, resíduo de forja fresca! Tome este fragmento rúnico em troca."',
            finalEffects: {
              costMaterial: { materialId: 'cinza_forja', quantity: 1 },
              grantMaterial: { materialId: 'fragmento_runico', quantity: 1 },
            },
          },
          {
            id: 'trocar_ferro',
            label: 'Trocar 2 Minérios de Ferro por 1 Essência Arcana',
            sublabel: 'Requer 2x Minério de Ferro • +1 Essência Arcana',
            tone: 'reward',
            condition: {
              requiredMaterial: { materialId: 'minerio_ferro', quantity: 2 },
            },
            outcomeText:
              'Os lingotes desaparecem no manto do sucateiro, que deposita um cristal violeta vibrante em sua mão.',
            finalEffects: {
              costMaterial: { materialId: 'minerio_ferro', quantity: 2 },
              grantMaterial: { materialId: 'essencia_arcana', quantity: 1 },
            },
          },
          {
            id: 'barganhar_classe',
            label: '[Bardo / Ladino] Barganhar o Acessório Tier 1 com desconto',
            sublabel: 'Exclusivo de Classe • -20 Ouro (em vez de 35) por Acessório Tier 1',
            tone: 'class',
            condition: { requiredClasses: ['bardo', 'ladino'], minGold: 20 },
            outcomeText:
              'Entre elogios astutos e um olhar certeiro para defeitos imaginários, você derruba o preço quase pela metade! Zarek ri rouco e entrega o acessório.',
            finalEffects: {
              goldDelta: -20,
              grantRandomEquipment: { tier: 1, slot: 'acessorio' },
            },
          },
          {
            id: 'comprar_acessorio',
            label: 'Comprar Acessório Tier 1 da vitrine (35 Ouro)',
            sublabel: '-35 Ouro • +1 Acessório Tier 1 aleatório',
            tone: 'neutral',
            condition: { minGold: 35 },
            outcomeText:
              'Você conta 35 moedas na palma enrugada de Zarek e recebe um acessório encantado cuidadosamente embrulhado em veludo puído.',
            finalEffects: {
              goldDelta: -35,
              grantRandomEquipment: { tier: 1, slot: 'acessorio' },
            },
          },
          {
            id: 'partir_sucateiro',
            label: 'Apenas observar a mercadoria e seguir adiante',
            sublabel: 'Sem custo • +10 XP',
            tone: 'neutral',
            outcomeText:
              'Zarek acena lentamente enquanto sua carroça range ao desaparecer na neblina da estrada.',
            finalEffects: { xpDelta: 10 },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 7. RESTOS DE UM GRUPO CAÍDO
  // =========================================================================
  {
    id: 'restos_grupo_caido',
    title: 'Restos de um Grupo Caído',
    subtitle: 'Lápide Improvisada • Espólio ou Honra',
    icon: 'shield',
    accentColor: '#94a3b8',
    backdropClass: 'from-slate-900/95 via-zinc-950/95 to-stone-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Batalha Antiga',
        text: 'Ao pé de uma árvore fendida jazem os restos de outra expedição que não sobreviveu à jornada. Uma arma bem conservada e uma couraça ainda inteira brilham entre os destroços, enquanto um estandarte rasgado tremula ao vento.',
        choices: [
          {
            id: 'pegar_arma',
            label: 'Recuperar a Arma caída no campo',
            sublabel: 'Seguro • +1 Arma Tier 1 aleatória',
            tone: 'reward',
            outcomeText:
              'Vocês limpam a terra da lâmina e fazem uma breve saudação silenciosa. A arma continuará lutando em boas mãos.',
            finalEffects: {
              grantRandomEquipment: { tier: 1, slot: 'arma' },
            },
          },
          {
            id: 'pegar_peitoral',
            label: 'Recuperar o Peitoral reforçado',
            sublabel: 'Seguro • +1 Peitoral Tier 1 aleatório',
            tone: 'reward',
            outcomeText:
              'As fivelas ainda estão intactas e a proteção suportará muitos golpes adiante.',
            finalEffects: {
              grantRandomEquipment: { tier: 1, slot: 'peitoral' },
            },
          },
          {
            id: 'sepultar_aventureiros',
            label: 'Sepultar os aventureiros com respeito',
            sublabel: 'Honra • +45 XP, +1 Poção de Vida e +15% DEF apenas no próximo combate',
            tone: 'neutral',
            outcomeText:
              'Vocês erguem um marco de pedras com o estandarte sobre a sepultura. A serenidade da homenagem fortalece a determinação da equipe para a próxima batalha, e vocês guardam uma poção intacta encontrada junto ao marco.',
            finalEffects: {
              xpDelta: 45,
              grantConsumable: { itemId: 'health_potion', quantity: 1 },
              nextCombatModifier: {
                id: 'honra_caidos_def',
                label: 'Juramento dos Caídos (+15% DEF na próxima luta)',
                playerDefMult: 1.15,
              },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 8. ALAMBIQUE ABANDONADO
  // =========================================================================
  {
    id: 'alambique_abandonado',
    title: 'Alambique Abandonado',
    subtitle: 'Laboratório de Campo • Frascos e Reagentes',
    icon: 'flask',
    accentColor: '#10b981',
    backdropClass: 'from-emerald-950/90 via-slate-950/95 to-teal-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Narrador',
        speakerRole: 'Mesa Alquímica',
        text: 'Sob uma lona improvisada, tubos de vidro retorcidos ainda borbulham um líquido verde-esmeralda e uma condensação violeta cintila no balão central. O cheiro de ervas destiladas é forte, mas os vapores parecem voláteis.',
        choices: [
          {
            id: 'extrair_alquimista',
            label: '[Alquimista] Estabilizar a destilação e extrair o concentrado puro',
            sublabel: 'Exclusivo de Classe • +2 Poções de Vida e +1 Essência Arcana',
            tone: 'class',
            condition: { requiredClasses: ['alquimista'] },
            outcomeText:
              'Ajustando as válvulas de cobre com maestria, você neutraliza o vapor tóxico e recolhe duas poções de alta pureza mais um cristal de Essência Arcana!',
            finalEffects: {
              grantConsumable: { itemId: 'health_potion', quantity: 2 },
              grantMaterial: { materialId: 'essencia_arcana', quantity: 1 },
            },
          },
          {
            id: 'coletar_frascos',
            label: 'Tentar recolher os frascos prontos da bancada',
            sublabel: 'Arriscado • 65% +2 Poções / 35% vapor tóxico (-12% HP + 1 Poção)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 65,
                outcomeText:
                  'Com cuidado, vocês retiram dois frascos perfeitamente vedados antes que o fogo sob o alambique apague!',
                effects: {
                  grantConsumable: { itemId: 'health_potion', quantity: 1 },
                  grantItemId: 'mana_potion',
                },
              },
              {
                weight: 35,
                outcomeText:
                  'Um tubo trinca e libera uma nuvem cáustica! Todos tossem sofrendo -12% HP, mas conseguem salvar uma Poção de Vida intacta.',
                effects: {
                  hpPercentDelta: -0.12,
                  grantConsumable: { itemId: 'health_potion', quantity: 1 },
                },
              },
            ],
          },
          {
            id: 'quebrar_por_materiais',
            label: 'Desmontar a estrutura de longe para aproveitar os reagentes',
            sublabel: 'Seguro • +1 Pó Feérico e +1 Minério de Ferro',
            tone: 'neutral',
            outcomeText:
              'Vocês apagam a chama com areia e desmontam as conexões metálicas e frascos secos, garantindo materiais úteis sem inalar os vapores.',
            finalEffects: {
              grantMaterials: [
                { materialId: 'po_feerico', quantity: 1 },
                { materialId: 'minerio_ferro', quantity: 1 },
              ],
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 9. O ESPADACHIM SOLITÁRIO
  // =========================================================================
  {
    id: 'espadachim_solitario',
    title: 'O Espadachim Solitário',
    subtitle: 'Duelista Errante • Honra em Aço',
    icon: 'sword',
    accentColor: '#f43f5e',
    backdropClass: 'from-rose-950/90 via-slate-950/95 to-zinc-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Kaelen, a Lâmina Cinzenta',
        speakerRole: 'Duelista Errante',
        text: 'Um guerreiro de capa esfarrapada afia uma espada reluzente sentado em uma pedra lisa. Ele ergue o olhar frio ao ouvir seus passos: "Busco oponentes dignos. Enfrentem-me a sério e lhes darei minha lâmina reserva e meus segredos de forja — ou apenas troquemos golpes de treino."',
        choices: [
          {
            id: 'aceitar_duelo',
            label: 'Aceitar o duelo real contra o espadachim!',
            sublabel: 'Combate Especial • Arma Tier 2 + Receita Desconhecida + 45 Ouro na vitória',
            tone: 'combat',
            nextNodeId: 'confirmar_duelo',
          },
          {
            id: 'treinar_golpes',
            label: 'Aceitar uma sessão de treino técnico',
            sublabel: 'Seguro • +35 XP e +15% ATK apenas no próximo combate',
            tone: 'reward',
            outcomeText:
              'Durante meia hora vocês trocam estocadas controladas com lâminas cegas. A postura da equipe fica afiada e pronta para esmagar o próximo inimigo!',
            finalEffects: {
              xpDelta: 35,
              nextCombatModifier: {
                id: 'treino_espadachim_atk',
                label: 'Postura do Duelista (+15% ATK no próximo combate)',
                playerAtkMult: 1.15,
              },
            },
          },
          {
            id: 'seguir_caminho_duelista',
            label: 'Cumprimentar e seguir viagem',
            sublabel: 'Sem combate • +10 XP',
            tone: 'neutral',
            outcomeText:
              'Kaelen assente em silêncio e retorna à pedra de amolar enquanto vocês continuam pela trilha.',
            finalEffects: {
              xpDelta: 10,
            },
          },
        ],
      },
      confirmar_duelo: {
        id: 'confirmar_duelo',
        speaker: 'Kaelen, a Lâmina Cinzenta',
        speakerRole: 'Pronto para o Combate',
        text: 'Kaelen desembainha a lâmina com um som cristalino e finca um pergaminho selado no tronco ao lado: "Se vencerem, a arma e a receita são suas. Sem ressentimentos!"',
        choices: [
          {
            id: 'iniciar_duelo_espadachim',
            label: 'Sacar as armas e iniciar o duelo!',
            sublabel: 'Combate Especial (Elite) • Arma Tier 2 + Receita + 45 Ouro + 60 XP',
            tone: 'combat',
            outcomeText:
              'O aço ecoa no ar! Kaelen avança com precisão mortal!',
            finalEffects: {
              grantRecipeId: 'random_unknown',
              triggerSpecialCombat: {
                title: 'Duelo contra Kaelen, a Lâmina Cinzenta',
                enemies: ['campeao_lanca'],
                difficulty: 'elite',
                bonusGold: 45,
                bonusXp: 60,
                grantRandomEquipmentOnVictory: { tier: 2, slot: 'arma' },
              },
            },
          },
          {
            id: 'mudar_para_treino',
            label: 'Recuar do duelo letal e optar apenas pelo treino',
            sublabel: 'Seguro • +35 XP e +15% ATK no próximo combate',
            tone: 'neutral',
            outcomeText:
              'Kaelen recolhe a lâmina com um meio-sorriso: "Prudência também é virtude." Vocês treinam golpes básicos antes de partir.',
            finalEffects: {
              xpDelta: 35,
              nextCombatModifier: {
                id: 'treino_espadachim_atk',
                label: 'Postura do Duelista (+15% ATK no próximo combate)',
                playerAtkMult: 1.15,
              },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 10. LEILÃO CLANDESTINO
  // =========================================================================
  {
    id: 'leilao_clandestino',
    title: 'Leilão Clandestino',
    subtitle: 'Tenda Encoberta • Lotes Raros',
    icon: 'crown',
    accentColor: '#fbbf24',
    backdropClass: 'from-amber-950/90 via-zinc-950/95 to-purple-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Leiloeiro Mascarado',
        speakerRole: 'Mercado Clandestino',
        text: 'Lanternas vermelhas iluminam uma tenda escondida fora da rota oficial. Compradores encapuzados disputam peças de forja rara sobre um tapete de veludo. "Lote único desta noite, senhores: equipamento de segunda ordem impecável! Quem dá 45 moedas?"',
        choices: [
          {
            id: 'dar_lance',
            label: 'Cobrir o lance final por 45 Ouro',
            sublabel: '-45 Ouro • +1 Equipamento Tier 2 aleatório',
            tone: 'reward',
            condition: { minGold: 45 },
            outcomeText:
              'O martelo bate três vezes! "Vendido!" O leiloeiro entrega o estojo acolchoado contendo um equipamento Tier 2 impecável.',
            finalEffects: {
              goldDelta: -45,
              grantRandomEquipment: { tier: 2 },
            },
          },
          {
            id: 'intimidar_leilao',
            label: '[Berserker / Cavaleiro / Lanceiro] Intimidar a tenda e confiscar o lote reserva',
            sublabel: 'Exclusivo de Classe • Sem custo: Equipamento Tier 1 + 2 Minérios de Ferro',
            tone: 'class',
            condition: {
              requiredClasses: ['berserker', 'cavaleiro', 'lanceiro'],
            },
            outcomeText:
              'O peso das armas e a postura imponente silenciam toda a tenda! Os contrabandistas recuam apressados, deixando para trás um equipamento Tier 1 e dois lingotes de ferro.',
            finalEffects: {
              grantRandomEquipment: { tier: 1 },
              grantMaterial: { materialId: 'minerio_ferro', quantity: 2 },
            },
          },
          {
            id: 'furtar_materiais_ladino',
            label: '[Ladino] Furtar a bolsa de materiais raros atrás da cortina',
            sublabel: 'Exclusivo de Classe • +1 Fragmento Rúnico e +1 Essência Arcana',
            tone: 'class',
            condition: { requiredClasses: ['ladino'] },
            outcomeText:
              'Enquanto todos disputam o lote principal, você desliza pelas sombras e alivia o leiloeiro de uma bolsa cheia de reagentes raros!',
            finalEffects: {
              grantMaterials: [
                { materialId: 'fragmento_runico', quantity: 1 },
                { materialId: 'essencia_arcana', quantity: 1 },
              ],
            },
          },
          {
            id: 'assistir_e_sair',
            label: 'Apenas observar os compradores e sair discretamente',
            sublabel: 'Seguro • +15 XP',
            tone: 'neutral',
            outcomeText:
              'Vocês memorizam rotas de contrabando úteis e deixam a tenda antes que a guarda chegue.',
            finalEffects: {
              xpDelta: 15,
            },
          },
        ],
      },
    },
  },
];

