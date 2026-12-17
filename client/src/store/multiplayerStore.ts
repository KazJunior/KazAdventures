import { create } from 'zustand';
import Pusher, { type Channel } from 'pusher-js';
import {
  getHeroControllerId,
  type HeroClassName,
  type RoomClassUnlockedPayload,
  type RoomDTO,
  type RoomMemberDTO,
  type RoomPausedPayload,
  type RoomPusherUpdatePayload,
  type RoomReadyPhase,
  type RoomVoteTopic,
  type RunDTO,
  type SavedRoomSummaryDTO,
} from '@shared/types';
import { api, sendMarkAbsentOnPageHide } from '../services/api';
import { sound } from '../utils/sound';
import { useAuthStore } from './authStore';
import { useBattleStore } from './battleStore';
import { registerMultiplayerBridge } from './mpBridge';

export type GamePlayMode = 'solo' | 'multiplayer';
export type ConnectionStatus = 'disconnected' | 'connected' | 'reconnecting';

const PUSHER_KEY = (import.meta.env.VITE_PUSHER_KEY as string | undefined)?.trim();
const PUSHER_CLUSTER =
  (import.meta.env.VITE_PUSHER_CLUSTER as string | undefined)?.trim() || 'sa1';

let activePusherClient: Pusher | null = null;
let activePusherChannel: Channel | null = null;
let activeChannelName: string | null = null;
let visibilityHandler: (() => void) | null = null;
let pagehideHandler: (() => void) | null = null;
let missingKeyWarned = false;
let lastPlayedActionId: string | null = null;
let lastAnimatedMapVoteContextId: string | null = null;
let lastAnimatedBranchVoteContextId: string | null = null;
let syncInFlight: Promise<void> | null = null;

export interface PendingMapVoteTransition {
  contextId: string;
  fromNodeId: string;
  toNodeId: string;
  wasTie: boolean;
  tiedOptions?: string[];
  room: RoomDTO;
  members: RoomMemberDTO[];
  run: RunDTO | null;
}

export interface PendingBranchVoteTransition {
  contextId: string;
  chosenBiomeId: string;
  wasTie: boolean;
  tiedOptions?: string[];
  room: RoomDTO;
  members: RoomMemberDTO[];
  run: RunDTO | null;
}

function cleanupRealtimeConnection() {
  if (visibilityHandler && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', visibilityHandler);
    visibilityHandler = null;
  }

  if (pagehideHandler && typeof window !== 'undefined') {
    window.removeEventListener('pagehide', pagehideHandler);
    pagehideHandler = null;
  }

  if (activePusherChannel) {
    activePusherChannel.unbind_all();
    activePusherChannel = null;
  }

  if (activePusherClient) {
    if (activeChannelName) {
      try {
        activePusherClient.unsubscribe(activeChannelName);
      } catch {
        // ignore unsubscribe cleanup errors
      }
    }
    try {
      activePusherClient.disconnect();
    } catch {
      // ignore disconnect cleanup errors
    }
    activePusherClient = null;
  }

  activeChannelName = null;
  syncInFlight = null;
}

export interface MultiplayerStoreState {
  mode: GamePlayMode;
  roomCode: string | null;
  room: RoomDTO | null;
  members: RoomMemberDTO[];
  myPlayerId: string | null;
  isHost: boolean;
  version: number;
  connectionStatus: ConnectionStatus;
  pusherState: string;
  pusherConfigured: boolean;
  isBusy: boolean;
  isSyncing: boolean;
  errorMessage: string | null;
  pendingJoinCode: string | null;
  pendingMapTransition: PendingMapVoteTransition | null;
  pendingBranchTransition: PendingBranchVoteTransition | null;

  clearError: () => void;
  setPendingJoinCode: (code: string | null) => void;
  resetToSolo: () => void;
  completePendingMapTransition: () => void;
  completePendingBranchTransition: () => void;

  connectToRoom: (code: string) => Promise<void>;
  disconnectFromRoom: () => void;
  manualSync: () => Promise<void>;

