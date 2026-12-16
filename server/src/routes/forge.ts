import crypto from 'node:crypto';
import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import {
  craftingRecipes,
  rooms,
  roomMembers,
  runs,
  type RoomMemberRow,
  type RoomRow,
  type RunRow,
} from '../db/schema.js';
import { seedCraftingRecipes } from '../db/seedCraftingRecipes.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { notifyRoomUpdate } from '../lib/pusher.js';
import { getDiscoveredRecipesForPlayer } from '../utils/auth.js';
import { unlockRecipeForPlayer } from '../utils/recipes.js';
import {
  getEquipmentDef,
  getMaterialDef,
  getRecipeDef,
} from '../../../shared/data/itemsAndCrafting.js';
import {
  buildRecipeSignature,
  createEmptyPublicInventory,
  mergeMaterialStacks,
  type EquipmentInstance,
  type MaterialStack,
  type RecipeIngredient,
  type RoomDTO,
  type RoomMemberDTO,
  type RunDTO,
} from '../../../shared/types/index.js';
import { normalizeMapState } from '../../../shared/utils/mapGenerator.js';
import { resolveBiomeId } from '../../../shared/data/biomes.js';

const router = Router();
router.use(requireAuth);

const craftKnownSchema = z.object({
  roomCode: z.string().trim().min(4).max(12).optional(),
  runId: z.string().uuid().optional(),
  recipeId: z.string().min(1),
});

const experimentSchema = z.object({
  roomCode: z.string().trim().min(4).max(12).optional(),
  runId: z.string().uuid().optional(),
  ingredients: z
    .array(
      z.object({
        materialId: z.string().min(1),
        quantity: z.number().int().min(1).max(6),
      })
    )
    .min(1)
    .max(3),
});

