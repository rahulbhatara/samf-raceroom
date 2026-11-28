export interface DbUserSafe {
  id: number;
  username: string;
  role: "admin" | "driver" | string;
  driver_name?: string | null;
  driver_number?: number | null;
  team?: string | null;
  color?: string | null;
}

export interface SessionUser {
  id: number;
  username: string;
  role: string;
  driver_number?: number;
}

export interface AddUserPayload {
  username: string;
  password: string;
  role: string;
  driver_name?: string;
  driver_number?: number;
  team?: string;
  color?: string;
}
