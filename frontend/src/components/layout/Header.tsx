import React from "react";
import { LogOut } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { requestLogout } from "../../utils/dialog";
import { AppTopBar } from "./AppTopBar";
import { IconButton } from "../ui/Primitives";

const RACE_STATE_MAP = {
  Racing: { label: "Racing", tone: "green" as const },
  Finished: { label: "Finished", tone: "red" as const },
  PreRace: { label: "Pre-Race", tone: "amber" as const },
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
      className="ml-14"
      showAdminNav
      connectionStatus={connectionStatus}
      raceStateLabel={stateInfo.label}
      raceStateTone={stateInfo.tone}
      leaderLap={leaderLap}
      totalLaps={totalLaps}
      extraMeta={
        <>
          <span className="text-[#2A3242]" aria-hidden="true">/</span>
          <span data-testid="online-badge" className="font-mono text-[11px] text-[#94A3B8]">
            <strong className="text-[#F1F5F9]">{totalOnline}</strong> LIVE
          </span>
          <span className="text-[#2A3242]" aria-hidden="true">/</span>
          <span data-testid="pit-badge" className="font-mono text-[11px] text-[#94A3B8]">
            PIT{" "}
            <strong className={pitDrivers.length > 0 ? "text-amber-400" : "text-[#64748B] font-normal"}>
              {pitDrivers.length > 0 ? pitDrivers.join(", ") : "—"}
            </strong>
          </span>
        </>
      }
      rightSlot={
        <div className="flex items-center gap-2">
          {currentUser?.username && (
            <span className="hidden sm:inline font-mono text-[11px] text-[#94A3B8] truncate max-w-[110px]">
              {currentUser.username}
            </span>
          )}
          <IconButton
            label="Sign out"
            variant="danger"
            onClick={requestLogout}
          >
            <LogOut strokeWidth={1.75} className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      }
    />
  );
};
