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
  users: "USER MANAGEMENT",
  race: "RACE SESSION",
  teams: "TEAM & LIVERY MANAGEMENT",
  spectators: "SPECTATOR TICKETS",
  log: "EVENT LOG",
  chats: "CHAT MODERATION",
  endurance: "WEC ENDURANCE MANAGEMENT",
};

export const SlidePanel: React.FC = () => {
  const activePanel = useRaceStore((s) => s.activePanel);
  const setActivePanel = useRaceStore((s) => s.setActivePanel);

  if (!activePanel) return null;

  const title = PANEL_TITLES[activePanel] || "PANEL";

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
      {/* Backdrop */}
      <div
        data-testid="panel-backdrop"
        onClick={() => setActivePanel(null)}
        className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 transition-opacity"
      />

      {/* Slide-out drawer */}
      <div
        data-testid="slide-panel-container"
        className="fixed left-16 top-0 bottom-0 w-80 md:w-96 bg-zinc-950/95 border-r border-zinc-800 shadow-2xl z-50 flex flex-col transition-all duration-300 animate-in slide-in-from-left duration-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800/80 bg-zinc-900/40">
          <span className="font-orbitron font-bold text-xs tracking-wider text-zinc-200">
            {title}
          </span>
          <button
            data-testid="slide-panel-close"
            onClick={() => setActivePanel(null)}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden p-5">{renderContent()}</div>
      </div>
    </>
  );
};

