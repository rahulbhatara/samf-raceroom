import React from "react";
import { X } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { IconButton } from "../ui/Primitives";
import { UserManagementPanel } from "./UserManagementPanel";
import { RaceSessionPanel } from "./RaceSessionPanel";
import { SpectatorPanel } from "./SpectatorPanel";
import { EventLogPanel } from "./EventLogPanel";
import { ChatModerationPanel } from "./ChatModerationPanel";
import { EndurancePanel } from "./EndurancePanel";
import { TeamManagementPanel } from "./TeamManagementPanel";

const PANEL_TITLES: Record<string, string> = {
  users: "Users",
  race: "Session",
  teams: "Teams",
  spectators: "Tickets",
  log: "Logs",
  chats: "Chat",
  endurance: "WEC",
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
        className="fixed inset-0 bg-black/65 z-40 transition-opacity"
      />

      <aside
        data-testid="slide-panel-container"
        aria-label={title}
        className="fixed left-14 top-0 bottom-0 w-80 md:w-96 bg-[#0D1015] border-r border-[#1E2430] z-50 flex flex-col animate-fade-in"
      >
        <div className="h-12 flex items-center justify-between px-4 border-b border-[#1E2430] shrink-0">
          <h2 className="font-orbitron font-bold text-xs tracking-wider uppercase text-[#F1F5F9] truncate">
            {title}
          </h2>
          <IconButton
            size="sm"
            variant="ghost"
            label="Close panel"
            data-testid="slide-panel-close"
            onClick={() => setActivePanel(null)}
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        </div>

        <div className="flex-1 overflow-hidden p-3.5">{renderContent()}</div>
      </aside>
    </>
  );
};