function toRoomDTO(row: RoomRow): RoomDTO {
  return {
    id: row.id,
    code: row.code,
    hostPlayerId: row.hostPlayerId,
    status: row.status,
    runId: row.runId ?? null,
    version: row.version,
    voteStateJson: row.voteStateJson ?? null,
    readyChecksJson: row.readyChecksJson ?? {},
    syncStateJson: row.syncStateJson ?? null,
    publicInventoryJson: row.publicInventoryJson ?? createEmptyPublicInventory(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toMemberDTO(row: RoomMemberRow): RoomMemberDTO {
  return {
    id: row.id,
    roomId: row.roomId,
    playerId: row.playerId,
    username: row.username,
    selectedClassesJson: row.selectedClassesJson ?? [],
    isReady: row.isReady,
    isPresent: row.isPresent ?? true,
    leftAt: row.leftAt ? row.leftAt.toISOString() : null,
    gold: row.gold,
    inventoryJson: row.inventoryJson ?? [],
    relicsJson: row.relicsJson ?? [],
    materialsJson: row.materialsJson ?? [],
    equipmentBagJson: row.equipmentBagJson ?? [],
    joinedAt: row.joinedAt.toISOString(),
  };
}

function toRunDTO(row: RunRow): RunDTO {
  return {
    id: row.id,
    playerId: row.playerId,
    className: row.className,
    currentAct: row.currentAct ?? 1,
    biome: row.biome,
    currentBiome: resolveBiomeId(
      row.currentBiome || row.mapStateJson?.biomeId || row.biome,
      row.currentAct ?? 1
    ),
    campaignRoute: row.campaignRoute ?? null,
    victoryBossId: row.victoryBossId ?? null,
    currentStage: row.currentStage,
    maxStages: row.maxStages,
    status: row.status,
    level: row.level,
    xp: row.xp,
    xpToNext: row.xpToNext,
    hp: row.hp,
    maxHp: row.maxHp,
    mana: row.mana,
    maxMana: row.maxMana,
    gold: row.gold,
    turnsTaken: row.turnsTaken,
    statsJson: row.statsJson,
    inventoryJson: row.inventoryJson,
    storyFlagsJson: row.storyFlagsJson,
    visitedEventsJson: row.visitedEventsJson,
    mapStateJson: row.mapStateJson ? normalizeMapState(row.mapStateJson) : null,
    nextCombatModifiersJson: row.nextCombatModifiersJson ?? {},
    relicsJson: row.relicsJson ?? [],
    materialsJson: row.materialsJson ?? [],
    equipmentBagJson: row.equipmentBagJson ?? [],
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isSoloRunOnMap(run: RunRow): boolean {
  if (run.status !== 'active') return false;
  if (!run.mapStateJson) return true;
  const map = normalizeMapState(run.mapStateJson);
  const currentNode = map.nodes.find((n) => n.id === map.currentNodeId);
  if (!currentNode) return true;
  if (currentNode.type === 'start') return true;
  return map.completedNodeIds.includes(currentNode.id);
}

function countMaterial(stacks: MaterialStack[], materialId: string): number {
  return stacks.reduce(
    (sum, s) => (s.materialId === materialId ? sum + s.quantity : sum),
    0
  );
}

function hasRequiredIngredients(
  owned: MaterialStack[],
  required: RecipeIngredient[]
): { ok: boolean; missingName?: string } {
  const mergedReq = new Map<string, number>();
  for (const ing of required) {
    mergedReq.set(ing.materialId, (mergedReq.get(ing.materialId) ?? 0) + ing.quantity);
  }
  for (const [matId, qty] of mergedReq.entries()) {
    if (countMaterial(owned, matId) < qty) {
      const def = getMaterialDef(matId);
      return { ok: false, missingName: def?.name ?? matId };
    }
  }
  return { ok: true };
}

async function loadForgeContext(
  playerId: string,
  roomCode?: string,
  runId?: string
): Promise<
  | {
      ok: true;
      mode: 'multiplayer' | 'solo';
      room: RoomRow | null;
      member: RoomMemberRow | null;
      run: RunRow | null;
      materials: MaterialStack[];
      equipmentBag: EquipmentInstance[];
    }
  | { ok: false; status: number; code?: string; error: string }
> {
  if (roomCode) {
    const [room] = await db
      .select()
      .from(rooms)
      .where(eq(rooms.code, roomCode.toUpperCase()))
      .limit(1);
    if (!room) {
      return { ok: false, status: 404, error: 'Sala não encontrada.' };
    }
    if (room.status !== 'in_progress') {
      return {
        ok: false,
        status: 409,
        error: 'A partida desta sala não está ativa.',
      };
    }
    if (room.syncStateJson?.screenPhase !== 'map') {
      return {
        ok: false,
        status: 409,
        code: 'NOT_ON_MAP_PHASE',
        error: 'A Forja só pode ser usada enquanto o grupo está no Mapa.',
      };
    }
    const [member] = await db
      .select()
      .from(roomMembers)
      .where(
        and(eq(roomMembers.roomId, room.id), eq(roomMembers.playerId, playerId))
      )
      .limit(1);
    if (!member) {
      return { ok: false, status: 403, error: 'Você não faz parte desta sala.' };
    }
    let run: RunRow | null = null;
    if (room.runId) {
      const [r] = await db
        .select()
        .from(runs)
        .where(eq(runs.id, room.runId))
        .limit(1);
      run = r ?? null;
    }
    return {
      ok: true,
      mode: 'multiplayer',
      room,
      member,
      run,
      materials: [...(member.materialsJson ?? [])],
      equipmentBag: [...(member.equipmentBagJson ?? [])],
    };
  }

  let runRow: RunRow | undefined;
  if (runId) {
    const [found] = await db
      .select()
      .from(runs)
      .where(eq(runs.id, runId))
      .limit(1);
    runRow = found;
  } else {
    const [found] = await db
      .select()
      .from(runs)
      .where(and(eq(runs.playerId, playerId), eq(runs.status, 'active')))
      .orderBy(desc(runs.updatedAt))
      .limit(1);
    runRow = found;
  }

  if (!runRow) {
    return { ok: false, status: 404, error: 'Nenhuma jornada ativa encontrada.' };
  }
  if (runRow.playerId !== playerId) {
    return { ok: false, status: 403, error: 'Você não é o dono desta jornada.' };
  }
  if (!isSoloRunOnMap(runRow)) {
    return {
      ok: false,
      status: 409,
      code: 'NOT_ON_MAP_PHASE',
      error: 'A Forja só pode ser usada na tela do Mapa.',
    };
  }

  return {
    ok: true,
    mode: 'solo',
    room: null,
    member: null,
    run: runRow,
    materials: [...(runRow.materialsJson ?? [])],
    equipmentBag: [...(runRow.equipmentBagJson ?? [])],
  };
}

// =========================================================================
// 1. POST /api/forge/craft-known
// =========================================================================
router.post('/craft-known', async (req, res, next) => {
  try {
    const parsed = craftKnownSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Dados inválidos para forjar receita.',
        details: parsed.error.flatten(),
      });
      return;
    }

    await seedCraftingRecipes();
    const authUser = req.user!;
    const { roomCode, runId, recipeId } = parsed.data;

    const ctx = await loadForgeContext(authUser.id, roomCode, runId);
    if (!ctx.ok) {
      res.status(ctx.status).json({ code: ctx.code, error: ctx.error });
      return;
    }

    const knownIds = await getDiscoveredRecipesForPlayer(authUser.id);
    if (!knownIds.includes(recipeId)) {
      res.status(403).json({
        code: 'RECIPE_UNKNOWN',
        error: 'Você ainda não descobriu esta receita de forja.',
      });
      return;
    }

    const [recipeRow] = await db
      .select()
      .from(craftingRecipes)
      .where(eq(craftingRecipes.id, recipeId))
      .limit(1);
    const recipeDef = getRecipeDef(recipeId);
    const ingredients: RecipeIngredient[] =
      recipeRow?.ingredientsJson ?? recipeDef?.ingredients ?? [];
    const resultItemId = recipeRow?.resultItemId ?? recipeDef?.resultItemId;

    if (!resultItemId || ingredients.length === 0) {
      res.status(404).json({ error: 'Receita não encontrada.' });
      return;
    }

    const matCheck = hasRequiredIngredients(ctx.materials, ingredients);
    if (!matCheck.ok) {
      res.status(400).json({
        code: 'INSUFFICIENT_MATERIALS',
        error: `Materiais insuficientes para forjar (faltando: ${matCheck.missingName}).`,
      });
      return;
    }

    const nextMaterials = mergeMaterialStacks(
      ctx.materials,
      ingredients.map((i) => ({
        materialId: i.materialId,
        quantity: -i.quantity,
      }))
    );
    const createdItem: EquipmentInstance = {
      instanceId: crypto.randomUUID(),
      itemId: resultItemId,
    };
    const nextBag: EquipmentInstance[] = [...ctx.equipmentBag, createdItem];
    const itemDef = getEquipmentDef(resultItemId) ?? null;

    if (ctx.mode === 'multiplayer' && ctx.room && ctx.member) {
      const prevVersion = ctx.room.version;
      const [updatedRoom] = await db
        .update(rooms)
        .set({ version: prevVersion + 1, updatedAt: new Date() })
        .where(and(eq(rooms.id, ctx.room.id), eq(rooms.version, prevVersion)))
        .returning();
      if (!updatedRoom) {
        res.status(409).json({
          code: 'VERSION_CONFLICT',
          error: 'Sala atualizada simultaneamente. Tente forjar novamente.',
        });
        return;
      }

      await db
        .update(roomMembers)
        .set({
          materialsJson: nextMaterials,
          equipmentBagJson: nextBag,
        })
        .where(eq(roomMembers.id, ctx.member.id));

      const freshMembers = await db
        .select()
        .from(roomMembers)
        .where(eq(roomMembers.roomId, ctx.room.id))
        .orderBy(asc(roomMembers.joinedAt));

      await notifyRoomUpdate(updatedRoom.code, {
        version: updatedRoom.version,
        reason: 'forge_crafted',
        actorUsername: authUser.username,
      });

      res.json({
        success: true,
        recipe: recipeDef ?? {
          id: recipeRow.id,
          resultItemId: recipeRow.resultItemId,
          ingredients: recipeRow.ingredientsJson,
          signature: recipeRow.signature,
          tier: recipeRow.tier,
          hint: recipeRow.hint,
        },
        createdItem,
        itemDef,
        materials: nextMaterials,
        equipmentBag: nextBag,
        discoveredRecipeIds: knownIds,
        room: toRoomDTO(updatedRoom),
        members: freshMembers.map(toMemberDTO),
      });
      return;
    }

    // Solo persistence
    const [savedRun] = await db
      .update(runs)
      .set({
        materialsJson: nextMaterials,
        equipmentBagJson: nextBag,
        updatedAt: new Date(),
      })
      .where(eq(runs.id, ctx.run!.id))
      .returning();

    res.json({
      success: true,
      recipe: recipeDef ?? {
        id: recipeRow.id,
        resultItemId: recipeRow.resultItemId,
        ingredients: recipeRow.ingredientsJson,
        signature: recipeRow.signature,
        tier: recipeRow.tier,
        hint: recipeRow.hint,
      },
      createdItem,
      itemDef,
      materials: nextMaterials,
      equipmentBag: nextBag,
      discoveredRecipeIds: knownIds,
      run: toRunDTO(savedRun ?? ctx.run!),
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 2. POST /api/forge/experiment (Discover Recipes by Combining Materials)
// =========================================================================
router.post('/experiment', async (req, res, next) => {
  try {
    const parsed = experimentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Combine de 2 a 6 unidades (até 3 tipos de materiais) na forja.',
        details: parsed.error.flatten(),
      });
      return;
    }

    await seedCraftingRecipes();
    const authUser = req.user!;
    const { roomCode, runId, ingredients } = parsed.data;

    const totalQty = ingredients.reduce((sum, i) => sum + i.quantity, 0);
    if (totalQty < 2 || totalQty > 6) {
      res.status(400).json({
        error: 'Coloque pelo menos 2 unidades de materiais para experimentar na forja.',
      });
      return;
    }

    for (const ing of ingredients) {
      if (ing.materialId === 'cinza_forja') {
        res.status(400).json({
          error: 'Cinza de Forja é um subproduto inerte e não pode ser forjada.',
        });
        return;
      }
      if (!getMaterialDef(ing.materialId)) {
        res.status(400).json({
          error: `Material inválido: ${ing.materialId}.`,
        });
        return;
      }
    }

    const ctx = await loadForgeContext(authUser.id, roomCode, runId);
    if (!ctx.ok) {
      res.status(ctx.status).json({ code: ctx.code, error: ctx.error });
      return;
    }

    const matCheck = hasRequiredIngredients(ctx.materials, ingredients);
    if (!matCheck.ok) {
      res.status(400).json({
        code: 'INSUFFICIENT_MATERIALS',
        error: `Você não possui materiais suficientes (${matCheck.missingName}).`,
      });
      return;
    }

    const signature = buildRecipeSignature(ingredients);
    const [matchedRow] = await db
      .select()
      .from(craftingRecipes)
      .where(eq(craftingRecipes.signature, signature))
      .limit(1);

    // ---------------------------------------------------------------------
    // CASE 1: EXACT MATCH FOUND!
    // ---------------------------------------------------------------------
    if (matchedRow) {
      const nextMaterials = mergeMaterialStacks(
        ctx.materials,
        ingredients.map((i) => ({
          materialId: i.materialId,
          quantity: -i.quantity,
        }))
      );
      const createdItem: EquipmentInstance = {
        instanceId: crypto.randomUUID(),
        itemId: matchedRow.resultItemId,
      };
      const nextBag: EquipmentInstance[] = [...ctx.equipmentBag, createdItem];

      const unlockRes = await unlockRecipeForPlayer(authUser.id, matchedRow.id);
      const itemDef = getEquipmentDef(matchedRow.resultItemId) ?? null;
      const recipePayload = getRecipeDef(matchedRow.id) ?? {
        id: matchedRow.id,
        resultItemId: matchedRow.resultItemId,
        ingredients: matchedRow.ingredientsJson,
        signature: matchedRow.signature,
        tier: matchedRow.tier,
        hint: matchedRow.hint,
      };

      if (ctx.mode === 'multiplayer' && ctx.room && ctx.member) {
        const prevVersion = ctx.room.version;
        const [updatedRoom] = await db
          .update(rooms)
          .set({ version: prevVersion + 1, updatedAt: new Date() })
          .where(and(eq(rooms.id, ctx.room.id), eq(rooms.version, prevVersion)))
          .returning();
        if (!updatedRoom) {
          res.status(409).json({
            code: 'VERSION_CONFLICT',
            error: 'Sala atualizada simultaneamente. Tente novamente.',
          });
          return;
        }

        await db
          .update(roomMembers)
          .set({
            materialsJson: nextMaterials,
            equipmentBagJson: nextBag,
          })
          .where(eq(roomMembers.id, ctx.member.id));

        const freshMembers = await db
          .select()
          .from(roomMembers)
          .where(eq(roomMembers.roomId, ctx.room.id))
          .orderBy(asc(roomMembers.joinedAt));

        await notifyRoomUpdate(updatedRoom.code, {
          version: updatedRoom.version,
          reason: unlockRes.discovered
            ? 'forge_recipe_discovered'
            : 'forge_crafted',
          actorUsername: authUser.username,
        });

        res.json({
          success: true,
          discoveredNewRecipe: unlockRes.discovered,
          recipe: recipePayload,
          createdItem,
          itemDef,
          discoveredRecipeIds: unlockRes.discoveredRecipeIds,
          materials: nextMaterials,
          equipmentBag: nextBag,
          room: toRoomDTO(updatedRoom),
          members: freshMembers.map(toMemberDTO),
        });
        return;
      }

      const [savedRun] = await db
        .update(runs)
        .set({
          materialsJson: nextMaterials,
          equipmentBagJson: nextBag,
          updatedAt: new Date(),
        })
        .where(eq(runs.id, ctx.run!.id))
        .returning();

      res.json({
        success: true,
        discoveredNewRecipe: unlockRes.discovered,
        recipe: recipePayload,
        createdItem,
        itemDef,
        discoveredRecipeIds: unlockRes.discoveredRecipeIds,
        materials: nextMaterials,
        equipmentBag: nextBag,
        run: toRunDTO(savedRun ?? ctx.run!),
      });
      return;
    }

    // ---------------------------------------------------------------------
    // CASE 2: INVALID COMBINATION -> Consume only 1 unit of first material + grant 1x cinza_forja + smart hint!
    // ---------------------------------------------------------------------
    const consumedMaterialId = ingredients[0].materialId;
    const nextMaterials = mergeMaterialStacks(ctx.materials, [
      { materialId: consumedMaterialId, quantity: -1 },
      { materialId: 'cinza_forja', quantity: 1 },
    ]);

    const allRecipes = await db.select().from(craftingRecipes);
    const knownIds = new Set(await getDiscoveredRecipesForPlayer(authUser.id));
    const undiscoveredRecipes = allRecipes.filter((r) => !knownIds.has(r.id));
    const comparisonPool =
      undiscoveredRecipes.length > 0 ? undiscoveredRecipes : allRecipes;

    const submittedTypes = new Set(ingredients.map((i) => i.materialId));
    let maxOverlap = 0;
    let exactTypesWrongQty = false;

    for (const rec of comparisonPool) {
      const recTypes = new Set(
        (rec.ingredientsJson ?? []).map((i) => i.materialId)
      );
      let overlap = 0;
      for (const matId of submittedTypes) {
        if (recTypes.has(matId)) overlap++;
      }
      if (overlap > maxOverlap) {
        maxOverlap = overlap;
      }
      if (overlap === recTypes.size && submittedTypes.size === recTypes.size) {
        exactTypesWrongQty = true;
      }
    }

    let hint: string;
    if (exactTypesWrongQty) {
      hint =
        'Faiscou intensamente! Esses exatos materiais formam uma receita real, mas em outra proporção!';
    } else if (maxOverlap >= 2) {
      hint = `Faiscou forte! ${maxOverlap} desses materiais fazem parte de uma receita real.`;
    } else if (maxOverlap === 1) {
      hint =
        'Uma faísca tímida surgiu... 1 desses materiais faz parte de uma receita ainda desconhecida.';
    } else {
      hint =
        'Os materiais não reagiram bem juntos... Restou apenas 1x Cinza de Forja.';
    }

    if (ctx.mode === 'multiplayer' && ctx.room && ctx.member) {
      const prevVersion = ctx.room.version;
      const [updatedRoom] = await db
        .update(rooms)
        .set({ version: prevVersion + 1, updatedAt: new Date() })
        .where(and(eq(rooms.id, ctx.room.id), eq(rooms.version, prevVersion)))
        .returning();
      if (!updatedRoom) {
        res.status(409).json({
          code: 'VERSION_CONFLICT',
          error: 'Sala atualizada simultaneamente. Tente novamente.',
        });
        return;
      }

      await db
        .update(roomMembers)
        .set({ materialsJson: nextMaterials })
        .where(eq(roomMembers.id, ctx.member.id));

      const freshMembers = await db
        .select()
        .from(roomMembers)
        .where(eq(roomMembers.roomId, ctx.room.id))
        .orderBy(asc(roomMembers.joinedAt));

      await notifyRoomUpdate(updatedRoom.code, {
        version: updatedRoom.version,
        reason: 'forge_experiment_failed',
        actorUsername: authUser.username,
      });

      res.json({
        success: false,
        consumedMaterialId,
        byproductId: 'cinza_forja',
        hint,
        materials: nextMaterials,
        equipmentBag: ctx.equipmentBag,
        room: toRoomDTO(updatedRoom),
        members: freshMembers.map(toMemberDTO),
      });
      return;
    }

    const [savedRun] = await db
      .update(runs)
      .set({
        materialsJson: nextMaterials,
        updatedAt: new Date(),
      })
      .where(eq(runs.id, ctx.run!.id))
      .returning();

    res.json({
      success: false,
      consumedMaterialId,
      byproductId: 'cinza_forja',
      hint,
      materials: nextMaterials,
      equipmentBag: ctx.equipmentBag,
      run: toRunDTO(savedRun ?? ctx.run!),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
