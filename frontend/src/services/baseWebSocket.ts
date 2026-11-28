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
  protected reconnectTimeout: any = null;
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
        : "localhost:6767";

    const query = role ? `?role=${encodeURIComponent(role)}` : "";
    return `${protocol}//${host}${path}${query}`;
  }

  public connect(): void {
    this.isIntentionallyClosed = false;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    try {
      this.notifyStatus("reconnecting");
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        this.currentReconnectInterval = this.baseReconnectInterval;
        this.notifyStatus("connected");
        this.options.onOpen?.();
      };

      this.ws.onmessage = (event: MessageEvent) => {
        this.handleMessage(event.data);
      };

      this.ws.onclose = (event: CloseEvent) => {
        this.notifyStatus("disconnected");
        this.options.onClose?.();
        if (!this.isIntentionallyClosed && event.code !== 1000) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (err: Event) => {
        this.notifyStatus("disconnected");
        this.options.onError?.(err);
        this.ws?.close();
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

  public send(payload: any): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const msg = typeof payload === "string" ? payload : JSON.stringify(payload);
      this.ws.send(msg);
      return true;
    }
    return false;
  }

  public disconnect(): void {
    this.isIntentionallyClosed = true;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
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
    if (this.reconnectTimeout || this.isIntentionallyClosed) return;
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
