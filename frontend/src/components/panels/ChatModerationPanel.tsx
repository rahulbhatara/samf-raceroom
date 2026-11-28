import React from "react";
import { Trash2, UserX } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";

export const ChatModerationPanel: React.FC = () => {
  const chatMessages = useRaceStore((s) => s.chatMessages);
  const deleteChatMessage = useRaceStore((s) => s.deleteChatMessage);
  const clearAllChats = useRaceStore((s) => s.clearAllChats);
  const clearUserChats = useRaceStore((s) => s.clearUserChats);
  const addToast = useRaceStore((s) => s.addToast);

  const handleDeleteMessage = (id: number) => {
    requestConfirmation({
      title: "DELETE MESSAGE?",
      message: "Delete this message for all spectators/overlays?",
      confirmText: "DELETE",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteChat(id);
          deleteChatMessage(id);
          addToast("Message deleted", "info");
        } catch {
          addToast("Failed to delete message", "error");
        }
      },
    });
  };

  const handleClearUserChats = (sender: string) => {
    requestConfirmation({
      title: `CLEAR CHATS FOR "${sender}"?`,
      message: `Clear all chat messages from "${sender}" for all spectators and overlays?`,
      confirmText: "CLEAR USER CHATS",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.clearUserChats(sender);
          clearUserChats(sender);
          addToast(`Chats for "${sender}" cleared`, "info");
        } catch {
          addToast("Failed to clear user chats", "error");
        }
      },
    });
  };

  const handleClearAllChats = () => {
    requestConfirmation({
      title: "CLEAR ALL CHATS?",
      message: "Clear ALL chat messages for all spectators and overlays? This cannot be undone.",
      confirmText: "CLEAR ALL",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.clearAllChats();
          clearAllChats();
          addToast("All chats cleared", "success");
        } catch {
          addToast("Failed to clear all chats", "error");
        }
      },
    });
  };

  return (
    <div data-testid="panel-chats" className="flex flex-col h-full gap-3 select-none">
      {/* Top Header Controls */}
      <div className="flex items-center justify-between pb-2 border-b border-zinc-800/80">
        <span className="text-[11px] font-orbitron font-semibold text-zinc-400 tracking-wider">
          LIVE CHAT LOGS ({chatMessages.length})
        </span>

        <button
          data-testid="btn-clear-all-chats"
          onClick={handleClearAllChats}
          className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 transition-all flex items-center gap-1"
        >
          <Trash2 className="w-3 h-3" />
          <span>Clear All</span>
        </button>
      </div>

      {/* Messages Feed */}
      <div
        data-testid="chat-feed"
        className="flex-1 overflow-y-auto flex flex-col gap-2.5 pr-1"
      >
        {chatMessages.length === 0 ? (
          <div className="text-center py-12 text-zinc-600 font-sans text-xs italic">
            No chat messages yet
          </div>
        ) : (
          chatMessages.map((chat) => {
            const timeStr = chat.timestamp
              ? new Date(chat.timestamp * 1000).toLocaleTimeString()
              : "";

            return (
              <div
                key={chat.id}
                data-testid={`chat-card-${chat.id}`}
                className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800/80 flex items-start justify-between gap-3 hover:border-zinc-700 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-bold text-xs text-amber-400 truncate">
                      {chat.sender}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-500">{timeStr}</span>
                  </div>
                  <div className="text-xs text-zinc-200 break-words font-sans">
                    {chat.message}
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    data-testid={`clear-user-chats-${chat.id}`}
                    onClick={() => handleClearUserChats(chat.sender)}
                    className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 transition-colors"
                    title={`Clear all messages from ${chat.sender}`}
                  >
                    <UserX className="w-3.5 h-3.5" />
                  </button>

                  <button
                    data-testid={`delete-chat-${chat.id}`}
                    onClick={() => handleDeleteMessage(chat.id)}
                    className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 transition-colors"
                    title="Delete message"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

