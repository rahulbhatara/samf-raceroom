import { BaseWebSocket } from "./baseWebSocket";
import { useRaceStore } from "../stores/raceStore";
import type { ChatMessage } from "../types/chat";
import type { RaceDataPayload } from "../types/race";

export class RaceWebSocketService extends BaseWebSocket {
  constructor(url?: string) {
    super({
      url,
      path: "/ws",
      onStatusChange: (status) => {
        useRaceStore.getState().setConnectionStatus(status);
      },
    });
  }

  public handleMessage(raw: string): void {
    try {
      const data = JSON.parse(raw);
      const store = useRaceStore.getState();

      const isStatePayload =
        data.type === "state" ||
        (!data.type && (data.flags || data.drivers !== undefined || data.online_users !== undefined));

      if (isStatePayload) {
        store.setRaceData(data as RaceDataPayload);
      } else if (data.type) {
        switch (data.type) {
          case "chat":
            store.addChatMessage(data as ChatMessage);
            break;
          case "chat_deleted":
            if (typeof data.id === "number") {
              store.deleteChatMessage(data.id);
            }
            break;
          case "chat_cleared":
            store.clearAllChats();
            break;
          case "user_chat_cleared":
            if (data.sender) {
              store.clearUserChats(data.sender);
            }
            break;
          case "chat_history":
            if (Array.isArray(data.messages)) {
              store.setChatHistory(data.messages);
            }
            break;
          case "error":
            if (data.message) {
              store.addToast(data.message, "error");
            }
            break;
          default:
            if (data.flags || data.drivers !== undefined || data.online_users !== undefined) {
              store.setRaceData(data as RaceDataPayload);
            }
            break;
        }
      }
    } catch {
      // Ignored malformed message
    }
  }

  public sendChat(message: string): void {
    this.send({ type: "chat", message });
  }
}

export const raceWebSocket = new RaceWebSocketService();
