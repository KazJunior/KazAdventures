import {
  EQUIPMENT_SLOTS,
  buildRecipeSignature,
  type CraftingRecipeDefinition,
  type EquipmentItemDefinition,
  type EquipmentPassiveId,
  type EquipmentSlot,
  type EquipmentStats,
  type HeroEquipmentSlots,
  type MaterialDefinition,
  type MaterialStack,
} from '../types/crafting.js';
import { getEnemyDef } from './enemies.js';

// =========================================================================
// 1. MATERIALS CATALOG (10 Core Materials + Forge Ash Byproduct)
// =========================================================================
export const MATERIALS_CATALOG: MaterialDefinition[] = [
  {
    id: 'couro_rustico',
    name: 'Couro Rústico',
    description: 'Couro flexível coletado de feras e saqueadores da floresta.',
    rarity: 'common',
    accentColor: '#b45309',
    icon: 'leather',
  },
  {
    id: 'presa_afiada',
    name: 'Presa Afiada',
    description: 'Presa serrilhada útil para afiar lâminas e criar amuletos ofensivos.',
    rarity: 'common',
    accentColor: '#f59e0b',
    icon: 'fang',
  },
  {
    id: 'po_feerico',
    name: 'Pó Feérico',
    description: 'Poeira luminosa liberada por fadas e espíritos silvestres.',
    rarity: 'common',
    accentColor: '#38bdf8',
    icon: 'dust',
  },
  {
    id: 'essencia_arcana',
    name: 'Essência Arcana',
    description: 'Energia mágica condensada usada em cajados, mantos e talismãs.',
    rarity: 'rare',
    accentColor: '#a855f7',
    icon: 'essence',
  },
  {
    id: 'minerio_ferro',
    name: 'Minério de Ferro',
    description: 'Minério resistente extraído de golens de pedra e veios antigos.',
    rarity: 'common',
    accentColor: '#94a3b8',
    icon: 'ore',
  },
  {
    id: 'fragmento_runico',
    name: 'Fragmento Rúnico',
    description: 'Lasca de pedra gravada com runas de alto poder (receitas Tier 2).',
    rarity: 'rare',
    accentColor: '#06b6d4',
    icon: 'rune',
  },
  {
    id: 'tecido_sombrio',
    name: 'Tecido Sombrio',
    description: 'Trama leve tecida com névoa da floresta, ideal para capuzes e botas.',
    rarity: 'common',
    accentColor: '#6366f1',
    icon: 'cloth',
  },
  {
    id: 'nucleo_elite',
    name: 'Núcleo de Elite',
    description: 'Cristal denso obtido de inimigos de Elite e campeões formidáveis.',
    rarity: 'rare',
    accentColor: '#ef4444',
    icon: 'core',
  },
  {
    id: 'casca_ancestral',
    name: 'Casca Ancestral',
    description: 'Madeira petrificada mais dura que ferro, vinda de árvores antigas.',
    rarity: 'rare',
    accentColor: '#10b981',
    icon: 'bark',
  },
  {
    id: 'coracao_floresta',
    name: 'Coração da Floresta',
    description: 'Gema viva pulsante dropada por Guardiões e Chefes de Área.',
    rarity: 'epic',
    accentColor: '#22c55e',
    icon: 'heart',
  },
  {
    id: 'cinza_forja',
    name: 'Cinza de Forja',
    description: 'Subproduto resultante de experimentos falhos na forja.',
    rarity: 'byproduct',
    accentColor: '#64748b',
    icon: 'ash',
  },
  // ----- MATERIAIS DE ATO 2 / ATO 3 -----
  {
    id: 'cristal_abissal',
    name: 'Cristal Abissal',
    description: 'Cristal luminescente extraído das Cavernas Cristalinas.',
    rarity: 'rare',
    accentColor: '#22d3ee',
    icon: 'crystal',
  },
  {
    id: 'escama_wyrm',
    name: 'Escama de Wyrm',
    description: 'Placa mineral impenetrável arrancada do Wyrm das Profundezas.',
    rarity: 'epic',
    accentColor: '#0ea5e9',
    icon: 'scale',
  },
  {
    id: 'areia_dourada',
    name: 'Areia Dourada',
    description: 'Pó mineral encantado colhido nas dunas do Deserto Solar.',
    rarity: 'rare',
    accentColor: '#f59e0b',
    icon: 'sand',
  },
  {
    id: 'fragmento_solar',
    name: 'Fragmento Solar',
    description: 'Lasca radiante condensada por guardiões do Deserto Solar.',
    rarity: 'epic',
    accentColor: '#fbbf24',
    icon: 'sun',
  },
  {
    id: 'essencia_vazio',
    name: 'Essência do Vazio',
    description: 'Matéria etérea instável condensada no Abismo do Vazio.',
    rarity: 'epic',
    accentColor: '#a855f7',
    icon: 'void',
  },
  {
    id: 'escama_magma',
    name: 'Escama de Magma',
    description: 'Escama incandescente forjada no calor extremo do Vulcão de Magma.',
    rarity: 'epic',
    accentColor: '#ef4444',
    icon: 'magma',
  },
];

