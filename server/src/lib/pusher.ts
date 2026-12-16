import Pusher from 'pusher';
import type { RoomClassUnlockedPayload } from '../../../shared/types/index.js';

export interface RoomUpdatePayload {
  version: number;
  reason: string;
  actorUsername?: string;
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

/**
 * Triggers a lightweight real-time notification on channel `room-<CODE>`
 * so connected clients fetch the latest state via GET /api/rooms/:code/sync.
 * Never throws when Pusher keys are absent or temporarily unreachable.
 */
export async function notifyRoomUpdate(
  roomCode: string,
  payload: RoomUpdatePayload
): Promise<void> {
  const client = getPusherClient();
  if (!client) return;

  const channel = `room-${roomCode.trim().toUpperCase()}`;
  try {
    await client.trigger(channel, 'room_updated', payload);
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
