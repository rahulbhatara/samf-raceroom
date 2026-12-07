import React, { useMemo, useState } from "react";
import { Gavel, Car, RotateCcw, Zap, Ban } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { filterRosterByMode } from "../../utils/telemetry";
import { ActionButton, EmptyState, INPUT_CLASS, PanelCard } from "../ui/Primitives";

const PRESET_VIOLATIONS = [
  { id: "Track Limits", label: "Track Limits" },
  { id: "Jump Start", label: "Jump Start" },
  { id: "Corner Cutting", label: "Corner Cut" },
  { id: "Illegal Overtake", label: "Illegal Pass" },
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
        `#${targetNumber} Black Flag ${nextState ? "applied" : "cleared"}`,
        nextState ? "error" : "success"
      );
    } catch {
      addToast("Black flag update failed", "error");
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
      addToast(`Give back sent to #${targetNumber}`, "warning");
    } catch {
      addToast("Give back failed", "error");
    }
  };

  const handleApplyPenalty = async () => {
    if (selectedDriverNumber === null) {
      addToast("Select a driver first", "warning");
      return;
    }

    const violation = selectedViolation || customViolation.trim();
    if (!violation) {
      addToast("Select an offense", "warning");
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
      addToast(`#${targetNumber} ${violation} (${secText})`, "success");

      setSelectedViolation("");
      setCustomViolation("");
      setSelectedTime(0);
      setCustomTime("");
    } catch {
      addToast("Penalty failed", "error");
    }
  };

  return (
    <PanelCard
      testId="penalty-panel"
      title="Stewards"
      icon={<Gavel strokeWidth={1.75} className="w-3.5 h-3.5" />}
      headerRight={
        selectedDriver ? (
          <span
            data-testid="selected-driver-tag"
            className="text-xs font-mono font-semibold text-amber-400 tabular-nums truncate max-w-[160px]"
          >
            #{selectedDriver.number} {selectedDriver.name}
          </span>
        ) : undefined
      }
      className="h-full select-none"
      bodyClassName="gap-3.5"
    >
      {!selectedDriver ? (
        <div className="flex-1 flex flex-col justify-between gap-3">
          <div className="flex-1 flex items-center justify-center">
            <EmptyState
              compact
              icon={<Car strokeWidth={1.75} className="w-4 h-4" />}
              title="No driver selected"
            />
          </div>

          {availableDrivers.length > 0 && (
            <div className="border-t border-[#1E2430] pt-2.5">
              <div className="text-[11px] font-medium text-[#94A3B8] mb-1.5">
                Quick Select
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
                {availableDrivers.map((d) => (
                  <button
                    key={d.number}
                    type="button"
                    onClick={() => setSelectedDriverNumber(d.number)}
                    className="flex items-center justify-between px-2 py-1.5 rounded-md bg-[#171C26] border border-[#2A3242] hover:border-amber-500/50 hover:bg-[#1E2533] text-left transition-colors cursor-pointer tabular-nums"
                  >
                    <span className="text-xs text-[#E2E8F0] truncate">
                      <strong className="font-mono text-[#F1F5F9] mr-1">#{d.number}</strong>
                      {d.name}
                    </span>
                    {d.total_penalty_seconds > 0 && (
                      <span className="text-[10px] font-mono font-bold text-red-400 ml-1 shrink-0">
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
          {/* Offense */}
          <div>
            <div className="text-[11px] font-medium text-[#94A3B8] mb-1.5">
              Offense
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {PRESET_VIOLATIONS.map((item) => {
                const isSelected = selectedViolation === item.id;
                const isDsq = item.id === "DSQ";
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`violation-${item.id}`}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectViolation(item.id)}
                    className={`h-8 px-2 rounded-md text-[11px] font-medium transition-colors border cursor-pointer truncate ${
                      isSelected
                        ? "bg-amber-500 text-[#090B0E] border-amber-400 font-bold"
                        : isDsq
                          ? "bg-[#171C26] text-red-400 border-[#2A3242] hover:border-red-500/50 hover:bg-red-500/10"
                          : "bg-[#171C26] text-[#CBD5E1] border-[#2A3242] hover:border-[#3A455A] hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              data-testid="input-custom-violation"
              value={customViolation}
              placeholder="Custom offense..."
              aria-label="Custom offense"
              onChange={(e) => {
                setCustomViolation(e.target.value);
                setSelectedViolation("");
              }}
              className={`${INPUT_CLASS} mt-2`}
            />
          </div>

          {/* Time Penalty */}
          <div>
            <div className="text-[11px] font-medium text-[#94A3B8] mb-1.5">
              Time (s)
            </div>
            <div className="flex items-center gap-1.5 tabular-nums">
              {PRESET_TIMES.map((seconds) => {
                const isSelected = selectedTime === seconds;
                return (
                  <button
                    key={seconds}
                    type="button"
                    data-testid={`time-${seconds}`}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectTime(seconds)}
                    className={`flex-1 h-8 rounded-md text-xs font-mono font-bold transition-colors border cursor-pointer ${
                      isSelected
                        ? "bg-amber-500 text-[#090B0E] border-amber-400"
                        : "bg-[#171C26] text-[#CBD5E1] border-[#2A3242] hover:border-[#3A455A] hover:text-white"
                    }`}
                  >
                    +{seconds}s
                  </button>
                );
              })}

              <div className="flex items-center gap-1 bg-[#171C26] h-8 px-2 rounded-md border border-[#2A3242]">
                <input
                  type="number"
                  data-testid="input-custom-time"
                  min="0"
                  placeholder="0"
                  aria-label="Custom seconds"
                  value={customTime}
                  onChange={(e) => {
                    setCustomTime(e.target.value);
                    setSelectedTime(0);
                  }}
                  className="w-8 text-center text-xs font-mono font-bold bg-transparent text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none"
                />
                <span className="text-[10px] font-mono text-[#64748B]">s</span>
              </div>
            </div>
          </div>

          {/* Directives */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1E2430]">
            <ActionButton
              data-testid="btn-give-back"
              variant="secondary"
              size="md"
              onClick={handleGiveBack}
            >
              <RotateCcw strokeWidth={1.75} className="w-3.5 h-3.5" />
              <span>Give Back</span>
            </ActionButton>

            <ActionButton
              data-testid="btn-black-flag"
              variant="danger"
              size="md"
              onClick={handleToggleBlackFlag}
              className={selectedDriver.black_flag ? "bg-red-600 text-white border-red-500" : ""}
            >
              <Ban strokeWidth={1.75} className="w-3.5 h-3.5" />
              <span>{selectedDriver.black_flag ? "Clear DSQ" : "Black Flag"}</span>
            </ActionButton>
          </div>

          {/* Primary Apply CTA */}
          <div className="pt-1">
            <ActionButton
              data-testid="btn-apply-penalty"
              variant="primary"
              size="lg"
              fullWidth
              onClick={handleApplyPenalty}
              className="font-orbitron tracking-wide"
            >
              <Zap strokeWidth={1.75} className="w-3.5 h-3.5 fill-current" />
              <span>Apply</span>
            </ActionButton>
          </div>
        </div>
      )}
    </PanelCard>
  );
};
