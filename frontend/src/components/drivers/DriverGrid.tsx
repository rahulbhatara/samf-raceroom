import React from "react";
import { Users, RotateCw, Pencil, Trash2, ShieldAlert, Plus } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import type { DriverState } from "../../types/race";
import { DriverCard } from "./DriverCard";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { getClassPriority } from "../../constants/classes";
import { filterRosterByMode } from "../../utils/telemetry";
import { ActionButton, EmptyState, IconButton, PanelCard } from "../ui/Primitives";

export const DriverGrid: React.FC = () => {
  const drivers = useRaceStore((s) => s.drivers);
  const selectedDriverNumber = useRaceStore((s) => s.selectedDriverNumber);
  const setSelectedDriverNumber = useRaceStore((s) => s.setSelectedDriverNumber);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const setActivePanel = useRaceStore((s) => s.setActivePanel);
  const setEditingDriver = useRaceStore((s) => s.setEditingDriver);
  const setRaceData = useRaceStore((s) => s.setRaceData);
  const addToast = useRaceStore((s) => s.addToast);
  const sessionMode = useRaceStore((s) => s.sessionMode);
  const enduranceState = useRaceStore((s) => s.enduranceState);

  const isEndurance = sessionMode === "endurance";

  const displayDrivers = React.useMemo<DriverState[]>(
    () => filterRosterByMode(drivers, sessionMode, enduranceState?.cars),
    [drivers, sessionMode, enduranceState?.cars]
  );

  const sortedDrivers = React.useMemo(() => {
    return [...displayDrivers].sort((a, b) => {
      if (isEndurance) {
        const matchA = (a.team || "").match(/\[(.*?)\]/);
        const matchB = (b.team || "").match(/\[(.*?)\]/);
        const classA = matchA ? matchA[1] : a.team;
        const classB = matchB ? matchB[1] : b.team;
        const pA = getClassPriority(classA);
        const pB = getClassPriority(classB);
        if (pA !== pB) return pA - pB;
        return a.number - b.number;
      }
      return a.number - b.number;
    });
  }, [displayDrivers, isEndurance]);

  const penalizedDrivers = displayDrivers.filter((d) => d.total_penalty_seconds > 0);

  const handleReload = async () => {
    try {
      await api.reloadDrivers();
      const fresh = await api.getRaceData();
      setRaceData(fresh);
      addToast(isEndurance ? "WEC grid reloaded" : "Grid reloaded", "info");
    } catch {
      addToast("Reload failed", "error");
    }
  };

  const handleEditDriver = () => {
    if (selectedDriverNumber === null) {
      addToast("Select a driver first", "warning");
      return;
    }
    const driverToEdit = drivers.find((d) => d.number === selectedDriverNumber);
    if (!driverToEdit) {
      addToast("Edit WEC cars in WEC panel", "info");
      return;
    }
    setEditingDriver(driverToEdit);
    setActiveModal("editDriver");
  };

  const handleDeleteDriver = () => {
    if (selectedDriverNumber === null) {
      addToast("Select a driver first", "warning");
      return;
    }
    const targetNumber = selectedDriverNumber;
    const dbDriver = drivers.find((d) => d.number === targetNumber);
    if (!dbDriver) {
      addToast("Remove WEC cars in WEC panel", "info");
      return;
    }
    const nameDisplay = dbDriver.name || `#${targetNumber}`;
    requestConfirmation({
      title: `Delete #${targetNumber}`,
      message: `Remove ${nameDisplay} (#${targetNumber}) from session and database?`,
      confirmText: "Delete",
      cancelText: "Cancel",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.removeDriver(targetNumber);
          if (useRaceStore.getState().selectedDriverNumber === targetNumber) {
            setSelectedDriverNumber(null);
          }
          const fresh = await api.getRaceData();
          setRaceData(fresh);
          addToast(`Removed #${targetNumber}`, "success");
        } catch (err: any) {
          addToast(err?.message || "Delete failed", "error");
        }
      },
    });
  };

  const handleSelectDriver = (num: number) => {
    setSelectedDriverNumber(selectedDriverNumber === num ? null : num);
  };

  return (
    <PanelCard
      testId="driver-grid"
      title={isEndurance ? "WEC Grid" : "Grid"}
      icon={<Users strokeWidth={1.75} className="w-3.5 h-3.5" />}
      headerRight={
        <div className="flex items-center gap-1.5">
          <span
            data-testid="driver-count"
            className="text-[11px] font-mono text-[#94A3B8] mr-1 tabular-nums"
          >
            {sortedDrivers.length}
          </span>

          <ActionButton
            data-testid="btn-add-driver"
            variant="primary"
            size="sm"
            onClick={() => (isEndurance ? setActivePanel("endurance") : setActiveModal("addDriver"))}
          >
            <Plus strokeWidth={2} className="w-3.5 h-3.5" />
            <span>Add</span>
          </ActionButton>

          <IconButton
            data-testid="btn-reload-drivers"
            variant="default"
            label="Reload grid"
            onClick={handleReload}
          >
            <RotateCw strokeWidth={1.75} className="w-3.5 h-3.5" />
          </IconButton>

          <IconButton
            data-testid="btn-edit-driver"
            variant={selectedDriverNumber !== null ? "active" : "default"}
            label={
              selectedDriverNumber !== null
                ? `Edit #${selectedDriverNumber}`
                : "Edit selected driver"
            }
            onClick={handleEditDriver}
          >
            <Pencil strokeWidth={1.75} className="w-3.5 h-3.5" />
          </IconButton>

          <IconButton
            data-testid="btn-delete-driver"
            variant="default"
            disabled={selectedDriverNumber === null}
            label={
              selectedDriverNumber !== null
                ? `Delete #${selectedDriverNumber}`
                : "Delete selected driver"
            }
            onClick={handleDeleteDriver}
            className="hover:text-red-400 hover:bg-red-500/15 hover:border-red-500/40"
          >
            <Trash2 strokeWidth={1.75} className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      }
      className="h-full select-none"
      bodyClassName="gap-3"
    >
      {/* Roster Grid or Empty State */}
      {sortedDrivers.length === 0 ? (
        <div className="flex-1 flex items-center justify-center min-h-[260px]">
          <EmptyState
            compact
            icon={<Users strokeWidth={1.75} className="w-4 h-4" />}
            title={isEndurance ? "No WEC cars" : "No drivers"}
            action={
              <ActionButton
                variant="primary"
                size="sm"
                onClick={() => (isEndurance ? setActivePanel("endurance") : setActiveModal("addDriver"))}
              >
                <Plus strokeWidth={2} className="w-3.5 h-3.5" />
                <span>{isEndurance ? "Open WEC" : "Add Driver"}</span>
              </ActionButton>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2 flex-1 min-h-[260px] overflow-y-auto pr-0.5 content-start">
          {sortedDrivers.map((driver) => (
            <DriverCard
              key={driver.number}
              driver={driver}
              isSelected={selectedDriverNumber === driver.number}
              onSelect={() => handleSelectDriver(driver.number)}
            />
          ))}
        </div>
      )}

      {/* Penalty Summary Footer */}
      <div className="border-t border-[#1E2430] pt-2.5 mt-auto">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#94A3B8]">
            <ShieldAlert strokeWidth={1.75} className="w-3.5 h-3.5 text-[#64748B]" />
            <span>Penalties</span>
          </div>
          <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
            {penalizedDrivers.length}
          </span>
        </div>

        <div
          data-testid="penalty-summary"
          className="bg-[#0D1015] px-2.5 py-2 rounded-md border border-[#1E2430] text-xs min-h-8 flex flex-col justify-center"
        >
          {penalizedDrivers.length === 0 ? (
            <span className="text-[#64748B] text-[11px] font-mono">None</span>
          ) : (
            <div className="flex flex-col gap-1 max-h-24 overflow-y-auto pr-1 tabular-nums">
              {penalizedDrivers.map((d) => (
                <div
                  key={d.number}
                  className="flex justify-between items-center py-0.5 text-[#CBD5E1]"
                >
                  <span className="truncate">
                    <strong className="font-mono text-[#F1F5F9] mr-1.5">#{d.number}</strong>
                    {d.name}
                  </span>
                  <span className="font-mono font-bold text-red-400 shrink-0 ml-2">
                    +{d.total_penalty_seconds}s
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PanelCard>
  );
};