// =========================================================================
// 2. EQUIPMENT CATALOG (24 Items across 6 Slots: 18 Craftable + 6 Exclusive)
// =========================================================================
export const EQUIPMENT_CATALOG: EquipmentItemDefinition[] = [
  // ----- ARMAS (4 Craftáveis + 1 Exclusiva) -----
  {
    id: 'espada_ferro',
    name: 'Espada de Ferro',
    slot: 'arma',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Lâmina confiável forjada em ferro temperado.',
    stats: { atk: 3 },
    accentColor: '#cbd5e1',
  },
  {
    id: 'cajado_feerico',
    name: 'Cajado Feérico',
    slot: 'arma',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Cajado de casca antiga imbuído com pó luminoso das fadas.',
    stats: { mag: 3 },
    accentColor: '#38bdf8',
  },
  {
    id: 'lamina_runica',
    name: 'Lâmina Rúnica',
    slot: 'arma',
    tier: 2,
    rarity: 'rare',
    isCraftable: true,
    description: 'Espada gravada com runas cortantes de alta precisão.',
    stats: { atk: 5, crit: 0.02 },
    accentColor: '#06b6d4',
  },
  {
    id: 'cetro_arcano',
    name: 'Cetro Arcano',
    slot: 'arma',
    tier: 2,
    rarity: 'rare',
    isCraftable: true,
    description: 'Foco mágico superior que canaliza poder elemental bruto.',
    stats: { mag: 5, maxMana: 1 },
    accentColor: '#a855f7',
  },

  // ----- CAPACETES (3 Craftáveis + 1 Exclusivo) -----
  {
    id: 'elmo_ferro',
    name: 'Elmo de Ferro',
    slot: 'capacete',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Proteção craniana sólida contra golpes e magia leve.',
    stats: { maxHp: 6, def: 1, res: 1 },
    accentColor: '#94a3b8',
  },
  {
    id: 'capuz_sombrio',
    name: 'Capuz Sombrio',
    slot: 'capacete',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Capuz encantado que amplia o foco arcano do usuário.',
    stats: { maxHp: 6, maxMana: 1 },
    accentColor: '#818cf8',
  },
  {
    id: 'diadema_runico',
    name: 'Diadema Rúnico',
    slot: 'capacete',
    tier: 2,
    rarity: 'rare',
    isCraftable: true,
    description: 'Coroa leve incrustada com fragmentos rúnicos protetores.',
    stats: { maxHp: 10, res: 2, maxMana: 1 },
    accentColor: '#22d3ee',
  },

  // ----- PEITORAIS (3 Craftáveis + 1 Exclusivo) -----
  {
    id: 'couraca_couro',
    name: 'Couraça de Couro',
    slot: 'peitoral',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Armadura leve reforçada com placas de ferro no peito.',
    stats: { maxHp: 10, def: 2 },
    accentColor: '#d97706',
  },
  {
    id: 'manto_arcano',
    name: 'Manto Arcano',
    slot: 'peitoral',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Veste tecida com fios arcanos que dissipam feitiços inimigos.',
    stats: { maxHp: 10, res: 2 },
    accentColor: '#a855f7',
  },
  {
    id: 'armadura_ancestral',
    name: 'Armadura Ancestral',
    slot: 'peitoral',
    tier: 2,
    rarity: 'rare',
    isCraftable: true,
    description: 'Placas pesadas de ferro e casca petrificada seladas por um núcleo.',
    stats: { maxHp: 17, def: 4, res: 2 },
    accentColor: '#10b981',
  },

  // ----- CALÇAS (2 Craftáveis + 1 Exclusiva) -----
  {
    id: 'calca_couro_reforcado',
    name: 'Calça de Couro Reforçado',
    slot: 'calca',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Proteção equilibrada para pernas em terrenos hostis.',
    stats: { maxHp: 7, def: 1, res: 1 },
    accentColor: '#b45309',
  },
  {
    id: 'grevas_runicas',
    name: 'Grevas Rúnicas',
    slot: 'calca',
    tier: 2,
    rarity: 'rare',
    isCraftable: true,
    description: 'Grevas metálicas inscritas com selos de estabilidade.',
    stats: { maxHp: 12, def: 2, res: 2 },
    accentColor: '#38bdf8',
  },

  // ----- BOTAS (3 Craftáveis + 1 Exclusiva) -----
  {
    id: 'botas_cacador',
    name: 'Botas do Caçador',
    slot: 'bota',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Botas ágeis feitas para perseguir presas na floresta.',
    stats: { spd: 1, maxHp: 4 },
    accentColor: '#84cc16',
  },
  {
    id: 'botas_vento_feerico',
    name: 'Botas do Vento Feérico',
    slot: 'bota',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Calçado encantado que desliza sobre galhos e névoa.',
    stats: { spd: 1, maxHp: 4, res: 1 },
    accentColor: '#38bdf8',
  },
  {
    id: 'botas_sombra_veloz',
    name: 'Botas da Sombra Veloz',
    slot: 'bota',
    tier: 2,
    rarity: 'rare',
    isCraftable: true,
    description: 'Botas de alto nível que aceleram reflexos e precisão letal.',
    stats: { spd: 2, maxHp: 7, crit: 0.01 },
    accentColor: '#818cf8',
  },

  // ----- ACESSÓRIOS (3 Craftáveis + 1 Exclusivo) -----
  {
    id: 'colar_presa',
    name: 'Colar de Presa',
    slot: 'acessorio',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Troféu de caça que aguça o instinto ofensivo.',
    stats: { atk: 2, crit: 0.02 },
    accentColor: '#f59e0b',
  },
  {
    id: 'amuleto_poeira',
    name: 'Amuleto de Poeira Estelar',
    slot: 'acessorio',
    tier: 1,
    rarity: 'common',
    isCraftable: true,
    description: 'Frasco selado com pó mágico que intensifica feitiços.',
    stats: { mag: 2, res: 1 },
    accentColor: '#c084fc',
  },
  {
    id: 'talisma_coracao_verde',
    name: 'Talismã do Coração Verde',
    slot: 'acessorio',
    tier: 2,
    rarity: 'rare',
    isCraftable: true,
    description: 'Relicário vivo forjado com o Coração da Floresta.',
    stats: { atk: 3, mag: 3, crit: 0.03 },
    accentColor: '#22c55e',
  },

  // =========================================================================
  // 6 EXCLUSIVE NON-CRAFTABLE EQUIPMENT ITEMS (Elites, Bosses, Mini-Bosses, Events)
  // =========================================================================
  {
    id: 'coroa_rei_bandido',
    name: 'Coroa do Rei Bandido',
    slot: 'capacete',
    tier: 3,
    rarity: 'exclusive',
    isCraftable: false,
    description: 'Coroa dourada surrada tomada do temido Rei Bandido.',
    stats: { maxHp: 14, def: 2, crit: 0.02 },
    passiveId: 'coroa_rei_ouro',
    passiveName: 'Saque Real',
    passiveDescription: '+20% de Ouro ganho ao desferir o golpe final em inimigos.',
    accentColor: '#fbbf24',
    sourceHint: 'Drop exclusivo de Mini-Chefes, Elites ou Rei Bandido.',
  },
  {
    id: 'raiz_viva_guardiao',
    name: 'Raiz Viva do Guardião',
    slot: 'peitoral',
    tier: 3,
    rarity: 'exclusive',
    isCraftable: false,
    description: 'Couraça orgânica ainda pulsante arrancada do Guardião Ancião.',
    stats: { maxHp: 28, def: 5, res: 2 },
    passiveId: 'raiz_viva_regen',
    passiveName: 'Seiva Imortal',
    passiveDescription: 'Regenera 5% do HP Máx no início de cada turno do portador.',
    accentColor: '#10b981',
    sourceHint: 'Drop exclusivo de Chefes de Área ou Elites raros.',
  },
  {
    id: 'lamina_espectro_ponte',
    name: 'Lâmina Espectral da Ponte',
    slot: 'arma',
    tier: 3,
    rarity: 'exclusive',
    isCraftable: false,
    description: 'Aço translúcido que atravessa escudos e placas como se fossem névoa.',
    stats: { atk: 8, crit: 0.03 },
    passiveId: 'lamina_ignora_def',
    passiveName: 'Corte Etéreo',
    passiveDescription: 'Ataques físicos do portador ignoram 15% da DEF inimiga.',
    accentColor: '#38bdf8',
    sourceHint: 'Recompensa exclusiva do Guardião da Ponte ou Elites.',
  },
  {
    id: 'botas_passo_fantasma',
    name: 'Botas do Passo Fantasma',
    slot: 'bota',
    tier: 3,
    rarity: 'exclusive',
    isCraftable: false,
    description: 'Botas silenciosas envoltas em bruma protetora.',
    stats: { spd: 3, maxHp: 10, crit: 0.02 },
    passiveId: 'botas_escudo_inicial',
    passiveName: 'Véu de Bruma',
    passiveDescription: 'O portador inicia cada combate com 12 pontos de Escudo.',
    accentColor: '#818cf8',
    sourceHint: 'Drop exclusivo de Elites e Mini-Chefes.',
  },
  {
    id: 'calca_cinzas_eternas',
    name: 'Calça das Cinzas Eternas',
    slot: 'calca',
    tier: 3,
    rarity: 'exclusive',
    isCraftable: false,
    description: 'Malha forjada em cinzas vulcânicas imunes a toxinas e chamas.',
    stats: { maxHp: 20, def: 3, res: 3 },
    passiveId: 'calca_resiste_dot',
    passiveName: 'Pele de Cinza',
    passiveDescription: 'Reduz em 25% todo dano contínuo (Veneno, Sangramento, Queimadura, Deterioração).',
    accentColor: '#f97316',
    sourceHint: 'Drop exclusivo de Chefes, Elites ou eventos antigos.',
  },
  {
    id: 'olho_do_oraculo',
    name: 'Olho do Oráculo',
    slot: 'acessorio',
    tier: 3,
    rarity: 'exclusive',
    isCraftable: false,
    description: 'Gema espelhada que expõe cada fissura na guarda do inimigo.',
    stats: { mag: 5, maxMana: 1 },
    passiveId: 'olho_oraculo_debuff',
    passiveName: 'Visão Predatória',
    passiveDescription: '+10% de dano causado contra alvos afetados por qualquer debuff.',
    accentColor: '#e879f9',
    sourceHint: 'Recompensa exclusiva do Espelho das Almas ou Chefes.',
  },
  // ----- 4 ITENS EXCLUSIVOS DOS CHEFES DE ATO 2 / ATO 3 -----
  {
    id: 'elmo_geodo_vivo',
    name: 'Elmo do Geodo Vivo',
    slot: 'capacete',
    tier: 3,
    rarity: 'exclusive',
    isCraftable: false,
    description: 'Elmo cristalizado arrancado da carapaça do Wyrm das Profundezas.',
    stats: { maxHp: 18, def: 3, res: 2 },
    passiveId: 'elmo_geodo_reflete',
    passiveName: 'Espinhos de Geodo',
    passiveDescription: 'Reflete 12% do dano recebido de volta ao atacante.',
    accentColor: '#0ea5e9',
    sourceHint: 'Drop exclusivo do Wyrm das Profundezas (Chefe das Cavernas).',
  },
  {
    id: 'sandalias_miragem',
    name: 'Sandálias da Miragem',
    slot: 'bota',
    tier: 3,
    rarity: 'exclusive',
    isCraftable: false,
    description: 'Calçado dourado tecido com brisas ilusórias da Esfinge do Sol.',
    stats: { spd: 3, maxHp: 12, crit: 0.02 },
    passiveId: 'sandalias_miragem_esquiva',
    passiveName: 'Passo da Miragem',
    passiveDescription: '+12% de esquiva contra ataques e +1 Mana no 1º turno de cada combate.',
    accentColor: '#fbbf24',
    sourceHint: 'Drop exclusivo da Esfinge do Sol (Chefe do Deserto).',
  },
  {
    id: 'coracao_vazio',
    name: 'Coração do Vazio',
    slot: 'acessorio',
    tier: 3,
    rarity: 'exclusive',
    isCraftable: false,
    description: 'Núcleo abissal arrancado de Malakor que dobra o tempo das conjurações.',
    stats: { mag: 6, maxMana: 2, crit: 0.04 },
    passiveId: 'coracao_vazio_ult_cd',
    passiveName: 'Singularidade',
    passiveDescription: 'Reduz em 1 turno o cooldown da primeira ultimate usada em cada combate.',
    accentColor: '#a855f7',
    sourceHint: 'Drop exclusivo de Malakor do Abismo (Chefe do Abismo).',
  },
  {
    id: 'presa_nucleo_ignis',
    name: 'Presa do Núcleo de Ignis',
    slot: 'arma',
    tier: 3,
    rarity: 'exclusive',
    isCraftable: false,
    description: 'Lâmina vulcânica forjada a partir da presa incandescente de Ignis.',
    stats: { atk: 10, crit: 0.04 },
    passiveId: 'presa_ignis_queimadura',
    passiveName: 'Núcleo Incandescente',
    passiveDescription: 'Ataques aplicam Queimadura (7%/t) e causam +15% de dano contra alvos queimando.',
    accentColor: '#ef4444',
    sourceHint: 'Drop exclusivo de Ignis do Vulcão (Chefe do Vulcão).',
  },
];

