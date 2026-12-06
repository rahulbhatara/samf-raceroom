import React from "react";
import { MessageSquare, Trash2, UserX } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { ActionButton, EmptyState } from "../ui/Primitives";

export const ChatModerationPanel: React.FC = () => {
  const chatMessages = useRaceStore((s) => s.chatMessages);
  const deleteChatMessage = useRaceStore((s) => s.deleteChatMessage);
  const clearAllChats = useRaceStore((s) => s.clearAllChats);
  const clearUserChats = useRaceStore((s) => s.clearUserChats);
  const addToast = useRaceStore((s) => s.addToast);

  const handleDeleteMessage = (id: number) => {
    requestConfirmation({
      title: "Hapus Pesan?",
      message: "Pesan ini akan dihapus untuk seluruh penonton dan overlay siaran.",
      confirmText: "Hapus Pesan",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteChat(id);
          deleteChatMessage(id);
          addToast("Pesan berhasil dihapus", "info");
        } catch {
          addToast("Gagal menghapus pesan", "error");
        }
      },
    });
  };

  const handleClearUserChats = (sender: string) => {
    requestConfirmation({
      title: `Hapus Semua Pesan "${sender}"?`,
      message: `Seluruh pesan dari "${sender}" akan dibersihkan dari layar penonton dan overlay.`,
      confirmText: "Bersihkan Pesan",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.clearUserChats(sender);
          clearUserChats(sender);
          addToast(`Seluruh pesan dari "${sender}" dibersihkan`, "info");
        } catch {
          addToast("Gagal membersihkan pesan pengguna", "error");
        }
      },
    });
  };

  const handleClearAllChats = () => {
    requestConfirmation({
      title: "Bersihkan Semua Chat?",
      message: "Seluruh pesan chat untuk penonton dan overlay akan dihapus permanen.",
      confirmText: "Bersihkan Semua",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.clearAllChats();
          clearAllChats();
          addToast("Seluruh pesan chat dibersihkan", "success");
        } catch {
          addToast("Gagal membersihkan semua chat", "error");
        }
      },
    });
  };

  return (
    <div data-testid="panel-chats" className="flex flex-col h-full gap-3 select-none">
      <div className="flex items-center justify-between pb-2.5 border-b border-[#1E2736]">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-200">Moderasi Chat Langsung</span>
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            ({chatMessages.length})
          </span>
        </div>

        <ActionButton
          variant="danger"
          size="sm"
          data-testid="btn-clear-all-chats"
          onClick={handleClearAllChats}
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Bersihkan Semua</span>
        </ActionButton>
      </div>

      <div data-testid="chat-feed" className="flex-1 overflow-y-auto flex flex-col gap-2 pr-0.5">
        {chatMessages.length === 0 ? (
          <div className="my-auto py-4">
            <EmptyState
              compact
              icon={<MessageSquare className="w-5 h-5" />}
              title="Belum ada pesan chat"
              description="Pesan dari penonton tiket akan tampil secara langsung di panel moderasi ini."
            />
          </div>
        ) : (
          chatMessages.map((chat) => {
            const timeStr = chat.timestamp
              ? new Date(chat.timestamp * 1000).toLocaleTimeString("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })
              : "";

            return (
              <div
                key={chat.id}
                data-testid={`chat-card-${chat.id}`}
                className="p-3 rounded-xl bg-[#161D29] border border-[#273244] flex items-start justify-between gap-3 hover:border-[#384760] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-xs text-amber-400 truncate">
                      {chat.sender}
                    </span>
                    {timeStr && (
                      <span className="text-[10px] font-mono tabular-nums text-slate-500">
                        {timeStr}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-200 break-words leading-relaxed">
                    {chat.message}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-testid={`clear-user-chats-${chat.id}`}
                    onClick={() => handleClearUserChats(chat.sender)}
                    className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 transition-colors cursor-pointer"
                    title={`Hapus semua pesan dari ${chat.sender}`}
                    aria-label={`Hapus semua pesan dari ${chat.sender}`}
                  >
                    <UserX className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    data-testid={`delete-chat-${chat.id}`}
                    onClick={() => handleDeleteMessage(chat.id)}
                    className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer"
                    title="Hapus pesan ini"
                    aria-label="Hapus pesan ini"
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
