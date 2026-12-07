import React from "react";
import { Users, Flag, Ticket, ClipboardList, MessageSquare, Timer, Shield, LogOut, Tv } from "lucide-react";
import { useRaceStore, type ActivePanelType } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestLogout } from "../../utils/dialog";

interface SidebarItem {
  id: NonNullable<ActivePanelType>;
  label: string;
  icon: React.ElementType;
  title: string;
}

const OPERATIONS_ITEMS: SidebarItem[] = [
  { id: "race", label: "Session", icon: Flag, title: "Race Session" },
  { id: "endurance", label: "WEC", icon: Timer, title: "WEC Endurance" },
  { id: "teams", label: "Teams", icon: Shield, title: "Teams & Liveries" },
];

const ADMIN_ITEMS: SidebarItem[] = [
  { id: "users", label: "Users", icon: Users, title: "Operators & Accounts" },
  { id: "spectators", label: "Tickets", icon: Ticket, title: "Spectator Tickets" },
  { id: "log", label: "Logs", icon: ClipboardList, title: "Event Logs" },
  { id: "chats", label: "Chat", icon: MessageSquare, title: "Chat Moderation" },
];

export const Sidebar: React.FC = () => {
  const activePanel = useRaceStore((s) => s.activePanel);
  const setActivePanel = useRaceStore((s) => s.setActivePanel);
  const setUsers = useRaceStore((s) => s.setUsers);
  const setSpectators = useRaceStore((s) => s.setSpectators);
  const setTeams = useRaceStore((s) => s.setTeams);
  const setChatHistory = useRaceStore((s) => s.setChatHistory);
  const setCurrentRoute = useRaceStore((s) => s.setCurrentRoute);

  const handleOpenDirector = () => {
    setActivePanel(null);
    setCurrentRoute("director");
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", "/director");
    }
  };

  const handleToggle = async (panelId: NonNullable<ActivePanelType>) => {
    if (activePanel === panelId) {
      setActivePanel(null);
      return;
    }

    setActivePanel(panelId);

    try {
      if (panelId === "users") setUsers(await api.getUsers());
      else if (panelId === "spectators") setSpectators(await api.getSpectators());
      else if (panelId === "teams") setTeams(await api.getTeams());
      else if (panelId === "chats") setChatHistory(await api.getChats());
    } catch {
      // Network errors surfaced cleanly via panels/toasts
    }
  };

  const renderItem = (item: SidebarItem) => {
    const Icon = item.icon;
    const isActive = activePanel === item.id;
    return (
      <button
        key={item.id}
        type="button"
        data-panel={item.id}
        onClick={() => handleToggle(item.id)}
        title={item.title}
        aria-label={item.title}
        aria-pressed={isActive}
        className={`flex flex-col items-center justify-center py-2 px-1 rounded-md transition-colors w-full cursor-pointer border focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
          isActive
            ? "bg-amber-500/15 text-amber-400 border-amber-500/40"
            : "text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#171C26] border-transparent"
        }`}
      >
        <Icon strokeWidth={1.75} className="w-4 h-4" />
        <span className="text-[9px] font-medium mt-1 whitespace-nowrap">{item.label}</span>
      </button>
    );
  };

  return (
    <aside
      data-testid="sidebar"
      aria-label="Control rail"
      className="fixed left-0 top-0 bottom-0 w-14 bg-[#0D1015] border-r border-[#1E2430] z-40 flex flex-col items-center py-2.5 select-none"
    >
      {/* Operations Group */}
      <div className="flex flex-col gap-1 w-full px-1">
        {OPERATIONS_ITEMS.map(renderItem)}

        <button
          type="button"
          data-testid="nav-director"
          onClick={handleOpenDirector}
          title="Broadcast Director"
          aria-label="Broadcast Director"
          className="flex flex-col items-center justify-center py-2 px-1 rounded-md transition-colors w-full cursor-pointer border border-transparent text-[#94A3B8] hover:text-amber-400 hover:bg-[#171C26] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
        >
          <Tv strokeWidth={1.75} className="w-4 h-4" />
          <span className="text-[9px] font-medium mt-1 whitespace-nowrap">OBS</span>
        </button>
      </div>

      <div className="w-7 h-px bg-[#1E2430] my-2" />

      {/* Admin Group */}
      <div className="flex flex-col gap-1 w-full px-1">
        {ADMIN_ITEMS.map(renderItem)}
      </div>

      {/* Bottom Sign Out */}
      <div className="mt-auto w-full px-1 pt-2 border-t border-[#1E2430]">
        <button
          type="button"
          onClick={requestLogout}
          data-testid="logout-btn"
          title="Sign out"
          aria-label="Sign out"
          className="flex items-center justify-center p-2 rounded-md text-[#94A3B8] hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/30 transition-colors w-full cursor-pointer"
        >
          <LogOut strokeWidth={1.75} className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
};
