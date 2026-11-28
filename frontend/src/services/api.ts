import type { AddUserPayload, DbUserSafe, SessionUser } from "../types/user";
import type { SpectatorTicket } from "../types/spectator";
import type { ChatMessage } from "../types/chat";
import type { DriverState, RaceDataPayload } from "../types/race";
import type { SponsorBannerData } from "../components/obs/obsTypes";

async function postForm<T = any>(url: string, params: Record<string, any> = {}): Promise<T> {
  const formBody = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      formBody.append(key, String(value));
    }
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: formBody.toString(),
    credentials: "include",
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`API Error [${res.status}]: ${errorText}`);
  }

  const contentType = res.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    return res.json();
  }
  return (await res.text()) as any;
}

async function getJson<T = any>(url: string): Promise<T> {
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
    credentials: "include",
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`API Error [${res.status}]: ${errorText}`);
  }

  const contentType = res.headers.get("content-type");
  if (!contentType || !contentType.includes("application/json")) {
    throw new Error(`API Error: Expected JSON response but received ${contentType}`);
  }

  return res.json();
}

export const api = {
  // Flags & Race Control
  setFlag: (flag: string, value: boolean) =>
    postForm("/set_flag", { flag, value: value ? "true" : "false" }),

  startSequence: () => postForm("/api/control/start_sequence"),
  endRace: () => postForm("/api/control/end_race"),
  resetRace: () => postForm("/api/control/reset"),
  clearLog: () => postForm("/api/log/clear"),
  setBroadcastFocus: (number?: number | null) => {
    const query = number !== undefined && number !== null && number > 0 ? `?number=${encodeURIComponent(number)}` : "?number=0";
    return postForm(`/api/control/focus${query}`);
  },
  setGraphicsActive: (active: boolean) =>
    postForm(`/api/control/graphics?active=${active ? "true" : "false"}`),
  setBroadcastGrid: (active: boolean) =>
    postForm(`/api/control/grid?active=${active ? "true" : "false"}`),
  setGridTitle: (title: string) =>
    postForm(`/api/control/grid_title?title=${encodeURIComponent(title)}`),
  setGridTitleImage: (imageUrl: string, title?: string) => {
    const params = new URLSearchParams();
    if (title !== undefined) params.append("title", title);
    params.append("image_url", imageUrl);
    return postForm(`/api/control/grid_title?${params.toString()}`);
  },
  getRaceData: (): Promise<RaceDataPayload> => getJson("/race_data"),

  // Drivers
  getDrivers: (): Promise<DriverState[]> => getJson("/api/drivers"),
  addDriver: (driver: { number: number; name: string; team: string; color: string; grid_position?: number; photo_url?: string }) =>
    postForm("/api/drivers/add", driver),
  updateDriver: (driver: { number: number; name?: string; team?: string; color?: string; grid_position?: number; new_number?: number; photo_url?: string }) =>
    postForm("/api/drivers/update", driver),
  removeDriver: (number: number) => postForm("/api/drivers/remove", { number }),
  clearDrivers: () => postForm("/api/drivers/clear"),
  reloadDrivers: () => getJson("/api/drivers/reload"),

  // Penalties
  applyPenalty: (number: number, infringement: string, seconds: number) =>
    postForm("/api/drivers/penalty", { number, infringement, seconds }),
  giveBack: (number: number) => postForm("/api/drivers/give_back", { number }),
  giveBackPenalty: (number: number) => postForm("/api/drivers/give_back_penalty", { number }),
  setBlackFlag: (number: number, active: boolean) =>
    postForm("/api/drivers/black_flag", { number, active: active ? "true" : "false" }),
  resetPenalties: () => postForm("/api/race/reset_penalties"),

  // Race Session
  uploadTrackDef: async (jsonStr: string) => {
    const res = await fetch("/api/race/upload_trackdef", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: jsonStr,
      credentials: "include",
    });
    if (!res.ok) {
      throw new Error(`Upload error: ${res.statusText}`);
    }
    return res.json();
  },
  getTrackDef: () => getJson("/api/race/trackdef"),
  setGrid: () => postForm("/api/race/set_grid"),
  restartRace: () => postForm("/api/race/restart"),
  getRaceSession: () => getJson("/api/race/session"),

  // Users
  getUsers: (): Promise<DbUserSafe[]> => getJson("/api/users"),
  addUser: (payload: AddUserPayload) => postForm("/api/users/add", payload),
  deleteUser: (user_id: number) => postForm("/api/users/delete", { user_id }),

  // Spectators / Tickets
  getSpectators: (): Promise<SpectatorTicket[]> => getJson("/api/spectators"),
  generateTicket: (token?: string) => postForm("/api/spectators/add", { token: token || "" }),
  addSpectator: (name?: string, token?: string) => postForm("/api/spectators/add", { name: name || "", token: token || "" }),
  batchAddSpectators: (count: number = 5, prefix?: string) =>
    postForm("/api/spectators/batch", { count, prefix: prefix || "" }),
  deleteSpectator: (spectator_id: number) => postForm("/api/spectators/delete", { spectator_id }),

  // Chat
  getChats: (): Promise<ChatMessage[]> => getJson("/api/chat/all"),
  deleteChat: (chat_id: number) => postForm("/api/chat/delete", { chat_id }),
  clearAllChats: () => postForm("/api/chat/clear_all"),
  clearUserChats: (sender: string) => postForm("/api/chat/clear_user", { sender }),

  // Auth
  login: (username: string, password: string) =>
    postForm("/auth/login", { username, password }),
  logout: () => postForm("/auth/logout"),
  getMe: (): Promise<SessionUser> => getJson("/api/me"),

  // WEC Endurance
  getEnduranceCars: () => getJson("/api/endurance/cars"),
  addEnduranceCar: async (car: {
    car_number: number;
    team_name: string;
    car_class: string;
    color?: string;
    driver_1: string;
    driver_2?: string;
    driver_3?: string;
    driver_1_photo?: string;
    driver_2_photo?: string;
    driver_3_photo?: string;
    grid_position?: number;
  }) => {
    const res = await fetch("/api/endurance/cars/add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(car),
      credentials: "include",
    });
    if (!res.ok) throw new Error(`API Error: ${res.statusText}`);
    return res.json();
  },
  updateEnduranceCar: async (car: {
    car_number: number;
    team_name?: string;
    car_class?: string;
    color?: string;
    driver_1?: string;
    driver_2?: string;
    driver_3?: string;
    driver_1_photo?: string;
    driver_2_photo?: string;
    driver_3_photo?: string;
    grid_position?: number;
  }) => {
    const res = await fetch("/api/endurance/cars/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(car),
      credentials: "include",
    });
    if (!res.ok) throw new Error(`API Error: ${res.statusText}`);
    return res.json();
  },
  deleteEnduranceCar: async (car_number: number) => {
    const res = await fetch("/api/endurance/cars/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ car_number }),
      credentials: "include",
    });
    if (!res.ok) throw new Error(`API Error: ${res.statusText}`);
    return res.json();
  },
  clearEnduranceCars: () => postForm("/api/endurance/cars/clear"),
  manualSwap: async (car_number: number, driver_name: string) => {
    const res = await fetch("/api/endurance/swap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ car_number, driver_name }),
      credentials: "include",
    });
    if (!res.ok) throw new Error(`API Error: ${res.statusText}`);
    return res.json();
  },
  setSessionMode: async (mode: "sprint" | "qualifying" | "endurance") => {
    const res = await fetch("/api/endurance/set_session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
      credentials: "include",
    });
    if (!res.ok) throw new Error(`API Error: ${res.statusText}`);
    return res.json();
  },

  // Teams Management
  getTeams: (): Promise<TeamItem[]> => getJson("/api/teams"),
  addTeam: async (formData: FormData): Promise<{ status: string; message: string; team: TeamItem }> => {
    const res = await fetch("/api/teams/add", {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Gagal menambahkan tim" }));
      throw new Error(err.error || "Gagal menambahkan tim");
    }
    return res.json();
  },
  updateTeam: async (formData: FormData): Promise<{ status: string; message: string }> => {
    const res = await fetch("/api/teams/update", {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Gagal memperbarui tim" }));
      throw new Error(err.error || "Gagal memperbarui tim");
    }
    return res.json();
  },
  deleteTeam: async (teamId: number): Promise<{ status: string; message: string }> => {
    const res = await fetch("/api/teams/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ team_id: teamId }),
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Gagal menghapus tim" }));
      throw new Error(err.error || "Gagal menghapus tim");
    }
    return res.json();
  },

  // Sponsor Banners (18:5) Management
  getSponsors: (): Promise<SponsorBannerData[]> => getJson("/api/sponsors"),
  addSponsor: async (formData: FormData): Promise<{ status: string; message: string; sponsor: SponsorBannerData }> => {
    const res = await fetch("/api/sponsors/add", {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Gagal menambahkan sponsor" }));
      throw new Error(err.error || "Gagal menambahkan sponsor");
    }
    return res.json();
  },
  updateSponsor: async (formData: FormData): Promise<{ status: string; message: string; sponsor?: SponsorBannerData }> => {
    const res = await fetch("/api/sponsors/update", {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Gagal memperbarui sponsor" }));
      throw new Error(err.error || "Gagal memperbarui sponsor");
    }
    return res.json();
  },
  deleteSponsor: async (sponsorId: number): Promise<{ status: string; message: string }> => {
    const formBody = new URLSearchParams();
    formBody.append("sponsor_id", String(sponsorId));
    const res = await fetch("/api/sponsors/delete", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody.toString(),
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Gagal menghapus sponsor" }));
      throw new Error(err.error || "Gagal menghapus sponsor");
    }
    return res.json();
  },
  uploadSponsorImage: async (formData: FormData): Promise<{ status: string; url: string; filename: string }> => {
    const res = await fetch("/api/sponsors/upload", {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Gagal upload gambar banner sponsor" }));
      throw new Error(err.error || "Gagal upload gambar banner sponsor");
    }
    return res.json();
  },
};

export interface TeamItem {
  id: number;
  name: string;
  color: string;
  logo_url: string | null;
  created_at?: number | string;
  drivers_count?: number;
  cars_count?: number;
}
