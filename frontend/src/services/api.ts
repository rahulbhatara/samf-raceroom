import type { AddUserPayload, DbUserSafe, SessionUser } from "../types/user";
import type { SpectatorTicket } from "../types/spectator";
import type { ChatMessage } from "../types/chat";
import type { RaceDataPayload } from "../types/race";
import type { SponsorBannerData } from "../components/obs/obsTypes";

export interface ApiError extends Error {
  status?: number;
}

async function parseErrorResponse(res: Response, fallback: string): Promise<ApiError> {
  const contentType = res.headers.get("content-type") || "";
  const rawText = await res.text().catch(() => "");
  let message = fallback;

  if (contentType.includes("application/json") && rawText) {
    try {
      const parsed = JSON.parse(rawText);
      message = parsed.error || parsed.detail || parsed.message || fallback;
    } catch {
      message = fallback;
    }
  } else if (res.status === 429) {
    message = "Too many failed attempts. Please wait a minute and try again.";
  } else if (rawText && !rawText.trim().startsWith("<")) {
    message = rawText.trim();
  } else {
    message = `${fallback} (HTTP ${res.status})`;
  }

  const err: ApiError = new Error(message);
  err.status = res.status;
  return err;
}

async function request<T = any>(
  url: string,
  init: RequestInit,
  fallbackError = "Request failed",
  requireJson = false
): Promise<T> {
  const res = await fetch(url, { credentials: "include", ...init });
  if (!res.ok) {
    throw await parseErrorResponse(res, fallbackError);
  }
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return res.json();
  }
  if (requireJson) {
    throw new Error(`Expected JSON response from ${url}`);
  }
  return (await res.text()) as unknown as T;
}

function getJson<T = any>(url: string): Promise<T> {
  return request<T>(url, { method: "GET", headers: { Accept: "application/json" } }, "Request failed", true);
}

function postForm<T = any>(url: string, params: Record<string, unknown> = {}, fallbackError?: string): Promise<T> {
  const formBody = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      formBody.append(key, String(value));
    }
  }
  return request<T>(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody.toString(),
    },
    fallbackError
  );
}

function postJson<T = any>(url: string, payload: unknown, fallbackError?: string): Promise<T> {
  return request<T>(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    },
    fallbackError,
    true
  );
}

function postMultipart<T = any>(url: string, formData: FormData, fallbackError?: string): Promise<T> {
  return request<T>(url, { method: "POST", body: formData }, fallbackError, true);
}