export const EXCLUSIVE_ITEM_IDS = EQUIPMENT_CATALOG.filter(
  (it) => !it.isCraftable
).map((it) => it.id);

// =========================================================================
// 3. 18 CRAFTING RECIPES (3 Starter Known + 15 Discoverable)
// =========================================================================
export const STARTER_RECIPE_IDS = [
  'recipe_espada_ferro',
  'recipe_couraca_couro',
  'recipe_botas_cacador',
] as const;

function defineRecipe(
  id: string,
  resultItemId: string,
  ingredients: Array<{ materialId: string; quantity: number }>,
  tier: 1 | 2,
  hint: string,
  isStarter = false
): CraftingRecipeDefinition {
  return {
    id,
    resultItemId,
    ingredients,
    signature: buildRecipeSignature(ingredients),
    tier,
    hint,
    isStarter,
  };
}

export const CRAFTING_RECIPES: CraftingRecipeDefinition[] = [
  // --- 3 Starter Recipes (always known by every player) ---
  defineRecipe(
    'recipe_espada_ferro',
    'espada_ferro',
    [
      { materialId: 'minerio_ferro', quantity: 2 },
      { materialId: 'couro_rustico', quantity: 1 },
    ],
    1,
    'Duas barras de ferro firmadas com couro para o punho.',
    true
  ),
  defineRecipe(
    'recipe_couraca_couro',
    'couraca_couro',
    [
      { materialId: 'couro_rustico', quantity: 2 },
      { materialId: 'minerio_ferro', quantity: 1 },
    ],
    1,
    'Couro duplo reforçado por uma placa central de ferro.',
    true
  ),
  defineRecipe(
    'recipe_botas_cacador',
    'botas_cacador',
    [
      { materialId: 'couro_rustico', quantity: 2 },
      { materialId: 'presa_afiada', quantity: 1 },
    ],
    1,
    'Couro costurado com uma presa para tração na mata.',
    true
  ),

  // --- 15 Discoverable Recipes ---
  defineRecipe(
    'recipe_cajado_feerico',
    'cajado_feerico',
    [
      { materialId: 'po_feerico', quantity: 2 },
      { materialId: 'casca_ancestral', quantity: 1 },
    ],
    1,
    'Um galho de casca ancestral banhado em duas doses de pó feérico.'
  ),
  defineRecipe(
    'recipe_elmo_ferro',
    'elmo_ferro',
    [
      { materialId: 'minerio_ferro', quantity: 2 },
      { materialId: 'tecido_sombrio', quantity: 1 },
    ],
    1,
    'Ferro batido forrado internamente com tecido leve.'
  ),
  defineRecipe(
    'recipe_capuz_sombrio',
    'capuz_sombrio',
    [
      { materialId: 'tecido_sombrio', quantity: 2 },
      { materialId: 'po_feerico', quantity: 1 },
    ],
    1,
    'Dobras de tecido sombrio polvilhadas com brilho feérico.'
  ),
  defineRecipe(
    'recipe_manto_arcano',
    'manto_arcano',
    [
      { materialId: 'tecido_sombrio', quantity: 2 },
      { materialId: 'essencia_arcana', quantity: 1 },
    ],
    1,
    'Tecido escuro embebido em pura essência arcana.'
  ),
  defineRecipe(
    'recipe_calca_couro_reforcado',
    'calca_couro_reforcado',
    [
      { materialId: 'couro_rustico', quantity: 2 },
      { materialId: 'tecido_sombrio', quantity: 1 },
    ],
    1,
    'Couro grosso unido a tecido flexível nas juntas.'
  ),
  defineRecipe(
    'recipe_botas_vento_feerico',
    'botas_vento_feerico',
    [
      { materialId: 'tecido_sombrio', quantity: 1 },
      { materialId: 'po_feerico', quantity: 2 },
    ],
    1,
    'Tecido leve saturado com pó feérico para passos flutuantes.'
  ),
  defineRecipe(
    'recipe_colar_presa',
    'colar_presa',
    [
      { materialId: 'presa_afiada', quantity: 2 },
      { materialId: 'couro_rustico', quantity: 1 },
    ],
    1,
    'Duas presas presas em um cordão de couro rústico.'
  ),
  defineRecipe(
    'recipe_amuleto_poeira',
    'amuleto_poeira',
    [
      { materialId: 'po_feerico', quantity: 2 },
      { materialId: 'essencia_arcana', quantity: 1 },
    ],
    1,
    'Pó feérico selado junto de uma gota de essência arcana.'
  ),
  defineRecipe(
    'recipe_lamina_runica',
    'lamina_runica',
    [
      { materialId: 'minerio_ferro', quantity: 2 },
      { materialId: 'fragmento_runico', quantity: 1 },
      { materialId: 'presa_afiada', quantity: 1 },
    ],
    2,
    'Ferro, presa serrilhada e um fragmento rúnico fundidos no fogo alto.'
  ),
  defineRecipe(
    'recipe_cetro_arcano',
    'cetro_arcano',
    [
      { materialId: 'essencia_arcana', quantity: 2 },
      { materialId: 'fragmento_runico', quantity: 1 },
    ],
    2,
    'Essência arcana concentrada em torno de um fragmento rúnico.'
  ),
  defineRecipe(
    'recipe_diadema_runico',
    'diadema_runico',
    [
      { materialId: 'fragmento_runico', quantity: 2 },
      { materialId: 'essencia_arcana', quantity: 1 },
    ],
    2,
    'Dois fragmentos rúnicos ligados por essência mágica.'
  ),
  defineRecipe(
    'recipe_armadura_ancestral',
    'armadura_ancestral',
    [
      { materialId: 'minerio_ferro', quantity: 2 },
      { materialId: 'casca_ancestral', quantity: 2 },
      { materialId: 'nucleo_elite', quantity: 1 },
    ],
    2,
    'Ferro e casca ancestral selados pelo poder de um núcleo de elite.'
  ),
  defineRecipe(
    'recipe_grevas_runicas',
    'grevas_runicas',
    [
      { materialId: 'minerio_ferro', quantity: 1 },
      { materialId: 'fragmento_runico', quantity: 2 },
      { materialId: 'couro_rustico', quantity: 1 },
    ],
    2,
    'Grevas de ferro e couro reforçadas por dois fragmentos rúnicos.'
  ),
  defineRecipe(
    'recipe_botas_sombra_veloz',
    'botas_sombra_veloz',
    [
      { materialId: 'tecido_sombrio', quantity: 2 },
      { materialId: 'presa_afiada', quantity: 1 },
      { materialId: 'nucleo_elite', quantity: 1 },
    ],
    2,
    'Tecido sombrio energizado por um núcleo de elite e presa leve.'
  ),
  defineRecipe(
    'recipe_talisma_coracao_verde',
    'talisma_coracao_verde',
    [
      { materialId: 'coracao_floresta', quantity: 1 },
      { materialId: 'fragmento_runico', quantity: 1 },
      { materialId: 'essencia_arcana', quantity: 1 },
    ],
    2,
    'O raro Coração da Floresta envolto em runas e essência arcana.'
  ),
];

