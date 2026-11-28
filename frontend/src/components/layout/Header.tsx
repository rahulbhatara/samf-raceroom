import React from "react";
import { Radio } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";

export const Header: React.FC = () => {
  const connectionStatus = useRaceStore((s) => s.connectionStatus);
  const onlineUsers = useRaceStore((s) => s.onlineUsers);
  const onlineAdmins = useRaceStore((s) => s.onlineAdmins);
  const raceState = useRaceStore((s) => s.raceState);
  const leaderLap = useRaceStore((s) => s.leaderLap);
  const totalLaps = useRaceStore((s) => s.totalLaps);
  const scoreboard = useRaceStore((s) => s.scoreboard);

  const totalOnline = onlineUsers.length + onlineAdmins.length;

  const pitDrivers = scoreboard
    .filter((item) => item.is_in_pit)
    .map((item) => `#${item.car_number}`);

  const getStatusColor = () => {
    switch (connectionStatus) {
      case "connected":
        return "bg-emerald-500/15 text-emerald-400 border-emerald-500/40";
      case "reconnecting":
        return "bg-amber-500/15 text-amber-400 border-amber-500/40";
      case "disconnected":
      default:
        return "bg-red-500/15 text-red-400 border-red-500/40";
    }
  };

  const getRaceStateBadge = () => {
    switch (raceState) {
      case "Racing":
        return "bg-emerald-500/15 text-emerald-400 border-emerald-500/40";
      case "Finished":
        return "bg-red-500/15 text-red-400 border-red-500/40";
      case "PreRace":
      default:
        return "bg-amber-500/15 text-amber-400 border-amber-500/40";
    }
  };

  return (
    <header
      data-testid="header"
      className="bg-zinc-950/85 backdrop-blur-md border-b border-zinc-800/80 px-6 py-3 flex items-center justify-center sticky top-0 z-30 select-none ml-16"
    >
      {/* Center: Technical Badges */}
      <div className="flex items-center gap-2">
        {/* WS Connection Badge */}
        <div
          data-testid="connection-badge"
          className={`flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-f1 border ${getStatusColor()}`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              connectionStatus === "connected"
                ? "bg-emerald-400"
                : connectionStatus === "reconnecting"
                ? "bg-amber-400 animate-pulse"
                : "bg-red-400"
            }`}
          />
          <Radio className="w-3 h-3" />
          <span className="capitalize font-medium">{connectionStatus}</span>
        </div>

        {/* Online Users Badge */}
        <div
          data-testid="online-badge"
          className="flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-f1 border bg-zinc-900/80 border-zinc-800 text-zinc-300"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span className="font-f1-bold text-zinc-100">{totalOnline}</span>
          <span className="text-zinc-500">Online</span>
        </div>

        {/* Race State Badge */}
        <div
          data-testid="race-state-badge"
          className={`flex items-center h-7 px-2.5 rounded-md text-xs font-f1-bold tracking-wider uppercase border ${getRaceStateBadge()}`}
        >
          {raceState === "PreRace" ? "PRE-RACE" : raceState}
        </div>

        {/* Lap Counter */}
        <div
          data-testid="lap-badge"
          className="flex items-center h-7 px-2.5 rounded-md text-xs font-f1-bold bg-zinc-900/80 border border-zinc-800 text-zinc-200"
        >
          LAP {leaderLap}/{totalLaps}
        </div>

        {/* Pit Status */}
        <div
          data-testid="pit-badge"
          className="flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-f1 border bg-zinc-900/80 border-zinc-800 text-zinc-300"
        >
          <span className="text-zinc-500">Pit:</span>
          <span className="font-f1-bold text-zinc-200">
            {pitDrivers.length > 0 ? pitDrivers.join(", ") : "None"}
          </span>
        </div>
      </div>
    </header>
  );
};

