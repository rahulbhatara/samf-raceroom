import React from "react";
import { TicketPlus, Trash2, Layers, Copy, ExternalLink, Ticket } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { ActionButton, EmptyState } from "../ui/Primitives";

export const SpectatorPanel: React.FC = () => {
  const spectators = useRaceStore((s) => s.spectators);
  const setSpectators = useRaceStore((s) => s.setSpectators);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const addToast = useRaceStore((s) => s.addToast);

  const handleDeleteTicket = (id: number, name: string) => {
    requestConfirmation({
      title: `Cabut Tiket "${name}"?`,
      message: `Cabut akses tiket penonton untuk "${name}"?`,
      confirmText: "Cabut Tiket",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteSpectator(id);
          const fresh = useRaceStore.getState().spectators.filter((s) => s.id !== id);
          setSpectators(fresh);
          addToast(`Tiket untuk ${name} telah dicabut.`, "info");
        } catch {
          addToast("Gagal mencabut tiket.", "error");
        }
      },
    });
  };

  const handleCopyToken = (token: string) => {
    navigator.clipboard
      .writeText(token)
      .then(() => addToast(`Token "${token}" disalin.`, "success"))
      .catch(() => addToast("Gagal menyalin token.", "error"));
  };

  const handleCopyLink = (name: string, token: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const encodedToken = encodeURIComponent(token);
    const url = name
      ? `${origin}/scoreboard?name=${encodeURIComponent(name)}&token=${encodedToken}`
      : `${origin}/scoreboard?token=${encodedToken}`;
    navigator.clipboard
      .writeText(url)
      .then(() => addToast("Tautan penonton berhasil disalin.", "success"))
      .catch(() => addToast("Gagal menyalin tautan penonton.", "error"));
  };

  return (
    <div data-testid="panel-spectators" className="flex flex-col h-full gap-4 select-none">
      {/* Top Actions */}
      <div className="flex gap-2">
        <ActionButton
          data-testid="btn-show-add-spectator"
          variant="primary"
          size="md"
          fullWidth
          onClick={() => setActiveModal("addSpectator")}
        >
          <TicketPlus className="w-4 h-4" />
          <span>Buat Tiket</span>
        </ActionButton>

        <ActionButton
          data-testid="btn-show-batch-spectator"
          variant="secondary"
          size="md"
          onClick={() => setActiveModal("batchSpectator")}
          title="Buat banyak tiket sekaligus"
        >
          <Layers className="w-4 h-4 text-amber-400" />
          <span>Massal</span>
        </ActionButton>
      </div>

      {/* Tickets List */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
          <span className="font-medium">Tiket Penonton Aktif</span>
          <span className="font-mono tabular-nums">{spectators.length}</span>
        </div>

        <div
          data-testid="spectator-tickets-list"
          className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1"
        >
          {spectators.length === 0 ? (
            <EmptyState
              compact
              icon={<Ticket className="w-5 h-5" />}
              title="Belum ada tiket penonton"
              description="Buat token akses tunggal atau massal agar penonton dapat membuka live scoreboard."
            />
          ) : (
            spectators.map((ticket) => {
              const accentColor = ticket.color || "#F59E0B";
              const isClaimed = Boolean(ticket.name && ticket.name.trim());

              return (
                <div
                  key={ticket.id}
                  data-testid={`spectator-row-${ticket.id}`}
                  className="p-3 rounded-xl bg-[#11161F] border border-[#1E2736] flex items-center justify-between gap-2.5 hover:border-[#2C384D] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: accentColor }}
                      />
                      <span className="font-mono font-bold text-xs text-[#F3F6FA] tracking-wide truncate">
                        {ticket.token}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 truncate">
                      {isClaimed ? `Diklaim: ${ticket.name}` : "Belum diklaim"}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyToken(ticket.token)}
                      data-testid={`copy-token-${ticket.id}`}
                      aria-label={`Salin token ${ticket.token}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161D29] transition-colors cursor-pointer"
                      title="Salin token"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyLink(ticket.name, ticket.token)}
                      data-testid={`copy-link-${ticket.id}`}
                      aria-label={`Salin tautan ${ticket.token}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 transition-colors cursor-pointer"
                      title="Salin tautan"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      data-testid={`delete-spectator-${ticket.id}`}
                      aria-label={`Cabut tiket ${ticket.token}`}
                      onClick={() => handleDeleteTicket(ticket.id, ticket.name || ticket.token)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      title="Cabut tiket"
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
    </div>
  );
};
