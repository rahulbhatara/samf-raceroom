import React from "react";
import { TicketPlus, Trash2, Sparkles, Copy, ExternalLink } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";

export const SpectatorPanel: React.FC = () => {
  const spectators = useRaceStore((s) => s.spectators);
  const setSpectators = useRaceStore((s) => s.setSpectators);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const addToast = useRaceStore((s) => s.addToast);

  const handleDeleteTicket = (id: number, name: string) => {
    requestConfirmation({
      title: `REVOKE TICKET FOR "${name}"?`,
      message: `Revoke spectator ticket for "${name}"?`,
      confirmText: "REVOKE",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteSpectator(id);
          const fresh = useRaceStore.getState().spectators.filter((s) => s.id !== id);
          setSpectators(fresh);
          addToast(`Ticket for ${name} revoked`, "info");
        } catch {
          addToast("Failed to revoke ticket", "error");
        }
      },
    });
  };

  const handleCopyToken = (token: string) => {
    navigator.clipboard
      .writeText(token)
      .then(() => addToast(`Token "${token}" copied`, "success"))
      .catch(() => addToast("Failed to copy token", "error"));
  };

  const handleCopyLink = (name: string, token: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const encodedToken = encodeURIComponent(token);
    const url = name
      ? `${origin}/scoreboard?name=${encodeURIComponent(name)}&token=${encodedToken}`
      : `${origin}/scoreboard?token=${encodedToken}`;
    navigator.clipboard
      .writeText(url)
      .then(() => addToast("Spectator live link copied", "success"))
      .catch(() => addToast("Failed to copy spectator link", "error"));
  };

  return (
    <div data-testid="panel-spectators" className="flex flex-col h-full gap-5 select-none">
      {/* Top Actions: Single + Batch */}
      <div className="flex gap-2">
        <button
          data-testid="btn-show-add-spectator"
          onClick={() => setActiveModal("addSpectator")}
          className="flex-1 py-3 px-3 rounded-xl text-xs font-bold font-orbitron tracking-wider bg-amber-500 text-black hover:bg-amber-400 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 shadow-[0_0_15px_rgba(245,158,11,0.25)] cursor-pointer"
        >
          <TicketPlus className="w-4 h-4" />
          <span>GENERATE TICKET</span>
        </button>

        <button
          data-testid="btn-show-batch-spectator"
          onClick={() => setActiveModal("batchSpectator")}
          className="py-3 px-3.5 rounded-xl text-xs font-bold font-orbitron tracking-wider bg-zinc-900 text-amber-400 border border-zinc-700 hover:bg-zinc-800 hover:border-amber-500/50 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          title="Batch Generate Spectator Passes"
        >
          <Sparkles className="w-4 h-4" />
          <span>BATCH</span>
        </button>
      </div>

      {/* Tickets List */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between text-[11px] font-orbitron font-semibold text-zinc-400 tracking-wider mb-2">
          <span>ACTIVE SPECTATOR TICKETS</span>
          <span className="font-mono text-zinc-500">({spectators.length})</span>
        </div>

        <div
          data-testid="spectator-tickets-list"
          className="flex-1 overflow-y-auto flex flex-col gap-2.5 pr-1"
        >
          {spectators.length === 0 ? (
            <div className="text-center py-8 text-zinc-500 text-xs">
              No active spectator tickets
            </div>
          ) : (
            spectators.map((ticket) => {
              const accentColor = ticket.color || "#F59E0B";
              const isClaimed = Boolean(ticket.name && ticket.name.trim());

              return (
                <div
                  key={ticket.id}
                  data-testid={`spectator-row-${ticket.id}`}
                  style={{ borderLeftColor: accentColor }}
                  className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800/80 border-l-4 flex items-center justify-between gap-3 hover:border-zinc-700 transition-colors group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-zinc-100 tracking-wider">
                        {ticket.token}
                      </span>
                      {isClaimed ? (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold truncate max-w-[120px]">
                          {ticket.name}
                        </span>
                      ) : (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          Unclaimed
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
                      {isClaimed ? `Claimed by player: ${ticket.name}` : "Free to use by any in-game player"}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleCopyToken(ticket.token)}
                      data-testid={`copy-token-${ticket.id}`}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Copy Token"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => handleCopyLink(ticket.name, ticket.token)}
                      data-testid={`copy-link-${ticket.id}`}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-amber-400 hover:bg-amber-500/10 transition-colors cursor-pointer"
                      title="Copy Spectator Link"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>

                    <button
                      data-testid={`delete-spectator-${ticket.id}`}
                      onClick={() => handleDeleteTicket(ticket.id, ticket.name || ticket.token)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      title="Revoke Ticket"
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

