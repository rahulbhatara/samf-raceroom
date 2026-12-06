import React from "react";
import { LogOut } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { requestLogout } from "../../utils/dialog";
import { AppTopBar } from "./AppTopBar";
import { ActionButton } from "../ui/Primitives";

const RACE_STATE_MAP = {
  Racing: { label: "Balapan", tone: "green" as const },
  Finished: { label: "Selesai", tone: "red" as const },
  PreRace: { label: "Pra-Balap", tone: "amber" as const },
};

export const Header: React.FC = () => {
  const connectionStatus = useRaceStore((s) => s.connectionStatus);
  const onlineUsers = useRaceStore((s) => s.onlineUsers);
  const onlineAdmins = useRaceStore((s) => s.onlineAdmins);
  const raceState = useRaceStore((s) => s.raceState);
  const leaderLap = useRaceStore((s) => s.leaderLap);
  const totalLaps = useRaceStore((s) => s.totalLaps);
  const inPitDrivers = useRaceStore((s) => s.inPitDrivers);
  const currentUser = useRaceStore((s) => s.currentUser);

  const totalOnline = onlineUsers.length + onlineAdmins.length;
  const pitDrivers = inPitDrivers.map((num) => `#${num}`);
  const stateInfo = RACE_STATE_MAP[raceState] || RACE_STATE_MAP.PreRace;

  return (
    <AppTopBar
      activeView="dashboard"
      testId="header"
      className="ml-16"
      showAdminNav
      connectionStatus={connectionStatus}
      raceStateLabel={stateInfo.label}
      raceStateTone={stateInfo.tone}
      leaderLap={leaderLap}
      totalLaps={totalLaps}
      extraMeta={
        <>
          <span className="text-slate-700" aria-hidden="true">/</span>
          <span data-testid="online-badge" className="text-slate-400">
            <strong className="text-slate-100 font-mono">{totalOnline}</strong> Aktif
          </span>
          <span className="text-slate-700" aria-hidden="true">/</span>
          <span data-testid="pit-badge" className="text-slate-400">
            PIT:{" "}
            <strong className={pitDrivers.length > 0 ? "text-amber-400 font-mono" : "text-slate-300 font-normal"}>
              {pitDrivers.length > 0 ? pitDrivers.join(", ") : "Kosong"}
            </strong>
          </span>
        </>
      }
      rightSlot={
        <div className="flex items-center gap-2">
          {currentUser?.username && (
            <span className="hidden sm:inline text-xs text-slate-400 truncate max-w-[120px]">
              {currentUser.username}
            </span>
          )}
          <ActionButton
            variant="ghost"
            size="sm"
            onClick={requestLogout}
            aria-label="Keluar"
            title="Keluar"
            className="text-slate-400 hover:text-red-400 hover:bg-red-500/10"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </ActionButton>
        </div>
      }
    />
  );
};
