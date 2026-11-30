export type WsConnectionStatus = "connected" | "disconnected" | "reconnecting";

export interface BaseWebSocketOptions {
  role?: "dash" | "board" | "hud" | "live";
  url?: string;
  path?: string;
  reconnectInterval?: number;
  maxReconnectInterval?: number;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: Event) => void;
  onStatusChange?: (status: WsConnectionStatus) => void;
  onMessage?: (data: any, raw: string) => void;
}

export class BaseWebSocket {
  protected ws: WebSocket | null = null;
  protected reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  protected currentReconnectInterval: number;
  protected baseReconnectInterval: number;
  protected maxReconnectInterval: number;
  protected isIntentionallyClosed = false;
  protected options: BaseWebSocketOptions;
  public url: string;

  constructor(options: BaseWebSocketOptions = {}) {
    this.options = options;
    this.baseReconnectInterval = options.reconnectInterval ?? 1000;
    this.maxReconnectInterval = options.maxReconnectInterval ?? 5000;
    this.currentReconnectInterval = this.baseReconnectInterval;
    this.url = options.url || this.resolveUrl(options.path || "/ws", options.role);
  }

  public resolveUrl(path = "/ws", role?: string): string {
    const protocol =
      typeof window !== "undefined" && window.location.protocol === "https:"
        ? "wss:"
        : "ws:";
    const host =
      typeof window !== "undefined" && window.location.host
        ? window.location.host
        : "localhost:3000";

    const query = role ? `?role=${encodeURIComponent(role)}` : "";
    return `${protocol}//${host}${path}${query}`;
  }

  public connect(): void {
    this.isIntentionallyClosed = false;
    if (this.reconnectTimeout !== null) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    try {
      this.notifyStatus("reconnecting");
      const socket = new WebSocket(this.url);
      this.ws = socket;

      socket.onopen = () => {
        if (this.ws !== socket) return;
        this.currentReconnectInterval = this.baseReconnectInterval;
        this.notifyStatus("connected");
        this.options.onOpen?.();
      };

      socket.onmessage = (event: MessageEvent) => {
        if (this.ws !== socket) return;
        this.handleMessage(String(event.data));
      };

      socket.onclose = (event: CloseEvent) => {
        if (this.ws !== socket) return;
        this.ws = null;
        this.notifyStatus("disconnected");
        this.options.onClose?.();
        if (!this.isIntentionallyClosed && event.code !== 1000) {
          this.scheduleReconnect();
        }
      };

      socket.onerror = (err: Event) => {
        if (this.ws !== socket) return;
        this.notifyStatus("disconnected");
        this.options.onError?.(err);
        try {
          socket.close();
        } catch {
          // ignore close errors
        }
      };
    } catch {
      this.notifyStatus("disconnected");
      this.scheduleReconnect();
    }
  }

  public handleMessage(raw: string): void {
    try {
      const data = JSON.parse(raw);
      this.options.onMessage?.(data, raw);
    } catch {
      // Discard malformed JSON frames silently
    }
  }

  public send(payload: unknown): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const msg = typeof payload === "string" ? payload : JSON.stringify(payload);
      this.ws.send(msg);
      return true;
    }
    return false;
  }

  public disconnect(): void {
    this.isIntentionallyClosed = true;
    if (this.reconnectTimeout !== null) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      socket.onopen = null;
      socket.onmessage = null;
      socket.onclose = null;
      socket.onerror = null;
      try {
        socket.close(1000);
      } catch {
        // ignore close errors
      }
    }
    this.notifyStatus("disconnected");
  }

  public isConnected(): boolean {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  public getReadyState(): number {
    return this.ws ? this.ws.readyState : WebSocket.CLOSED;
  }

  protected scheduleReconnect(): void {
    if (this.reconnectTimeout !== null || this.isIntentionallyClosed) return;
    this.reconnectTimeout = setTimeout(() => {
      this.reconnectTimeout = null;
      this.currentReconnectInterval = Math.min(
        this.currentReconnectInterval * 2,
        this.maxReconnectInterval
      );
      this.connect();
    }, this.currentReconnectInterval);
  }

  protected notifyStatus(status: WsConnectionStatus): void {
    this.options.onStatusChange?.(status);
  }
}