// =========================================================================
// 4. LOOKUP HELPERS & STAT SUMMATION
// =========================================================================
const MATERIAL_BY_ID = new Map(MATERIALS_CATALOG.map((m) => [m.id, m]));
const EQUIPMENT_BY_ID = new Map(EQUIPMENT_CATALOG.map((e) => [e.id, e]));
const RECIPE_BY_ID = new Map(CRAFTING_RECIPES.map((r) => [r.id, r]));
const RECIPE_BY_SIGNATURE = new Map(
  CRAFTING_RECIPES.map((r) => [r.signature, r])
);

export function getMaterialDef(id: string | null | undefined): MaterialDefinition | undefined {
  return id ? MATERIAL_BY_ID.get(id) : undefined;
}

export function getEquipmentDef(id: string | null | undefined): EquipmentItemDefinition | undefined {
  return id ? EQUIPMENT_BY_ID.get(id) : undefined;
}

export function getRecipeDef(id: string | null | undefined): CraftingRecipeDefinition | undefined {
  return id ? RECIPE_BY_ID.get(id) : undefined;
}

export function findRecipeBySignature(signature: string): CraftingRecipeDefinition | undefined {
  return RECIPE_BY_SIGNATURE.get(signature);
}

export function pickRandomUnknownRecipe(
  knownRecipeIds: string[],
  rng: () => number = Math.random
): CraftingRecipeDefinition | null {
  const known = new Set<string>([...STARTER_RECIPE_IDS, ...knownRecipeIds]);
  const unknown = CRAFTING_RECIPES.filter((r) => !known.has(r.id));
  if (unknown.length === 0) return null;
  return unknown[Math.floor(rng() * unknown.length)];
}

