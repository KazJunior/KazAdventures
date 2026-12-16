import Pusher from 'pusher';
import type {
  PartyMemberState,
  RoomClassUnlockedPayload,
  RoomMemberSummaryDTO,
  RoomPausedPayload,
  RoomPusherUpdatePayload,
  RoomReadyChecksState,
  RoomStatus,
  RoomSyncState,
  RoomVoteState,
} from '../../../shared/types/index.js';

export type RoomUpdatePayload = RoomPusherUpdatePayload;

export const PUSHER_MAX_DIRECT_BYTES = 8500; // Safe margin below Pusher's 10 KB wire limit

/**
 * Enforces Pusher's 8,500-byte direct payload cap (vital for 5-enemy Elite fights).
 * If serialized UTF-8 byte length >= 8500 bytes, strips heavy state and sets `needsFullSync: true`.
 */
export function enforcePusherPayloadLimit(
  payload: RoomPusherUpdatePayload
): RoomPusherUpdatePayload {
  if (payload.needsFullSync) return payload;
  const byteLen = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  if (byteLen >= PUSHER_MAX_DIRECT_BYTES) {
    return {
      version: payload.version,
      reason: payload.reason,
      actorUsername: payload.actorUsername,
      roomStatus: payload.roomStatus,
      hostPlayerId: payload.hostPlayerId,
      needsFullSync: true,
    };
  }
  return payload;
}

let cachedPusher: Pusher | null | undefined;
let missingConfigWarned = false;

function getPusherClient(): Pusher | null {
  if (cachedPusher !== undefined) {
    return cachedPusher;
  }

  const appId = process.env.PUSHER_APP_ID?.trim();
  const key = process.env.PUSHER_KEY?.trim();
  const secret = process.env.PUSHER_SECRET?.trim();
  const cluster = process.env.PUSHER_CLUSTER?.trim();

  if (!appId || !key || !secret || !cluster) {
    if (!missingConfigWarned) {
      missingConfigWarned = true;
      console.warn(
        '[Pusher] PUSHER_APP_ID/KEY/SECRET/CLUSTER não configurados. Notificações em tempo real estão desativadas neste ambiente.'
      );
    }
    cachedPusher = null;
    return null;
  }

  cachedPusher = new Pusher({
    appId,
    key,
    secret,
    cluster,
    useTLS: true,
  });

  return cachedPusher;
}

export function buildRoomPusherPayload(opts: {
  room: {
    version: number;
    status: RoomStatus;
    hostPlayerId?: string;
    syncStateJson: RoomSyncState | null;
    voteStateJson: RoomVoteState | null;
    readyChecksJson: RoomReadyChecksState;
  };
  members?: Array<{
    id: string;
    playerId: string;
    username: string;
    selectedClassesJson: RoomMemberSummaryDTO['selectedClassesJson'];
    isReady: boolean;
    isPresent?: boolean;
    gold: number;
  }>;
  party?: PartyMemberState[];
  reason: string;
  actorUsername?: string;
  forceFullSync?: boolean;
}): RoomPusherUpdatePayload {
  if (opts.forceFullSync) {
    return {
      version: opts.room.version,
      reason: opts.reason,
      actorUsername: opts.actorUsername,
      roomStatus: opts.room.status,
      hostPlayerId: opts.room.hostPlayerId,
      needsFullSync: true,
    };
  }

  const membersSummary: RoomMemberSummaryDTO[] | undefined = opts.members?.map(
    (m) => ({
      id: m.id,
      playerId: m.playerId,
      username: m.username,
      selectedClassesJson: m.selectedClassesJson ?? [],
      isReady: Boolean(m.isReady),
      isPresent: m.isPresent ?? true,
      gold: m.gold ?? 0,
    })
  );

  return {
    version: opts.room.version,
    reason: opts.reason,
    actorUsername: opts.actorUsername,
    roomStatus: opts.room.status,
    hostPlayerId: opts.room.hostPlayerId,
    needsFullSync: false,
    syncState: opts.room.syncStateJson,
    voteState: opts.room.voteStateJson,
    readyChecks: opts.room.readyChecksJson,
    membersSummary,
    ...(opts.party ? { partySummary: opts.party } : {}),
  };
}

/**
 * Triggers a real-time notification on channel `room-<CODE>`.
 * If the serialized payload fits under 8,500 bytes (Pusher's hard limit is 10 KB),
 * sends the updated state DIRECTLY inside the Pusher event so clients apply it
 * with ZERO extra GET /api/rooms/:code/sync round-trip!
 * Falls back to `{ version, reason, needsFullSync: true }` automatically when >= 8,500 bytes
 * (e.g., 4-5 enemy Elite combat snapshots).
 */
export async function notifyRoomUpdate(
  roomCode: string,
  payload: RoomPusherUpdatePayload
): Promise<void> {
  const client = getPusherClient();
  if (!client) return;

  const channel = `room-${roomCode.trim().toUpperCase()}`;
  const finalPayload = enforcePusherPayloadLimit(payload);

  try {
    await client.trigger(channel, 'room_updated', finalPayload);
  } catch (err) {
    console.warn(`[Pusher] Falha ao notificar canal ${channel}:`, err);
  }
}

/**
 * Broadcasts permanent class unlock notification to all members in room-<CODE>.
 */
export async function notifyClassUnlocked(
  roomCode: string,
  payload: RoomClassUnlockedPayload
): Promise<void> {
  const client = getPusherClient();
  if (!client) return;

  const channel = `room-${roomCode.trim().toUpperCase()}`;
  try {
    await client.trigger(channel, 'class_unlocked', payload);
  } catch (err) {
    console.warn(`[Pusher] Falha ao notificar class_unlocked em ${channel}:`, err);
  }
}

/**
 * Broadcasts room pause/save event on channel `room-<CODE>` so all connected
 * members gracefully return to the main menu with a "Partida salva!" notice.
 */
export async function notifyRoomPaused(
  roomCode: string,
  payload: RoomPausedPayload
): Promise<void> {
  const client = getPusherClient();
  if (!client) return;

  const channel = `room-${roomCode.trim().toUpperCase()}`;
  try {
    await client.trigger(channel, 'room_paused', payload);
  } catch (err) {
    console.warn(`[Pusher] Falha ao notificar room_paused em ${channel}:`, err);
  }
}