  createRoom: () => Promise<boolean>;
  joinRoom: (code: string) => Promise<boolean>;
  leaveRoom: () => Promise<void>;
  updateSelection: (
    classes: HeroClassName[],
    isReady?: boolean
  ) => Promise<void>;
  startRoomRun: () => Promise<void>;
  castVote: (
    topic: RoomVoteTopic,
    contextId: string,
    optionId: string
  ) => Promise<void>;
  toggleReadyCheck: (phase: RoomReadyPhase) => Promise<boolean>;
  setReadyCheck: (phase: RoomReadyPhase, ready: boolean) => Promise<boolean>;
  forceAdvanceReadyCheck: (phase: RoomReadyPhase) => Promise<boolean>;
  performPlayerAction: (
    payload: Parameters<typeof api.sendRoomPlayerAction>[1]
  ) => Promise<boolean>;
  evolveRoomHero: (heroSlot: number, evolutionId: string) => Promise<boolean>;
  applyRoomUpdate: (
    room: RoomDTO,
    members: RoomMemberDTO[],
    run?: RunDTO | null
  ) => void;
  lastUnlockedClassBanner: RoomClassUnlockedPayload | null;
  clearUnlockedClassBanner: () => void;
  savedRooms: SavedRoomSummaryDTO[];
  savedRoomsLoading: boolean;
  roomPausedNotice: string | null;
  clearRoomPausedNotice: () => void;
  fetchSavedRooms: () => Promise<SavedRoomSummaryDTO[]>;
  loadSavedRooms: () => Promise<SavedRoomSummaryDTO[]>;
  reopenSavedRoom: (code: string) => Promise<boolean>;
  pauseRoomForAll: () => Promise<boolean>;
  pauseCurrentRoom: () => Promise<boolean>;
  leaveWithoutAbandoning: () => Promise<boolean>;
  markMemberAbsent: (targetPlayerId?: string) => Promise<boolean>;
  delegateHero: (
    heroId: string,
    targetPlayerId: string
  ) => Promise<boolean>;
  resumeFromLobby: () => Promise<boolean>;
  resumeRoomStart: () => Promise<boolean>;

  isMyHero: (
    heroOrId:
      | string
      | {
          id?: string;
          controllerPlayerId?: string | null;
          ownerPlayerId?: string | null;
        }
      | null
      | undefined
  ) => boolean;
  getMyMember: () => RoomMemberDTO | null;
  getMaxClassesAllowed: () => number;
}

function resolveRoomHostId(room: RoomDTO): string {
  return (
    room.hostPlayerId ??
    (room as unknown as { host_player_id?: string }).host_player_id ??
    ''
  );
}