/**
 * Sums all attribute bonuses from the hero's 6 equipped slots deterministically.
 */
export function sumHeroEquipmentStats(
  equipment?: HeroEquipmentSlots | null
): Required<EquipmentStats> {
  const total: Required<EquipmentStats> = {
    maxHp: 0,
    maxMana: 0,
    atk: 0,
    mag: 0,
    def: 0,
    res: 0,
    spd: 0,
    crit: 0,
  };
  if (!equipment) return total;

  for (const slot of EQUIPMENT_SLOTS) {
    const equipped = equipment[slot];
    if (!equipped) continue;
    const def = EQUIPMENT_BY_ID.get(equipped.itemId);
    if (!def) continue;
    total.maxHp += def.stats.maxHp ?? 0;
    total.maxMana += def.stats.maxMana ?? 0;
    total.atk += def.stats.atk ?? 0;
    total.mag += def.stats.mag ?? 0;
    total.def += def.stats.def ?? 0;
    total.res += def.stats.res ?? 0;
    total.spd += def.stats.spd ?? 0;
    total.crit = +(total.crit + (def.stats.crit ?? 0)).toFixed(4);
  }
  return total;
}

export function getHeroEquipmentPassives(
  equipment?: HeroEquipmentSlots | null
): Set<EquipmentPassiveId> {
  const passives = new Set<EquipmentPassiveId>();
  if (!equipment) return passives;
  for (const slot of EQUIPMENT_SLOTS) {
    const equipped = equipment[slot];
    if (!equipped) continue;
    const def = EQUIPMENT_BY_ID.get(equipped.itemId);
    if (def?.passiveId) {
      passives.add(def.passiveId);
    }
  }
  return passives;
}

