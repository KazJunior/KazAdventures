import type { BranchingEvent } from '../types/events.js';
import { UNIVERSAL_EVENTS } from './events/universalEvents.js';
import { FOREST_EVENTS } from './events/forestEvents.js';
import { CAVE_EVENTS } from './events/caveEvents.js';
import { DESERT_EVENTS } from './events/desertEvents.js';
import { ABYSS_EVENTS } from './events/abyssEvents.js';
import { VOLCANO_EVENTS } from './events/volcanoEvents.js';

export {
  UNIVERSAL_EVENTS,
  FOREST_EVENTS,
  CAVE_EVENTS,
  DESERT_EVENTS,
  ABYSS_EVENTS,
  VOLCANO_EVENTS,
};

export const CORE_BRANCHING_EVENTS: BranchingEvent[] = [
  // =========================================================================
  // 1. O VELHO DA PONTE (3 camadas ricas, charada, segredos, ermitão, combate)
  // =========================================================================
  {
    id: 'velho_da_ponte',
    title: 'O Velho da Ponte',
    subtitle: 'Passagem Estreita • Diálogo Ramificado',
    icon: 'bridge',
    accentColor: '#f59e0b',
    backdropClass: 'from-amber-950/90 via-slate-950/95 to-stone-950/95',
    isBranching: true,
    startNodeId: 'inicio',
    nodes: {
      inicio: {
        id: 'inicio',
        speaker: 'Velho Encapuzado',
        speakerRole: 'Guardião da Passagem',
        text: 'Um ancião envolto em manto cinzento está sentado sobre a mureta da ponte estreita de pedra, batendo ritmicamente seu cajado nodoso no chão. Ao ver o grupo, ele ergue o rosto sombreado: "Poucos passam por aqui sem pressa. Vão conversar com um velho... ou têm pressa demais para ouvir?"',
        choices: [
          {
            id: 'sentar_conversar',
            label: 'Sentar e conversar com o velho',
            sublabel: 'Abre 3 caminhos: charada, informações ou generosidade',
            tone: 'neutral',
            nextNodeId: 'conversa',
          },
          {
            id: 'exigir_passagem',
            label: 'Exigir passagem pela força',
            sublabel: 'Ameaçar o ancião • Risco de combate especial',
            tone: 'combat',
            nextNodeId: 'confronto',
          },
          {
            id: 'esgueirar_ladino',
            label: '[Ladino / Arqueira] Esgueirar-se pelas vigas inferiores',
            sublabel: 'Exclusivo de Classe • Baú escondido sem dano (+40 Ouro e Poção)',
            tone: 'class',
            condition: { requiredClasses: ['ladino', 'arqueira'] },
            outcomeText:
              'Com passos silenciosos sobre as vigas úmidas sob a ponte, o grupo alcança um compartimento de contrabandistas sem alertar o velho. Lá dentro reluzem 40 moedas de ouro e uma Poção de Vida intacta!',
            finalEffects: {
              goldDelta: 40,
              grantItemId: 'health_potion',
              setStoryFlag: { key: 'ponte_contrabando', value: true },
            },
          },
          {
            id: 'esgueirar_comum',
            label: 'Tentar esgueirar-se por baixo da ponte',
            sublabel: 'Arriscado • 60% tesouro (+35 Ouro) / 40% queda (-15% HP, +15 Ouro)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 60,
                outcomeText:
                  'Equilibrando-se nas pedras escorregadias do arco inferior, vocês passam despercebidos e encontram uma bolsa esquecida com 35 moedas de ouro!',
                effects: {
                  goldDelta: 35,
                  setStoryFlag: { key: 'ponte_esgueirou', value: true },
                },
              },
              {
                weight: 40,
                outcomeText:
                  'O musgo cede sob suas botas! Vocês escorregam contra as pedras da margem (-15% HP), mas ainda resgatam 15 moedas presas entre as raízes antes de subir.',
                effects: {
                  hpPercentDelta: -0.15,
                  goldDelta: 15,
                },
              },
            ],
          },
        ],
      },

      conversa: {
        id: 'conversa',
        speaker: 'Velho Encapuzado',
        speakerRole: 'Guardião da Passagem',
        text: '"Ah, boas maneiras ainda sobrevivem nestas terras!" O ancião sorri sob o capuz e apoia as mãos no cajado. "O que buscam de um velho que já viu cem expedições subirem esta estrada?"',
        choices: [
          {
            id: 'aceitar_charada',
            label: 'Aceitar a charada do velho',
            sublabel: 'Teste de sabedoria • Relíquia aleatória + 45 XP em jogo',
            tone: 'reward',
            nextNodeId: 'charada',
          },
          {
            id: 'perguntar_perigos',
            label: 'Perguntar sobre os perigos à frente',
            sublabel: 'Pode enfraquecer o próximo combate',
            tone: 'neutral',
            nextNodeId: 'perigos',
          },
          {
            id: 'oferecer_suprimentos',
            label: 'Oferecer suprimentos e descanso ao velho',
            sublabel: 'Revela o segredo do ermitão • Escolha entre 3 bênçãos',
            tone: 'reward',
            nextNodeId: 'ermitao',
          },
        ],
      },

      charada: {
        id: 'charada',
        speaker: 'Velho Encapuzado',
        speakerRole: 'Mestre de Enigmas',
        text: 'Os olhos do velho brilham em dourado suave: "Ouçam bem: Não tenho voz, mas conto histórias; não tenho pulmões, mas o fogo me devora; viajo na mochila dos sábios e guardo feitiços sem jamais lançá-los. O que sou eu?"',
        choices: [
          {
            id: 'charada_mago_bardo',
            label: '[Mago / Bardo] "Um Grimório — e cada página sua ecoa a memória do mundo."',
            sublabel: 'Resposta Perfeita de Classe • Relíquia Aleatória + 30 Ouro + 45 XP',
            tone: 'class',
            condition: { requiredClasses: ['mago', 'bardo'] },
            outcomeText:
              'O velho aplaude com admiração genuína! "Rara é a mente que não apenas acerta, mas compreende a alma da resposta." Ele retira do manto um equipamento forjado de alta qualidade e uma bolsa de moedas douradas.',
            finalEffects: {
              grantRandomEquipment: { tier: 2 },
              goldDelta: 30,
              xpDelta: 45,
              setStoryFlag: { key: 'velho_charada_mestre', value: true },
            },
          },
          {
            id: 'charada_livro',
            label: 'Responder: "Um Livro / Pergaminho"',
            sublabel: 'Responder o enigma',
            tone: 'neutral',
            outcomeText:
              '"Correto!" O ancião gargalha satisfeito e estende a mão enrugada. Um equipamento bem conservado envolto em pano de linho surge diante de vocês, acompanhado de valiosa sabedoria (+45 XP).',
            finalEffects: {
              grantRandomEquipment: { tier: 1 },
              xpDelta: 45,
              setStoryFlag: { key: 'velho_charada_acertou', value: true },
            },
          },
          {
            id: 'charada_sombra',
            label: 'Responder: "Uma Sombra na Fogueira"',
            sublabel: 'Responder o enigma',
            tone: 'neutral',
            outcomeText:
              'O velho solta uma risada enigmática que gela o ar e bate o cajado na ponte. Uma onda arcana empurra o grupo (-15% HP): "Quase... mas sombras não moram em mochilas, viajantes!"',
            finalEffects: {
              hpPercentDelta: -0.15,
            },
          },
          {
            id: 'charada_espada',
            label: 'Responder: "Uma Espada Forjada"',
            sublabel: 'Responder o enigma',
            tone: 'neutral',
            outcomeText:
              'O ancião balança a cabeça com um sorriso travesso e um estalo arcano sacode a ponte (-15% HP): "O aço não teme o fogo — ele nasce dele. Melhor sorte na próxima!"',
            finalEffects: {
              hpPercentDelta: -0.15,
            },
          },
        ],
      },

      perigos: {
        id: 'perigos',
        speaker: 'Velho Encapuzado',
        speakerRole: 'Observador da Estrada',
        text: '"Os monstros além da curva estão inquietos hoje. Conheço as fraquezas da emboscada que preparam... mas conhecimento custa caro nestas estradas. Quinze moedas e eu desenho o ponto cego deles na areia."',
        choices: [
          {
            id: 'perigos_respeito_marcial',
            label: '[Cavaleiro / Lanceiro] Saudar em postura marcial e pedir relatório tático',
            sublabel: 'Grátis por Respeito Marcial • Próx. Combate: Inimigos -20% HP/ATK',
            tone: 'class',
            condition: { requiredClasses: ['cavaleiro', 'lanceiro'] },
            outcomeText:
              'O ancião reconhece a disciplina marcial e devolve a saudação com o cajado. "Para soldados de honra, não cobro moeda." Ele revela o flanco exposto dos inimigos à frente!',
            finalEffects: {
              xpDelta: 25,
              nextCombatModifier: {
                id: 'ponte_flanco_exposto',
                label: 'Inimigos Enfraquecidos (-20% HP/ATK)',
                enemyHpMult: 0.8,
                enemyAtkMult: 0.8,
              },
            },
          },
          {
            id: 'perigos_pagar',
            label: 'Pagar 15 Ouro pelo mapa dos pontos fracos',
            sublabel: '-15 Ouro • Próximo combate: Inimigos -20% HP e -20% ATK',
            tone: 'reward',
            condition: { minGold: 15 },
            outcomeText:
              'O velho guarda as moedas e risca no chão a rota exata para surpreender o próximo grupo inimigo. Vocês avançam com enorme vantagem tática!',
            finalEffects: {
              goldDelta: -15,
              nextCombatModifier: {
                id: 'ponte_inimigos_enfraquecidos',
                label: 'Inimigos Enfraquecidos (-20% HP/ATK)',
                enemyHpMult: 0.8,
                enemyAtkMult: 0.8,
              },
            },
          },
          {
            id: 'perigos_recusar',
            label: 'Recusar pagar e observar a estrada por conta própria',
            sublabel: 'Grátis • +20 XP de reconhecimento',
            tone: 'neutral',
            outcomeText:
              'O velho dá de ombros sem ressentimento. Mesmo sem seus segredos, observar a movimentação das sombras à distância rende experiência útil (+20 XP).',
            finalEffects: {
              xpDelta: 20,
            },
          },
        ],
      },

      ermitao: {
        id: 'ermitao',
        speaker: 'Mestre Aldric, o Ermitão',
        speakerRole: 'Sábio Disfarçado',
        text: 'Ao receber água fresca e alimento do grupo, o ancião abaixa o capuz revelando cabelos prateados e um medalhão luminoso. "Testei dezenas de grupos hoje; vocês foram os únicos que estenderam a mão sem pedir nada em troca. Escolham minha dádiva!"',
        choices: [
          {
            id: 'bencao_corpo',
            label: 'Bênção do Corpo',
            sublabel: 'Restaura +40% HP e +40% Mana de todo o grupo',
            tone: 'reward',
            outcomeText:
              'Uma luz morna envolve cada herói do grupo. Ferimentos profundos se fecham e a energia arcana volta a fluir intensamente (+40% HP e +40% Mana)!',
            finalEffects: {
              hpPercentDelta: 0.4,
              manaPercentDelta: 0.4,
              setStoryFlag: { key: 'ermitao_abencoado', value: 'corpo' },
            },
          },
          {
            id: 'bencao_mente',
            label: 'Bênção da Mente',
            sublabel: 'Raro • +1 Ponto de Status permanente para cada herói',
            tone: 'reward',
            outcomeText:
              'O ermitão entrega um pergaminho antigo e frascos de energia arcana: vocês aprendem uma nova Receita de Forja e ganham +15% ATK/MAG no próximo combate!',
            finalEffects: {
              grantRecipeId: 'random_unknown',
              grantConsumable: { itemId: 'mana_potion', quantity: 1 },
              nextCombatModifier: {
                id: 'clareza_ermitao',
                label: 'Clareza Tática (+15% ATK/MAG)',
                playerAtkMult: 1.15,
              },
              setStoryFlag: { key: 'ermitao_abencoado', value: 'mente' },
            },
          },
          {
            id: 'bolsa_esquecida',
            label: 'Aceitar a Bolsa Esquecida',
            sublabel: '+45 Ouro para financiar a expedição',
            tone: 'reward',
            outcomeText:
              '"Não preciso mais de moedas neste retiro. Façam bom uso delas nas lojas à frente!" Vocês recebem 45 moedas de ouro brilhantes.',
            finalEffects: {
              goldDelta: 45,
              setStoryFlag: { key: 'ermitao_abencoado', value: 'ouro' },
            },
          },
        ],
      },

      confronto: {
        id: 'confronto',
        speaker: 'Guardião da Ponte',
        speakerRole: 'Sentinela Arcana',
        text: 'O velho se levanta de súbito — sua coluna se endireita, a aura azulada racha as pedras da ponte e runas flutuam ao redor de seu cajado! "Insolentes! Acham que atravessam minha ponte apenas gritando? Paguem o pedágio ou provem seu valor no combate!"',
        choices: [
          {
            id: 'recuar_pedagio',
            label: 'Recuar e pagar 20 Ouro de pedágio',
            sublabel: '-20 Ouro • Evita o combate especial',
            tone: 'risk',
            condition: { minGold: 20 },
            outcomeText:
              'Vocês baixam as armas e depositam 20 moedas no parapeito. A aura se recolhe lentamente e o Guardião abre passagem em silêncio severo.',
            finalEffects: {
              goldDelta: -20,
            },
          },
          {
            id: 'enfrentar_guardiao',
            label: 'Enfrentar o Guardião da Ponte!',
            sublabel: 'Combate Especial (Elite) • +75 Ouro, +70 XP, Relíquia e Lâmina Espectral!',
            tone: 'combat',
            outcomeText:
              'O Guardião convoca sentinelas espectrais e ergue sua lança rúnica! Derrotem-no para tomar sua Lâmina Espectral da Ponte!',
            finalEffects: {
              grantExclusiveItemId: 'lamina_espectro_ponte',
              setStoryFlag: { key: 'ponte_desafiou_guardiao', value: true },
              triggerSpecialCombat: {
                title: 'Guardião da Ponte',
                enemies: ['campeao_lanca', 'fada'],
                difficulty: 'elite',
                bonusGold: 75,
                bonusXp: 70,
                grantRandomEquipmentOnVictory: { tier: 2 },
              },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 2. A TAVERNA FORA DO TEMPO (3 camadas: Salão vs Porão)
  // =========================================================================
  {
    id: 'taverna_fora_tempo',
    title: 'A Taverna Fora do Tempo',
    subtitle: 'Lanternas que Nunca se Apagam',
    icon: 'camp',
    accentColor: '#eab308',
    backdropClass: 'from-amber-950/90 via-stone-950/95 to-slate-950/95',
    isBranching: true,
    startNodeId: 'fachada',
    nodes: {
      fachada: {
        id: 'fachada',
        speaker: 'Taverneiro Sem Rosto',
        speakerRole: 'Anfitrião do Limiar',
        text: 'Em meio às árvores retorcidas surge uma estalagem acolhedora que não constava em nenhum mapa. Música abafada e cheiro de hidromel quente escapam pela porta principal, enquanto um alçapão entreaberto ao lado leva a um porão envolto em névoa violeta.',
        choices: [
          {
            id: 'entrar_salao',
            label: 'Entrar no salão iluminado',
            sublabel: 'Apostas de dados, histórias de veteranos ou música',
            tone: 'neutral',
            nextNodeId: 'salao',
          },
          {
            id: 'descer_porao',
            label: 'Descer as escadas para o porão rúnico',
            sublabel: 'Barril selado ou porta proibida • Risco e relíquias',
            tone: 'risk',
            nextNodeId: 'porao',
          },
        ],
      },

      salao: {
        id: 'salao',
        speaker: 'Taverneiro Sem Rosto',
        speakerRole: 'Anfitrião do Limiar',
        text: 'O salão abriga viajantes de eras distintas. Numa mesa de carvalho, apostadores agitam dados de osso; ao canto, um veterano coberto de cicatrizes observa um mapa antigo; e um pequeno palco vazio reluz sob velas douradas.',
        choices: [
          {
            id: 'apostar_dados_r1',
            label: 'Sentar na mesa de dados (Apostar 15 Ouro)',
            sublabel: '-15 Ouro agora • Pode ganhar até +60 Ouro em 2 rodadas',
            tone: 'risk',
            condition: { minGold: 15 },
            immediateEffects: { goldDelta: -15 },
            nextNodeId: 'dados_r1',
          },
          {
            id: 'conversar_veterano',
            label: 'Conversar com o veterano de guerra',
            sublabel: 'Treinamento tático (+35 XP, +15% ATK próx. luta e 📜 1 Receita de Forja!)',
            tone: 'reward',
            outcomeText:
              'O veterano compartilha segredos de posicionamento e rabisca um diagrama antigo de forja no guardanapo (+35 XP, +15% ATK/MAG e 1 Receita desconhecida)!',
            finalEffects: {
              xpDelta: 35,
              grantRecipeId: 'random_unknown',
              nextCombatModifier: {
                id: 'taverna_tatica_veterano',
                label: 'Postura do Veterano (+15% ATK/MAG)',
                playerAtkMult: 1.15,
              },
            },
          },
          {
            id: 'bardo_apresentacao',
            label: '[Bardo] Subir ao palco e tocar uma balada épica',
            sublabel: 'Exclusivo de Bardo • +55 Ouro em gorjetas, +30% Mana e +30 XP',
            tone: 'class',
            condition: { requiredClasses: ['bardo'] },
            outcomeText:
              'As notas reverberam pelo salão atemporal! Os viajantes levantam suas canecas em êxtase, cobrindo o palco com moedas antigas (+55 Ouro) enquanto o espírito do grupo se renova (+30% Mana e +30 XP)!',
            finalEffects: {
              goldDelta: 55,
              manaPercentDelta: 0.3,
              xpDelta: 30,
              setStoryFlag: { key: 'taverna_estrela_bardo', value: true },
            },
          },
        ],
      },

      dados_r1: {
        id: 'dados_r1',
        speaker: 'Apostador de Ossos',
        speakerRole: 'Mestre da Mesa',
        text: 'Os dados rolam e param num par alto! Você já garantiu 30 moedas sobre a mesa — recuperando a aposta em dobro. O apostador sorri de canto: "Vai recolher o lucro seguro agora... ou dobra tudo numa última jogada?"',
        choices: [
          {
            id: 'dados_recolher',
            label: 'Recolher os ganhos e sair da mesa',
            sublabel: 'Seguro • +30 Ouro (lucro líquido de +15 Ouro)',
            tone: 'reward',
            outcomeText:
              'Sabendo a hora certa de parar, vocês embolsam as 30 moedas sob acenos respeitosos dos jogadores.',
            finalEffects: {
              goldDelta: 30,
            },
          },
          {
            id: 'dados_dobrar',
            label: 'Dobrar a aposta na 2ª rodada!',
            sublabel: '55% ganhar +65 Ouro e Elixir / 45% perder tudo (-10% HP do choque)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 55,
                outcomeText:
                  'TRÊS SEIS! A mesa explode em aplausos! Vocês saem com 65 moedas de ouro e um Elixir de Mana como prêmio da casa!',
                effects: {
                  goldDelta: 65,
                  grantItemId: 'mana_potion',
                },
              },
              {
                weight: 45,
                outcomeText:
                  'Os dados caem em olhos de serpente... Uma fumaça gelada sobe da mesa drenando parte da sua vitalidade (-10% HP) enquanto o apostador recolhe o pote.',
                effects: {
                  hpPercentDelta: -0.1,
                },
              },
            ],
          },
        ],
      },

      porao: {
        id: 'porao',
        speaker: 'Voz das Profundezas',
        speakerRole: 'Eco do Porão',
        text: 'No subsolo úmido repousam um barril gigantesco selado com cera esmeralda e, ao fundo, uma porta pesada coberta de runas pulsantes que vibram ao ritmo de corações batendo.',
        choices: [
          {
            id: 'abrir_barril',
            label: 'Quebrar o selo do barril esmeralda',
            sublabel: '65% tônico raro (+30% HP/Mana + Poção) / 35% vapor tóxico (-15% HP)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 65,
                outcomeText:
                  'Um aroma adocicado preenche o porão! O elixir preservado restaura +30% HP e +30% Mana da equipe, e vocês enchem um frasco extra (Poção de Vida)!',
                effects: {
                  hpPercentDelta: 0.3,
                  manaPercentDelta: 0.3,
                  grantItemId: 'health_potion',
                },
              },
              {
                weight: 35,
                outcomeText:
                  'O barril havia fermentado em névoa corrosiva! Todos tossem (-15% HP), mas encontram 25 moedas presas no fundo falso.',
                effects: {
                  hpPercentDelta: -0.15,
                  goldDelta: 25,
                },
              },
            ],
          },
          {
            id: 'abrir_porta_runica',
            label: 'Forçar a porta rúnica proibida',
            sublabel: 'Sacrifício (-15% HP) • Garante 1 Relíquia Aleatória + 30 XP',
            tone: 'reward',
            outcomeText:
              'As runas queimam suas mãos ao ceder (-15% HP), mas atrás da porta repousa um baú intocado contendo um Equipamento Tier 2 e materiais raros (+30 XP)!',
            finalEffects: {
              hpPercentDelta: -0.15,
              grantRandomEquipment: { tier: 2 },
              grantMaterial: { materialId: 'fragmento_runico', quantity: 2 },
              xpDelta: 30,
              setStoryFlag: { key: 'taverna_porta_runica', value: true },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 3. O MERCADOR DE MEMÓRIAS (Pactos com contraproposta + inspeção arcana)
  // =========================================================================
  {
    id: 'mercador_memorias',
    title: 'O Mercador de Memórias',
    subtitle: 'Frascos de Lembranças Brilhantes',
    icon: 'merchant',
    accentColor: '#a855f7',
    backdropClass: 'from-purple-950/90 via-slate-950/95 to-indigo-950/95',
    isBranching: true,
    startNodeId: 'encontro',
    nodes: {
      encontro: {
        id: 'encontro',
        speaker: 'Vesper, o Colecionador',
        speakerRole: 'Mercador de Memórias',
        text: 'Uma carroça coberta por dezenas de frascos luminescentes estaciona sob o nevoeiro. O mercador ajusta seus óculos de cristal: "Ouro enferruja, aço quebra — mas memórias de bravura, dor e magia duram para sempre. Vamos fechar um pacto?"',
        choices: [
          {
            id: 'pacto_vitalidade',
            label: 'Negociar o Frasco de Poder (+1 Ponto de Status)',
            sublabel: 'Exige sacrifício de HP — abre contraproposta',
            tone: 'risk',
            nextNodeId: 'negociar_status',
          },
          {
            id: 'pacto_reliquia',
            label: 'Negociar o Frasco Dourado (Relíquia Aleatória)',
            sublabel: 'Exige Ouro ou Mana — abre contraproposta',
            tone: 'reward',
            nextNodeId: 'negociar_reliquia',
          },
          {
            id: 'inspecionar_frascos',
            label: '[Alquimista / Mago] Inspecionar os frascos e destilar resíduo etéreo',
            sublabel: 'Exclusivo de Classe • Sem pacto! +40 XP, +30% Mana e Bomba Ácida',
            tone: 'class',
            condition: { requiredClasses: ['alquimista', 'mago'] },
            outcomeText:
              'Reconhecendo a assinatura alquímica nos vidros rachados da traseira, vocês coletam condensado puro sem perder uma gota de memória. Vesper assente impressionado (+40 XP, +30% Mana e +1 Bomba Ácida)!',
            finalEffects: {
              xpDelta: 40,
              manaPercentDelta: 0.3,
              grantItemId: 'acid_bomb',
              setStoryFlag: { key: 'mercador_memorias_respeito', value: true },
            },
          },
          {
            id: 'recusar_pactos',
            label: 'Recusar qualquer pacto e seguir adiante',
            sublabel: 'Seguro • Recupera +15% Mana ao manter a mente intacta',
            tone: 'neutral',
            outcomeText:
              '"Sensato... mas tedioso." Vesper acena enquanto sua carroça desaparece na bruma. A mente limpa traz serenidade (+15% Mana).',
            finalEffects: {
              manaPercentDelta: 0.15,
            },
          },
        ],
      },

      negociar_status: {
        id: 'negociar_status',
        speaker: 'Vesper, o Colecionador',
        speakerRole: 'Mercador de Memórias',
        text: '"Uma memória de batalha condensada vale muito! Posso entregá-la agora por 25% da vitalidade de cada herói... ou, se preferirem pechinchar, 15% de vitalidade mais 20 moedas."',
        choices: [
          {
            id: 'status_sangue',
            label: 'Aceitar o pacto puro (-25% HP)',
            sublabel: '-25% HP • +1 Ponto de Status para cada herói e +25 XP',
            tone: 'risk',
            outcomeText:
              'Um fio prateado se desprende de cada herói e entra no frasco (-25% HP). Em troca, o colecionador entrega um Equipamento Tier 2 e 1 Receita de Forja (+35 XP)!',
            finalEffects: {
              hpPercentDelta: -0.25,
              grantRandomEquipment: { tier: 2 },
              grantRecipeId: 'random_unknown',
              xpDelta: 35,
            },
          },
          {
            id: 'status_pechincha',
            label: 'Contraproposta: -15% HP e 20 Ouro',
            sublabel: '-15% HP e -20 Ouro • +1 Equipamento Tier 1 e +2 Essências Arcanas',
            tone: 'reward',
            condition: { minGold: 20 },
            outcomeText:
              '"Ah, negociadores pragmáticos!" O preço em vitalidade é menor (-15% HP, -20 Ouro) e o grupo conquista um Equipamento Tier 1 e 2 Essências Arcanas!',
            finalEffects: {
              hpPercentDelta: -0.15,
              goldDelta: -20,
              grantRandomEquipment: { tier: 1 },
              grantMaterial: { materialId: 'essencia_arcana', quantity: 2 },
            },
          },
          {
            id: 'status_desistir',
            label: 'Desistir deste pacto e pegar uma amostra barata',
            sublabel: 'Seguro • +15% ATK/DEF no próximo combate por -10 Ouro',
            tone: 'neutral',
            condition: { minGold: 10 },
            outcomeText:
              'Vocês optam por um pequeno frasco de reflexos temporários (-10 Ouro), garantindo +15% ATK e +15% DEF no próximo embate!',
            finalEffects: {
              goldDelta: -10,
              nextCombatModifier: {
                id: 'memoria_reflexos',
                label: 'Memória de Combate (+15% ATK/DEF)',
                playerAtkMult: 1.15,
                playerDefMult: 1.15,
              },
            },
          },
        ],
      },

      negociar_reliquia: {
        id: 'negociar_reliquia',
        speaker: 'Vesper, o Colecionador',
        speakerRole: 'Mercador de Memórias',
        text: 'Ele ergue uma relíquia envolta em névoa dourada: "Quarenta moedas... ou metade disso se cederem metade da sua Mana atual para alimentar minhas lamparinas."',
        choices: [
          {
            id: 'reliquia_ouro',
            label: 'Pagar 40 Ouro pela Relíquia',
            sublabel: '-40 Ouro • +1 Relíquia Aleatória',
            tone: 'reward',
            condition: { minGold: 40 },
            outcomeText:
              'As moedas tilintam no balcão e o mercador entrega um Equipamento Tier 2 impecável!',
            finalEffects: {
              goldDelta: -40,
              grantRandomEquipment: { tier: 2 },
            },
          },
          {
            id: 'reliquia_mana_ouro',
            label: 'Contraproposta: 20 Ouro e -50% Mana',
            sublabel: '-20 Ouro e -50% Mana • +1 Equipamento Tier 2',
            tone: 'risk',
            condition: { minGold: 20 },
            outcomeText:
              'As lamparinas brilham em azul intenso drenando sua energia arcana (-50% Mana, -20 Ouro), mas o Equipamento Tier 2 agora pertence a vocês!',
            finalEffects: {
              goldDelta: -20,
              manaPercentDelta: -0.5,
              grantRandomEquipment: { tier: 2 },
            },
          },
          {
            id: 'reliquia_recusar',
            label: 'Agradecer e sair sem comprar',
            sublabel: 'Seguro • +15 XP de observação',
            tone: 'neutral',
            outcomeText:
              'Vocês se despedem do colecionador sem ceder suas lembranças, levando apenas novas reflexões (+15 XP).',
            finalEffects: {
              xpDelta: 15,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 4. O JULGAMENTO DA ÁRVORE ANCIÃ (2 perguntas encadeadas -> 3 desfechos)
  // =========================================================================
  {
    id: 'julgamento_arvore',
    title: 'O Julgamento da Árvore Anciã',
    subtitle: 'Raízes que Lembram Tudo',
    icon: 'fairy',
    accentColor: '#10b981',
    backdropClass: 'from-emerald-950/90 via-slate-950/95 to-teal-950/95',
    isBranching: true,
    biomes: ['floresta'],
    startNodeId: 'pergunta_1',
    nodes: {
      pergunta_1: {
        id: 'pergunta_1',
        speaker: 'Árvore Anciã',
        speakerRole: 'Voz da Floresta',
        text: 'Um carvalho colossal abre dois olhos luminosos na casca musgosa e bloqueia a clareira com raízes vivas. Uma voz profunda vibra no peito de todos: "Primeira prova, mortais: o que guia suas lâminas através das minhas terras?"',
        choices: [
          {
            id: 'resposta_protecao',
            label: '"Viemos purificar a corrupção e proteger os inocentes."',
            sublabel: 'Caminho da Harmonia',
            tone: 'reward',
            nextNodeId: 'pergunta_2_luz',
          },
          {
            id: 'resposta_poder',
            label: '"Buscamos poder, tesouros e glória — custe o que custar."',
            sublabel: 'Caminho da Ambição',
            tone: 'risk',
            nextNodeId: 'pergunta_2_sombra',
          },
        ],
      },

      pergunta_2_luz: {
        id: 'pergunta_2_luz',
        speaker: 'Árvore Anciã',
        speakerRole: 'Voz da Floresta',
        text: 'As folhas cintilam em verde-esmeralda. "Segunda prova: se a floresta exigir um sacrifício para curar a podridão, o que vocês ofereceriam?"',
        choices: [
          {
            id: 'oferecer_vigor',
            label: 'Oferecer um pouco de sua própria Mana (-25% Mana) para nutrir a raiz',
            sublabel: 'Bênção da Raiz • +35% HP, +40 XP e +20% DEF no próx. combate',
            tone: 'reward',
            outcomeText:
              'As raízes absorvem sua energia e florescem instantaneamente! A Árvore Anciã concede a Bênção da Raiz: +35% HP, +40 XP e uma muralha natural no próximo combate!',
            finalEffects: {
              manaPercentDelta: -0.25,
              hpPercentDelta: 0.35,
              xpDelta: 40,
              setStoryFlag: { key: 'arvore_bencao_raiz', value: true },
              nextCombatModifier: {
                id: 'bencao_da_raiz',
                label: 'Bênção da Raiz (+20% DEF/RES)',
                playerDefMult: 1.2,
              },
            },
          },
          {
            id: 'oferecer_ouro_raiz',
            label: 'Recusar sacrifícios e exigir que a natureza se cure sozinha',
            sublabel: 'Desperta os Guardiões da Floresta • Combate Especial (Hard)',
            tone: 'combat',
            outcomeText:
              '"Palavras vazias!" A casca ruge e raízes erguem sentinelas rúnicas e fadas furiosas para testar sua coragem em combate!',
            finalEffects: {
              triggerSpecialCombat: {
                title: 'Guardiões da Árvore Anciã',
                enemies: ['pedrinha', 'fada', 'pedrinha'],
                difficulty: 'hard',
                bonusGold: 55,
                bonusXp: 65,
              },
            },
          },
        ],
      },

      pergunta_2_sombra: {
        id: 'pergunta_2_sombra',
        speaker: 'Árvore Anciã',
        speakerRole: 'Voz da Floresta',
        text: 'As raízes se retorcem em âmbar escuro. "Ao menos são honestos. Segunda prova: aceitam carregar o peso de um Tributo Sombrio em troca de força imediata?"',
        choices: [
          {
            id: 'aceitar_tributo',
            label: 'Aceitar o Tributo Sombrio (-20% HP)',
            sublabel: '-20% HP • +50 Ouro, +1 Equipamento Tier 2 e +20% ATK próx. combate',
            tone: 'risk',
            outcomeText:
              'Espinhos negros drenam parte da sua vitalidade (-20% HP), mas das raízes brotam 50 moedas antigas e um Equipamento Tier 2 impregnado de fúria selvagem (+20% ATK no próximo combate)!',
            finalEffects: {
              hpPercentDelta: -0.2,
              goldDelta: 50,
              grantRandomEquipment: { tier: 2 },
              setStoryFlag: { key: 'arvore_tributo_sombrio', value: true },
              nextCombatModifier: {
                id: 'tributo_sombrio',
                label: 'Tributo Sombrio (+20% ATK/MAG)',
                playerAtkMult: 1.2,
              },
            },
          },
          {
            id: 'desafiar_arvore',
            label: 'Cortar as raízes e abrir caminho na força!',
            sublabel: 'Combate Especial (Elite) • +70 Ouro, +75 XP e Relíquia na vitória',
            tone: 'combat',
            outcomeText:
              'A copa treme com um trovão de folhas! Sentinelas de pedra e fadas guardiãs cercam o grupo imediatamente!',
            finalEffects: {
              triggerSpecialCombat: {
                title: 'Ira dos Guardiões da Floresta',
                enemies: ['pedrinha', 'fada_ladra', 'pedrinha'],
                difficulty: 'elite',
                bonusGold: 70,
                bonusXp: 75,
                grantRandomEquipmentOnVictory: { tier: 2 },
              },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 5. A CARAVANA AFUNDADA (Escolha inicial -> 2º dilema único em cada ramo)
  // =========================================================================
  {
    id: 'caravana_afundada',
    title: 'A Caravana Afundada',
    subtitle: 'Lamaçal Traiçoeiro',
    icon: 'chest',
    accentColor: '#38bdf8',
    backdropClass: 'from-cyan-950/90 via-slate-950/95 to-stone-950/95',
    isBranching: true,
    startNodeId: 'resgate',
    nodes: {
      resgate: {
        id: 'resgate',
        speaker: 'Condutor da Caravana',
        speakerRole: 'Mercador em Apuros',
        text: 'Uma carroça comercial afunda rapidamente em um lamaçal borbulhante! Há tempo para alcançar apenas uma coisa antes que a lama engula tudo: o mercador preso sob a roda, um baú reforçado escorregando para o fundo ou os caixotes de suprimentos.',
        choices: [
          {
            id: 'salvar_mercador',
            label: 'Puxar o Mercador antes que afunde',
            sublabel: 'Caminho do Resgate • Abre dilema de recompensa',
            tone: 'reward',
            nextNodeId: 'ramo_mercador',
          },
          {
            id: 'salvar_bau',
            label: 'Agarrar o Baú Selado de Bronze',
            sublabel: 'Caminho da Ganância • Como abrir o selo?',
            tone: 'risk',
            nextNodeId: 'ramo_bau',
          },
          {
            id: 'salvar_suprimentos',
            label: 'Resgatar os Caixotes de Suprimentos',
            sublabel: 'Caminho Tático • Usar agora ou guardar itens',
            tone: 'neutral',
            nextNodeId: 'ramo_suprimentos',
          },
        ],
      },

      ramo_mercador: {
        id: 'ramo_mercador',
        speaker: 'Mercador Resgatado',
        speakerRole: 'Comerciante Grato',
        text: 'Tossindo lama, o mercador aperta suas mãos: "Vocês salvaram minha vida! Perdi quase tudo na carroça, mas guardo duas coisas no meu casaco: minhas últimas moedas ou um amuleto de família. Qual aceitam?"',
        choices: [
          {
            id: 'mercador_amuleto',
            label: 'Aceitar o Amuleto de Família',
            sublabel: '+1 Relíquia Aleatória e +25 XP',
            tone: 'reward',
            outcomeText:
              '"Que este equipamento proteja vocês como me protegeram hoje!" O mercador entrega um Equipamento Tier 1 e +25 XP.',
            finalEffects: {
              grantRandomEquipment: { tier: 1 },
              xpDelta: 25,
              setStoryFlag: { key: 'caravana_salvou_mercador', value: true },
            },
          },
          {
            id: 'mercador_moedas',
            label: 'Aceitar a Bolsa de Moedas e um conselho da estrada',
            sublabel: '+45 Ouro e +1 Poção de Vida',
            tone: 'reward',
            outcomeText:
              'O comerciante entrega 45 moedas e uma Poção de Vida de emergência antes de partir para a cidade segura.',
            finalEffects: {
              goldDelta: 45,
              grantItemId: 'health_potion',
            },
          },
        ],
      },

      ramo_bau: {
        id: 'ramo_bau',
        speaker: 'Narração',
        speakerRole: 'Baú de Bronze Selado',
        text: 'Vocês arrastam o baú pesado para terreno firme enquanto o mercador consegue escapar sozinho xingando ao longe. O fecho possui uma armadilha de agulhas visível.',
        choices: [
          {
            id: 'bau_desarmar_ladino',
            label: '[Ladino / Arqueira] Desarmar a armadilha com precisão',
            sublabel: 'Exclusivo de Classe • +65 Ouro e +1 Bomba de Fumaça sem dano',
            tone: 'class',
            condition: { requiredClasses: ['ladino', 'arqueira'] },
            outcomeText:
              'Um clique limpo desativa o mecanismo! Dentro do baú reluzem 65 moedas de ouro e uma Bomba de Fumaça impecável!',
            finalEffects: {
              goldDelta: 65,
              grantItemId: 'smoke_bomb',
            },
          },
          {
            id: 'bau_arrombar',
            label: 'Arrombar na força bruta',
            sublabel: '60% +60 Ouro sem dano / 40% agulha venenosa (-18% HP, +40 Ouro)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 60,
                outcomeText:
                  'A tampa salta longe desarmando o gatilho! Vocês recolhem 60 moedas de ouro intactas!',
                effects: {
                  goldDelta: 60,
                },
              },
              {
                weight: 40,
                outcomeText:
                  'A armadilha dispara uma nuvem ácida (-18% HP), mas vocês ainda saqueiam 40 moedas de dentro do baú!',
                effects: {
                  hpPercentDelta: -0.18,
                  goldDelta: 40,
                },
              },
            ],
          },
        ],
      },

      ramo_suprimentos: {
        id: 'ramo_suprimentos',
        speaker: 'Narração',
        speakerRole: 'Caixotes Impermeáveis',
        text: 'Os caixotes contêm rações frescas, bandagens medicinais e frascos de alquimia embalados em palha. Vocês podem consumir tudo agora para se recuperar ou embalar os melhores frascos para a mochila.',
        choices: [
          {
            id: 'suprimentos_banquete',
            label: 'Fazer um descanso rápido e usar os suprimentos agora',
            sublabel: '+35% HP, +35% Mana e +20 XP para todo o grupo',
            tone: 'reward',
            outcomeText:
              'O descanso improvisado revigora completamente a expedição (+35% HP, +35% Mana e +20 XP)!',
            finalEffects: {
              hpPercentDelta: 0.35,
              manaPercentDelta: 0.35,
              xpDelta: 20,
            },
          },
          {
            id: 'suprimentos_embalar',
            label: 'Guardar os frascos táticos e vender o restante no caminho',
            sublabel: '+1 Bomba Ácida, +25 Ouro e +15% HP',
            tone: 'reward',
            outcomeText:
              'Vocês separam uma Bomba Ácida intacta, moedas soltas (+25 Ouro) e enfaixam arranhões (+15% HP).',
            finalEffects: {
              grantItemId: 'acid_bomb',
              goldDelta: 25,
              hpPercentDelta: 0.15,
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 6. A FORJA ESQUECIDA DO ANÃO (O que forjar -> Esfriar vs Puxar Fole)
  // =========================================================================
  {
    id: 'forja_anao',
    title: 'A Forja Esquecida do Anão',
    subtitle: 'Brasas Eternas na Rocha',
    icon: 'forge',
    accentColor: '#f97316',
    backdropClass: 'from-orange-950/90 via-stone-950/95 to-slate-950/95',
    isBranching: true,
    startNodeId: 'escolha_peca',
    nodes: {
      escolha_peca: {
        id: 'escolha_peca',
        speaker: 'Espírito do Ferreiro Anão',
        speakerRole: 'Mestre da Bigorna',
        text: 'Numa gruta aquecida por brasas que ainda ardem sem lenha, uma bigorna rúnica vibra com calor antigo. Um espírito barbudo surge na fumaça: "Aço bom exige coragem! O que vão temperar na minha forja hoje?"',
        choices: [
          {
            id: 'forjar_arma',
            label: 'Temperar as Armas do Grupo',
            sublabel: 'Foco ofensivo (+ATK/MAG ou +1 Ponto de Status)',
            tone: 'reward',
            nextNodeId: 'temperatura_arma',
          },
          {
            id: 'forjar_armadura',
            label: 'Reforçar Armaduras e Escudos',
            sublabel: 'Foco defensivo (+DEF/RES, cura ou Relíquia)',
            tone: 'reward',
            nextNodeId: 'temperatura_armadura',
          },
          {
            id: 'fundir_ouro',
            label: 'Fundir 20 Ouro em Lingote Rúnico',
            sublabel: '-20 Ouro agora • Pode dobrar o ouro ou gerar Relíquia',
            tone: 'risk',
            condition: { minGold: 20 },
            immediateEffects: { goldDelta: -20 },
            nextNodeId: 'temperatura_ouro',
          },
        ],
      },

      temperatura_arma: {
        id: 'temperatura_arma',
        speaker: 'Espírito do Ferreiro Anão',
        speakerRole: 'Mestre da Bigorna',
        text: 'As lâminas brilham em vermelho vivo sobre a bigorna! "Já estão fortes o bastante para esfriar no óleo... mas se puxarem o fole ao máximo, o aço pode despertar um fio lendário — ou estourar na cara de vocês!"',
        choices: [
          {
            id: 'arma_esfriar',
            label: 'Esfriar com segurança',
            sublabel: 'Seguro • +20% ATK/MAG próx. combate, +25 XP e 📜 1 Receita de Forja!',
            tone: 'reward',
            outcomeText:
              'Vapor chiante sobe da tina de óleo. O espírito anão aprova sua técnica e grava uma receita esquecida no seu grimório (+20% ATK/MAG, +25 XP e 1 Receita)!',
            finalEffects: {
              xpDelta: 25,
              grantRecipeId: 'random_unknown',
              nextCombatModifier: {
                id: 'forja_fio_seguro',
                label: 'Armas Temperadas (+20% ATK/MAG)',
                playerAtkMult: 1.2,
              },
            },
          },
          {
            id: 'arma_fole_max',
            label: 'Puxar o fole ao máximo!',
            sublabel: '60% Obra-Prima (+1 Pt Status + Receita + +30% ATK) / 40% Explosão (-20% HP)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 60,
                outcomeText:
                  'A chama azul envolve a bigorna em perfeição absoluta! Vocês forjam uma Arma Tier 2, ganham +30% ATK/MAG no próximo combate e o segredo de 1 Receita de Forja!',
                effects: {
                  grantRandomEquipment: { tier: 2, slot: 'arma' },
                  grantRecipeId: 'random_unknown',
                  nextCombatModifier: {
                    id: 'forja_obra_prima',
                    label: 'Têmpera Obra-Prima (+30% ATK/MAG)',
                    playerAtkMult: 1.3,
                  },
                },
              },
              {
                weight: 40,
                outcomeText:
                  'A forja superaquece e explode em faíscas incandescentes (-20% HP)! Mesmo chamuscados, vocês salvam +15 XP da tentativa.',
                effects: {
                  hpPercentDelta: -0.2,
                  xpDelta: 15,
                },
              },
            ],
          },
        ],
      },

      temperatura_armadura: {
        id: 'temperatura_armadura',
        speaker: 'Espírito do Ferreiro Anão',
        speakerRole: 'Mestre da Bigorna',
        text: 'As placas de proteção absorvem o brilho das brasas. "Esfriar agora garante defesa sólida; levar ao limite pode fundir uma Relíquia de aço rúnico — mas o calor pode rachar tudo!"',
        choices: [
          {
            id: 'armadura_esfriar',
            label: 'Esfriar com segurança',
            sublabel: 'Seguro • +25% DEF/RES no próx. combate e +20% HP',
            tone: 'reward',
            outcomeText:
              'As placas ficam firmes e leves como pena. Vocês seguem renovados (+20% HP e +25% DEF/RES no próximo combate)!',
            finalEffects: {
              hpPercentDelta: 0.2,
              nextCombatModifier: {
                id: 'forja_armadura_segura',
                label: 'Armadura Reforçada (+25% DEF/RES)',
                playerDefMult: 1.25,
              },
            },
          },
          {
            id: 'armadura_fole_max',
            label: 'Puxar o fole ao máximo!',
            sublabel: '60% Relíquia Aleatória + +25% DEF / 40% Explosão (-20% HP)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 60,
                outcomeText:
                  'O espírito gargalha triunfante! Do metal incandescente nasce um Peitoral Tier 2, além de +25% DEF/RES no próximo combate!',
                effects: {
                  grantRandomEquipment: { tier: 2, slot: 'peitoral' },
                  nextCombatModifier: {
                    id: 'forja_muralha_runica',
                    label: 'Muralha Rúnica (+25% DEF/RES)',
                    playerDefMult: 1.25,
                  },
                },
              },
              {
                weight: 40,
                outcomeText:
                  'O molde racha com um estrondo e brasas atingem o grupo (-20% HP)! Ao menos a experiência ensina cautela (+15 XP).',
                effects: {
                  hpPercentDelta: -0.2,
                  xpDelta: 15,
                },
              },
            ],
          },
        ],
      },

      temperatura_ouro: {
        id: 'temperatura_ouro',
        speaker: 'Espírito do Ferreiro Anão',
        speakerRole: 'Mestre da Bigorna',
        text: 'As 20 moedas derretem num cadinho brilhante de ouro líquido. "Posso moldar um lingote limpo de valor dobrado... ou tentar infundir magia anã no metal!"',
        choices: [
          {
            id: 'ouro_esfriar',
            label: 'Moldar lingote puro com segurança',
            sublabel: 'Seguro • +45 Ouro (+25 Ouro de lucro líquido)',
            tone: 'reward',
            outcomeText:
              'O lingote rúnico reluz impecável — vale 45 moedas de ouro puras!',
            finalEffects: {
              goldDelta: 45,
            },
          },
          {
            id: 'ouro_fole_max',
            label: 'Puxar o fole ao máximo para infusão arcana!',
            sublabel: '55% Relíquia + 55 Ouro / 45% Cadinho racha (-15% HP, recupera 15 Ouro)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 55,
                outcomeText:
                  'OURO ALQUÍMICO PERFEITO! Vocês retiram um Equipamento Tier 2 e 55 moedas resplandecentes da forja!',
                effects: {
                  grantRandomEquipment: { tier: 2 },
                  goldDelta: 55,
                },
              },
              {
                weight: 45,
                outcomeText:
                  'O cadinho trinca espirrando metal quente (-15% HP). Vocês ainda raspam 15 moedas resfriadas da pedra.',
                effects: {
                  hpPercentDelta: -0.15,
                  goldDelta: 15,
                },
              },
            ],
          },
        ],
      },
    },
  },

  // =========================================================================
  // 7. O ESPELHO DAS ALMAS (Diálogo com o reflexo + combate especial + classe)
  // =========================================================================
  {
    id: 'espelho_almas',
    title: 'O Espelho das Almas',
    subtitle: 'Cristal que Devolve o Olhar',
    icon: 'moon',
    accentColor: '#6366f1',
    backdropClass: 'from-indigo-950/90 via-slate-950/95 to-fuchsia-950/90',
    isBranching: true,
    startNodeId: 'reflexo',
    nodes: {
      reflexo: {
        id: 'reflexo',
        speaker: 'Reflexo da Expedição',
        speakerRole: 'Eco no Espelho',
        text: 'Em uma câmara silenciosa ergue-se um espelho alto de prata negra. Seu reflexo não imita seus movimentos — ele sorri e fala em uníssono: "Somos o que vocês poderiam ser sem medo. Querem trocar algo conosco... ou têm coragem de nos quebrar?"',
        choices: [
          {
            id: 'negociar_reflexo',
            label: 'Dialogar e negociar poder com o reflexo',
            sublabel: 'Abre 2 pactos distintos de poder',
            tone: 'neutral',
            nextNodeId: 'pacto_espelho',
          },
          {
            id: 'drenar_necromante_curandeiro',
            label: '[Necromante / Curandeiro] Canalizar e drenar a essência do espelho',
            sublabel: 'Exclusivo de Classe • +40% HP/Mana, +40 XP e ★ Olho do Oráculo!',
            tone: 'class',
            condition: { requiredClasses: ['necromante', 'curandeiro'] },
            outcomeText:
              'Com domínio absoluto sobre a fronteira entre alma e luz, vocês extraem a gema central do espelho antes que o reflexo reaja (+40% HP, +40% Mana, +40 XP e item exclusivo Olho do Oráculo)!',
            finalEffects: {
              hpPercentDelta: 0.4,
              manaPercentDelta: 0.4,
              xpDelta: 40,
              grantExclusiveItemId: 'olho_do_oraculo',
              setStoryFlag: { key: 'espelho_drenado', value: true },
            },
          },
          {
            id: 'quebrar_espelho',
            label: 'Estilhaçar o Espelho das Almas!',
            sublabel: 'Combate Especial (Elite) • Alto XP (+95 XP), +60 Ouro e ★ Olho do Oráculo!',
            tone: 'combat',
            outcomeText:
              'O cristal explode em cacos flutuantes! O Olho do Oráculo cai aos seus pés enquanto o Eco Sombrio salta do espelho para o combate!',
            finalEffects: {
              grantExclusiveItemId: 'olho_do_oraculo',
              setStoryFlag: { key: 'espelho_quebrado', value: true },
              triggerSpecialCombat: {
                title: 'Ecos do Espelho das Almas',
                enemies: ['acolito_lich', 'fada_ladra'],
                difficulty: 'elite',
                bonusGold: 60,
                bonusXp: 95,
                grantRandomEquipmentOnVictory: { tier: 2 },
              },
            },
          },
        ],
      },

      pacto_espelho: {
        id: 'pacto_espelho',
        speaker: 'Reflexo da Expedição',
        speakerRole: 'Eco no Espelho',
        text: '"Temos duas trocas justas. Deem-nos parte da sua reserva arcana por sabedoria eterna, ou entreguem um pouco de sangue para afiar seu poder no próximo confronto."',
        choices: [
          {
            id: 'espelho_sabedoria',
            label: 'Trocar -40% Mana por Sabedoria Eterna',
            sublabel: '-40% Mana • +1 Ponto de Status para cada herói e +35 XP',
            tone: 'reward',
            outcomeText:
              'O reflexo encosta a palma no vidro gelado. Sua Mana escoa (-40% Mana), mas vocês recebem um Acessório Tier 2, +2 Essências Arcanas e +40 XP!',
            finalEffects: {
              manaPercentDelta: -0.4,
              grantRandomEquipment: { tier: 2, slot: 'acessorio' },
              grantMaterial: { materialId: 'essencia_arcana', quantity: 2 },
              xpDelta: 40,
            },
          },
          {
            id: 'espelho_poder',
            label: 'Trocar -18% HP por Poder Sombrio e Ouro',
            sublabel: '-18% HP • +45 Ouro e +25% ATK/MAG (Recompensa 1.5x no próx. combate)',
            tone: 'risk',
            outcomeText:
              'O espelho tinge-se de carmesim (-18% HP), derramando 45 moedas de prata e envolvendo suas armas em aura espelhada (+25% ATK/MAG e 1.5x recompensa no próximo combate)!',
            finalEffects: {
              hpPercentDelta: -0.18,
              goldDelta: 45,
              nextCombatModifier: {
                id: 'reflexo_poder_espelhado',
                label: 'Poder Espelhado (+25% ATK/MAG • 1.5x Recompensa)',
                playerAtkMult: 1.25,
                rewardMult: 1.5,
              },
            },
          },
        ],
      },
    },
  },

  // =========================================================================
  // 8. ACAMPAMENTO DE MERCENÁRIOS (Abordagem Pacífica vs Hostil)
  // =========================================================================
  {
    id: 'acampamento_mercenarios',
    title: 'Acampamento de Mercenários',
    subtitle: 'Bandeiras Rasgadas ao Vento',
    icon: 'camp',
    accentColor: '#ef4444',
    backdropClass: 'from-rose-950/90 via-stone-950/95 to-slate-950/95',
    isBranching: true,
    startNodeId: 'entrada',
    nodes: {
      entrada: {
        id: 'entrada',
        speaker: 'Sentinela Mercenário',
        speakerRole: 'Companhia do Corvo',
        text: 'Vocês avistam três tendas militares ao redor de uma fogueira baixa. O capitão deles está ferido perto da carroça de suprimentos enquanto dois mercenários vigiam a entrada com mãos nos punhos das armas. Como vão se aproximar?',
        choices: [
          {
            id: 'abordagem_pacifica',
            label: 'Aproximar-se com mãos erguidas em paz',
            sublabel: 'Abre 3 opções: tratar o capitão, comprar barato ou trocar mapas',
            tone: 'neutral',
            nextNodeId: 'negociacao_pacifica',
          },
          {
            id: 'abordagem_hostil',
            label: 'Contornar pelas sombras para saquear ou emboscar',
            sublabel: 'Saque arriscado ou Combate Especial (Hard)',
            tone: 'combat',
            nextNodeId: 'ataque_hostil',
          },
        ],
      },

      negociacao_pacifica: {
        id: 'negociacao_pacifica',
        speaker: 'Capitão Garrick',
        speakerRole: 'Líder dos Mercenários',
        text: 'O capitão franze a testa segurando o ombro enfaixado: "Se vieram negociar, falem logo. Temos suprimentos sobrando, mapas dessa região... e eu pagaria bem para quem aliviar esse veneno no meu braço."',
        choices: [
          {
            id: 'tratar_capitao_classe',
            label: '[Curandeiro / Alquimista] Curar o veneno do Capitão com maestria',
            sublabel: 'Exclusivo de Classe • +45 Ouro, +35 XP e Próx. Inimigos -25% HP/ATK!',
            tone: 'class',
            condition: { requiredClasses: ['curandeiro', 'alquimista'] },
            outcomeText:
              'Em minutos, o veneno desaparece do braço de Garrick! Profundamente grato, ele recompensa o grupo com 45 moedas (+35 XP) e envia seus batedores à frente para sabotar o próximo encontro inimigo (-25% HP/ATK)!',
            finalEffects: {
              goldDelta: 45,
              xpDelta: 35,
              setStoryFlag: { key: 'mercenarios_aliados', value: true },
              nextCombatModifier: {
                id: 'sabotagem_mercenarios',
                label: 'Sabotagem dos Mercenários (-25% HP/ATK Inimigo)',
                enemyHpMult: 0.75,
                enemyAtkMult: 0.75,
              },
            },
          },
          {
            id: 'tratar_capitao_comum',
            label: 'Ajudar com curativos básicos (-15% Mana)',
            sublabel: '-15% Mana • +25 Ouro e Próx. Inimigos -15% HP',
            tone: 'reward',
            outcomeText:
              'Os curativos aliviam a dor do capitão. Ele entrega 25 moedas e passa a rota segura para flanquear o próximo combate (-15% HP nos inimigos)!',
            finalEffects: {
              manaPercentDelta: -0.15,
              goldDelta: 25,
              nextCombatModifier: {
                id: 'dica_mercenarios',
                label: 'Rota dos Mercenários (-15% HP Inimigo)',
                enemyHpMult: 0.85,
              },
            },
          },
          {
            id: 'comprar_suprimentos_baratos',
            label: 'Comprar suprimentos baratos (15 Ouro)',
            sublabel: '-15 Ouro • +1 Poção de Vida, +1 Antídoto Purificador e +20% HP',
            tone: 'reward',
            condition: { minGold: 15 },
            outcomeText:
              'Negócio fechado! Os mercenários entregam uma Poção de Vida, um Antídoto Purificador e comida quente (+20% HP) por uma pechincha!',
            finalEffects: {
              goldDelta: -15,
              grantItemId: 'health_potion',
              hpPercentDelta: 0.2,
              xpDelta: 10,
            },
          },
          {
            id: 'trocar_mapas',
            label: 'Trocar anotações de rota e mapas táticos',
            sublabel: 'Grátis • +45 XP para todos os heróis',
            tone: 'neutral',
            outcomeText:
              'As duas companhias comparam patrulhas e fraquezas das criaturas locais. A troca rende excelente experiência (+45 XP)!',
            finalEffects: {
              xpDelta: 45,
            },
          },
        ],
      },

      ataque_hostil: {
        id: 'ataque_hostil',
        speaker: 'Narração',
        speakerRole: 'Flanco do Acampamento',
        text: 'Da mata fechada vocês observam o baú de pagamentos dos mercenários mal vigiado perto da fogueira. Podem tentar um saque relâmpago ou atacar o acampamento de surpresa!',
        choices: [
          {
            id: 'saque_rapido',
            label: 'Tentar um saque rápido na tenda de pagamentos',
            sublabel: '55% +60 Ouro + Bomba de Fumaça / 45% descobertos (-20% HP, +20 Ouro)',
            tone: 'risk',
            randomOutcomes: [
              {
                weight: 55,
                outcomeText:
                  'Aproveitando uma distração na fogueira, vocês recolhem 60 moedas de ouro e uma Bomba de Fumaça sem disparar um único golpe!',
                effects: {
                  goldDelta: 60,
                  grantItemId: 'smoke_bomb',
                },
              },
              {
                weight: 45,
                outcomeText:
                  'Uma flecha de aviso raspa o grupo na fuga (-20% HP)! Vocês ainda escapam com 20 moedas na mão.',
                effects: {
                  hpPercentDelta: -0.2,
                  goldDelta: 20,
                },
              },
            ],
          },
          {
            id: 'emboscar_acampamento',
            label: 'Emboscar os mercenários em combate aberto!',
            sublabel: 'Combate Especial (Hard) • +75 Ouro, +65 XP e Relíquia na vitória',
            tone: 'combat',
            outcomeText:
              'Vocês avançam de surpresa com armas em punho! Os mercenários gritam por reforços e partem para a briga!',
            finalEffects: {
              setStoryFlag: { key: 'mercenarios_emboscados', value: true },
              triggerSpecialCombat: {
                title: 'Companhia do Corvo',
                enemies: ['rei_bandido', 'rato', 'rato'],
                difficulty: 'hard',
                bonusGold: 75,
                bonusXp: 65,
                grantRandomEquipmentOnVictory: { tier: 1 },
              },
            },
          },
        ],
      },
    },
  },
];

export const BRANCHING_EVENTS_CATALOG: BranchingEvent[] = [
  ...CORE_BRANCHING_EVENTS,
  ...UNIVERSAL_EVENTS,
  ...FOREST_EVENTS,
  ...CAVE_EVENTS,
  ...DESERT_EVENTS,
  ...ABYSS_EVENTS,
  ...VOLCANO_EVENTS,
];

export function findBranchingEventById(
  id: string | null | undefined
): BranchingEvent | undefined {
  if (!id) return undefined;
  return BRANCHING_EVENTS_CATALOG.find((ev) => ev.id === id);
}
