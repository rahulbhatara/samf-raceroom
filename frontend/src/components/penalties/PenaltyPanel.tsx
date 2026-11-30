import React, { useMemo, useState } from "react";
import { Gavel, Car, RotateCcw, Zap, Ban } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { filterRosterByMode } from "../../utils/telemetry";

const PRESET_VIOLATIONS = [
  { id: "Track Limits", label: "Track Limits" },
  { id: "Jump Start", label: "Jump Start" },
  { id: "Corner Cutting", label: "Corner Cut" },
  { id: "Illegal Overtake", label: "Illegal OT" },
  { id: "Unsafe Rejoin", label: "Unsafe Rejoin" },
  { id: "Contact", label: "Contact" },
  { id: "Collision", label: "Collision" },
  { id: "Brake Check", label: "Brake Check" },
  { id: "DSQ", label: "DSQ" },
];

const PRESET_TIMES = [3, 5, 10, 15, 20];

export const PenaltyPanel: React.FC = () => {
  const drivers = useRaceStore((s) => s.drivers);
  const sessionMode = useRaceStore((s) => s.sessionMode);
  const enduranceState = useRaceStore((s) => s.enduranceState);
  const selectedDriverNumber = useRaceStore((s) => s.selectedDriverNumber);
  const setSelectedDriverNumber = useRaceStore((s) => s.setSelectedDriverNumber);
  const addToast = useRaceStore((s) => s.addToast);

  const availableDrivers = useMemo(
    () => filterRosterByMode(drivers, sessionMode, enduranceState?.cars),
    [drivers, sessionMode, enduranceState?.cars]
  );

  const selectedDriver = availableDrivers.find((d) => d.number === selectedDriverNumber);

  const [selectedViolation, setSelectedViolation] = useState<string>("");
  const [customViolation, setCustomViolation] = useState<string>("");
  const [selectedTime, setSelectedTime] = useState<number>(0);
  const [customTime, setCustomTime] = useState<string>("");

  const handleSelectViolation = (violation: string) => {
    setSelectedViolation(violation);
    setCustomViolation("");
  };

  const handleSelectTime = (time: number) => {
    setSelectedTime(time);
    setCustomTime("");
  };

  const handleToggleBlackFlag = async () => {
    if (selectedDriverNumber === null) {
      addToast("Select a driver first", "warning");
      return;
    }

    const targetNumber = selectedDriverNumber;
    const nextState = selectedDriver ? !selectedDriver.black_flag : true;
    try {
      await api.setBlackFlag(targetNumber, nextState);
      addToast(
        `Black Flag ${nextState ? "DSQ" : "CLEARED"} for #${targetNumber}`,
        nextState ? "error" : "success"
      );
    } catch {
      addToast("Failed to toggle Black flag", "error");
    }
  };

  const handleGiveBack = async () => {
    if (selectedDriverNumber === null) {
      addToast("Select a driver first", "warning");
      return;
    }

    const targetNumber = selectedDriverNumber;
    try {
      await api.giveBack(targetNumber);
      addToast(`Give Back Warning issued to #${targetNumber}`, "warning");
    } catch {
      addToast("Failed to issue Give Back warning", "error");
    }
  };

  const handleApplyPenalty = async () => {
    if (selectedDriverNumber === null) {
      addToast("Select a driver first", "warning");
      return;
    }

    const violation = selectedViolation || customViolation.trim();
    if (!violation) {
      addToast("Select a violation type", "warning");
      return;
    }

    if (violation === "DSQ") {
      await handleToggleBlackFlag();
      return;
    }

    const targetNumber = selectedDriverNumber;
    const seconds = selectedTime || parseInt(customTime, 10) || 0;

    try {
      await api.applyPenalty(targetNumber, violation, seconds);
      const secText = seconds > 0 ? `+${seconds}s` : "DT";
      addToast(`Penalty: ${violation} ${secText} to #${targetNumber}`, "success");

      // Reset selection
      setSelectedViolation("");
      setCustomViolation("");
      setSelectedTime(0);
      setCustomTime("");
    } catch {
      addToast("Failed to apply penalty", "error");
    }
  };

  return (
    <div
      data-testid="penalty-panel"
      className="bg-zinc-900/75 backdrop-blur-md border border-zinc-800/80 rounded-lg p-4 shadow-sm flex flex-col h-full select-none"
    >
      {/* Header */}
      <div className="border-b border-zinc-800/70 pb-2.5 mb-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Gavel className="w-3.5 h-3.5 text-zinc-400" />
          <h2 className="font-orbitron font-bold text-xs tracking-wider text-zinc-200 uppercase">
            PENALTY CONTROL
          </h2>
        </div>
        {selectedDriver && (
          <span
            data-testid="selected-driver-tag"
            className="text-xs font-mono font-semibold bg-zinc-800 border border-zinc-700 text-zinc-100 px-2.5 py-0.5 rounded-md"
          >
            #{selectedDriver.number} {selectedDriver.name}
          </span>
        )}
      </div>

      {!selectedDriver ? (
        <div className="flex-1 flex flex-col justify-between py-2">
          <div className="flex flex-col items-center justify-center py-6 text-center text-zinc-500">
            <div className="w-10 h-10 rounded-md bg-zinc-950/80 border border-zinc-800 flex items-center justify-center mb-2">
              <Car className="w-5 h-5 text-zinc-600" />
            </div>
            <span className="font-medium text-zinc-300 text-xs">No driver selected</span>
          </div>

          {/* Quick Driver Direct Selector (replaces empty dead space) */}
          {availableDrivers.length > 0 && (
            <div className="border-t border-zinc-800/70 pt-3">
              <div className="text-[10px] font-orbitron font-semibold text-zinc-400 uppercase tracking-wider mb-2">
                QUICK DRIVER SELECTOR
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-55 overflow-y-auto pr-1">
                {availableDrivers.map((d) => (
                  <button
                    key={d.number}
                    onClick={() => setSelectedDriverNumber(d.number)}
                    className="flex items-center justify-between p-2 rounded-md bg-zinc-950/60 border border-zinc-800/80 hover:border-zinc-600 hover:bg-zinc-800/40 text-left transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-xs text-zinc-300 truncate">
                      <strong className="text-zinc-100 mr-1">#{d.number}</strong>
                      {d.name}
                    </span>
                    {d.total_penalty_seconds > 0 && (
                      <span className="text-[10px] font-mono font-bold text-red-400 ml-1">
                        +{d.total_penalty_seconds}s
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3.5 flex-1">
          {/* Flag Controls */}
          <div>
            <div className="text-[10px] font-orbitron font-semibold text-zinc-400 tracking-wider mb-1.5">
              FLAG CONTROLS
            </div>
            <button
              data-testid="btn-black-flag"
              onClick={handleToggleBlackFlag}
              className={`w-full py-2 px-3 rounded-md text-xs font-bold font-orbitron tracking-wider transition-colors border flex items-center justify-center gap-2 cursor-pointer ${
                selectedDriver.black_flag
                  ? "bg-black text-red-500 border-red-500 shadow-sm"
                  : "bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-red-500/50 hover:text-red-400"
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              <span>{selectedDriver.black_flag ? "DSQ (ACTIVE)" : "Black Flag (DSQ)"}</span>
            </button>
          </div>

          {/* Violation Type */}
          <div>
            <div className="text-[10px] font-orbitron font-semibold text-zinc-400 tracking-wider mb-1.5">
              VIOLATION TYPE
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {PRESET_VIOLATIONS.map((item) => {
                const isSelected = selectedViolation === item.id;
                const isDsq = item.id === "DSQ";
                return (
                  <button
                    key={item.id}
                    data-testid={`violation-${item.id}`}
                    onClick={() => handleSelectViolation(item.id)}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors border cursor-pointer ${
                      isSelected
                        ? "bg-amber-500 text-black border-amber-400 font-bold"
                        : isDsq
                        ? "bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-red-500/40 hover:text-red-400"
                        : "bg-zinc-950/80 text-zinc-400 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Custom Violation & Give Back Warning */}
            <div className="flex items-center gap-2 mt-2">
              <button
                data-testid="btn-give-back"
                onClick={handleGiveBack}
                className="py-1.5 px-2.5 rounded-md text-xs font-semibold bg-zinc-950 border border-zinc-800 text-zinc-300 hover:border-amber-500/50 hover:text-amber-400 transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Give Back</span>
              </button>

              <input
                type="text"
                data-testid="input-custom-violation"
                value={customViolation}
                placeholder="Custom violation..."
                onChange={(e) => {
                  setCustomViolation(e.target.value);
                  setSelectedViolation("");
                }}
                className="flex-1 px-2.5 py-1.5 text-xs rounded-md bg-zinc-950 border border-zinc-800 text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-600 transition-colors"
              />
            </div>
          </div>

          {/* Time Penalty */}
          <div>
            <div className="text-[10px] font-orbitron font-semibold text-zinc-400 tracking-wider mb-1.5">
              TIME PENALTY
            </div>
            <div className="flex items-center gap-1.5">
              {PRESET_TIMES.map((seconds) => {
                const isSelected = selectedTime === seconds;
                return (
                  <button
                    key={seconds}
                    data-testid={`time-${seconds}`}
                    onClick={() => handleSelectTime(seconds)}
                    className={`flex-1 py-1.5 rounded-md text-xs font-mono font-bold transition-colors border cursor-pointer ${
                      isSelected
                        ? "bg-amber-500 text-black border-amber-400"
                        : "bg-zinc-950/80 text-zinc-400 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    +{seconds}s
                  </button>
                );
              })}

              {/* Custom Seconds Input */}
              <div className="flex items-center gap-1 bg-zinc-950 px-2 py-1 rounded-md border border-zinc-800">
                <input
                  type="number"
                  data-testid="input-custom-time"
                  min="0"
                  placeholder="0"
                  value={customTime}
                  onChange={(e) => {
                    setCustomTime(e.target.value);
                    setSelectedTime(0);
                  }}
                  className="w-8 text-center text-xs font-mono font-bold bg-transparent text-zinc-100 placeholder-zinc-600 focus:outline-none"
                />
                <span className="text-[10px] font-mono text-zinc-500">s</span>
              </div>
            </div>
          </div>

          {/* Apply Penalty Action Button */}
          <div className="mt-auto pt-2">
            <button
              data-testid="btn-apply-penalty"
              onClick={handleApplyPenalty}
              className="w-full py-2.5 px-4 rounded-md text-xs font-bold font-orbitron tracking-wider bg-amber-500 text-black hover:bg-amber-400 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>APPLY PENALTY</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

