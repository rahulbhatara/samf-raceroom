import React from "react";
import { MessageSquare, Trash2, UserX } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { ActionButton, EmptyState, IconButton } from "../ui/Primitives";

export const ChatModerationPanel: React.FC = () => {
  const chatMessages = useRaceStore((s) => s.chatMessages);
  const deleteChatMessage = useRaceStore((s) => s.deleteChatMessage);
  const clearAllChats = useRaceStore((s) => s.clearAllChats);
  const clearUserChats = useRaceStore((s) => s.clearUserChats);
  const addToast = useRaceStore((s) => s.addToast);

  const handleDeleteMessage = (id: number) => {
    requestConfirmation({
      title: "Delete Message?",
      message: "Remove this message from spectator screens and broadcast overlays.",
      confirmText: "Delete",
      cancelText: "Cancel",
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
      title: `Clear "${sender}"?`,
      message: `Remove all messages sent by "${sender}".`,
      confirmText: "Clear",
      cancelText: "Cancel",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.clearUserChats(sender);
          clearUserChats(sender);
          addToast(`Cleared messages from "${sender}"`, "info");
        } catch {
          addToast("Failed to clear user messages", "error");
        }
      },
    });
  };

  const handleClearAllChats = () => {
    requestConfirmation({
      title: "Clear All Chat?",
      message: "Permanently remove all messages from spectator and overlay feeds.",
      confirmText: "Clear All",
      cancelText: "Cancel",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.clearAllChats();
          clearAllChats();
          addToast("All chat cleared", "success");
        } catch {
          addToast("Failed to clear chat", "error");
        }
      },
    });
  };

  return (
    <div data-testid="panel-chats" className="flex flex-col h-full gap-2.5 select-none">
      <div className="flex items-center justify-between pb-2 border-b border-[#1E2430]">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-200">Live Chat</span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            ({chatMessages.length})
          </span>
        </div>

        <ActionButton
          variant="danger"
          size="sm"
          data-testid="btn-clear-all-chats"
          onClick={handleClearAllChats}
        >
          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Clear All</span>
        </ActionButton>
      </div>

      <div data-testid="chat-feed" className="flex-1 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
        {chatMessages.length === 0 ? (
          <div className="my-auto py-4">
            <EmptyState
              compact
              icon={<MessageSquare className="w-5 h-5" strokeWidth={1.75} />}
              title="No messages"
            />
          </div>
        ) : (
          chatMessages.map((chat) => {
            const timeStr = chat.timestamp
              ? new Date(chat.timestamp * 1000).toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                  hour12: false,
                })
              : "";

            return (
              <div
                key={chat.id}
                data-testid={`chat-card-${chat.id}`}
                className="p-2.5 rounded-md bg-[#11151C] border border-[#1E2430] flex items-start justify-between gap-2.5 hover:border-[#2A3242] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-semibold text-xs text-amber-400 truncate">
                      {chat.sender}
                    </span>
                    {timeStr && (
                      <span className="text-[10px] font-mono tabular-nums text-slate-500">
                        {timeStr}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-200 break-words leading-snug">
                    {chat.message}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <IconButton
                    size="xs"
                    variant="default"
                    label={`Clear messages from ${chat.sender}`}
                    data-testid={`clear-user-chats-${chat.id}`}
                    onClick={() => handleClearUserChats(chat.sender)}
                    className="text-amber-400 border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20"
                  >
                    <UserX className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </IconButton>

                  <IconButton
                    size="xs"
                    variant="danger"
                    label="Delete message"
                    data-testid={`delete-chat-${chat.id}`}
                    onClick={() => handleDeleteMessage(chat.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </IconButton>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
