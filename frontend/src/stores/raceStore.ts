import { create } from "zustand";
import { resolveActiveFlag } from "../utils/flagUtils";
import type {
  FlagsState,
  FlagEvents,
  DriverState,
  ScoreboardItem,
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

export interface RaceStore {
  // Connection
  isConnected: boolean;
  connectionStatus: "connected" | "disconnected" | "reconnecting";
  
  // Race state
  flags: FlagsState;
  flagEvents: FlagEvents;
  drivers: DriverState[];
  onlineUsers: number[]; // driver numbers
  onlineAdmins: string[]; // operator usernames
  raceState: "PreRace" | "Racing" | "Finished";
  leaderLap: number;
  totalLaps: number;
  logEntries: string[];
  activePenalty: ActivePenalty | null;
  yellowAlerts: YellowAlert[];
  scoreboard: ScoreboardItem[];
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
  currentRoute: "dashboard" | "director" | "login" | "scoreboard" | "cef" | "qualifying_cef" | "driver_hud" | "live_hud" | "endurance" | "speedometer" | "obs" | "broadcast";
  setCurrentRoute: (route: "dashboard" | "director" | "login" | "scoreboard" | "cef" | "qualifying_cef" | "driver_hud" | "live_hud" | "endurance" | "speedometer" | "obs" | "broadcast") => void;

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
  updateScoreboard: (items: ScoreboardItem[]) => void;
  setSelectedDriverNumber: (num: number | null) => void;
  setBroadcastFocus: (focus: number | null) => void;
  setGraphicsActive: (active: boolean) => void;
  setShowGrid: (show: boolean) => void;
  setGridTitle: (title: string) => void;
  setGridTitleImage: (imageUrl: string) => void;
  setSponsors: (sponsors: any[]) => void;
  setActivePanel: (panel: ActivePanelType) => void;
  setActiveModal: (modal: ActiveModalType) => void;
  setTrackName: (name: string | null) => void;
  
  // Users & Spectators actions
  setUsers: (users: DbUserSafe[]) => void;
  setSpectators: (spectators: SpectatorTicket[]) => void;
  setTeams: (teams: TeamItem[]) => void;
  setLogEntries: (entries: string[]) => void;
  addLogEntry: (entry: string) => void;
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
  scoreboard: [],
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
  openConfirm: (config) => set({ confirmConfig: config }),
  closeConfirm: () => set({ confirmConfig: null }),

  // Auth default: not authenticated, route starts at login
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
        : state.currentRoute === "director"
        ? "director"
        : state.currentRoute === "dashboard"
        ? "dashboard"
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
    set((state) => {
      let flagsSame = true;
      if (payload.flags) {
        for (const k of Object.keys(payload.flags)) {
          if ((state.flags as any)[k] !== (payload.flags as any)[k]) {
            flagsSame = false;
            break;
          }
        }
      }
      const newFlags = payload.flags ? (flagsSame ? state.flags : { ...state.flags, ...payload.flags }) : state.flags;

      let eventsSame = true;
      if (payload.flag_events) {
        for (const k of Object.keys(payload.flag_events)) {
          if ((state.flagEvents as any)[k] !== (payload.flag_events as any)[k]) {
            eventsSame = false;
            break;
          }
        }
      }
      const newEvents = payload.flag_events ? (eventsSame ? state.flagEvents : { ...state.flagEvents, ...payload.flag_events }) : state.flagEvents;

      return {
        flags: newFlags,
        flagEvents: newEvents,
        drivers: payload.drivers !== undefined ? payload.drivers : state.drivers,
        onlineUsers: payload.online_users !== undefined ? payload.online_users : state.onlineUsers,
        onlineAdmins: payload.online_admins !== undefined ? payload.online_admins : state.onlineAdmins,
        raceState: payload.race_state !== undefined ? payload.race_state : state.raceState,
        leaderLap: payload.leader_lap !== undefined ? payload.leader_lap : state.leaderLap,
        totalLaps: payload.total_laps !== undefined ? payload.total_laps : state.totalLaps,
        logEntries: payload.log_entries !== undefined ? payload.log_entries : state.logEntries,
        activePenalty: payload.active_penalty !== undefined ? payload.active_penalty : state.activePenalty,
        yellowAlerts: payload.yellow_alerts !== undefined ? payload.yellow_alerts : state.yellowAlerts,
        scoreboard: payload.scoreboard !== undefined ? payload.scoreboard : state.scoreboard,
        enduranceState: payload.endurance_state !== undefined ? payload.endurance_state : state.enduranceState,
        sessionMode: payload.session_mode !== undefined ? payload.session_mode : state.sessionMode,
        broadcastFocus: payload.broadcast_focus !== undefined ? payload.broadcast_focus : (payload.focus !== undefined ? payload.focus : state.broadcastFocus),
        graphicsActive: payload.graphics_active !== undefined ? payload.graphics_active : state.graphicsActive,
        showGrid: payload.show_grid !== undefined ? Boolean(payload.show_grid) : state.showGrid,
        gridTitle: payload.grid_title !== undefined && payload.grid_title ? payload.grid_title : state.gridTitle,
        gridTitleImage: payload.grid_title_image !== undefined ? payload.grid_title_image : state.gridTitleImage,
        sponsors: payload.sponsors !== undefined ? payload.sponsors : state.sponsors,
      };
    }),

  updateScoreboard: (items) => set({ scoreboard: items }),

  setSelectedDriverNumber: (num) => set({ selectedDriverNumber: num }),
  setBroadcastFocus: (focus) => set({ broadcastFocus: focus }),
  setGraphicsActive: (active) => set({ graphicsActive: active }),
  setShowGrid: (show) => set({ showGrid: show }),
  setGridTitle: (title) => set({ gridTitle: title }),
  setGridTitleImage: (imageUrl) => set({ gridTitleImage: imageUrl }),
  setSponsors: (sponsors) => set({ sponsors }),

  setActivePanel: (panel) =>
    set((state) => ({
      activePanel: state.activePanel === panel ? null : panel,
    })),

  setActiveModal: (modal) => set({ activeModal: modal }),
  editingDriver: null,
  setEditingDriver: (driver) => set({ editingDriver: driver }),

  setTrackName: (name) => set({ trackName: name }),

  setUsers: (users) => set({ users }),
  setSpectators: (spectators) => set({ spectators }),
  setTeams: (teams) => set({ teams }),
  setLogEntries: (entries) => set({ logEntries: entries }),
  addLogEntry: (entry) => set((state) => ({ logEntries: [...state.logEntries, entry] })),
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
    const id = Math.random().toString(36).substring(2, 9);
    set((state) => ({
      toasts: [...state.toasts, { id, message, type }],
    }));
    setTimeout(() => {
      get().removeToast(id);
    }, 4000);
  },

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  getActiveFlagName: () => {
    const { flags } = get();
    return resolveActiveFlag(flags).label;
  },
}));