export const useMultiplayerStore = create<MultiplayerStoreState>((set, get) => {
  function applySyncedPayload(
    room: RoomDTO,
    members: RoomMemberDTO[],
    run?: RunDTO | null
  ) {
    const authUser = useAuthStore.getState().user;
    const myPlayerId = authUser?.id ?? get().myPlayerId;
    const hostId = resolveRoomHostId(room);
    const isHost = Boolean(myPlayerId && hostId === myPlayerId);
    const prevScreenPhase = useBattleStore.getState().screenPhase;
    const prevMapNodeId =
      useBattleStore.getState().run?.mapStateJson?.currentNodeId ??
      room.syncStateJson?.activeNodeId ??
      null;

    // Intercept freshly resolved map_node vote while player is on the 3D Map so ALL clients
    // see the tiebreaker banner (if wasTie) & synchronized parabolic figurine leap before entering!
    const vote = room.voteStateJson;
    if (
      prevScreenPhase === 'map' &&
      room.status === 'in_progress' &&
      vote?.topic === 'map_node' &&
      vote.resolvedOptionId &&
      vote.contextId !== lastAnimatedMapVoteContextId &&
      room.syncStateJson?.screenPhase &&
      room.syncStateJson.screenPhase !== 'map'
    ) {
      lastAnimatedMapVoteContextId = vote.contextId;
      set({
        mode: 'multiplayer',
        roomCode: room.code,
        room,
        members,
        myPlayerId,
        isHost,
        version: room.version,
        errorMessage: null,
        pendingMapTransition: {
          contextId: vote.contextId,
          fromNodeId: prevMapNodeId ?? vote.contextId,
          toNodeId: vote.resolvedOptionId,
          wasTie: Boolean(vote.wasTie),
          tiedOptions: vote.tiedOptions,
          room,
          members,
          run: run ?? useBattleStore.getState().run ?? null,
        },
      });
      return;
    }

    // Intercept freshly resolved Act 1 -> Act 2 branch vote while player is on 'area_cleared'
    // so ALL clients see the resolved biome (and tiebreaker if wasTie) for ~1.8s before entering Act 2 Map!
    if (
      prevScreenPhase === 'area_cleared' &&
      room.status === 'in_progress' &&
      (vote?.topic === 'act_branch' || vote?.topic === 'area_advance') &&
      vote.resolvedOptionId &&
      vote.contextId !== lastAnimatedBranchVoteContextId &&
      room.syncStateJson?.screenPhase === 'map'
    ) {
      lastAnimatedBranchVoteContextId = vote.contextId;
      set({
        mode: 'multiplayer',
        roomCode: room.code,
        room,
        members,
        myPlayerId,
        isHost,
        version: room.version,
        errorMessage: null,
        pendingMapTransition: null,
        pendingBranchTransition: {
          contextId: vote.contextId,
          chosenBiomeId: vote.resolvedOptionId,
          wasTie: Boolean(vote.wasTie),
          tiedOptions: vote.tiedOptions,
          room,
          members,
          run: run ?? useBattleStore.getState().run ?? null,
        },
      });
      return;
    }

    set({
      mode: 'multiplayer',
      roomCode: room.code,
      room,
      members,
      myPlayerId,
      isHost,
      version: room.version,
      errorMessage: null,
      pendingMapTransition: null,
      pendingBranchTransition: null,
    });

    // Keep BattleScene & BattleStore synced with the authoritative room state.
    // IMPORTANT: Even when room.status === 'finished', still propagate campaign_victory / victory / defeat!
    const finalScreenPhase = room.syncStateJson?.screenPhase;
    if (
      room.status === 'finished' &&
      finalScreenPhase !== 'campaign_victory' &&
      finalScreenPhase !== 'victory' &&
      finalScreenPhase !== 'defeat'
    ) {
      return;
    }

    lastPlayedActionId = useBattleStore
      .getState()
      .applyMultiplayerRoomState(
        room,
        run ?? useBattleStore.getState().run ?? null,
        lastPlayedActionId
      );
  }

  /**
   * Applies a direct Pusher payload (< 9 KB) into local stores with ZERO extra GET /sync!
   * Returns true if applied directly, or false if a full /sync fallback is needed.
   */
  function tryApplyDirectPusherPayload(
    payload: RoomPusherUpdatePayload
  ): boolean {
    if (payload.needsFullSync) return false;
    const prevRoom = get().room;
    if (!prevRoom) return false;

    // If a new member joined who isn't in local members yet, fetch full member DTOs once
    const prevMembers = get().members;
    let nextMembers = prevMembers;
    if (Array.isArray(payload.membersSummary)) {
      const prevByPlayerId = new Map(prevMembers.map((m) => [m.playerId, m]));
      const hasUnknownMember = payload.membersSummary.some(
        (ms) => !prevByPlayerId.has(ms.playerId)
      );
      if (hasUnknownMember) {
        return false;
      }
      nextMembers = payload.membersSummary.map((ms) => {
        const existing = prevByPlayerId.get(ms.playerId)!;
        return {
          ...existing,
          selectedClassesJson: ms.selectedClassesJson,
          isReady: ms.isReady,
          isPresent: ms.isPresent ?? existing.isPresent ?? true,
          gold: ms.gold,
        };
      });
    }

    const nextSyncState =
      payload.syncState !== undefined ? payload.syncState : prevRoom.syncStateJson;
    const nextVoteState =
      payload.voteState !== undefined ? payload.voteState : prevRoom.voteStateJson;
    const nextReadyChecks =
      payload.readyChecks !== undefined
        ? payload.readyChecks
        : prevRoom.readyChecksJson;

    const nextRoom: RoomDTO = {
      ...prevRoom,
      hostPlayerId: payload.hostPlayerId ?? prevRoom.hostPlayerId,
      version: payload.version,
      status: payload.roomStatus ?? prevRoom.status,
      syncStateJson: nextSyncState,
      voteStateJson: nextVoteState,
      readyChecksJson: nextReadyChecks,
    };

    // Merge party & map node progression directly into battleStore.run so ZERO GET /sync is needed!
    const currentRun = useBattleStore.getState().run;
    let mergedRun: RunDTO | null = currentRun;

    if (mergedRun) {
      let nextRun = mergedRun;

      if (Array.isArray(payload.partySummary) && payload.partySummary.length > 0) {
        const leader = payload.partySummary[0];
        nextRun = {
          ...nextRun,
          level: leader.level,
          xp: leader.xp,
          xpToNext: leader.xpToNext,
          hp: leader.hp,
          maxHp: leader.maxHp,
          mana: leader.mana,
          maxMana: leader.maxMana,
          statsJson: {
            ...nextRun.statsJson,
            atk: leader.atk,
            mag: leader.mag,
            def: leader.def,
            res: leader.res,
            spd: leader.spd,
            crit: leader.crit,
            party: payload.partySummary,
          },
        };
      }

      // Sync map currentNodeId / completedNodeIds on map_node resolution or ready_resolved -> map
      if (nextRun.mapStateJson) {
        let map = nextRun.mapStateJson;
        if (
          payload.reason === 'vote_resolved:map_node' &&
          nextVoteState?.resolvedOptionId
        ) {
          const targetId = nextVoteState.resolvedOptionId;
          map = {
            ...map,
            currentNodeId: targetId,
            visitedNodeIds: Array.from(
              new Set([...(map.visitedNodeIds ?? []), targetId])
            ),
          };
        } else if (
          (payload.reason?.startsWith('ready_resolved:') ||
            payload.reason?.startsWith('ready_forced:') ||
            payload.reason === 'combat_action') &&
          (nextSyncState?.screenPhase === 'map' ||
            nextSyncState?.screenPhase === 'area_cleared')
        ) {
          const completedId = nextSyncState?.activeNodeId ?? map.currentNodeId;
          if (completedId && !map.completedNodeIds.includes(completedId)) {
            map = {
              ...map,
              completedNodeIds: [...map.completedNodeIds, completedId],
            };
          }
        }
        if (map !== nextRun.mapStateJson) {
          nextRun = { ...nextRun, mapStateJson: map };
        }
      }

      mergedRun = nextRun;
    }

    applySyncedPayload(nextRoom, nextMembers, mergedRun);
    return true;
  }

  async function syncFromServer(forceFull = false): Promise<void> {
    const code = get().roomCode;
    if (!code) return;
    if (syncInFlight) return syncInFlight;

    const since = forceFull ? 0 : get().version;
    set({ isSyncing: true });

    syncInFlight = (async () => {
      try {
        const res = await api.syncRoom(code, since);
        if (!res.unchanged && res.room && res.members) {
          applySyncedPayload(res.room, res.members, res.run ?? null);
        } else if (res.version > get().version) {
          set({ version: res.version });
        }
      } catch (err) {
        set({
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Erro ao sincronizar estado da sala.',
        });
      } finally {
        set({ isSyncing: false });
        syncInFlight = null;
      }
    })();

    return syncInFlight;
  }

  return {
    mode: 'solo',
    roomCode: null,
    room: null,
    members: [],
    myPlayerId: null,
    isHost: false,
    version: 0,
    connectionStatus: 'disconnected',
    pusherState: PUSHER_KEY ? 'initialized' : 'unconfigured',
    pusherConfigured: Boolean(PUSHER_KEY),
    isBusy: false,
    isSyncing: false,
    errorMessage: null,
    pendingJoinCode: null,
    pendingMapTransition: null,
    pendingBranchTransition: null,
    lastUnlockedClassBanner: null,
    savedRooms: [],
    savedRoomsLoading: false,
    roomPausedNotice: null,

    clearError: () => set({ errorMessage: null }),
    clearUnlockedClassBanner: () => set({ lastUnlockedClassBanner: null }),
    clearRoomPausedNotice: () => set({ roomPausedNotice: null }),

    setPendingJoinCode: (code) =>
      set({ pendingJoinCode: code ? code.trim().toUpperCase() : null }),

    resetToSolo: () => {
      cleanupRealtimeConnection();
      lastPlayedActionId = null;
      lastAnimatedMapVoteContextId = null;
      lastAnimatedBranchVoteContextId = null;
      set({
        mode: 'solo',
        roomCode: null,
        room: null,
        members: [],
        isHost: false,
        version: 0,
        connectionStatus: 'disconnected',
        pusherState: PUSHER_KEY ? 'disconnected' : 'unconfigured',
        isBusy: false,
        isSyncing: false,
        errorMessage: null,
        pendingJoinCode: null,
        pendingMapTransition: null,
        pendingBranchTransition: null,
      });
    },

    completePendingMapTransition: () => {
      const pending = get().pendingMapTransition;
      if (!pending) return;
      set({ pendingMapTransition: null });
      lastPlayedActionId = useBattleStore
        .getState()
        .applyMultiplayerRoomState(
          pending.room,
          pending.run,
          lastPlayedActionId
        );
    },

    completePendingBranchTransition: () => {
      const pending = get().pendingBranchTransition;
      if (!pending) return;
      set({ pendingBranchTransition: null });
      lastPlayedActionId = useBattleStore
        .getState()
        .applyMultiplayerRoomState(
          pending.room,
          pending.run,
          lastPlayedActionId
        );
    },

    disconnectFromRoom: () => {
      cleanupRealtimeConnection();
      lastPlayedActionId = null;
      lastAnimatedMapVoteContextId = null;
      lastAnimatedBranchVoteContextId = null;
      set({
        mode: 'solo',
        roomCode: null,
        room: null,
        members: [],
        isHost: false,
        version: 0,
        connectionStatus: 'disconnected',
        pusherState: PUSHER_KEY ? 'disconnected' : 'unconfigured',
        isBusy: false,
        isSyncing: false,
        pendingMapTransition: null,
        pendingBranchTransition: null,
      });
    },

    connectToRoom: async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) return;

      cleanupRealtimeConnection();
      lastPlayedActionId = null;

      const authUser = useAuthStore.getState().user;
      set({
        mode: 'multiplayer',
        roomCode: code,
        myPlayerId: authUser?.id ?? null,
        version: 0,
        connectionStatus: PUSHER_KEY ? 'reconnecting' : 'disconnected',
        pusherState: PUSHER_KEY ? 'connecting' : 'unconfigured',
        errorMessage: null,
      });

      // 1. Single initial full sync (sinceVersion=0)
      await syncFromServer(true);

      // 2. Recover cleanly if browser tab/device wakes up after being suspended
      if (typeof document !== 'undefined') {
        visibilityHandler = () => {
          if (document.visibilityState === 'visible' && get().roomCode === code) {
            void syncFromServer(false);
          }
        };
        document.addEventListener('visibilitychange', visibilityHandler);
      }

      // 2b. Friendly best-effort keepalive notification if player abruptly closes tab
      if (typeof window !== 'undefined') {
        pagehideHandler = () => {
          const st = get();
          if (
            st.mode === 'multiplayer' &&
            st.roomCode === code &&
            (st.room?.status === 'in_progress' ||
              st.room?.status === 'resume_lobby')
          ) {
            sendMarkAbsentOnPageHide(code);
          }
        };
        window.addEventListener('pagehide', pagehideHandler);
      }

      // 3. Subscribe to Pusher channel `room-${code}` for direct real-time updates (zero extra GET /sync)
      if (!PUSHER_KEY) {
        if (!missingKeyWarned) {
          missingKeyWarned = true;
          console.warn(
            '[Pusher Client] VITE_PUSHER_KEY não definida — modo Sem Pusher ativo. Configure VITE_PUSHER_KEY e VITE_PUSHER_CLUSTER para WebSocket em tempo real.'
          );
        }
        set({
          connectionStatus: 'disconnected',
          pusherState: 'unconfigured',
          pusherConfigured: false,
        });
        return;
      }

      const pusher = new Pusher(PUSHER_KEY, {
        cluster: PUSHER_CLUSTER,
        forceTLS: true,
      });
      activePusherClient = pusher;

      console.info(
        `[Pusher Client] Conectando à sala room-${code} (cluster=${PUSHER_CLUSTER}, estado inicial=${pusher.connection.state})`
      );

      pusher.connection.bind(
        'state_change',
        (states: { previous: string; current: string }) => {
          console.info(
            `[Pusher Client] Conexão WebSocket: ${states.previous} -> ${states.current}`
          );
          const nextStatus: ConnectionStatus =
            states.current === 'connected'
              ? 'connected'
              : states.current === 'connecting' ||
                states.current === 'unavailable'
              ? 'reconnecting'
              : 'disconnected';
          set({
            pusherState: states.current,
            connectionStatus: nextStatus,
          });
        }
      );

      pusher.connection.bind('connected', () => {
        set({ connectionStatus: 'connected', pusherState: 'connected' });
      });
      pusher.connection.bind('connecting', () => {
        set({ connectionStatus: 'reconnecting', pusherState: 'connecting' });
      });
      pusher.connection.bind('unavailable', () => {
        set({ connectionStatus: 'reconnecting', pusherState: 'unavailable' });
      });
      pusher.connection.bind('disconnected', () => {
        set({ connectionStatus: 'disconnected', pusherState: 'disconnected' });
      });
      pusher.connection.bind('failed', () => {
        set({ connectionStatus: 'disconnected', pusherState: 'failed' });
      });

      const channelName = `room-${code}`;
      activeChannelName = channelName;
      const channel = pusher.subscribe(channelName);
      activePusherChannel = channel;

      channel.bind('room_updated', (payload: RoomPusherUpdatePayload) => {
        const localVersion = get().version;
        if (payload && typeof payload.version === 'number') {
          // Immediately ignore own or already-applied updates (zero duplicate work!)
          if (payload.version <= localVersion) {
            return;
          }

          // If payload arrived directly (< 9 KB) and no version gap with missing data, apply with ZERO GET /sync!
          const versionGap = payload.version - localVersion;
          if (!payload.needsFullSync && versionGap <= 2) {
            const appliedDirectly = tryApplyDirectPusherPayload(payload);
            if (appliedDirectly) {
              return;
            }
          }
        }

        // Fallback to full GET /sync whenever payload > 8.5 KB (needsFullSync) or large version gap
        void syncFromServer(Boolean(payload?.needsFullSync));
      });

      channel.bind('class_unlocked', (payload: RoomClassUnlockedPayload) => {
        if (!payload?.classId) return;
        sound.playVictory();
        const auth = useAuthStore.getState();
        auth.setUnlockedClasses([...auth.unlockedClasses, payload.classId]);
        auth.triggerClassUnlockedCelebration({
          classId: payload.classId,
          className: payload.className,
          unlockedForUsernames: payload.unlockedForUsernames,
        });
        set({ lastUnlockedClassBanner: payload });
        window.setTimeout(() => {
          if (get().lastUnlockedClassBanner?.classId === payload.classId) {
            set({ lastUnlockedClassBanner: null });
          }
        }, 6500);
      });

      channel.bind('room_paused', (_payload: RoomPausedPayload) => {
        sound.playClick();
        const notice =
          '💾 Partida multiplayer salva pelo Host. Vocês podem continuar depois!';
        get().resetToSolo();
        useBattleStore.getState().returnToMenu();
        set({ roomPausedNotice: notice });
        window.setTimeout(() => {
          if (get().roomPausedNotice === notice) {
            set({ roomPausedNotice: null });
          }
        }, 7000);
      });
    },

    manualSync: async () => {
      sound.playClick();
      await syncFromServer(false);
    },

    createRoom: async () => {
      set({ isBusy: true, errorMessage: null });
      try {
        const res = await api.createRoom();
        applySyncedPayload(res.room, res.members, null);
        useBattleStore.getState().goToMultiplayerLobby();
        await get().connectToRoom(res.room.code);
        set({ isBusy: false });
        return true;
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error ? err.message : 'Erro ao criar sala cooperativa.',
        });
        return false;
      }
    },

    joinRoom: async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (code.length < 4) {
        set({ errorMessage: 'Digite um código de sala válido (6 caracteres).' });
        return false;
      }

      set({ isBusy: true, errorMessage: null, pendingJoinCode: null });
      try {
        const res = await api.joinRoom(code);
        applySyncedPayload(res.room, res.members, res.run ?? null);
        if (res.room.status === 'lobby') {
          useBattleStore.getState().goToMultiplayerLobby();
        }
        await get().connectToRoom(res.room.code);
        set({ isBusy: false });
        return true;
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Não foi possível entrar na sala.',
        });
        return false;
      }
    },

    leaveRoom: async () => {
      const code = get().roomCode;
      set({ isBusy: true, errorMessage: null });
      try {
        if (code) {
          await api.leaveRoom(code);
        }
      } catch {
        // Still cleanly leave locally even if room was already closed
      } finally {
        get().disconnectFromRoom();
        useBattleStore.getState().returnToMenu();
        set({ isBusy: false });
      }
    },

    updateSelection: async (classes: HeroClassName[], isReady?: boolean) => {
      const code = get().roomCode;
      const myId = get().myPlayerId;
      if (!code) return;

      // Optimistic UI: immediately highlight selected lobby cards & ready state!
      const prevMembers = get().members;
      if (myId) {
        const optimisticMembers = prevMembers.map((m) =>
          m.playerId === myId
            ? {
                ...m,
                selectedClassesJson: classes,
                isReady: isReady !== undefined ? isReady : m.isReady,
              }
            : m
        );
        set({ members: optimisticMembers, errorMessage: null });
      } else {
        set({ errorMessage: null });
      }

      set({ isBusy: true });
      try {
        const res = await api.updateRoomSelection(code, { classes, isReady });
        applySyncedPayload(res.room, res.members, null);
        set({ isBusy: false });
      } catch (err) {
        // Rollback optimistic selection on error
        set({
          members: prevMembers,
          isBusy: false,
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Erro ao atualizar seleção de classes.',
        });
      }
    },

    startRoomRun: async () => {
      const code = get().roomCode;
      if (!code || !get().isHost) return;
      set({ isBusy: true, errorMessage: null });
      try {
        const res = await api.startRoom(code);
        sound.playVictory();
        applySyncedPayload(res.room, res.members, res.run);
        set({ isBusy: false });
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Erro ao iniciar a aventura cooperativa.',
        });
      }
    },

    castVote: async (
      topic: RoomVoteTopic,
      contextId: string,
      optionId: string
    ) => {
      const code = get().roomCode;
      const myId = get().myPlayerId;
      if (!code) return;

      // Optimistic UI: immediately stamp local player's vote badge before POST returns!
      const prevRoom = get().room;
      if (prevRoom && myId) {
        const prevVote = prevRoom.voteStateJson;
        const baseVotes =
          prevVote &&
          prevVote.topic === topic &&
          prevVote.contextId === contextId
            ? prevVote.votes
            : {};
        set({
          room: {
            ...prevRoom,
            voteStateJson: {
              topic,
              contextId,
              votes: { ...baseVotes, [myId]: optionId },
            },
          },
          errorMessage: null,
        });
      } else {
        set({ errorMessage: null });
      }

      set({ isBusy: true });
      try {
        sound.playClick();
        const res = await api.castRoomVote(code, { topic, contextId, optionId });
        applySyncedPayload(res.room, res.members, res.run);
        set({ isBusy: false });
      } catch (err) {
        // Rollback optimistic vote on error
        set({
          room: prevRoom,
          isBusy: false,
          errorMessage:
            err instanceof Error ? err.message : 'Erro ao registrar voto.',
        });
      }
    },

    toggleReadyCheck: async (phase: RoomReadyPhase): Promise<boolean> => {
      const code = get().roomCode;
      const myId = get().myPlayerId;
      if (!code || !myId) return false;

      const cur = get().room?.readyChecksJson;
      const alreadyReady =
        cur?.phase === phase && (cur.readyPlayerIds ?? []).includes(myId);

      return get().setReadyCheck(phase, !alreadyReady);
    },

    setReadyCheck: async (
      phase: RoomReadyPhase,
      ready: boolean
    ): Promise<boolean> => {
      const code = get().roomCode;
      const myId = get().myPlayerId;
      if (!code || !myId) return false;

      // Optimistic UI: immediately display "✓ Pronto" before HTTP response returns!
      const prevRoom = get().room;
      if (prevRoom) {
        const curReady = prevRoom.readyChecksJson;
        const nextSet = new Set<string>(
          curReady?.phase === phase ? curReady.readyPlayerIds ?? [] : []
        );
        if (ready) nextSet.add(myId);
        else nextSet.delete(myId);

        set({
          room: {
            ...prevRoom,
            readyChecksJson: {
              phase,
              readyPlayerIds: Array.from(nextSet),
            },
          },
          errorMessage: null,
        });
      } else {
        set({ errorMessage: null });
      }

      set({ isBusy: true });
      try {
        sound.playClick();
        const res = await api.sendRoomReadyCheck(code, {
          phase,
          ready,
        });
        applySyncedPayload(res.room, res.members, res.run);
        set({ isBusy: false });
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Erro ao atualizar status de pronto.';
        // Rollback optimistic ready state on error
        set({
          room: prevRoom,
          isBusy: false,
          errorMessage: msg,
        });
        return false;
      }
    },

    forceAdvanceReadyCheck: async (phase: RoomReadyPhase): Promise<boolean> => {
      const code = get().roomCode;
      if (!code || !get().isHost) return false;

      set({ isBusy: true, errorMessage: null });
      try {
        sound.playClick();
        const res = await api.sendRoomReadyCheck(code, {
          phase,
          ready: true,
          forceAdvance: true,
        });
        applySyncedPayload(res.room, res.members, res.run);
        set({ isBusy: false });
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Erro ao forçar retorno ao Mapa.';
        set({
          isBusy: false,
          errorMessage: msg,
        });
        return false;
      }
    },

    performPlayerAction: async (
      payload: Parameters<typeof api.sendRoomPlayerAction>[1]
    ) => {
      const code = get().roomCode;
      if (!code) return false;
      set({ isBusy: true, errorMessage: null });
      try {
        const res = await api.sendRoomPlayerAction(code, payload);
        if (Array.isArray(res.discoveredRecipeIds)) {
          useAuthStore.getState().setDiscoveredRecipes(res.discoveredRecipeIds);
        }
        applySyncedPayload(res.room, res.members, res.run);
        set({ isBusy: false });
        return true;
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Erro ao executar ação na sala.',
        });
        return false;
      }
    },

    evolveRoomHero: async (heroSlot: number, evolutionId: string) => {
      const code = get().roomCode;
      if (!code) return false;
      set({ isBusy: true, errorMessage: null });
      try {
        sound.playLevelUp();
        const res = await api.evolveRoomHero(code, { heroSlot, evolutionId });
        applySyncedPayload(res.room, res.members, res.run);
        set({ isBusy: false });
        return true;
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Erro ao evoluir herói na sala.',
        });
        return false;
      }
    },

    applyRoomUpdate: (
      room: RoomDTO,
      members: RoomMemberDTO[],
      run?: RunDTO | null
    ) => {
      applySyncedPayload(room, members, run);
    },

    fetchSavedRooms: async () => {
      set({ savedRoomsLoading: true });
      try {
        const res = await api.getSavedRooms();
        set({ savedRooms: res.rooms, savedRoomsLoading: false });
        return res.rooms;
      } catch (err) {
        set({
          savedRoomsLoading: false,
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Erro ao carregar partidas salvas.',
        });
        return [];
      }
    },

    loadSavedRooms: async () => {
      return get().fetchSavedRooms();
    },

    reopenSavedRoom: async (code: string) => {
      set({ isBusy: true, errorMessage: null, roomPausedNotice: null });
      try {
        const res = await api.reopenRoom(code);
        applySyncedPayload(res.room, res.members, res.run ?? null);
        await get().connectToRoom(res.room.code);
        set({ isBusy: false });
        return true;
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error ? err.message : 'Erro ao reabrir sala salva.',
        });
        return false;
      }
    },

    pauseRoomForAll: async () => {
      const code = get().roomCode;
      if (!code) return false;
      set({ isBusy: true, errorMessage: null });
      try {
        await api.pauseRoom(code);
        const notice =
          '💾 Partida multiplayer salva pelo Host. Vocês podem continuar depois!';
        get().resetToSolo();
        useBattleStore.getState().returnToMenu();
        set({ roomPausedNotice: notice });
        window.setTimeout(() => {
          if (get().roomPausedNotice === notice) {
            set({ roomPausedNotice: null });
          }
        }, 7000);
        return true;
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error ? err.message : 'Erro ao salvar e pausar sala.',
        });
        return false;
      }
    },

    pauseCurrentRoom: async () => {
      return get().pauseRoomForAll();
    },

    leaveWithoutAbandoning: async () => {
      return get().markMemberAbsent(undefined);
    },

    markMemberAbsent: async (targetPlayerId?: string) => {
      const code = get().roomCode;
      const myId = get().myPlayerId ?? useAuthStore.getState().user?.id;
      if (!code) return false;
      set({ isBusy: true, errorMessage: null });
      try {
        const res = await api.markRoomMemberAbsent(code, targetPlayerId);
        const isSelf = !targetPlayerId || targetPlayerId === myId;
        if (isSelf || res.paused) {
          const notice = res.paused
            ? '💾 Partida salva automaticamente! Vocês podem continuar depois.'
            : 'Você saiu da sala. O Host assumiu seu herói temporariamente e você pode voltar quando quiser!';
          get().resetToSolo();
          useBattleStore.getState().returnToMenu();
          set({ roomPausedNotice: notice });
          window.setTimeout(() => {
            if (get().roomPausedNotice === notice) {
              set({ roomPausedNotice: null });
            }
          }, 7000);
          return true;
        }
        applySyncedPayload(res.room, res.members, res.run ?? null);
        set({ isBusy: false });
        return true;
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Erro ao marcar ausência na sala.',
        });
        return false;
      }
    },

    delegateHero: async (heroId: string, targetPlayerId: string) => {
      const code = get().roomCode;
      if (!code) return false;
      set({ isBusy: true, errorMessage: null });
      try {
        const res = await api.delegateRoomHero(code, {
          heroId,
          newControllerPlayerId: targetPlayerId,
        });
        applySyncedPayload(res.room, res.members, res.run);
        set({ isBusy: false });
        return true;
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error ? err.message : 'Erro ao delegar herói.',
        });
        return false;
      }
    },

    resumeFromLobby: async () => {
      const code = get().roomCode;
      if (!code) return false;
      set({ isBusy: true, errorMessage: null });
      try {
        const res = await api.resumeRoomStart(code);
        applySyncedPayload(res.room, res.members, res.run);
        set({ isBusy: false });
        return true;
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error ? err.message : 'Erro ao retomar expedição.',
        });
        return false;
      }
    },

    resumeRoomStart: async () => {
      return get().resumeFromLobby();
    },

    isMyHero: (heroOrId) => {
      if (get().mode !== 'multiplayer') return true;
      const myId = get().myPlayerId ?? useAuthStore.getState().user?.id;
      if (!myId || !heroOrId) return false;
      const hero =
        typeof heroOrId === 'string'
          ? useBattleStore.getState().allies.find((a) => a.id === heroOrId)
          : heroOrId;
      if (!hero) return false;
      const ctrlId = getHeroControllerId(hero);
      if (!ctrlId) return get().isHost;
      return ctrlId === myId;
    },

    getMyMember: () => {
      const myId = get().myPlayerId ?? useAuthStore.getState().user?.id;
      if (!myId) return null;
      return get().members.find((m) => m.playerId === myId) ?? null;
    },

    getMaxClassesAllowed: () => {
      const count = get().members.length;
      if (count <= 1) return 4;
      if (count === 2) return 2;
      return 1;
    },
  };
});

