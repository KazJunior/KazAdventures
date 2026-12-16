import type { HeroClassId, HeroClassName } from '../types/index.js';

export interface ClassEvolutionEventDefinition {
  id: string;
  baseClassId: HeroClassId;
  baseClassName: HeroClassName;
  title: string;
  subtitle: string;
  description: string;
  teammateSupportText: string;
  supportGoldReward: number;
  supportXpReward: number;
  accentColor: string;
  backdropClass: string;
  pathAEvolutionId: string;
  pathBEvolutionId: string;
}

export const EVOLUTION_EVENTS: ClassEvolutionEventDefinition[] = [
  {
    id: 'evo_cavaleiro',
    baseClassId: 'cavaleiro',
    baseClassName: 'Cavaleiro',
    title: 'O Juramento da Encruzilhada',
    subtitle: 'Evolução de Classe • Cavaleiro',
    description:
      'Diante de um altar partido ao meio, duas relíquias repousam sob luzes opostas: um martelo solar juramentado à proteção dos inocentes e uma lâmina de aço negro temperada em vingança pura. Chegou a hora do Cavaleiro selar seu destino.',
    teammateSupportText:
      'Você guarda os flancos enquanto o Cavaleiro profere seu juramento solene, recebendo +25 Ouro e +30 XP pelo apoio.',
    supportGoldReward: 25,
    supportXpReward: 30,
    accentColor: '#60a5fa',
    backdropClass: 'from-blue-950/85 via-slate-900/90 to-amber-950/60',
    pathAEvolutionId: 'paladino',
    pathBEvolutionId: 'cavaleiro_negro',
  },
  {
    id: 'evo_arqueira',
    baseClassId: 'arqueira',
    baseClassName: 'Arqueira',
    title: 'O Batedor da Neblina',
    subtitle: 'Evolução de Classe • Arqueira',
    description:
      'Uma flecha cravada em um marco antigo guia a Arqueira até um mirante oculto. Ali, um velho mestre oferece duas doutrinas: a mira absoluta que perfura qualquer armadura ou o domínio letal de venenos e armadilhas nas sombras.',
    teammateSupportText:
      'Você vigia a neblina enquanto a Arqueira completa seu treinamento de precisão, ganhando +25 Ouro e +30 XP.',
    supportGoldReward: 25,
    supportXpReward: 30,
    accentColor: '#a3e635',
    backdropClass: 'from-lime-950/80 via-slate-900/90 to-emerald-950/65',
    pathAEvolutionId: 'atiradora_elite',
    pathBEvolutionId: 'patrulheira_sombras',
  },
  {
    id: 'evo_mago',
    baseClassId: 'mago',
    baseClassName: 'Mago',
    title: 'A Torre da Magia',
    subtitle: 'Evolução de Classe • Mago',
    description:
      'No topo de uma torre cristalina suspensa no ar, dois tomos antigos orbitam um obelisco arcano: o Códice da Tormenta Elemental, pulsando fogo, gelo e raio, e o Astrolábio do Tempo, capaz de dobrar recargas e segundos.',
    teammateSupportText:
      'Você estabiliza o círculo rúnico durante a ascensão arcana do Mago, recebendo +25 Ouro e +30 XP.',
    supportGoldReward: 25,
    supportXpReward: 30,
    accentColor: '#38bdf8',
    backdropClass: 'from-sky-950/85 via-slate-900/90 to-indigo-950/70',
    pathAEvolutionId: 'mago_elemental',
    pathBEvolutionId: 'cronomante',
  },
  {
    id: 'evo_curandeiro',
    baseClassId: 'curandeiro',
    baseClassName: 'Curandeiro',
    title: 'O Clamor do Templo',
    subtitle: 'Evolução de Classe • Curandeiro',
    description:
      'Um sino dourado ressoa em um santuário esquecido. A luz chama o Curandeiro para um voto definitivo: tornar-se o Sumo Sacerdote capaz de converter fé em barreiras e ressurreição, ou o Inquisidor que purifica inimigos sob fogo solar.',
    teammateSupportText:
      'Você recolhe relíquias sagradas enquanto o Curandeiro recebe sua consagração, ganhando +25 Ouro e +30 XP.',
    supportGoldReward: 25,
    supportXpReward: 30,
    accentColor: '#34d399',
    backdropClass: 'from-emerald-950/85 via-slate-900/90 to-amber-950/60',
    pathAEvolutionId: 'sumo_sacerdote',
    pathBEvolutionId: 'inquisidor',
  },
  {
    id: 'evo_ladino',
    baseClassId: 'ladino',
    baseClassName: 'Ladino',
    title: 'Beco das Duas Moedas',
    subtitle: 'Evolução de Classe • Ladino',
    description:
      'Um mensageiro mascarado deposita duas moedas sobre uma caixa de contrabando: a moeda negra da Irmandade Silenciosa dos Assassinos, ou o dobrão dourado dos Corsários destemidos de sabre e pólvora.',
    teammateSupportText:
      'Você cobre a saída do beco durante o acordo do Ladino, faturando +25 Ouro e +30 XP de participação.',
    supportGoldReward: 25,
    supportXpReward: 30,
    accentColor: '#c084fc',
    backdropClass: 'from-purple-950/85 via-slate-900/90 to-amber-950/55',
    pathAEvolutionId: 'assassino',
    pathBEvolutionId: 'corsario',
  },
  {
    id: 'evo_lanceiro',
    baseClassId: 'lanceiro',
    baseClassName: 'Lanceiro',
    title: 'Monumento dos Veteranos',
    subtitle: 'Evolução de Classe • Lanceiro',
    description:
      'Duas estátuas gigantes cruzam suas lanças sobre a estrada: à esquerda, um Dragoon alado pronto para cair dos céus; à direita, o capitão da Falange Real, muralha inquebrável de escudos e contra-ataques.',
    teammateSupportText:
      'Você presta continência diante do monumento enquanto o Lanceiro assume seu novo título, ganhando +25 Ouro e +30 XP.',
    supportGoldReward: 25,
    supportXpReward: 30,
    accentColor: '#06b6d4',
    backdropClass: 'from-cyan-950/85 via-slate-900/90 to-blue-950/70',
    pathAEvolutionId: 'dragoon',
    pathBEvolutionId: 'falange_real',
  },
  {
    id: 'evo_berserker',
    baseClassId: 'berserker',
    baseClassName: 'Berserker',
    title: 'O Rugido da Montanha',
    subtitle: 'Evolução de Classe • Berserker',
    description:
      'No cume açoitado pelo vento, um totem ancestral incendeia o sangue do Berserker. Ele pode abraçar a fúria imortal do Senhor da Fúria ou forjar seu corpo como o Colosso de Ferro, transformando cada golpe recebido em armadura.',
    teammateSupportText:
      'Você testemunha o ritual do cume e coleta minérios raros ao redor, ganhando +25 Ouro e +30 XP.',
    supportGoldReward: 25,
    supportXpReward: 30,
    accentColor: '#ef4444',
    backdropClass: 'from-red-950/85 via-slate-900/90 to-orange-950/65',
    pathAEvolutionId: 'senhor_furia',
    pathBEvolutionId: 'colosso_ferro',
  },
  {
    id: 'evo_bardo',
    baseClassId: 'bardo',
    baseClassName: 'Bardo',
    title: 'O Teatro Esquecido',
    subtitle: 'Evolução de Classe • Bardo',
    description:
      'Sob um palco coberto de musgo, duas partituras brilham sob feixes de luar: a Sinfonia Dourada do Maestro, que sustenta inspirações eternas, e a Ópera Maldita do Trovador Sombrio, capaz de quebrar a vontade dos inimigos.',
    teammateSupportText:
      'Você aplaude da plateia enquanto o Bardo domina o palco esquecido, recebendo +25 Ouro e +30 XP.',
    supportGoldReward: 25,
    supportXpReward: 30,
    accentColor: '#f472b6',
    backdropClass: 'from-pink-950/80 via-slate-900/90 to-purple-950/70',
    pathAEvolutionId: 'maestro',
    pathBEvolutionId: 'trovador_sombrio',
  },
  {
    id: 'evo_necromante',
    baseClassId: 'necromante',
    baseClassName: 'Necromante',
    title: 'Câmara da Morte Eterna',
    subtitle: 'Evolução de Classe • Necromante',
    description:
      'Um sarcófago aberto revela dois caminhos proibidos: selar a alma em um Filactério para ascender como Lich imortal, ou liberar os esporos ancestrais para comandar a virulência do Mestre das Pragas.',
    teammateSupportText:
      'Você mantém a tocha acesa na entrada da câmara enquanto o Necromante completa o rito, recebendo +25 Ouro e +30 XP.',
    supportGoldReward: 25,
    supportXpReward: 30,
    accentColor: '#8b5cf6',
    backdropClass: 'from-violet-950/85 via-slate-950/92 to-lime-950/55',
    pathAEvolutionId: 'lich',
    pathBEvolutionId: 'mestre_pragas',
  },
  {
    id: 'evo_alquimista',
    baseClassId: 'alquimista',
    baseClassName: 'Alquimista',
    title: 'Oficina do Grande Mestre',
    subtitle: 'Evolução de Classe • Alquimista',
    description:
      'A mesa de um lendário alquimista guarda duas obras-primas inacabadas: a Pólvora Rúnica do Pirotécnico, capaz de sobrepor chamas explosivas, e a Pedra Filosofal do Boticário Mestre, que eleva elixires e poções à perfeição.',
    teammateSupportText:
      'Você organiza os ingredientes raros da oficina enquanto o Alquimista conclui sua tese, ganhando +25 Ouro e +30 XP.',
    supportGoldReward: 25,
    supportXpReward: 30,
    accentColor: '#14b8a6',
    backdropClass: 'from-teal-950/85 via-slate-900/90 to-orange-950/60',
    pathAEvolutionId: 'pirotecnico',
    pathBEvolutionId: 'boticario_mestre',
  },
];

export function findEvolutionEventById(
  eventId: string | null | undefined
): ClassEvolutionEventDefinition | undefined {
  if (!eventId) return undefined;
  return EVOLUTION_EVENTS.find((ev) => ev.id === eventId);
}

export function findEvolutionEventForClass(
  baseClassId: HeroClassId
): ClassEvolutionEventDefinition | undefined {
  return EVOLUTION_EVENTS.find((ev) => ev.baseClassId === baseClassId);
}
