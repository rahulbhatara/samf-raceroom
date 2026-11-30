import { create } from "zustand";
import { resolveActiveFlag } from "../utils/flagUtils";
import type {
  FlagsState,
  FlagEvents,
  DriverState,
  RaceDataPayload,
  ActivePenalty,
  YellowAlert,
} from "../types/race";
import type { DbUserSafe, SessionUser } from "../types/user";
import type { SpectatorTicket } from "../types/spectator";
import type { ChatMessage } from "../types/chat";
import type { TeamItem } from "../services/api";

export interface ToastItem {
  id: string;
  type: "success" | "error" | "warning" | "info";
  message: string;
}

export interface ConfirmModalConfig {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "warning";
  onConfirm: () => void | Promise<void>;
}

export type ActivePanelType = "users" | "race" | "spectators" | "log" | "chats" | "endurance" | "teams" | null;
export type ActiveModalType =
  | "addUser"
  | "addDriver"
  | "editDriver"
  | "batchSpectator"
  | "addSpectator"
  | "confirmStart"
  | "confirmEnd"
  | "confirmReset"
  | null;
export type AppRoute = "dashboard" | "director" | "login" | "obs" | "broadcast" | "statistik" | "stats";

export interface RaceStore {
  // Connection
  isConnected: boolean;
  connectionStatus: "connected" | "disconnected" | "reconnecting";

  // Race state
  flags: FlagsState;
  flagEvents: FlagEvents;
  drivers: DriverState[];
  onlineUsers: number[];
  onlineAdmins: string[];
  raceState: "PreRace" | "Racing" | "Finished";
  leaderLap: number;
  totalLaps: number;
  logEntries: string[];
  activePenalty: ActivePenalty | null;
  yellowAlerts: YellowAlert[];
  inPitDrivers: number[];
  trackName: string | null;
  enduranceState: any | null;
  sessionMode: string;
  broadcastFocus: number | null;
  graphicsActive: boolean;
  showGrid: boolean;
  gridTitle: string;
  gridTitleImage: string;
  sponsors: any[];

  // Selected state
  selectedDriverNumber: number | null;

  // Drawers and Modals
  activePanel: ActivePanelType;
  activeModal: ActiveModalType;
  confirmConfig: ConfirmModalConfig | null;
  editingDriver: DriverState | null;
  setEditingDriver: (driver: DriverState | null) => void;
  openConfirm: (config: ConfirmModalConfig) => void;
  closeConfirm: () => void;

  // Auth & Session
  currentUser: SessionUser | null;
  setCurrentUser: (user: SessionUser | null) => void;
  isAuthenticated: boolean;
  setIsAuthenticated: (val: boolean) => void;
  authLoading: boolean;
  setAuthLoading: (val: boolean) => void;
  currentRoute: AppRoute;
  setCurrentRoute: (route: AppRoute) => void;

  // Management data
  users: DbUserSafe[];
  spectators: SpectatorTicket[];
  chatMessages: ChatMessage[];
  teams: TeamItem[];
  toasts: ToastItem[];

  // Actions
  setConnected: (connected: boolean) => void;
  setConnectionStatus: (status: "connected" | "disconnected" | "reconnecting") => void;
  setRaceData: (payload: Partial<RaceDataPayload> & { online_users?: number[]; online_admins?: string[] }) => void;
  setSelectedDriverNumber: (num: number | null) => void;
  setBroadcastFocus: (focus: number | null) => void;
  setGraphicsActive: (active: boolean) => void;
  setShowGrid: (show: boolean) => void;
  setGridTitle: (title: string) => void;
  setGridTitleImage: (imageUrl: string) => void;
  setActivePanel: (panel: ActivePanelType) => void;
  setActiveModal: (modal: ActiveModalType) => void;
  setTrackName: (name: string | null) => void;

