import type {
  ActiveRunResponse,
  AllocatableStatKey,
  AllocatedStats,
  AuthLoginRequest,
  AuthLoginResponse,
  AuthMeResponse,
  AuthRegisterRequest,
  AuthRegisterResponse,
  CreateRunRequest,
  CreateRunResponse,
  CraftingRecipeDefinition,
  EquipmentInstance,
  EquipmentItemDefinition,
  EquipmentSlot,
  HeroClassName,
  HeroEquipmentSlots,
  InventoryItem,
  LeaderboardEntryDTO,
  LogRunEventRequest,
  MaterialStack,
  PartyMemberState,
  PublicInventoryState,
  RecipeIngredient,
  RecoveryLookupResponse,
  RecoveryResetRequest,
  RecoveryResetResponse,
  RoomActionEvent,
  RoomDTO,
  RoomMemberDTO,
  RoomReadyPhase,
  RoomSyncResponse,
  RoomVoteTopic,
  RunDTO,
  RunEventLogDTO,
  SavedRoomSummaryDTO,
  UnlockableClassId,
  HeroClassId,
  UpdateRunRequest,
} from '@shared/types';

const API_BASE = import.meta.env.VITE_API_URL ?? '';
const DEFAULT_TIMEOUT_MS = 16000;
export const AUTH_TOKEN_STORAGE_KEY = 'kaz_auth_token';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly lockedUntil?: string;
  public readonly remainingAttempts?: number;
  public readonly payload?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    extra?: {
      code?: string;
      lockedUntil?: string;
      remainingAttempts?: number;
      payload?: Record<string, unknown>;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = extra?.code;
    this.lockedUntil = extra?.lockedUntil;
    this.remainingAttempts = extra?.remainingAttempts;
    this.payload = extra?.payload;
  }
}

let inMemoryToken: string | null = null;

export function setApiAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getApiAuthToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  try {
    return localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Best-effort keepalive notification sent on `pagehide` when a player abruptly
 * closes the browser tab during an active multiplayer room (zero polling/timers).
 */
export function sendMarkAbsentOnPageHide(code: string): void {
  const token = getApiAuthToken();
  if (!token || !code) return;
  const url = `${API_BASE}/api/rooms/${encodeURIComponent(
    code.trim().toUpperCase()
  )}/mark-absent`;
  try {
    void fetch(url, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: '{}',
    });
  } catch {
    // Ignore unload transport errors
  }
}

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'O servidor/NeonDB demorou para responder. Tente novamente em instantes.',
        408
      );
    }
    throw new ApiError(
      'Não foi possível conectar ao servidor. Verifique se o backend está rodando.',
      0
    );
  } finally {
    window.clearTimeout(timer);
  }
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let message = `Erro HTTP ${response.status}`;
  let code: string | undefined;
  let lockedUntil: string | undefined;
  let remainingAttempts: number | undefined;
  let payload: Record<string, unknown> | undefined;

  try {
    const data = (await response.json()) as Record<string, unknown> & {
      error?: string;
      code?: string;
      lockedUntil?: string;
      remainingAttempts?: number;
    };
    payload = data;
    if (data.error) message = data.error;
    code = data.code;
    lockedUntil = data.lockedUntil;
    remainingAttempts = data.remainingAttempts;
  } catch {
    // ignore json parse failure
  }

  return new ApiError(message, response.status, {
    code,
    lockedUntil,
    remainingAttempts,
    payload,
  });
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getApiAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetchWithTimeout(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as T;
}