export interface EnduranceCarInput {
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
    const num = number !== undefined && number !== null && number > 0 ? number : 0;
    return postForm(`/api/control/focus?number=${encodeURIComponent(num)}`);
  },
  setGraphicsActive: (active: boolean) =>
    postForm(`/api/control/graphics?active=${active ? "true" : "false"}`),
  setBroadcastGrid: (active: boolean) =>
    postForm(`/api/control/grid?active=${active ? "true" : "false"}`),
  setGridTitleImage: (imageUrl: string, title?: string) => {
    const params = new URLSearchParams();
    if (title !== undefined) params.append("title", title);
    params.append("image_url", imageUrl);
    return postForm(`/api/control/grid_title?${params.toString()}`);
  },
  getRaceData: (): Promise<RaceDataPayload> => getJson("/race_data"),

  // Drivers
  addDriver: (driver: { number: number; name: string; team: string; color: string; grid_position?: number; photo_url?: string }) =>
    postForm("/api/drivers/add", driver),
  updateDriver: (driver: { number: number; name?: string; team?: string; color?: string; grid_position?: number; new_number?: number; photo_url?: string }) =>
    postForm("/api/drivers/update", driver),
  removeDriver: (number: number) => postForm("/api/drivers/remove", { number }),
  reloadDrivers: () => getJson("/api/drivers/reload"),

  // Penalties
  applyPenalty: (number: number, infringement: string, seconds: number) =>
    postForm("/api/drivers/penalty", { number, infringement, seconds }),
  giveBack: (number: number) => postForm("/api/drivers/give_back", { number }),
  setBlackFlag: (number: number, active: boolean) =>
    postForm("/api/drivers/black_flag", { number, active: active ? "true" : "false" }),
  resetPenalties: () => postForm("/api/race/reset_penalties"),

  // Race Session
  uploadTrackDef: (jsonStr: string) =>
    postJson("/api/race/upload_trackdef", jsonStr, "Gagal upload track definition"),
  getTrackDef: () => getJson("/api/race/trackdef"),
  setGrid: () => postForm("/api/race/set_grid"),
  restartRace: () => postForm("/api/race/restart"),

  // Users
  getUsers: (): Promise<DbUserSafe[]> => getJson("/api/users"),
  addUser: (payload: AddUserPayload) => postForm("/api/users/add", payload as unknown as Record<string, unknown>),
  deleteUser: (user_id: number) => postForm("/api/users/delete", { user_id }),

  // Spectators / Tickets
  getSpectators: (): Promise<SpectatorTicket[]> => getJson("/api/spectators"),
  generateTicket: (token?: string) => postForm("/api/spectators/add", { token: token || "" }),
  batchAddSpectators: (count = 5, prefix?: string) =>
    postForm("/api/spectators/batch", { count, prefix: prefix || "" }),
  deleteSpectator: (spectator_id: number) => postForm("/api/spectators/delete", { spectator_id }),

  // Chat
  getChats: (): Promise<ChatMessage[]> => getJson("/api/chat/all"),
  deleteChat: (chat_id: number) => postForm("/api/chat/delete", { chat_id }),
  clearAllChats: () => postForm("/api/chat/clear_all"),
  clearUserChats: (sender: string) => postForm("/api/chat/clear_user", { sender }),

  // Auth
  login: (username: string, password: string) =>
    postForm("/auth/login", { username, password }, "Login failed"),
  logout: () => postForm("/auth/logout"),
  getMe: (): Promise<SessionUser> => getJson("/api/me"),

  // WEC Endurance
  getEnduranceCars: () => getJson("/api/endurance/cars"),
  addEnduranceCar: (car: EnduranceCarInput & { team_name: string; car_class: string; driver_1: string }) =>
    postJson("/api/endurance/cars/add", car, "Gagal menambahkan mobil WEC"),
  updateEnduranceCar: (car: EnduranceCarInput) =>
    postJson("/api/endurance/cars/update", car, "Gagal memperbarui mobil WEC"),
  deleteEnduranceCar: (car_number: number) =>
    postJson("/api/endurance/cars/delete", { car_number }, "Gagal menghapus mobil WEC"),
  clearEnduranceCars: () => postForm("/api/endurance/cars/clear"),
  manualSwap: (car_number: number, driver_name: string) =>
    postJson("/api/endurance/swap", { car_number, driver_name }, "Gagal swap pembalap"),
  setSessionMode: (mode: "sprint" | "qualifying" | "endurance") =>
    postJson("/api/endurance/set_session", { mode }, "Gagal mengubah mode sesi"),

  // Teams Management
  getTeams: (): Promise<TeamItem[]> => getJson("/api/teams"),
  addTeam: (formData: FormData): Promise<{ status: string; message: string; team: TeamItem }> =>
    postMultipart("/api/teams/add", formData, "Gagal menambahkan tim"),
  updateTeam: (formData: FormData): Promise<{ status: string; message: string }> =>
    postMultipart("/api/teams/update", formData, "Gagal memperbarui tim"),
  deleteTeam: (teamId: number): Promise<{ status: string; message: string }> =>
    postJson("/api/teams/delete", { team_id: teamId }, "Gagal menghapus tim"),

  // Sponsor Banners (18:5) Management
  getSponsors: (): Promise<SponsorBannerData[]> => getJson("/api/sponsors"),
  addSponsor: (formData: FormData): Promise<{ status: string; message: string; sponsor: SponsorBannerData }> =>
    postMultipart("/api/sponsors/add", formData, "Gagal menambahkan sponsor"),
  updateSponsor: (formData: FormData): Promise<{ status: string; message: string; sponsor?: SponsorBannerData }> =>
    postMultipart("/api/sponsors/update", formData, "Gagal memperbarui sponsor"),
  deleteSponsor: (sponsorId: number): Promise<{ status: string; message: string }> =>
    postForm("/api/sponsors/delete", { sponsor_id: sponsorId }, "Gagal menghapus sponsor"),
  uploadSponsorImage: (formData: FormData): Promise<{ status: string; url: string; filename: string }> =>
    postMultipart("/api/sponsors/upload", formData, "Gagal upload gambar banner sponsor"),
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