  // Users & Spectators actions
  setUsers: (users: DbUserSafe[]) => void;
  setSpectators: (spectators: SpectatorTicket[]) => void;
  setTeams: (teams: TeamItem[]) => void;
  setLogEntries: (entries: string[]) => void;
  clearLogEntries: () => void;

  // Chat actions
  setChatHistory: (messages: ChatMessage[]) => void;
  addChatMessage: (msg: ChatMessage) => void;
  deleteChatMessage: (id: number) => void;
  clearAllChats: () => void;
  clearUserChats: (sender: string) => void;

  // Toast actions
  addToast: (message: string, type?: "success" | "error" | "warning" | "info") => void;
  removeToast: (id: string) => void;

  // Computed helper
  getActiveFlagName: () => string;
}

const initialFlags: FlagsState = {
  green: false,
  yellow_flag: false,
  sector_1: false,
  sector_2: false,
  sector_3: false,
  red_flag: false,
  safety_car: false,
  sc_ending: false,
  formation_lap: false,
  chequered: false,
  checkered_flag: false,
};

const initialFlagEvents: FlagEvents = {
  safety_car_end_time: 0,
  green_flag_end_time: 0,
  sequence_start_time: 0,
};

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();
const MAX_TOASTS = 5;

function mergeShallowIfChanged<T extends object>(prev: T, patch?: Partial<T>): T {
  if (!patch) return prev;
  for (const key of Object.keys(patch) as Array<keyof T>) {
    if (prev[key] !== patch[key]) {
      return { ...prev, ...patch };
    }
  }
  return prev;
}