export const api = {
  // Auth endpoints
  authRegister(payload: AuthRegisterRequest): Promise<AuthRegisterResponse> {
    return request<AuthRegisterResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  authLogin(payload: AuthLoginRequest): Promise<AuthLoginResponse> {
    return request<AuthLoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  authMe(): Promise<AuthMeResponse> {
    return request<AuthMeResponse>('/api/auth/me');
  },

  authRecoveryLookup(username: string): Promise<RecoveryLookupResponse> {
    return request<RecoveryLookupResponse>('/api/auth/recovery/lookup', {
      method: 'POST',
      body: JSON.stringify({ username }),
    });
  },

  authRecoveryReset(
    payload: RecoveryResetRequest
  ): Promise<RecoveryResetResponse> {
    return request<RecoveryResetResponse>('/api/auth/recovery/reset', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Protected Run endpoints
  createRun(payload: CreateRunRequest): Promise<CreateRunResponse> {
    return request<CreateRunResponse>('/api/runs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getActiveRun(username?: string): Promise<ActiveRunResponse | null> {
    const token = getApiAuthToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const endpoint = username
      ? `/api/runs/active/${encodeURIComponent(username.trim())}`
      : '/api/runs/active';

    const response = await fetchWithTimeout(`${API_BASE}${endpoint}`, {
      headers,
    });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw await parseErrorResponse(response);
    }
    return (await response.json()) as ActiveRunResponse;
  },

  updateRun(runId: string, payload: UpdateRunRequest): Promise<{ run: RunDTO }> {
    return request<{ run: RunDTO }>(`/api/runs/${runId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async getRunEvents(runId: string): Promise<RunEventLogDTO[]> {
    const data = await request<{ eventsLog: RunEventLogDTO[] }>(
      `/api/runs/${runId}/events`
    );
    return data.eventsLog;
  },

  logRunEvent(
    runId: string,
    payload: LogRunEventRequest
  ): Promise<{ eventLog: RunEventLogDTO; run: RunDTO }> {
    return request<{ eventLog: RunEventLogDTO; run: RunDTO }>(
      `/api/runs/${runId}/events`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  enterSoloShop(runId: string): Promise<{ run: RunDTO }> {
    return request<{ run: RunDTO }>(`/api/runs/${runId}/shop-enter`, {
      method: 'POST',
    });
  },

  buySoloShopOffer(
    runId: string,
    payload: { offerId: string; replaceExistingArtifact?: boolean }
  ): Promise<{ run: RunDTO; discoveredRecipeIds?: string[] }> {
    return request<{ run: RunDTO; discoveredRecipeIds?: string[] }>(
      `/api/runs/${runId}/buy-shop-offer`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  // Public Leaderboard
  async getLeaderboard(limit = 25): Promise<LeaderboardEntryDTO[]> {
    const data = await request<{ leaderboard: LeaderboardEntryDTO[] }>(
      `/api/leaderboard?limit=${limit}`
    );
    return data.leaderboard;
  },

  // =========================================================================
  // Co-op Multiplayer Rooms (/api/rooms)
  // =========================================================================
  getSavedRooms(): Promise<{ rooms: SavedRoomSummaryDTO[] }> {
    return request<{ rooms: SavedRoomSummaryDTO[] }>('/api/rooms/saved');
  },

  createRoom(): Promise<{ room: RoomDTO; members: RoomMemberDTO[] }> {
    return request<{ room: RoomDTO; members: RoomMemberDTO[] }>('/api/rooms', {
      method: 'POST',
    });
  },

  joinRoom(
    code: string
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[]; run?: RunDTO | null }> {
    return request<{
      room: RoomDTO;
      members: RoomMemberDTO[];
      run?: RunDTO | null;
    }>('/api/rooms/join', {
      method: 'POST',
      body: JSON.stringify({ code: code.trim().toUpperCase() }),
    });
  },

  leaveRoom(
    code: string
  ): Promise<{ left: boolean; room: RoomDTO; members: RoomMemberDTO[] }> {
    return request<{ left: boolean; room: RoomDTO; members: RoomMemberDTO[] }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/leave`,
      { method: 'POST' }
    );
  },

  updateRoomSelection(
    code: string,
    payload: { classes: HeroClassName[]; isReady?: boolean }
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[] }> {
    return request<{ room: RoomDTO; members: RoomMemberDTO[] }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/selection`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  startRoom(
    code: string
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }> {
    return request<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/start`,
      { method: 'POST' }
    );
  },

  syncRoom(code: string, sinceVersion = 0): Promise<RoomSyncResponse> {
    return request<RoomSyncResponse>(
      `/api/rooms/${encodeURIComponent(
        code.trim().toUpperCase()
      )}/sync?sinceVersion=${Math.max(0, Math.floor(sinceVersion))}`
    );
  },

  sendRoomCombatAction(
    code: string,
    payload: {
      expectedVersion: number;
      nextCombatState: Record<string, unknown> | null;
      lastActionEvent?: RoomActionEvent | null;
      consumedItemId?: string;
      goldDeltaByPlayer?: Record<string, number>;
      lootDropsByPlayer?: Record<
        string,
        {
          materials?: Array<{ materialId: string; quantity: number }>;
          recipeIds?: string[];
          exclusiveItemIds?: string[];
        }
      >;
      screenPhase?: string;
      runPatch?: Record<string, unknown>;
    }
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }> {
    return request<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/combat-action`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  sendRoomHeroProgression(
    code: string,
    payload: {
      heroSlot?: number;
      heroId?: string;
      statKey?: AllocatableStatKey;
      statDeltas?: Partial<AllocatedStats>;
      randomSkillPicks?: Array<{
        heroId: string;
        chosenSkillId: string | 'skip_for_stat_point';
        replaceMasterySkillId?: string;
      }>;
    }
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }> {
    return request<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }>(
      `/api/rooms/${encodeURIComponent(
        code.trim().toUpperCase()
      )}/hero-progression`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  castRoomVote(
    code: string,
    payload: { topic: RoomVoteTopic; contextId: string; optionId: string }
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }> {
    return request<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/vote`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  sendRoomPlayerAction(
    code: string,
    payload:
      | {
          action: 'buy_shop_offer';
          offerId: string;
          replaceExistingArtifact?: boolean;
        }
      | { action: 'shop_buy_consumable'; item: InventoryItem; price: number }
      | {
          action: 'shop_buy_relic';
          relicId: string;
          price: number;
          replaceExisting?: boolean;
        }
      | { action: 'shop_heal_hero'; heroSlot: number; price: number }
      | { action: 'shop_revive_hero'; heroSlot: number; price: number }
      | { action: 'campfire_rest' }
      | { action: 'campfire_sharpen' }
      | { action: 'campfire_stories' }
  ): Promise<{
    room: RoomDTO;
    members: RoomMemberDTO[];
    run: RunDTO;
    discoveredRecipeIds?: string[];
  }> {
    return request<{
      room: RoomDTO;
      members: RoomMemberDTO[];
      run: RunDTO;
      discoveredRecipeIds?: string[];
    }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/player-action`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  sendRoomReadyCheck(
    code: string,
    payload: { phase: RoomReadyPhase; ready?: boolean; forceAdvance?: boolean }
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }> {
    return request<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/ready-check`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  evolveRoomHero(
    code: string,
    payload: { heroSlot: number; evolutionId: string }
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }> {
    return request<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/evolve-hero`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  reopenRoom(
    code: string
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO | null }> {
    return request<{
      room: RoomDTO;
      members: RoomMemberDTO[];
      run: RunDTO | null;
    }>(`/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/reopen`, {
      method: 'POST',
    });
  },

  pauseRoom(code: string): Promise<{
    room: RoomDTO;
    members: RoomMemberDTO[];
    run: RunDTO | null;
    message: string;
  }> {
    return request<{
      room: RoomDTO;
      members: RoomMemberDTO[];
      run: RunDTO | null;
      message: string;
    }>(`/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/pause`, {
      method: 'POST',
    });
  },

  markRoomMemberAbsent(
    code: string,
    targetPlayerId?: string
  ): Promise<{
    room: RoomDTO;
    members: RoomMemberDTO[];
    run: RunDTO | null;
    paused: boolean;
  }> {
    return request<{
      room: RoomDTO;
      members: RoomMemberDTO[];
      run: RunDTO | null;
      paused: boolean;
    }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/mark-absent`,
      {
        method: 'POST',
        body: JSON.stringify(targetPlayerId ? { targetPlayerId } : {}),
      }
    );
  },

  delegateRoomHero(
    code: string,
    payload: { heroId: string; newControllerPlayerId: string }
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }> {
    return request<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/delegate-hero`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  resumeRoomStart(
    code: string
  ): Promise<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }> {
    return request<{ room: RoomDTO; members: RoomMemberDTO[]; run: RunDTO }>(
      `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/resume-start`,
      {
        method: 'POST',
      }
    );
  },

  unlockPlayerClass(classId: UnlockableClassId): Promise<{
    unlocked: boolean;
    classId: UnlockableClassId;
    className: HeroClassName;
    unlockedClasses: HeroClassId[];
  }> {
    return request<{
      unlocked: boolean;
      classId: UnlockableClassId;
      className: HeroClassName;
      unlockedClasses: HeroClassId[];
    }>('/api/players/unlock-class', {
      method: 'POST',
      body: JSON.stringify({ classId }),
    });
  },

  discoverPlayerRecipe(recipeId?: string): Promise<{
    discovered: boolean;
    recipeId: string | null;
    resultItemId?: string;
    resultItemName: string | null;
    discoveredRecipes: string[];
  }> {
    return request<{
      discovered: boolean;
      recipeId: string | null;
      resultItemId?: string;
      resultItemName: string | null;
      discoveredRecipes: string[];
    }>('/api/players/discover-recipe', {
      method: 'POST',
      body: JSON.stringify(recipeId ? { recipeId } : {}),
    });
  },

  getInventoryState(params?: { roomCode?: string; runId?: string }): Promise<{
    mode: 'solo' | 'multiplayer';
    screenPhase: string;
    roomVersion?: number;
    materials: MaterialStack[];
    equipmentBag: EquipmentInstance[];
    publicInventory: PublicInventoryState | null;
    discoveredRecipeIds: string[];
    heroes: Array<{
      heroId: string;
      slot: number;
      name: string;
      className: string;
      evolutionName: string | null;
      ownerPlayerId: string | null;
      ownerUsername: string | null;
      controllerPlayerId?: string | null;
      controllerUsername?: string | null;
      level: number;
      hp: number;
      maxHp: number;
      mana: number;
      maxMana: number;
      atk: number;
      mag: number;
      def: number;
      res: number;
      spd: number;
      crit: number;
      equipment: HeroEquipmentSlots;
    }>;
  }> {
    const qs = new URLSearchParams();
    if (params?.roomCode) qs.set('roomCode', params.roomCode);
    if (params?.runId) qs.set('runId', params.runId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/inventory/state${suffix}`);
  },

  transferInventoryItem(payload: {
    roomCode: string;
    direction: 'to_public' | 'to_private';
    kind: 'material' | 'equipment';
    itemIdOrInstanceId: string;
    quantity?: number;
  }): Promise<{
    transferred: boolean;
    direction: 'to_public' | 'to_private';
    kind: 'material' | 'equipment';
    publicInventory: PublicInventoryState;
    materials: MaterialStack[];
    equipmentBag: EquipmentInstance[];
    room: RoomDTO;
    members: RoomMemberDTO[];
  }> {
    return request('/api/inventory/transfer', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  equipHeroItem(payload: {
    roomCode?: string;
    runId?: string;
    heroId: string | number;
    slot: EquipmentSlot;
    instanceId: string | null;
  }): Promise<{
    equipped: boolean;
    hero: PartyMemberState;
    equipmentBag: EquipmentInstance[];
    room?: RoomDTO;
    members?: RoomMemberDTO[];
    run: RunDTO;
  }> {
    return request('/api/inventory/equip', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  craftKnownRecipe(payload: {
    roomCode?: string;
    runId?: string;
    recipeId: string;
  }): Promise<{
    success: true;
    recipe: CraftingRecipeDefinition;
    createdItem: EquipmentInstance;
    itemDef: EquipmentItemDefinition | null;
    materials: MaterialStack[];
    equipmentBag: EquipmentInstance[];
    discoveredRecipeIds: string[];
    room?: RoomDTO;
    members?: RoomMemberDTO[];
    run?: RunDTO;
  }> {
    return request('/api/forge/craft-known', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  experimentForge(payload: {
    roomCode?: string;
    runId?: string;
    ingredients: RecipeIngredient[];
  }): Promise<
    | {
        success: true;
        discoveredNewRecipe: boolean;
        recipe: CraftingRecipeDefinition;
        createdItem: EquipmentInstance;
        itemDef: EquipmentItemDefinition | null;
        discoveredRecipeIds: string[];
        materials: MaterialStack[];
        equipmentBag: EquipmentInstance[];
        room?: RoomDTO;
        members?: RoomMemberDTO[];
        run?: RunDTO;
      }
    | {
        success: false;
        consumedMaterialId: string;
        byproductId: string;
        hint: string;
        materials: MaterialStack[];
        equipmentBag: EquipmentInstance[];
        room?: RoomDTO;
        members?: RoomMemberDTO[];
        run?: RunDTO;
      }
  > {
    return request('/api/forge/experiment', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
