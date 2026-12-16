import { Router } from 'express';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import {
  rooms,
  roomMembers,
  runs,
  type RoomMemberRow,
  type RoomRow,
  type RunRow,
} from '../db/schema.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { buildRoomPusherPayload, notifyRoomUpdate } from '../lib/pusher.js';
import { getDiscoveredRecipesForPlayer } from '../utils/auth.js';
import {
  normalizeClassName,
  recalculateServerHeroStats,
} from '../data/classes.js';
import { getActiveArtifactFromList } from '../../../shared/data/areas.js';
import {
  getEquipmentDef,
  getMaterialDef,
} from '../../../shared/data/itemsAndCrafting.js';
import {
  createEmptyHeroEquipment,
  createEmptyPublicInventory,
  getHeroControllerId,
  mergeMaterialStacks,
  type EquipmentInstance,
  type EquipmentSlot,
  type HeroEquipmentSlots,
  type MaterialStack,
  type PartyMemberState,
  type PublicInventoryState,
  type RoomDTO,
  type RoomMemberDTO,
  type RunDTO,
} from '../../../shared/types/index.js';
import { normalizeMapState } from '../../../shared/utils/mapGenerator.js';
import { resolveBiomeId } from '../../../shared/data/biomes.js';

const router = Router();
router.use(requireAuth);

const SLOT_ENUM = z.enum([
  'capacete',
  'arma',
  'peitoral',
  'calca',
  'bota',
  'acessorio',
]);

const transferSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  direction: z.enum(['to_public', 'to_private']),
  kind: z.enum(['material', 'equipment']),
  itemIdOrInstanceId: z.string().min(1),
  quantity: z.number().int().min(1).max(999).optional(),
});

