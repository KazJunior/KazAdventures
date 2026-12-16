import { create } from 'zustand';
import Pusher, { type Channel } from 'pusher-js';
import type {
  HeroClassName,
  RoomClassUnlockedPayload,
  RoomDTO,
  RoomMemberDTO,
  RoomReadyPhase,
  RoomVoteTopic,
  RunDTO,
} from '@shared/types';
import { api } from '../services/api';
import { sound } from '../utils/sound';
import { useAuthStore } from './authStore';
import { useBattleStore } from './battleStore';
import { registerMultiplayerBridge } from './mpBridge';

export type GamePlayMode = 'solo' | 'multiplayer';
export type ConnectionStatus = 'disconnected' | 'connected' | 'reconnecting';

interface RoomUpdatedEventPayload {
  version: number;
  reason?: string;
  actorUsername?: string;
}

const PUSHER_KEY = (import.meta.env.VITE_PUSHER_KEY as string | undefined)?.trim();
const PUSHER_CLUSTER =
  (import.meta.env.VITE_PUSHER_CLUSTER as string | undefined)?.trim() || 'sa1';

let activePusherClient: Pusher | null = null;
let activePusherChannel: Channel | null = null;
let activeChannelName: string | null = null;
let visibilityHandler: (() => void) | null = null;
let missingKeyWarned = false;
let lastPlayedActionId: string | null = null;
let lastAnimatedMapVoteContextId: string | null = null;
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

