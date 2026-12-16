import type { BiomeId, ShopOffer, ShopOfferKind } from '../types/index.js';
import { RELICS_CATALOG } from '../data/areas.js';
import { resolveBiomeId } from '../data/biomes.js';
import {
  CRAFTING_RECIPES,
  EQUIPMENT_CATALOG,
  MATERIALS_CATALOG,
  STARTER_RECIPE_IDS,
} from '../data/itemsAndCrafting.js';

export type { ShopOffer, ShopOfferKind };

export interface GeneratePlayerShopStockInput {
  act: number;
  biome: BiomeId | string;
  knownRecipeIds: string[];
  currentArtifactId?: string | null;
  rng?: () => number;
}

const COMMON_SHOP_MATERIAL_IDS = [
  'couro_rustico',
  'presa_afiada',
  'po_feerico',
  'minerio_ferro',
  'tecido_sombrio',
];

const BIOME_SIGNATURE_MATERIALS: Record<BiomeId, string[]> = {
  floresta: ['casca_ancestral', 'essencia_arcana', 'fragmento_runico', 'nucleo_elite'],
  cavernas: ['cristal_abissal', 'fragmento_runico', 'essencia_arcana', 'nucleo_elite'],
  deserto: ['areia_dourada', 'fragmento_solar', 'fragmento_runico', 'essencia_arcana'],
  abismo: ['essencia_vazio', 'fragmento_runico', 'essencia_arcana', 'nucleo_elite'],
  vulcao: ['escama_magma', 'fragmento_runico', 'essencia_arcana', 'nucleo_elite'],
};

const BIOME_PRIORITY_MATERIALS: Record<BiomeId, string[]> = {
  floresta: ['casca_ancestral', 'essencia_arcana'],
  cavernas: ['cristal_abissal'],
  deserto: ['areia_dourada', 'fragmento_solar'],
  abismo: ['essencia_vazio'],
  vulcao: ['escama_magma'],
};

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pickOne<T>(items: T[], rng: () => number): T | null {
  if (items.length === 0) return null;
  return items[Math.floor(rng() * items.length)];
}

function fisherYatesShuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Generates EXACTLY 5 distinct, independent ShopOffers for a single player visiting a Shop node:
 * - Strict filter: NEVER includes non-craftable exclusive equipment (`isCraftable === false` / `rarity === 'exclusive'`).
 * - Slot 1: Complete Craftable Equipment (Act 1 -> T1 45-55g; Act 2 -> 50% T1 / 50% T2 85-105g; Act 3 -> T2 85-105g)
 * - Slot 2: Unknown Crafting Recipe (filtered by `knownRecipeIds`; T1 30g / T2 50g; converts to Equipment or Rare Material if all known)
 * - Slot 3: Common Monster Material pack (`quantity: 2`, 18-24g)
 * - Slot 4: Rare / Biome-specific Material (`quantity: 1`, 28-40g)
 * - Slot 5: Wildcard — Equipment (40%), Material (30%), Extra Unknown Recipe (15%), or Balanced Artifact != currentArtifactId (15%, 55-60g)
 * - Final Fisher-Yates shuffle for varied visual order on every visit.
 */
