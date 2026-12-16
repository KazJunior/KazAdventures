export type EquipmentSlot =
  | 'capacete'
  | 'arma'
  | 'peitoral'
  | 'calca'
  | 'bota'
  | 'acessorio';

export const EQUIPMENT_SLOTS: EquipmentSlot[] = [
  'capacete',
  'arma',
  'peitoral',
  'calca',
  'bota',
  'acessorio',
];

export type EquipmentRarity = 'common' | 'rare' | 'exclusive';

export type EquipmentPassiveId =
  | 'coroa_rei_ouro'
  | 'raiz_viva_regen'
  | 'lamina_ignora_def'
  | 'botas_escudo_inicial'
  | 'calca_resiste_dot'
  | 'olho_oraculo_debuff'
  | 'elmo_geodo_reflete'
  | 'sandalias_miragem_esquiva'
  | 'coracao_vazio_ult_cd'
  | 'presa_ignis_queimadura';

export interface EquipmentStats {
  maxHp?: number;
  maxMana?: number;
  atk?: number;
  mag?: number;
  def?: number;
  res?: number;
  spd?: number;
  crit?: number; // 0.02 = +2% CRIT
}

export interface MaterialDefinition {
  id: string;
  name: string;
  description: string;
  rarity: 'common' | 'rare' | 'epic' | 'byproduct';
  accentColor: string;
  icon: string;
}

export interface MaterialStack {
  materialId: string;
  quantity: number;
}

export interface EquipmentItemDefinition {
  id: string;
  name: string;
  slot: EquipmentSlot;
  tier: 1 | 2 | 3; // 3 for Exclusive non-craftable items
  rarity: EquipmentRarity;
  isCraftable: boolean;
  description: string;
  stats: EquipmentStats;
  passiveId?: EquipmentPassiveId;
  passiveName?: string;
  passiveDescription?: string;
  accentColor: string;
  sourceHint?: string;
}

export interface EquipmentInstance {
  instanceId: string;
  itemId: string;
}

export type EquippedItem = EquipmentInstance;

export interface HeroEquipmentSlots {
  capacete: EquippedItem | null;
  arma: EquippedItem | null;
  peitoral: EquippedItem | null;
  calca: EquippedItem | null;
  bota: EquippedItem | null;
  acessorio: EquippedItem | null;
}

export interface PublicInventoryState {
  materials: MaterialStack[];
  equipment: EquipmentInstance[];
}

export interface RecipeIngredient {
  materialId: string;
  quantity: number;
}

export interface CraftingRecipeDefinition {
  id: string;
  resultItemId: string;
  ingredients: RecipeIngredient[];
  signature: string;
  tier: 1 | 2;
  hint: string;
  isStarter?: boolean;
}

export function createEmptyHeroEquipment(): HeroEquipmentSlots {
  return {
    capacete: null,
    arma: null,
    peitoral: null,
    calca: null,
    bota: null,
    acessorio: null,
  };
}

export function createEmptyPublicInventory(): PublicInventoryState {
  return {
    materials: [],
    equipment: [],
  };
}

/**
 * Generates a deterministic canonical recipe signature independent of ingredient order.
 * Example: [{ materialId: 'minerio_ferro', quantity: 2 }, { materialId: 'couro_rustico', quantity: 1 }]
 * -> 'couro_rustico:1|minerio_ferro:2'
 */
export function buildRecipeSignature(ingredients: RecipeIngredient[]): string {
  const counts = new Map<string, number>();
  for (const ing of ingredients) {
    const qty = Math.floor(ing.quantity);
    if (!ing.materialId || qty <= 0) continue;
    counts.set(ing.materialId, (counts.get(ing.materialId) ?? 0) + qty);
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, qty]) => `${id}:${qty}`)
    .join('|');
}

export function mergeMaterialStacks(
  existing: MaterialStack[] = [],
  additions: MaterialStack[] = []
): MaterialStack[] {
  const map = new Map<string, number>();
  for (const stack of existing) {
    if (stack.quantity > 0) {
      map.set(stack.materialId, (map.get(stack.materialId) ?? 0) + stack.quantity);
    }
  }
  for (const stack of additions) {
    if (stack.quantity !== 0) {
      const next = (map.get(stack.materialId) ?? 0) + stack.quantity;
      if (next > 0) {
        map.set(stack.materialId, next);
      } else {
        map.delete(stack.materialId);
      }
    }
  }
  return Array.from(map.entries()).map(([materialId, quantity]) => ({
    materialId,
    quantity,
  }));
}