export const useRaceStore = create<RaceStore>((set, get) => ({
  isConnected: false,
  connectionStatus: "disconnected",
  flags: initialFlags,
  flagEvents: initialFlagEvents,
  drivers: [],
  onlineUsers: [],
  onlineAdmins: [],
  raceState: "PreRace",
  leaderLap: 0,
  totalLaps: 15,
  logEntries: [],
  activePenalty: null,
  yellowAlerts: [],
  inPitDrivers: [],
  trackName: null,
  enduranceState: null,
  sessionMode: "sprint",
  broadcastFocus: null,
  graphicsActive: true,
  showGrid: false,
  gridTitle: "STARTING GRID",
  gridTitleImage: "",
  sponsors: [],

  selectedDriverNumber: null,
  activePanel: null,
  activeModal: null,
  confirmConfig: null,
  editingDriver: null,
  setEditingDriver: (driver) => set({ editingDriver: driver }),
  openConfirm: (config) => set({ confirmConfig: config }),
  closeConfirm: () => set({ confirmConfig: null }),

  currentUser: null,
  isAuthenticated: false,
  authLoading: true,
  currentRoute: "login",
  setCurrentUser: (user) => set({ currentUser: user }),
  setIsAuthenticated: (val) =>
    set((state) => ({
      isAuthenticated: val,
      currentRoute: !val
        ? "login"
        : state.currentRoute === "login"
          ? "dashboard"
          : state.currentRoute,
    })),
  setAuthLoading: (val) => set({ authLoading: val }),
  setCurrentRoute: (route) => set({ currentRoute: route }),

  users: [],
  spectators: [],
  chatMessages: [],
  teams: [],
  toasts: [],

  setConnected: (connected) =>
    set({
      isConnected: connected,
      connectionStatus: connected ? "connected" : "disconnected",
    }),

  setConnectionStatus: (status) =>
    set({
      connectionStatus: status,
      isConnected: status === "connected",
    }),

  setRaceData: (payload) =>
    set((state) => ({
      flags: mergeShallowIfChanged(state.flags, payload.flags),
      flagEvents: mergeShallowIfChanged(state.flagEvents, payload.flag_events),
      drivers: payload.drivers ?? state.drivers,
      onlineUsers: payload.online_users ?? state.onlineUsers,
      onlineAdmins: payload.online_admins ?? state.onlineAdmins,
      raceState: payload.race_state ?? state.raceState,
      leaderLap: payload.leader_lap ?? state.leaderLap,
      totalLaps: payload.total_laps ?? state.totalLaps,
      logEntries: payload.log_entries ?? state.logEntries,
      activePenalty: payload.active_penalty !== undefined ? payload.active_penalty : state.activePenalty,
      yellowAlerts: payload.yellow_alerts ?? state.yellowAlerts,
      inPitDrivers:
        payload.session_mode === "endurance" && Array.isArray(payload.endurance_state?.cars)
          ? payload.endurance_state.cars
              .filter((c: any) => Boolean(c.in_pit))
              .map((c: any) => Number(c.car_number))
          : Array.isArray((payload as any).drivers_telemetry)
            ? (payload as any).drivers_telemetry
                .filter((t: any) => Boolean(t.in_pit))
                .map((t: any) => Number(t.driver_id))
            : state.inPitDrivers,
      enduranceState: payload.endurance_state !== undefined ? payload.endurance_state : state.enduranceState,
      sessionMode: payload.session_mode ?? state.sessionMode,
      broadcastFocus:
        payload.broadcast_focus !== undefined
          ? payload.broadcast_focus
          : payload.focus !== undefined
            ? payload.focus
            : state.broadcastFocus,
      graphicsActive: payload.graphics_active ?? state.graphicsActive,
      showGrid: payload.show_grid !== undefined ? Boolean(payload.show_grid) : state.showGrid,
      gridTitle: payload.grid_title ? payload.grid_title : state.gridTitle,
      gridTitleImage: payload.grid_title_image !== undefined ? payload.grid_title_image : state.gridTitleImage,
      sponsors: payload.sponsors ?? state.sponsors,
    })),

  setSelectedDriverNumber: (num) => set({ selectedDriverNumber: num }),
  setBroadcastFocus: (focus) => set({ broadcastFocus: focus }),
  setGraphicsActive: (active) => set({ graphicsActive: active }),
  setShowGrid: (show) => set({ showGrid: show }),
  setGridTitle: (title) => set({ gridTitle: title }),
  setGridTitleImage: (imageUrl) => set({ gridTitleImage: imageUrl }),

  setActivePanel: (panel) =>
    set((state) => ({
      activePanel: state.activePanel === panel ? null : panel,
    })),

  setActiveModal: (modal) => set({ activeModal: modal }),
  setTrackName: (name) => set({ trackName: name }),

  setUsers: (users) => set({ users }),
  setSpectators: (spectators) => set({ spectators }),
  setTeams: (teams) => set({ teams }),
  setLogEntries: (entries) => set({ logEntries: entries }),
  clearLogEntries: () => set({ logEntries: [] }),

  setChatHistory: (messages) => set({ chatMessages: messages }),
  addChatMessage: (msg) =>
    set((state) => ({
      chatMessages: [msg, ...state.chatMessages.filter((m) => m.id !== msg.id)].slice(0, 100),
    })),
  deleteChatMessage: (id) =>
    set((state) => ({
      chatMessages: state.chatMessages.filter((m) => m.id !== id),
    })),
  clearAllChats: () => set({ chatMessages: [] }),
  clearUserChats: (sender) =>
    set((state) => ({
      chatMessages: state.chatMessages.filter((m) => m.sender !== sender),
    })),

  addToast: (message, type = "info") => {
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => {
      const next = [...state.toasts, { id, message, type }];
      if (next.length > MAX_TOASTS) {
        const evicted = next.splice(0, next.length - MAX_TOASTS);
        for (const item of evicted) {
          const timer = toastTimers.get(item.id);
          if (timer) {
            clearTimeout(timer);
            toastTimers.delete(item.id);
          }
        }
      }
      return { toasts: next };
    });
    const timer = setTimeout(() => {
      toastTimers.delete(id);
      get().removeToast(id);
    }, 4000);
    toastTimers.set(id, timer);
  },

  removeToast: (id) => {
    const timer = toastTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimers.delete(id);
    }
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },

  getActiveFlagName: () => resolveActiveFlag(get().flags).label,
}));
