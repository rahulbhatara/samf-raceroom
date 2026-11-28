import React, { useEffect } from "react";
import { Sidebar } from "../layout/Sidebar";
import { Header } from "../layout/Header";
import { FlagPreviewBar } from "../flags/FlagPreviewBar";
import { FlagControlPanel } from "../flags/FlagControlPanel";
import { DriverGrid } from "../drivers/DriverGrid";
import { PenaltyPanel } from "../penalties/PenaltyPanel";
import { SlidePanel } from "../panels/SlidePanel";
import { AddUserModal } from "../modals/AddUserModal";
import { DriverModal } from "../modals/DriverModal";
import { AddSpectatorModal } from "../modals/AddSpectatorModal";
import { BatchSpectatorModal } from "../modals/BatchSpectatorModal";
import { ConfirmModal } from "../modals/ConfirmModal";
import { ToastContainer } from "../common/Toast";
import { raceWebSocket } from "../../services/websocket";
import { api } from "../../services/api";
import { useRaceStore } from "../../stores/raceStore";

export const AdminDashboard: React.FC = () => {
  const setRaceData = useRaceStore((s) => s.setRaceData);
  const setUsers = useRaceStore((s) => s.setUsers);
  const setTeams = useRaceStore((s) => s.setTeams);

  useEffect(() => {
    raceWebSocket.connect();

    const fetchInitialData = async () => {
      try {
        const [raceData, users, teams] = await Promise.all([
          api.getRaceData().catch(() => null),
          api.getUsers().catch(() => null),
          api.getTeams().catch(() => null),
        ]);

        if (raceData) {
          setRaceData(raceData);
        }
        if (users) {
          setUsers(users);
        }
        if (teams) {
          setTeams(teams);
        }
      } catch {
        // Handled silently
      }
    };

    fetchInitialData();

    return () => {
      raceWebSocket.disconnect();
    };
  }, [setRaceData, setUsers, setTeams]);

  return (
    <div className="bg-[#090a0f] min-h-screen text-zinc-100 flex flex-col font-sans selection:bg-amber-500 selection:text-black">
      {/* Fixed Sidebar */}
      <Sidebar />

      {/* Top Header */}
      <Header />

      {/* Main Dashboard Workspace */}
      <main className="ml-16 p-4 sm:p-5 flex-1 flex flex-col w-[calc(100%-4rem)] gap-4">
        {/* Top Operational Strip: Flag Preview Bar + Flag Control Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <FlagPreviewBar />
          <FlagControlPanel />
        </div>

        {/* Main Work Area: Driver Grid (Spacious 67%) + Penalty Panel (33%) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch flex-1">
          <div className="lg:col-span-8 flex flex-col h-full">
            <DriverGrid />
          </div>
          <div className="lg:col-span-4 flex flex-col h-full">
            <PenaltyPanel />
          </div>
        </div>
      </main>

      {/* Slide-out Drawers */}
      <SlidePanel />

      {/* Modals & Dialogs */}
      <AddUserModal />
      <DriverModal />
      <AddSpectatorModal />
      <BatchSpectatorModal />
      <ConfirmModal />

      {/* Floating Notifications */}
      <ToastContainer />
    </div>
  );
};

export default AdminDashboard;