// =========================================================================
// 5. MONSTER LOOT TABLES (Killing Blow Drops)
// =========================================================================
export interface MonsterLootResult {
  materials: MaterialStack[];
  droppedRecipeScroll: boolean;
  exclusiveItemId: string | null;
}

const COMMON_MATS_BY_PATTERN: Record<string, string[]> = {
  rat_fast: ['couro_rustico', 'presa_afiada'],
  fairy_magic: ['po_feerico', 'tecido_sombrio'],
  golem_tank: ['minerio_ferro', 'casca_ancestral'],
  bandit_king: ['couro_rustico', 'tecido_sombrio', 'presa_afiada'],
  lance_champion: ['minerio_ferro', 'fragmento_runico'],
  barbarian_chief: ['couro_rustico', 'presa_afiada', 'casca_ancestral'],
  lich_acolyte: ['tecido_sombrio', 'essencia_arcana'],
  unstable_golem: ['minerio_ferro', 'fragmento_runico'],
  boss_guardian: ['casca_ancestral', 'coracao_floresta'],
};

const RARE_MATS_BY_PATTERN: Record<string, string[]> = {
  rat_fast: ['tecido_sombrio', 'fragmento_runico'],
  fairy_magic: ['essencia_arcana', 'fragmento_runico'],
  golem_tank: ['fragmento_runico', 'nucleo_elite'],
  bandit_king: ['nucleo_elite', 'fragmento_runico'],
  lance_champion: ['nucleo_elite', 'fragmento_runico'],
  barbarian_chief: ['nucleo_elite', 'casca_ancestral'],
  lich_acolyte: ['essencia_arcana', 'nucleo_elite'],
  unstable_golem: ['nucleo_elite', 'essencia_arcana'],
  boss_guardian: ['coracao_floresta', 'nucleo_elite'],
};