export function generatePlayerShopStock(
  input: GeneratePlayerShopStockInput
): ShopOffer[] {
  const rng = input.rng ?? Math.random;
  const safeAct = Math.max(1, Math.min(3, Math.floor(input.act || 1)));
  const biomeId = resolveBiomeId(input.biome, safeAct);

  const knownSet = new Set<string>([
    ...STARTER_RECIPE_IDS,
    ...(input.knownRecipeIds ?? []),
  ]);
  const usedItemIds = new Set<string>();
  const offers: ShopOffer[] = [];
  let seq = 0;

  const pushOffer = (
    kind: ShopOfferKind,
    itemId: string,
    quantity: number,
    price: number
  ): boolean => {
    if (!itemId || usedItemIds.has(itemId)) return false;
    usedItemIds.add(itemId);
    seq += 1;
    offers.push({
      offerId: `shop-${seq}-${kind}-${itemId}`,
      kind,
      itemId,
      quantity,
      price,
      purchased: false,
    });
    return true;
  };

  // Craftable equipment pool (STRICTLY excluding exclusive / non-craftable items!)
  const craftableT1 = EQUIPMENT_CATALOG.filter(
    (e) => e.isCraftable && e.rarity !== 'exclusive' && e.tier === 1
  );
  const craftableT2 = EQUIPMENT_CATALOG.filter(
    (e) => e.isCraftable && e.rarity !== 'exclusive' && e.tier === 2
  );
  const allCraftable = [...craftableT1, ...craftableT2];

  const pickEquipmentOffer = (): boolean => {
    const wantT2 =
      safeAct >= 3 ? true : safeAct === 2 ? rng() < 0.5 : false;
    const primaryPool = (wantT2 ? craftableT2 : craftableT1).filter(
      (e) => !usedItemIds.has(e.id)
    );
    const fallbackPool = allCraftable.filter((e) => !usedItemIds.has(e.id));
    const picked = pickOne(
      primaryPool.length > 0 ? primaryPool : fallbackPool,
      rng
    );
    if (!picked) return false;
    const price =
      picked.tier === 2 ? randInt(rng, 85, 105) : randInt(rng, 45, 55);
    return pushOffer('equipment', picked.id, 1, price);
  };

  const pickUnknownRecipeOffer = (): boolean => {
    const unknownAll = CRAFTING_RECIPES.filter(
      (r) => !knownSet.has(r.id) && !usedItemIds.has(r.id)
    );
    if (unknownAll.length === 0) return false;

    const unknownT1 = unknownAll.filter((r) => r.tier === 1);
    const unknownT2 = unknownAll.filter((r) => r.tier === 2);

    let chosenPool = unknownAll;
    if (safeAct === 1) {
      chosenPool = unknownT1.length > 0 ? unknownT1 : unknownAll;
    } else if (safeAct >= 2) {
      // Act 2+ includes Tier 2 (50g) and Tier 1 (30g), slightly favoring Tier 2
      chosenPool =
        unknownT2.length > 0 && (unknownT1.length === 0 || rng() < 0.65)
          ? unknownT2
          : unknownAll;
    }

    const picked = pickOne(chosenPool, rng);
    if (!picked) return false;
    const price = picked.tier === 2 ? 50 : 30;
    return pushOffer('recipe', picked.id, 1, price);
  };

  const validMaterialIds = new Set(
    MATERIALS_CATALOG.filter((m) => m.rarity !== 'byproduct').map((m) => m.id)
  );

  const pickCommonMaterialOffer = (): boolean => {
    const pool = COMMON_SHOP_MATERIAL_IDS.filter(
      (id) => validMaterialIds.has(id) && !usedItemIds.has(id)
    );
    const picked = pickOne(pool, rng);
    if (!picked) return false;
    return pushOffer('material', picked, 2, randInt(rng, 18, 24));
  };

  const pickRareOrBiomeMaterialOffer = (): boolean => {
    const priorityPool = (BIOME_PRIORITY_MATERIALS[biomeId] ?? []).filter(
      (id) => validMaterialIds.has(id) && !usedItemIds.has(id)
    );
    const biomePool = (BIOME_SIGNATURE_MATERIALS[biomeId] ?? []).filter(
      (id) => validMaterialIds.has(id) && !usedItemIds.has(id)
    );
    const allRarePool = MATERIALS_CATALOG.filter(
      (m) =>
        (m.rarity === 'rare' || m.rarity === 'epic') &&
        m.id !== 'coracao_floresta' &&
        !usedItemIds.has(m.id)
    ).map((m) => m.id);

    const chosenPool =
      priorityPool.length > 0 && rng() < 0.65
        ? priorityPool
        : biomePool.length > 0
        ? biomePool
        : allRarePool;

    const picked = pickOne(chosenPool, rng);
    if (!picked) return false;
    return pushOffer('material', picked, 1, randInt(rng, 28, 40));
  };

  const pickArtifactOffer = (): boolean => {
    const candidates = RELICS_CATALOG.filter(
      (r) =>
        r.id !== input.currentArtifactId &&
        !usedItemIds.has(r.id) &&
        (safeAct >= 3 || r.rarity !== 'boss')
    );
    const fallback = RELICS_CATALOG.filter(
      (r) => r.id !== input.currentArtifactId && !usedItemIds.has(r.id)
    );
    const picked = pickOne(candidates.length > 0 ? candidates : fallback, rng);
    if (!picked) return false;
    return pushOffer('artifact', picked.id, 1, randInt(rng, 55, 60));
  };

  // Slot 1: Complete Craftable Equipment
  pickEquipmentOffer();

  // Slot 2: Unknown Crafting Recipe (converts to Equipment or Rare Material if all known)
  if (!pickUnknownRecipeOffer()) {
    if (rng() < 0.5 ? !pickEquipmentOffer() : !pickRareOrBiomeMaterialOffer()) {
      pickEquipmentOffer() || pickRareOrBiomeMaterialOffer();
    }
  }

  // Slot 3: Common Monster Material pack (x2)
  pickCommonMaterialOffer();

  // Slot 4: Rare or Biome-specific Material (x1)
  pickRareOrBiomeMaterialOffer();

  // Slot 5: Wildcard (40% Equipment, 30% Material, 15% Extra Unknown Recipe, 15% Artifact != currentArtifactId)
  const wildRoll = rng();
  let wildAdded = false;
  if (wildRoll < 0.4) {
    wildAdded = pickEquipmentOffer();
  } else if (wildRoll < 0.7) {
    wildAdded =
      rng() < 0.55
        ? pickRareOrBiomeMaterialOffer() || pickCommonMaterialOffer()
        : pickCommonMaterialOffer() || pickRareOrBiomeMaterialOffer();
  } else if (wildRoll < 0.85) {
    wildAdded = pickUnknownRecipeOffer();
  } else {
    wildAdded = pickArtifactOffer();
  }

  // Guarantee EXACTLY 5 distinct offers even under edge-case exhaustion
  let safety = 0;
  while (offers.length < 5 && safety < 20) {
    safety += 1;
    if (
      !wildAdded &&
      (pickEquipmentOffer() ||
        pickRareOrBiomeMaterialOffer() ||
        pickCommonMaterialOffer() ||
        pickArtifactOffer())
    ) {
      wildAdded = true;
      continue;
    }
    if (
      pickEquipmentOffer() ||
      pickRareOrBiomeMaterialOffer() ||
      pickCommonMaterialOffer() ||
      pickArtifactOffer()
    ) {
      continue;
    }
    break;
  }

  return fisherYatesShuffle(offers.slice(0, 5), rng);
}