const equipSchema = z.object({
  roomCode: z.string().trim().min(4).max(12).optional(),
  runId: z.string().uuid().optional(),
  heroId: z.union([z.string().min(1), z.number().int().min(0).max(3)]),
  slot: SLOT_ENUM,
  instanceId: z.string().min(1).nullable(),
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

function resolveHeroSlotIndex(
  party: PartyMemberState[],
  heroId: string | number
): number {
  if (typeof heroId === 'number') {
    const bySlot = party.findIndex((h) => h.slot === heroId);
    return bySlot >= 0 ? bySlot : heroId < party.length ? heroId : -1;
  }
  const trimmed = heroId.trim();
  if (trimmed === 'ally-main') return party.length > 0 ? 0 : -1;
  const memberMatch = /^ally-(?:member-)?(\d+)$/.exec(trimmed);
  if (memberMatch) {
    const slotNum = Number(memberMatch[1]);
    const bySlot = party.findIndex((h) => h.slot === slotNum);
    return bySlot >= 0 ? bySlot : slotNum < party.length ? slotNum : -1;
  }
  if (/^\d+$/.test(trimmed)) {
    const slotNum = Number(trimmed);
    const bySlot = party.findIndex((h) => h.slot === slotNum);
    return bySlot >= 0 ? bySlot : slotNum < party.length ? slotNum : -1;
  }
  return party.findIndex((h) => h.name === trimmed);
}

function getMaterialQuantity(
  stacks: MaterialStack[],
  materialId: string
): number {
  return stacks.reduce(
    (sum, s) => (s.materialId === materialId ? sum + s.quantity : sum),
    0
  );
}

// =========================================================================
// 1. GET /api/inventory/state?roomCode=...&runId=...
// =========================================================================
router.get('/state', async (req, res, next) => {
  try {
    const authUser = req.user!;
    const roomCode =
      typeof req.query.roomCode === 'string' && req.query.roomCode.trim()
        ? req.query.roomCode.trim().toUpperCase()
        : null;
    const runId =
      typeof req.query.runId === 'string' && req.query.runId.trim()
        ? req.query.runId.trim()
        : null;

    const discoveredRecipeIds = await getDiscoveredRecipesForPlayer(
      authUser.id
    );

    if (roomCode) {
      const [room] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.code, roomCode))
        .limit(1);
      if (!room) {
        res.status(404).json({ error: 'Sala não encontrada.' });
        return;
      }

      const members = await db
        .select()
        .from(roomMembers)
        .where(eq(roomMembers.roomId, room.id))
        .orderBy(asc(roomMembers.joinedAt));

      const myMember = members.find((m) => m.playerId === authUser.id);
      if (!myMember) {
        res.status(403).json({ error: 'Você não faz parte desta sala.' });
        return;
      }

      let runRow: RunRow | null = null;
      if (room.runId) {
        const [r] = await db
          .select()
          .from(runs)
          .where(eq(runs.id, room.runId))
          .limit(1);
        runRow = r ?? null;
      }

      const party = runRow?.statsJson.party ?? [];
      res.json({
        mode: 'multiplayer',
        screenPhase: room.syncStateJson?.screenPhase ?? 'lobby',
        roomVersion: room.version,
        materials: myMember.materialsJson ?? [],
        equipmentBag: myMember.equipmentBagJson ?? [],
        publicInventory:
          room.publicInventoryJson ?? createEmptyPublicInventory(),
        discoveredRecipeIds,
        heroes: party.map((h, idx) => ({
          heroId: idx === 0 ? 'ally-main' : `ally-member-${idx}`,
          slot: h.slot ?? idx,
          name: h.name,
          className: h.className,
          evolutionName: h.evolutionName ?? null,
          ownerPlayerId: h.ownerPlayerId ?? null,
          ownerUsername: h.ownerUsername ?? null,
          controllerPlayerId: getHeroControllerId(h) ?? null,
          controllerUsername: h.controllerUsername ?? h.ownerUsername ?? null,
          level: h.level,
          hp: h.hp,
          maxHp: h.maxHp,
          mana: h.mana,
          maxMana: h.maxMana,
          atk: h.atk,
          mag: h.mag,
          def: h.def,
          res: h.res,
          spd: h.spd,
          crit: h.crit,
          equipment: h.equipment
            ? { ...createEmptyHeroEquipment(), ...h.equipment }
            : createEmptyHeroEquipment(),
        })),
      });
      return;
    }

    // Solo Mode
    let runRow: RunRow | undefined;
    if (runId) {
      const [r] = await db
        .select()
        .from(runs)
        .where(eq(runs.id, runId))
        .limit(1);
      runRow = r;
    } else {
      const [r] = await db
        .select()
        .from(runs)
        .where(and(eq(runs.playerId, authUser.id), eq(runs.status, 'active')))
        .orderBy(desc(runs.updatedAt))
        .limit(1);
      runRow = r;
    }

    if (!runRow) {
      res.status(404).json({ error: 'Nenhuma jornada ativa encontrada.' });
      return;
    }
    if (runRow.playerId !== authUser.id) {
      res
        .status(403)
        .json({ error: 'Você não tem permissão para acessar esta jornada.' });
      return;
    }

    const party = runRow.statsJson.party ?? [];
    res.json({
      mode: 'solo',
      screenPhase: isSoloRunOnMap(runRow) ? 'map' : 'busy',
      materials: runRow.materialsJson ?? [],
      equipmentBag: runRow.equipmentBagJson ?? [],
      publicInventory: null,
      discoveredRecipeIds,
      heroes: party.map((h, idx) => ({
        heroId: idx === 0 ? 'ally-main' : `ally-member-${idx}`,
        slot: h.slot ?? idx,
        name: h.name,
        className: h.className,
        evolutionName: h.evolutionName ?? null,
        ownerPlayerId: authUser.id,
        ownerUsername: authUser.username,
        level: h.level,
        hp: h.hp,
        maxHp: h.maxHp,
        mana: h.mana,
        maxMana: h.maxMana,
        atk: h.atk,
        mag: h.mag,
        def: h.def,
        res: h.res,
        spd: h.spd,
        crit: h.crit,
        equipment: h.equipment
          ? { ...createEmptyHeroEquipment(), ...h.equipment }
          : createEmptyHeroEquipment(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 2. POST /api/inventory/transfer (Atomic Anti-Duplication Private <-> Public)
// =========================================================================
router.post('/transfer', async (req, res, next) => {
  try {
    const parsed = transferSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Dados inválidos para transferência de inventário.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const { direction, kind, itemIdOrInstanceId } = parsed.data;
    const roomCode = parsed.data.roomCode.toUpperCase();
    const qty = parsed.data.quantity ?? 1;

    const [room] = await db
      .select()
      .from(rooms)
      .where(eq(rooms.code, roomCode))
      .limit(1);
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }

    if (room.status !== 'in_progress') {
      res.status(409).json({ error: 'A partida desta sala não está ativa.' });
      return;
    }

    if (room.syncStateJson?.screenPhase !== 'map') {
      res.status(409).json({
        code: 'NOT_ON_MAP_PHASE',
        error:
          'Transferências no inventário compartilhado só são permitidas no Mapa (fora de combate ou eventos).',
      });
      return;
    }

    const members = await db
      .select()
      .from(roomMembers)
      .where(eq(roomMembers.roomId, room.id))
      .orderBy(asc(roomMembers.joinedAt));

    const myMember = members.find((m) => m.playerId === authUser.id);
    if (!myMember) {
      res.status(403).json({ error: 'Você não faz parte desta sala.' });
      return;
    }

    const prevPublic: PublicInventoryState =
      room.publicInventoryJson ?? createEmptyPublicInventory();
    let nextPublicMaterials: MaterialStack[] = [...(prevPublic.materials ?? [])];
    let nextPublicEquipment: EquipmentInstance[] = [
      ...(prevPublic.equipment ?? []),
    ];
    let nextMemberMaterials: MaterialStack[] = [
      ...(myMember.materialsJson ?? []),
    ];
    let nextMemberBag: EquipmentInstance[] = [
      ...(myMember.equipmentBagJson ?? []),
    ];

    if (kind === 'material') {
      if (!getMaterialDef(itemIdOrInstanceId)) {
        res.status(400).json({ error: 'Material desconhecido.' });
        return;
      }

      if (direction === 'to_public') {
        const available = getMaterialQuantity(
          nextMemberMaterials,
          itemIdOrInstanceId
        );
        if (available < qty) {
          res.status(409).json({
            code: 'INSUFFICIENT_MATERIAL',
            error: `Você possui apenas ${available}x deste material na mochila privada.`,
          });
          return;
        }
        nextMemberMaterials = mergeMaterialStacks(nextMemberMaterials, [
          { materialId: itemIdOrInstanceId, quantity: -qty },
        ]);
        nextPublicMaterials = mergeMaterialStacks(nextPublicMaterials, [
          { materialId: itemIdOrInstanceId, quantity: qty },
        ]);
      } else {
        const available = getMaterialQuantity(
          nextPublicMaterials,
          itemIdOrInstanceId
        );
        if (available < qty) {
          res.status(409).json({
            code: 'ITEM_ALREADY_TAKEN',
            error:
              'Outro jogador acabou de pegar esse material do inventário público.',
          });
          return;
        }
        nextPublicMaterials = mergeMaterialStacks(nextPublicMaterials, [
          { materialId: itemIdOrInstanceId, quantity: -qty },
        ]);
        nextMemberMaterials = mergeMaterialStacks(nextMemberMaterials, [
          { materialId: itemIdOrInstanceId, quantity: qty },
        ]);
      }
    } else {
      // Equipment transfer by unique instanceId
      if (direction === 'to_public') {
        const idx = nextMemberBag.findIndex(
          (it) => it.instanceId === itemIdOrInstanceId
        );
        if (idx === -1) {
          res.status(409).json({
            code: 'ITEM_NOT_FOUND',
            error: 'Este equipamento não está mais na sua mochila privada.',
          });
          return;
        }
        const [moved] = nextMemberBag.splice(idx, 1);
        nextPublicEquipment.push(moved);
      } else {
        const idx = nextPublicEquipment.findIndex(
          (it) => it.instanceId === itemIdOrInstanceId
        );
        if (idx === -1) {
          res.status(409).json({
            code: 'ITEM_ALREADY_TAKEN',
            error:
              'Outro jogador acabou de pegar este equipamento do baú público!',
          });
          return;
        }
        const [moved] = nextPublicEquipment.splice(idx, 1);
        nextMemberBag.push(moved);
      }
    }

    const nextPublic: PublicInventoryState = {
      materials: nextPublicMaterials,
      equipment: nextPublicEquipment,
    };

    // Single atomic PostgreSQL writable CTE transaction on NeonDB:
    // Ensures BOTH rooms (with optimistic version check!) AND room_members commit together or abort together!
    const prevVersion = room.version;
    const txResult = await db.execute(sql`
      WITH updated_room AS (
        UPDATE rooms
        SET public_inventory_json = ${JSON.stringify(nextPublic)}::jsonb,
            version = version + 1,
            updated_at = NOW()
        WHERE id = ${room.id}
          AND version = ${prevVersion}
        RETURNING id, version
      ),
      updated_member AS (
        UPDATE room_members
        SET materials_json = ${JSON.stringify(nextMemberMaterials)}::jsonb,
            equipment_bag_json = ${JSON.stringify(nextMemberBag)}::jsonb
        WHERE id = ${myMember.id}
          AND EXISTS (SELECT 1 FROM updated_room)
        RETURNING id
      )
      SELECT
        (SELECT count(*)::int FROM updated_room) AS room_count,
        (SELECT count(*)::int FROM updated_member) AS member_count
    `);

    const rowCounts = (
      txResult.rows?.[0] as
        | { room_count?: number; member_count?: number }
        | undefined
    ) ?? { room_count: 0, member_count: 0 };

    if (rowCounts.room_count !== 1 || rowCounts.member_count !== 1) {
      res.status(409).json({
        code: 'INVENTORY_CONFLICT',
        error:
          'Outro jogador modificou o inventário público simultaneamente. Sincronizando estado atualizado.',
      });
      return;
    }

    const [[freshRoom], freshMembers] = await Promise.all([
      db.select().from(rooms).where(eq(rooms.id, room.id)).limit(1),
      db
        .select()
        .from(roomMembers)
        .where(eq(roomMembers.roomId, room.id))
        .orderBy(asc(roomMembers.joinedAt)),
    ]);

    if (freshRoom) {
      await notifyRoomUpdate(
        freshRoom.code,
        buildRoomPusherPayload({
          room: freshRoom,
          members: freshMembers,
          reason: 'public_inventory_updated',
          actorUsername: authUser.username,
          forceFullSync: true,
        })
      );
    }

    res.json({
      transferred: true,
      direction,
      kind,
      publicInventory: nextPublic,
      materials: nextMemberMaterials,
      equipmentBag: nextMemberBag,
      room: freshRoom ? toRoomDTO(freshRoom) : toRoomDTO(room),
      members: freshMembers.map(toMemberDTO),
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 3. POST /api/inventory/equip (Equip / Unequip 6 Slots - Solo & Co-op)
// =========================================================================
router.post('/equip', async (req, res, next) => {
  try {
    const parsed = equipSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Dados inválidos para equipar item.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const { heroId, slot, instanceId } = parsed.data;
    const roomCode = parsed.data.roomCode?.toUpperCase() ?? null;

    let room: RoomRow | null = null;
    let member: RoomMemberRow | null = null;
    let runRow: RunRow | null = null;

    if (roomCode) {
      const [r] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.code, roomCode))
        .limit(1);
      if (!r) {
        res.status(404).json({ error: 'Sala não encontrada.' });
        return;
      }
      if (r.status !== 'in_progress' || !r.runId) {
        res.status(409).json({ error: 'A partida desta sala não está ativa.' });
        return;
      }
      if (r.syncStateJson?.screenPhase !== 'map') {
        res.status(409).json({
          code: 'NOT_ON_MAP_PHASE',
          error: 'Só é possível trocar equipamentos na tela do Mapa.',
        });
        return;
      }
      const [m] = await db
        .select()
        .from(roomMembers)
        .where(
          and(eq(roomMembers.roomId, r.id), eq(roomMembers.playerId, authUser.id))
        )
        .limit(1);
      if (!m) {
        res.status(403).json({ error: 'Você não faz parte desta sala.' });
        return;
      }
      const [runFound] = await db
        .select()
        .from(runs)
        .where(eq(runs.id, r.runId))
        .limit(1);
      room = r;
      member = m;
      runRow = runFound ?? null;
    } else {
      if (parsed.data.runId) {
        const [found] = await db
          .select()
          .from(runs)
          .where(eq(runs.id, parsed.data.runId))
          .limit(1);
        runRow = found ?? null;
      } else {
        const [found] = await db
          .select()
          .from(runs)
          .where(and(eq(runs.playerId, authUser.id), eq(runs.status, 'active')))
          .orderBy(desc(runs.updatedAt))
          .limit(1);
        runRow = found ?? null;
      }

      if (!runRow) {
        res.status(404).json({ error: 'Jornada ativa não encontrada.' });
        return;
      }
      if (runRow.playerId !== authUser.id) {
        res.status(403).json({ error: 'Você não é o dono desta jornada.' });
        return;
      }
      if (!isSoloRunOnMap(runRow)) {
        res.status(409).json({
          code: 'NOT_ON_MAP_PHASE',
          error: 'Só é possível trocar equipamentos na tela do Mapa.',
        });
        return;
      }
    }

    if (!runRow) {
      res.status(404).json({ error: 'Run não encontrada.' });
      return;
    }

    const party = [...(runRow.statsJson.party ?? [])];
    const heroIdx = resolveHeroSlotIndex(party, heroId);
    if (heroIdx < 0 || heroIdx >= party.length) {
      res.status(404).json({ error: 'Herói não encontrado na party.' });
      return;
    }

    const hero = party[heroIdx];
    const heroControllerId = getHeroControllerId(hero);
    if (room && heroControllerId && heroControllerId !== authUser.id) {
      res.status(403).json({
        code: 'NOT_HERO_OWNER',
        error: 'Você só pode equipar itens nos heróis que você controla.',
      });
      return;
    }

    const nextBag: EquipmentInstance[] = [
      ...(member ? member.equipmentBagJson ?? [] : runRow.equipmentBagJson ?? []),
    ];
    const currentEquip: HeroEquipmentSlots = hero.equipment
      ? { ...createEmptyHeroEquipment(), ...hero.equipment }
      : createEmptyHeroEquipment();

    let itemToEquip: EquipmentInstance | null = null;
    if (instanceId !== null) {
      const bagIdx = nextBag.findIndex((it) => it.instanceId === instanceId);
      if (bagIdx === -1) {
        res.status(404).json({
          code: 'ITEM_NOT_IN_BAG',
          error: 'Este equipamento não foi encontrado na sua mochila privada.',
        });
        return;
      }
      const candidate = nextBag[bagIdx];
      const itemDef = getEquipmentDef(candidate.itemId);
      if (!itemDef) {
        res.status(400).json({ error: 'Definição de equipamento inválida.' });
        return;
      }
      if (itemDef.slot !== (slot as EquipmentSlot)) {
        res.status(400).json({
          code: 'SLOT_MISMATCH',
          error: `${itemDef.name} pertence à categoria "${itemDef.slot}", não "${slot}".`,
        });
        return;
      }
      nextBag.splice(bagIdx, 1);
      itemToEquip = candidate;
    }

    // Automatically return previously equipped item in that slot back to private bag
    const previousEquipped = currentEquip[slot];
    if (previousEquipped) {
      nextBag.push(previousEquipped);
    }

    const nextEquipment: HeroEquipmentSlots = {
      ...currentEquip,
      [slot]: itemToEquip,
    };

    const prevMaxHp = Math.max(1, hero.maxHp);
    const prevMaxMana = Math.max(1, hero.maxMana);
    const hpRatio = hero.hp > 0 ? Math.min(1, hero.hp / prevMaxHp) : 0;
    const manaRatio = Math.min(1, hero.mana / prevMaxMana);

    const activeArtifact = getActiveArtifactFromList(
      member ? member.relicsJson : runRow.relicsJson
    );
    const computed = recalculateServerHeroStats(
      normalizeClassName(hero.className),
      hero.level,
      hero.allocatedStats ?? { vit: 0, str: 0, int: 0, fort: 0, agi: 0 },
      {
        maxHp: hero.bonusMaxHp,
        maxMana: hero.bonusMaxMana,
        atk: hero.bonusAtk,
        mag: hero.bonusMag,
        def: hero.bonusDef,
        res: hero.bonusRes,
        spd: hero.bonusSpd,
        crit: hero.bonusCrit,
      },
      hero.evolutionId,
      nextEquipment,
      activeArtifact
    );

    const nextHp =
      hero.hp > 0
        ? Math.max(1, Math.min(computed.maxHp, Math.round(computed.maxHp * hpRatio)))
        : 0;
    const nextMana = Math.max(
      0,
      Math.min(computed.maxMana, Math.round(computed.maxMana * manaRatio))
    );

    const updatedHero: PartyMemberState = {
      ...hero,
      equipment: nextEquipment,
      maxHp: computed.maxHp,
      hp: nextHp,
      maxMana: computed.maxMana,
      mana: nextMana,
      atk: computed.atk,
      mag: computed.mag,
      def: computed.def,
      res: computed.res,
      spd: computed.spd,
      crit: computed.crit,
    };

    party[heroIdx] = updatedHero;
    const leader = party[0];

    if (room && member) {
      const prevVersion = room.version;
      const [updatedRoom] = await db
        .update(rooms)
        .set({ version: prevVersion + 1, updatedAt: new Date() })
        .where(and(eq(rooms.id, room.id), eq(rooms.version, prevVersion)))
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
        .set({ equipmentBagJson: nextBag })
        .where(eq(roomMembers.id, member.id));

      const [savedRun] = await db
        .update(runs)
        .set({
          hp: leader.hp,
          maxHp: leader.maxHp,
          mana: leader.mana,
          maxMana: leader.maxMana,
          statsJson: {
            ...runRow.statsJson,
            atk: leader.atk,
            mag: leader.mag,
            def: leader.def,
            res: leader.res,
            spd: leader.spd,
            crit: leader.crit,
            party,
          },
          updatedAt: new Date(),
        })
        .where(eq(runs.id, runRow.id))
        .returning();

      const freshMembers = await db
        .select()
        .from(roomMembers)
        .where(eq(roomMembers.roomId, room.id))
        .orderBy(asc(roomMembers.joinedAt));

      await notifyRoomUpdate(
        updatedRoom.code,
        buildRoomPusherPayload({
          room: updatedRoom,
          members: freshMembers,
          party: (savedRun ?? runRow).statsJson.party,
          reason: 'hero_equipment_updated',
          actorUsername: authUser.username,
        })
      );

      res.json({
        equipped: true,
        hero: updatedHero,
        equipmentBag: nextBag,
        room: toRoomDTO(updatedRoom),
        members: freshMembers.map(toMemberDTO),
        run: toRunDTO(savedRun ?? runRow),
      });
      return;
    }

    // Solo Mode persistence
    const [savedRun] = await db
      .update(runs)
      .set({
        hp: leader.hp,
        maxHp: leader.maxHp,
        mana: leader.mana,
        maxMana: leader.maxMana,
        equipmentBagJson: nextBag,
        statsJson: {
          ...runRow.statsJson,
          atk: leader.atk,
          mag: leader.mag,
          def: leader.def,
          res: leader.res,
          spd: leader.spd,
          crit: leader.crit,
          party,
        },
        updatedAt: new Date(),
      })
      .where(eq(runs.id, runRow.id))
      .returning();

    res.json({
      equipped: true,
      hero: updatedHero,
      equipmentBag: nextBag,
      run: toRunDTO(savedRun ?? runRow),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
