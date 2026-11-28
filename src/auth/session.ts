export interface SessionUserPayload {
  user_id: number;
  username: string;
  role: string;
  driver_number: number;
}

export class SessionUser {
  readonly user_id: number;
  readonly username: string;
  readonly role: string;
  readonly driver_number: number;
  readonly created_at: number;
  readonly expires_at: number;

  constructor(params: {
    user_id: number;
    username: string;
    role: string;
    driver_number: number;
    created_at?: number;
    expires_at?: number;
  }) {
    const now = Date.now() / 1000;
    this.user_id = params.user_id;
    this.username = params.username;
    this.role = params.role;
    this.driver_number = params.driver_number;
    this.created_at = params.created_at ?? now;
    this.expires_at = params.expires_at ?? now + 86400.0;
  }

  isExpired(): boolean {
    return Date.now() / 1000 > this.expires_at;
  }

  toDict(): SessionUserPayload {
    return {
      user_id: this.user_id,
      username: this.username,
      role: this.role,
      driver_number: this.driver_number,
    };
  }
}