function cleanupRealtimeConnection() {
  if (visibilityHandler && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', visibilityHandler);
    visibilityHandler = null;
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
  pusherConfigured: boolean;
  isBusy: boolean;
  isSyncing: boolean;
  errorMessage: string | null;
  pendingJoinCode: string | null;
  pendingMapTransition: PendingMapVoteTransition | null;

  clearError: () => void;
  setPendingJoinCode: (code: string | null) => void;
  resetToSolo: () => void;
  completePendingMapTransition: () => void;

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
  toggleReadyCheck: (phase: RoomReadyPhase) => Promise<void>;
  setReadyCheck: (phase: RoomReadyPhase, ready: boolean) => Promise<void>;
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

  isMyHero: (heroId: string) => boolean;
  getMyMember: () => RoomMemberDTO | null;
  getMaxClassesAllowed: () => number;
}

export const useMultiplayerStore = create<MultiplayerStoreState>((set, get) => {
  function applySyncedPayload(
    room: RoomDTO,
    members: RoomMemberDTO[],
    run?: RunDTO | null
  ) {
    const authUser = useAuthStore.getState().user;
    const myPlayerId = authUser?.id ?? get().myPlayerId;
    const isHost = Boolean(myPlayerId && room.hostPlayerId === myPlayerId);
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
          run: run ?? null,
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
    });

    // Keep BattleScene & BattleStore synced with the authoritative room state
    if (room.status === 'finished') {
      return;
    }

    lastPlayedActionId = useBattleStore
      .getState()
      .applyMultiplayerRoomState(room, run ?? null, lastPlayedActionId);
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
    pusherConfigured: Boolean(PUSHER_KEY),
    isBusy: false,
    isSyncing: false,
    errorMessage: null,
    pendingJoinCode: null,
    pendingMapTransition: null,
    lastUnlockedClassBanner: null,

    clearError: () => set({ errorMessage: null }),
    clearUnlockedClassBanner: () => set({ lastUnlockedClassBanner: null }),

    setPendingJoinCode: (code) =>
      set({ pendingJoinCode: code ? code.trim().toUpperCase() : null }),

    resetToSolo: () => {
      cleanupRealtimeConnection();
      lastPlayedActionId = null;
      lastAnimatedMapVoteContextId = null;
      set({
        mode: 'solo',
        roomCode: null,
        room: null,
        members: [],
        isHost: false,
        version: 0,
        connectionStatus: 'disconnected',
        isBusy: false,
        isSyncing: false,
        errorMessage: null,
        pendingJoinCode: null,
        pendingMapTransition: null,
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

    disconnectFromRoom: () => {
      cleanupRealtimeConnection();
      lastPlayedActionId = null;
      set({
        mode: 'solo',
        roomCode: null,
        room: null,
        members: [],
        isHost: false,
        version: 0,
        connectionStatus: 'disconnected',
        isBusy: false,
        isSyncing: false,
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

      // 3. Subscribe to Pusher channel `room-${code}` for zero-polling real-time updates
      if (!PUSHER_KEY) {
        if (!missingKeyWarned) {
          missingKeyWarned = true;
          console.warn(
            '[Pusher Client] VITE_PUSHER_KEY não definida. Use o botão "↻ Sincronizar" no modo desenvolvimento ou configure VITE_PUSHER_KEY e VITE_PUSHER_CLUSTER.'
          );
        }
        set({ connectionStatus: 'disconnected', pusherConfigured: false });
        return;
      }

      const pusher = new Pusher(PUSHER_KEY, {
        cluster: PUSHER_CLUSTER,
        forceTLS: true,
      });
      activePusherClient = pusher;

      pusher.connection.bind('connected', () => {
        set({ connectionStatus: 'connected' });
      });
      pusher.connection.bind('connecting', () => {
        set({ connectionStatus: 'reconnecting' });
      });
      pusher.connection.bind('unavailable', () => {
        set({ connectionStatus: 'reconnecting' });
      });
      pusher.connection.bind('disconnected', () => {
        set({ connectionStatus: 'disconnected' });
      });
      pusher.connection.bind('failed', () => {
        set({ connectionStatus: 'disconnected' });
      });

      const channelName = `room-${code}`;
      activeChannelName = channelName;
      const channel = pusher.subscribe(channelName);
      activePusherChannel = channel;

      channel.bind('room_updated', (payload: RoomUpdatedEventPayload) => {
        const localVersion = get().version;
        if (payload && typeof payload.version === 'number') {
          if (payload.version > localVersion) {
            void syncFromServer(false);
          }
        } else {
          void syncFromServer(false);
        }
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
      if (!code) return;
      set({ isBusy: true, errorMessage: null });
      try {
        const res = await api.updateRoomSelection(code, { classes, isReady });
        applySyncedPayload(res.room, res.members, null);
        set({ isBusy: false });
      } catch (err) {
        set({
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
      if (!code) return;
      set({ isBusy: true, errorMessage: null });
      try {
        sound.playClick();
        const res = await api.castRoomVote(code, { topic, contextId, optionId });
        applySyncedPayload(res.room, res.members, res.run);
        set({ isBusy: false });
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error ? err.message : 'Erro ao registrar voto.',
        });
      }
    },

    toggleReadyCheck: async (phase: RoomReadyPhase) => {
      const code = get().roomCode;
      const myId = get().myPlayerId;
      if (!code || !myId) return;

      const cur = get().room?.readyChecksJson;
      const alreadyReady =
        cur?.phase === phase && (cur.readyPlayerIds ?? []).includes(myId);

      await get().setReadyCheck(phase, !alreadyReady);
    },

    setReadyCheck: async (phase: RoomReadyPhase, ready: boolean) => {
      const code = get().roomCode;
      const myId = get().myPlayerId;
      if (!code || !myId) return;

      set({ isBusy: true, errorMessage: null });
      try {
        sound.playClick();
        const res = await api.sendRoomReadyCheck(code, {
          phase,
          ready,
        });
        applySyncedPayload(res.room, res.members, res.run);
        set({ isBusy: false });
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Erro ao atualizar status de pronto.',
        });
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

    isMyHero: (heroId: string) => {
      if (get().mode !== 'multiplayer') return true;
      const myId = get().myPlayerId ?? useAuthStore.getState().user?.id;
      if (!myId) return false;
      const allies = useBattleStore.getState().allies;
      const hero = allies.find((a) => a.id === heroId);
      if (!hero) return false;
      if (!hero.ownerPlayerId) return get().isHost;
      return hero.ownerPlayerId === myId;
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
  isHost: () => useMultiplayerStore.getState().isHost,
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
    useMultiplayerStore.setState({
      room,
      members,
      version: room.version,
      isHost: Boolean(myPlayerId && room.hostPlayerId === myPlayerId),
      errorMessage: null,
    });
  },
  forceResync: () => useMultiplayerStore.getState().manualSync(),
});
