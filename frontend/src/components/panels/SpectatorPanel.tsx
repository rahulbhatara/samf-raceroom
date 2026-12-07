import React from "react";
import { TicketPlus, Trash2, Layers, Copy, Link2, Ticket } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { ActionButton, EmptyState, IconButton } from "../ui/Primitives";

export const SpectatorPanel: React.FC = () => {
  const spectators = useRaceStore((s) => s.spectators);
  const setSpectators = useRaceStore((s) => s.setSpectators);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const addToast = useRaceStore((s) => s.addToast);

  const handleDeleteTicket = (id: number, name: string) => {
    requestConfirmation({
      title: `Revoke "${name}"?`,
      message: `Revoke spectator ticket access for "${name}"?`,
      confirmText: "Revoke",
      cancelText: "Cancel",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteSpectator(id);
          const fresh = useRaceStore.getState().spectators.filter((s) => s.id !== id);
          setSpectators(fresh);
          addToast(`Revoked ticket for ${name}`, "info");
        } catch {
          addToast("Failed to revoke ticket", "error");
        }
      },
    });
  };

  const handleCopyToken = (token: string) => {
    navigator.clipboard
      .writeText(token)
      .then(() => addToast(`Copied "${token}"`, "success"))
      .catch(() => addToast("Clipboard copy failed", "error"));
  };

  const handleCopyLink = (name: string, token: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const encodedToken = encodeURIComponent(token);
    const url = name
      ? `${origin}/scoreboard?name=${encodeURIComponent(name)}&token=${encodedToken}`
      : `${origin}/scoreboard?token=${encodedToken}`;
    navigator.clipboard
      .writeText(url)
      .then(() => addToast("Spectator link copied", "success"))
      .catch(() => addToast("Clipboard copy failed", "error"));
  };

  return (
    <div data-testid="panel-spectators" className="flex flex-col h-full gap-3.5 select-none">
      {/* Top Actions */}
      <div className="flex gap-1.5">
        <ActionButton
          data-testid="btn-show-add-spectator"
          variant="primary"
          size="md"
          fullWidth
          onClick={() => setActiveModal("addSpectator")}
        >
          <TicketPlus className="w-4 h-4" strokeWidth={1.75} />
          <span>New Ticket</span>
        </ActionButton>

        <ActionButton
          data-testid="btn-show-batch-spectator"
          variant="secondary"
          size="md"
          onClick={() => setActiveModal("batchSpectator")}
          title="Batch create tickets"
        >
          <Layers className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
          <span>Batch</span>
        </ActionButton>
      </div>

      {/* Tickets List */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
          <span className="font-medium">Active Tickets</span>
          <span className="font-mono tabular-nums">{spectators.length}</span>
        </div>

        <div
          data-testid="spectator-tickets-list"
          className="flex-1 overflow-y-auto flex flex-col gap-1.5 pr-0.5"
        >
          {spectators.length === 0 ? (
            <EmptyState
              compact
              icon={<Ticket className="w-5 h-5" strokeWidth={1.75} />}
              title="No tickets"
            />
          ) : (
            spectators.map((ticket) => {
              const accentColor = ticket.color || "#F59E0B";
              const isClaimed = Boolean(ticket.name && ticket.name.trim());

              return (
                <div
                  key={ticket.id}
                  data-testid={`spectator-row-${ticket.id}`}
                  className="p-2.5 rounded-md bg-[#11151C] border border-[#1E2430] flex items-center justify-between gap-2 hover:border-[#2A3242] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: accentColor }}
                      />
                      <span className="font-mono font-semibold text-xs text-[#F1F5F9] tracking-wide truncate tabular-nums">
                        {ticket.token}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {isClaimed ? `Claimed: ${ticket.name}` : "Unclaimed"}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <IconButton
                      size="xs"
                      variant="ghost"
                      label={`Copy token ${ticket.token}`}
                      data-testid={`copy-token-${ticket.id}`}
                      onClick={() => handleCopyToken(ticket.token)}
                    >
                      <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>

                    <IconButton
                      size="xs"
                      variant="ghost"
                      label={`Copy link for ${ticket.token}`}
                      data-testid={`copy-link-${ticket.id}`}
                      onClick={() => handleCopyLink(ticket.name, ticket.token)}
                      className="hover:text-amber-400"
                    >
                      <Link2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>

                    <IconButton
                      size="xs"
                      variant="danger"
                      label={`Revoke ticket ${ticket.token}`}
                      data-testid={`delete-spectator-${ticket.id}`}
                      onClick={() => handleDeleteTicket(ticket.id, ticket.name || ticket.token)}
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
    </div>
  );
};
