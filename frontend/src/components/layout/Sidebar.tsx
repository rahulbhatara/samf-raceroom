import React from "react";
import { Users, Flag, Ticket, ClipboardList, MessageSquare, Timer, Shield, LogOut, Tv } from "lucide-react";
import { useRaceStore, type ActivePanelType } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";

interface SidebarItem {
  id: NonNullable<ActivePanelType>;
  label: string;
  icon: React.ElementType;
  title: string;
}

export const Sidebar: React.FC = () => {
  const activePanel = useRaceStore((s) => s.activePanel);
  const setActivePanel = useRaceStore((s) => s.setActivePanel);
  const setUsers = useRaceStore((s) => s.setUsers);
  const setSpectators = useRaceStore((s) => s.setSpectators);
  const setTeams = useRaceStore((s) => s.setTeams);
  const setChatHistory = useRaceStore((s) => s.setChatHistory);
  const setCurrentRoute = useRaceStore((s) => s.setCurrentRoute);
  const setIsAuthenticated = useRaceStore((s) => s.setIsAuthenticated);
  const setCurrentUser = useRaceStore((s) => s.setCurrentUser);

  const handleLogout = () => {
    requestConfirmation({
      title: "LOGOUT?",
      message: "Are you sure you want to logout?",
      confirmText: "LOGOUT",
      variant: "warning",
      onConfirm: async () => {
        try {
          await api.logout();
        } catch {
          // Continue redirect even if network error
        }
        setIsAuthenticated(false);
        setCurrentUser(null);
        setCurrentRoute("login");
        if (typeof window !== "undefined") {
          window.history.pushState(null, "", "/login");
        }
      },
    });
  };

  const handleOpenDirector = () => {
    setActivePanel(null);
    setCurrentRoute("director");
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", "/director");
    }
  };

  const items: SidebarItem[] = [
    { id: "users", label: "Users", icon: Users, title: "User Management" },
    { id: "race", label: "Race", icon: Flag, title: "Race Session" },
    { id: "teams", label: "Teams", icon: Shield, title: "Team & Livery Management" },
    { id: "endurance", label: "WEC", icon: Timer, title: "WEC Endurance Management" },
    { id: "spectators", label: "Spect", icon: Ticket, title: "Spectator Management" },
    { id: "log", label: "Log", icon: ClipboardList, title: "Event Log" },
    { id: "chats", label: "Chats", icon: MessageSquare, title: "Chat Moderation" },
  ];

  const handleToggle = async (panelId: NonNullable<ActivePanelType>) => {
    if (activePanel === panelId) {
      setActivePanel(null);
      return;
    }

    setActivePanel(panelId);

    // Fetch initial data when opening panels
    try {
      if (panelId === "users") {
        const users = await api.getUsers();
        setUsers(users);
      } else if (panelId === "spectators") {
        const specs = await api.getSpectators();
        setSpectators(specs);
      } else if (panelId === "teams") {
        const teams = await api.getTeams();
        setTeams(teams);
      } else if (panelId === "chats") {
        const chats = await api.getChats();
        setChatHistory(chats);
      }
    } catch {
      // Ignored network failures handled by store toasts
    }
  };

  return (
    <aside
      data-testid="sidebar"
      className="fixed left-0 top-0 bottom-0 w-16 bg-zinc-950/90 backdrop-blur-md border-r border-zinc-800/80 z-40 flex flex-col items-center py-4 select-none"
    >
      {/* Nav Buttons */}
      <div className="flex flex-col gap-3 w-full px-2">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activePanel === item.id;
          return (
            <React.Fragment key={item.id}>
              <button
                data-panel={item.id}
                onClick={() => handleToggle(item.id)}
                title={item.title}
                className={`relative flex flex-col items-center justify-center p-2 rounded-md transition-colors group w-full cursor-pointer ${
                  isActive
                    ? "bg-zinc-800 text-zinc-100 border border-zinc-700"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent"
                }`}
              >
                <Icon className="w-4 h-4 transition-transform duration-150 group-hover:scale-105" />
                <span className="text-[10px] font-medium tracking-tight mt-1 font-sans">{item.label}</span>
              </button>
              {item.id === "race" && (
                <button
                  data-testid="nav-director"
                  onClick={handleOpenDirector}
                  title="OBS Broadcast Director (/director)"
                  className="relative flex flex-col items-center justify-center p-2 rounded-md transition-colors group w-full cursor-pointer text-zinc-400 hover:text-purple-300 hover:bg-zinc-800/50 border border-transparent"
                >
                  <Tv className="w-4 h-4 transition-transform duration-150 group-hover:scale-105 text-purple-400" />
                  <span className="text-[10px] font-medium tracking-tight mt-1 font-sans">OBS</span>
                </button>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Bottom Actions: Logout Button (icon-only, no text) */}
      <div className="mt-auto w-full px-2 pt-3 border-t border-zinc-800/60 flex flex-col items-center">
        <button
          onClick={handleLogout}
          data-testid="logout-btn"
          title="Logout"
          className="flex items-center justify-center p-2.5 rounded-md text-zinc-400 hover:text-red-400 hover:bg-red-500/10 hover:border-red-500/30 border border-transparent transition-colors group w-full cursor-pointer"
        >
          <LogOut className="w-4 h-4 transition-transform duration-150 group-hover:scale-110" />
        </button>
      </div>
    </aside>
  );
};

