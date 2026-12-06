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
import { raceWebSocket } from "../../services/websocket";
import { api } from "../../services/api";
import { useRaceStore } from "../../stores/raceStore";

export const AdminDashboard: React.FC = () => {
  const setRaceData = useRaceStore((s) => s.setRaceData);
  const setUsers = useRaceStore((s) => s.setUsers);
  const setTeams = useRaceStore((s) => s.setTeams);
  const setTrackName = useRaceStore((s) => s.setTrackName);

  useEffect(() => {
    raceWebSocket.connect();

    let cancelled = false;
    const fetchInitialData = async () => {
      const [raceData, users, teams, trackDef] = await Promise.all([
        api.getRaceData().catch(() => null),
        api.getUsers().catch(() => null),
        api.getTeams().catch(() => null),
        api.getTrackDef().catch(() => null),
      ]);

      if (cancelled) return;
      if (raceData) setRaceData(raceData);
      if (users) setUsers(users);
      if (teams) setTeams(teams);
      if (trackDef?.track_name) setTrackName(trackDef.track_name);
    };

    fetchInitialData();

    return () => {
      cancelled = true;
      raceWebSocket.disconnect();
    };
  }, [setRaceData, setUsers, setTeams, setTrackName]);

  return (
    <div className="bg-[#0A0D12] min-h-screen text-[#F3F6FA] flex flex-col font-sans selection:bg-amber-500 selection:text-black">
      <Sidebar />
      <Header />

      <main className="ml-16 p-4 sm:p-5 flex-1 flex flex-col w-[calc(100%-4rem)] max-w-[1680px] gap-4">
        {/* Top Race Operations Strip: Live Status + Flag Directives */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-5 flex flex-col">
            <FlagPreviewBar />
          </div>
          <div className="xl:col-span-7 flex flex-col">
            <FlagControlPanel />
          </div>
        </div>

        {/* Main Operations Workspace: Roster + Penalty Control */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch flex-1">
          <div className="lg:col-span-8 flex flex-col">
            <DriverGrid />
          </div>
          <div className="lg:col-span-4 flex flex-col">
            <PenaltyPanel />
          </div>
        </div>
      </main>

      <SlidePanel />
      <AddUserModal />
      <DriverModal />
      <AddSpectatorModal />
      <BatchSpectatorModal />
    </div>
  );
};

export default AdminDashboard;