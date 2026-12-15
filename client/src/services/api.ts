import type {
  ActiveRunResponse,
  AuthLoginRequest,
  AuthLoginResponse,
  AuthMeResponse,
  AuthRegisterRequest,
  AuthRegisterResponse,
  CreateRunRequest,
  CreateRunResponse,
  LeaderboardEntryDTO,
  LogRunEventRequest,
  RecoveryLookupResponse,
  RecoveryResetRequest,
  RecoveryResetResponse,
  RunDTO,
  RunEventLogDTO,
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

  constructor(
    message: string,
    status: number,
    extra?: {
      code?: string;
      lockedUntil?: string;
      remainingAttempts?: number;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = extra?.code;
    this.lockedUntil = extra?.lockedUntil;
    this.remainingAttempts = extra?.remainingAttempts;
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

  try {
    const data = (await response.json()) as {
      error?: string;
      code?: string;
      lockedUntil?: string;
      remainingAttempts?: number;
    };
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

  // Public Leaderboard
  async getLeaderboard(limit = 25): Promise<LeaderboardEntryDTO[]> {
    const data = await request<{ leaderboard: LeaderboardEntryDTO[] }>(
      `/api/leaderboard?limit=${limit}`
    );
    return data.leaderboard;
  },
};
