import { create } from 'zustand';
import {
  STARTER_CLASS_IDS,
  type ActiveRunSummaryDTO,
  type AuthLoginRequest,
  type AuthRegisterRequest,
  type AuthRegisterResponse,
  type AuthUserDTO,
  type HeroClassId,
  type HeroClassName,
  type UnlockableClassId,
} from '@shared/types';
import {
  AUTH_TOKEN_STORAGE_KEY,
  ApiError,
  api,
  setApiAuthToken,
} from '../services/api';

export type AuthModalView = 'login' | 'register' | 'recovery';
export type PostAuthIntent =
  | 'none'
  | 'play'
  | 'setup'
  | 'create_room'
  | 'join_room';

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null) {
  setApiAuthToken(token);
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export interface ClassUnlockedCelebration {
  classId: UnlockableClassId;
  className: HeroClassName;
  unlockedForUsernames?: string[];
  victoryText?: string;
}

interface AuthStoreState {
  token: string | null;
  user: AuthUserDTO | null;
  activeRunSummary: ActiveRunSummaryDTO | null;
  unlockedClasses: HeroClassId[];
  classUnlockedCelebration: ClassUnlockedCelebration | null;
  isAuthenticated: boolean;
  restoringSession: boolean;

  authModalOpen: boolean;
  authModalView: AuthModalView;
  postAuthIntent: PostAuthIntent;
  prefillUsername: string;

  openAuthModal: (
    view?: AuthModalView,
    intent?: PostAuthIntent,
    prefillUsername?: string
  ) => void;
  closeAuthModal: () => void;
  setAuthModalView: (view: AuthModalView) => void;
  setActiveRunSummary: (summary: ActiveRunSummaryDTO | null) => void;
  setUnlockedClasses: (classes: HeroClassId[]) => void;
  triggerClassUnlockedCelebration: (celebration: ClassUnlockedCelebration) => void;
  dismissClassUnlockedCelebration: () => void;
  clearPostAuthIntent: () => void;

  restoreSession: () => Promise<void>;
  refreshSession: () => Promise<ActiveRunSummaryDTO | null>;
  login: (
    payload: AuthLoginRequest
  ) => Promise<{ user: AuthUserDTO; activeRunSummary: ActiveRunSummaryDTO | null }>;
  register: (payload: AuthRegisterRequest) => Promise<AuthRegisterResponse>;
  logout: () => void;
}

const initialToken = readStoredToken();
if (initialToken) {
  setApiAuthToken(initialToken);
}

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  token: initialToken,
  user: null,
  activeRunSummary: null,
  unlockedClasses: [...STARTER_CLASS_IDS],
  classUnlockedCelebration: null,
  isAuthenticated: false,
  restoringSession: Boolean(initialToken),

  authModalOpen: false,
  authModalView: 'login',
  postAuthIntent: 'none',
  prefillUsername: '',

  openAuthModal: (view = 'login', intent = 'none', prefillUsername = '') =>
    set({
      authModalOpen: true,
      authModalView: view,
      postAuthIntent: intent,
      prefillUsername,
    }),

  closeAuthModal: () =>
    set({
      authModalOpen: false,
      postAuthIntent: 'none',
    }),

  setAuthModalView: (view) => set({ authModalView: view }),

  setActiveRunSummary: (summary) => set({ activeRunSummary: summary }),

  setUnlockedClasses: (classes) =>
    set({
      unlockedClasses: Array.from(
        new Set<HeroClassId>([...STARTER_CLASS_IDS, ...classes])
      ),
    }),

  triggerClassUnlockedCelebration: (celebration) =>
    set((state) => ({
      unlockedClasses: Array.from(
        new Set<HeroClassId>([
          ...STARTER_CLASS_IDS,
          ...state.unlockedClasses,
          celebration.classId,
        ])
      ),
      classUnlockedCelebration: celebration,
    })),

  dismissClassUnlockedCelebration: () =>
    set({ classUnlockedCelebration: null }),

  clearPostAuthIntent: () => set({ postAuthIntent: 'none' }),

  restoreSession: async () => {
    const token = get().token ?? readStoredToken();
    if (!token) {
      set({
        token: null,
        user: null,
        activeRunSummary: null,
        unlockedClasses: [...STARTER_CLASS_IDS],
        isAuthenticated: false,
        restoringSession: false,
      });
      return;
    }

    setApiAuthToken(token);
    set({ restoringSession: true });
    try {
      const me = await api.authMe();
      set({
        token,
        user: me.user,
        activeRunSummary: me.activeRunSummary,
        unlockedClasses:
          me.unlockedClasses && me.unlockedClasses.length > 0
            ? me.unlockedClasses
            : [...STARTER_CLASS_IDS],
        isAuthenticated: true,
        restoringSession: false,
      });
    } catch (err) {
      // Clear invalid/expired JWT cleanly
      if (err instanceof ApiError && err.status === 401) {
        writeStoredToken(null);
      }
      set({
        token: null,
        user: null,
        activeRunSummary: null,
        unlockedClasses: [...STARTER_CLASS_IDS],
        isAuthenticated: false,
        restoringSession: false,
      });
    }
  },

  refreshSession: async () => {
    const token = get().token;
    if (!token) return null;
    try {
      const me = await api.authMe();
      set({
        user: me.user,
        activeRunSummary: me.activeRunSummary,
        unlockedClasses:
          me.unlockedClasses && me.unlockedClasses.length > 0
            ? me.unlockedClasses
            : [...STARTER_CLASS_IDS],
        isAuthenticated: true,
      });
      return me.activeRunSummary;
    } catch {
      return get().activeRunSummary;
    }
  },

  login: async (payload: AuthLoginRequest) => {
    const res = await api.authLogin(payload);
    writeStoredToken(res.token);
    set({
      token: res.token,
      user: res.user,
      activeRunSummary: res.activeRunSummary,
      unlockedClasses:
        res.unlockedClasses && res.unlockedClasses.length > 0
          ? res.unlockedClasses
          : [...STARTER_CLASS_IDS],
      isAuthenticated: true,
      restoringSession: false,
    });
    return { user: res.user, activeRunSummary: res.activeRunSummary };
  },

  register: async (payload: AuthRegisterRequest) => {
    const res = await api.authRegister(payload);
    writeStoredToken(res.token);
    // Refresh activeRunSummary in case a legacy account with an active run was claimed
    let summary: ActiveRunSummaryDTO | null = null;
    let unlocked: HeroClassId[] =
      res.unlockedClasses && res.unlockedClasses.length > 0
        ? res.unlockedClasses
        : [...STARTER_CLASS_IDS];
    try {
      const me = await api.authMe();
      summary = me.activeRunSummary;
      if (me.unlockedClasses && me.unlockedClasses.length > 0) {
        unlocked = me.unlockedClasses;
      }
    } catch {
      summary = null;
    }
    set({
      token: res.token,
      user: res.user,
      activeRunSummary: summary,
      unlockedClasses: unlocked,
      isAuthenticated: true,
      restoringSession: false,
    });
    return res;
  },

  logout: () => {
    writeStoredToken(null);
    set({
      token: null,
      user: null,
      activeRunSummary: null,
      unlockedClasses: [...STARTER_CLASS_IDS],
      isAuthenticated: false,
      restoringSession: false,
      authModalOpen: false,
      postAuthIntent: 'none',
    });
  },
}));