const EXCLUSIVE_BY_PATTERN: Record<string, string> = {
  bandit_king: 'coroa_rei_bandido',
  boss_guardian: 'raiz_viva_guardiao',
  lance_champion: 'lamina_espectro_ponte',
  barbarian_chief: 'calca_cinzas_eternas',
  lich_acolyte: 'olho_do_oraculo',
  unstable_golem: 'botas_passo_fantasma',
};

/**
 * Rolls monster drops on Killing Blow:
 * - Regular monster: 70% common material, 22% rare material, 15% unknown recipe scroll.
 * - Elite: 100% common + rare material, 100% unknown recipe scroll, 30% exclusive item.
 * - Mini-Boss / Boss: 100% materials (incl. Coração da Floresta on Boss), 100% recipe scroll, 100% exclusive item!
 */
export function rollMonsterKillingBlowLoot(
  aiPattern: string | undefined,
  opts: { isElite?: boolean; isBoss?: boolean; isMiniBoss?: boolean; enemyId?: string },
  rng: () => number = Math.random
): MonsterLootResult {
  const enemyDef = getEnemyDef(opts.enemyId);
  const isElite = Boolean(opts.isElite);
  const isBoss = Boolean(opts.isBoss || enemyDef?.tier === 'boss');
  const isMiniBoss = Boolean(opts.isMiniBoss || enemyDef?.tier === 'elite');

  // Bestiário completo da campanha: usa diretamente os drops definidos em shared/data/enemies.ts
  if (enemyDef) {
    const materials: MaterialStack[] = [];
    for (const drop of enemyDef.materialDrops) {
      if (rng() <= drop.chance) {
        const minQ = drop.minQty ?? 1;
        const maxQ = drop.maxQty ?? minQ;
        const qty =
          maxQ > minQ ? minQ + Math.floor(rng() * (maxQ - minQ + 1)) : minQ;
        materials.push({ materialId: drop.materialId, quantity: qty });
      }
    }

    const droppedRecipeScroll =
      isElite || isBoss || isMiniBoss ? true : rng() < 0.15;

    let exclusiveItemId: string | null = null;
    if (isBoss && enemyDef.exclusiveItemId) {
      exclusiveItemId = enemyDef.exclusiveItemId;
    } else if (isMiniBoss && rng() < 0.35) {
      const nonBossExclusives = [
        'coroa_rei_bandido',
        'lamina_espectro_ponte',
        'botas_passo_fantasma',
        'calca_cinzas_eternas',
        'olho_do_oraculo',
      ];
      exclusiveItemId =
        enemyDef.exclusiveItemId ??
        nonBossExclusives[Math.floor(rng() * nonBossExclusives.length)];
    }

    return {
      materials,
      droppedRecipeScroll,
      exclusiveItemId,
    };
  }

  const key = aiPattern ?? 'golem_tank';
  const commonPool = COMMON_MATS_BY_PATTERN[key] ?? ['couro_rustico', 'minerio_ferro'];
  const rarePool = RARE_MATS_BY_PATTERN[key] ?? ['fragmento_runico', 'essencia_arcana'];
  const materials: MaterialStack[] = [];

  if (isBoss) {
    materials.push({ materialId: 'coracao_floresta', quantity: 1 });
    materials.push({
      materialId: commonPool[Math.floor(rng() * commonPool.length)],
      quantity: 2,
    });
    materials.push({ materialId: 'nucleo_elite', quantity: 1 });
  } else if (isElite || isMiniBoss) {
    materials.push({
      materialId: commonPool[Math.floor(rng() * commonPool.length)],
      quantity: 1,
    });
    materials.push({
      materialId: rarePool[Math.floor(rng() * rarePool.length)],
      quantity: 1,
    });
  } else {
    if (rng() < 0.7) {
      materials.push({
        materialId: commonPool[Math.floor(rng() * commonPool.length)],
        quantity: 1,
      });
    }
    if (rng() < 0.22) {
      materials.push({
        materialId: rarePool[Math.floor(rng() * rarePool.length)],
        quantity: 1,
      });
    }
  }

  const droppedRecipeScroll =
    isElite || isBoss || isMiniBoss ? true : rng() < 0.15;

  let exclusiveItemId: string | null = null;
  if (isBoss || isMiniBoss) {
    exclusiveItemId =
      EXCLUSIVE_BY_PATTERN[key] ??
      EXCLUSIVE_ITEM_IDS[Math.floor(rng() * EXCLUSIVE_ITEM_IDS.length)];
  } else if (isElite && rng() < 0.3) {
    exclusiveItemId =
      EXCLUSIVE_BY_PATTERN[key] ??
      EXCLUSIVE_ITEM_IDS[Math.floor(rng() * EXCLUSIVE_ITEM_IDS.length)];
  }

  return {
    materials,
    droppedRecipeScroll,
    exclusiveItemId,
  };
}

/**
 * Picks a random craftable equipment from the 6-slot catalog by tier and optional slot filter
 * (or excluding a slot, used by transmuteBagEquipment).
 */
export function pickRandomCraftableEquipment(
  tier: 1 | 2,
  opts?: {
    slot?: EquipmentSlot;
    excludeSlot?: EquipmentSlot;
    rng?: () => number;
  }
): EquipmentItemDefinition | null {
  const rng = opts?.rng ?? Math.random;
  let pool = EQUIPMENT_CATALOG.filter((e) => e.isCraftable && e.tier === tier);
  if (opts?.slot) {
    const bySlot = pool.filter((e) => e.slot === opts.slot);
    if (bySlot.length > 0) pool = bySlot;
  }
  if (opts?.excludeSlot) {
    const otherSlots = pool.filter((e) => e.slot !== opts.excludeSlot);
    if (otherSlots.length > 0) pool = otherSlots;
  }
  if (pool.length === 0) {
    pool = EQUIPMENT_CATALOG.filter((e) => e.isCraftable);
  }
  if (pool.length === 0) return null;
  return pool[Math.floor(rng() * pool.length)];
}
