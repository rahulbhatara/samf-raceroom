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
  { id: "race", label: "Sesi", icon: Flag, title: "Pengaturan Sesi Balap" },
  { id: "endurance", label: "WEC", icon: Timer, title: "Manajemen Ketahanan WEC" },
  { id: "teams", label: "Tim", icon: Shield, title: "Manajemen Tim & Livery" },
];

const ADMIN_ITEMS: SidebarItem[] = [
  { id: "users", label: "Akun", icon: Users, title: "Manajemen Operator & Akun" },
  { id: "spectators", label: "Tiket", icon: Ticket, title: "Tiket Penonton" },
  { id: "log", label: "Log", icon: ClipboardList, title: "Catatan Kejadian" },
  { id: "chats", label: "Chat", icon: MessageSquare, title: "Moderasi Obrolan" },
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
        className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg transition-colors w-full cursor-pointer border focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
          isActive
            ? "bg-amber-500/15 text-amber-400 border-amber-500/40"
            : "text-slate-400 hover:text-slate-100 hover:bg-[#161D29] border-transparent"
        }`}
      >
        <Icon className="w-4 h-4" />
        <span className="text-[10px] font-medium mt-1 whitespace-nowrap">{item.label}</span>
      </button>
    );
  };

  return (
    <aside
      data-testid="sidebar"
      aria-label="Panel alat balap"
      className="fixed left-0 top-0 bottom-0 w-16 bg-[#0E131B] border-r border-[#1E2736] z-40 flex flex-col items-center py-3 select-none"
    >
      {/* Primary Operations Group */}
      <div className="flex flex-col gap-1.5 w-full px-1.5">
        {OPERATIONS_ITEMS.map(renderItem)}

        <button
          type="button"
          data-testid="nav-director"
          onClick={handleOpenDirector}
          title="Studio Siaran OBS (/director)"
          aria-label="Studio Siaran OBS"
          className="flex flex-col items-center justify-center py-2 px-1 rounded-lg transition-colors w-full cursor-pointer border border-transparent text-slate-400 hover:text-amber-400 hover:bg-[#161D29] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
        >
          <Tv className="w-4 h-4" />
          <span className="text-[10px] font-medium mt-1 whitespace-nowrap">OBS</span>
        </button>
      </div>

      {/* Divider */}
      <div className="w-8 h-px bg-[#1E2736] my-2.5" />

      {/* Administration Group */}
      <div className="flex flex-col gap-1.5 w-full px-1.5">
        {ADMIN_ITEMS.map(renderItem)}
      </div>

      {/* Bottom Logout */}
      <div className="mt-auto w-full px-1.5 pt-2.5 border-t border-[#1E2736]">
        <button
          type="button"
          onClick={requestLogout}
          data-testid="logout-btn"
          title="Keluar"
          aria-label="Keluar"
          className="flex items-center justify-center p-2.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/30 transition-colors w-full cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
};