// Wire non-circular bridge so battleStore can inspect & sync co-op state cleanly
registerMultiplayerBridge({
  isMultiplayer: () => useMultiplayerStore.getState().mode === 'multiplayer',
  getRoomCode: () => useMultiplayerStore.getState().roomCode,
  getVersion: () => useMultiplayerStore.getState().version,
  isHost: () => {
    const st = useMultiplayerStore.getState();
    const myId = st.myPlayerId ?? useAuthStore.getState().user?.id ?? null;
    const hostId = st.room ? resolveRoomHostId(st.room) : '';
    return Boolean(myId && hostId && hostId === myId) || st.isHost;
  },
  getMyPlayerId: () =>
    useMultiplayerStore.getState().myPlayerId ??
    useAuthStore.getState().user?.id ??
    null,
  getMembers: () => useMultiplayerStore.getState().members,
  getMyMember: () => useMultiplayerStore.getState().getMyMember(),
  isMyHero: (heroId: string) => useMultiplayerStore.getState().isMyHero(heroId),
  acceptServerUpdate: (room, members, _run, skipLocalActionId) => {
    if (skipLocalActionId) {
      lastPlayedActionId = skipLocalActionId;
    }
    const authUser = useAuthStore.getState().user;
    const myPlayerId =
      authUser?.id ?? useMultiplayerStore.getState().myPlayerId;
    const hostId = resolveRoomHostId(room);
    useMultiplayerStore.setState({
      room,
      members,
      version: room.version,
      isHost: Boolean(myPlayerId && hostId === myPlayerId),
      errorMessage: null,
    });
  },
  forceResync: () => useMultiplayerStore.getState().manualSync(),
});
