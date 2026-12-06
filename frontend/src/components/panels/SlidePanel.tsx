import React from "react";
import { X } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { UserManagementPanel } from "./UserManagementPanel";
import { RaceSessionPanel } from "./RaceSessionPanel";
import { SpectatorPanel } from "./SpectatorPanel";
import { EventLogPanel } from "./EventLogPanel";
import { ChatModerationPanel } from "./ChatModerationPanel";
import { EndurancePanel } from "./EndurancePanel";
import { TeamManagementPanel } from "./TeamManagementPanel";

const PANEL_TITLES: Record<string, string> = {
  users: "Manajemen Akun & Operator",
  race: "Pengaturan Sesi Balap",
  teams: "Tim & Livery",
  spectators: "Tiket Penonton",
  log: "Catatan Kejadian",
  chats: "Moderasi Obrolan",
  endurance: "Ketahanan WEC",
};

export const SlidePanel: React.FC = () => {
  const activePanel = useRaceStore((s) => s.activePanel);
  const setActivePanel = useRaceStore((s) => s.setActivePanel);

  if (!activePanel) return null;

  const title = PANEL_TITLES[activePanel] || "Panel";

  const renderContent = () => {
    switch (activePanel) {
      case "users":
        return <UserManagementPanel />;
      case "race":
        return <RaceSessionPanel />;
      case "teams":
        return <TeamManagementPanel />;
      case "spectators":
        return <SpectatorPanel />;
      case "log":
        return <EventLogPanel />;
      case "chats":
        return <ChatModerationPanel />;
      case "endurance":
        return <EndurancePanel />;
      default:
        return null;
    }
  };

  return (
    <>
      <div
        data-testid="panel-backdrop"
        onClick={() => setActivePanel(null)}
        className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 transition-opacity"
      />

      <aside
        data-testid="slide-panel-container"
        aria-label={title}
        className="fixed left-16 top-0 bottom-0 w-80 md:w-96 bg-[#0E131B] border-r border-[#1E2736] shadow-2xl z-50 flex flex-col animate-fade-in"
      >
        <div className="h-14 flex items-center justify-between px-5 border-b border-[#1E2736] shrink-0">
          <h2 className="font-orbitron font-bold text-xs tracking-wide text-[#F3F6FA] truncate">
            {title}
          </h2>
          <button
            type="button"
            data-testid="slide-panel-close"
            aria-label="Tutup panel"
            onClick={() => setActivePanel(null)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161D29] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-hidden p-4">{renderContent()}</div>
      </aside>
    </>
  );
};
