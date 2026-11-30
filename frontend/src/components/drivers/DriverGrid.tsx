import React from "react";
import { Users, RotateCw, Pencil, Trash2, ShieldAlert, UserPlus } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import type { DriverState } from "../../types/race";
import { DriverCard } from "./DriverCard";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { getClassPriority } from "../../constants/classes";
import { filterRosterByMode } from "../../utils/telemetry";

export const DriverGrid: React.FC = () => {
  const drivers = useRaceStore((s) => s.drivers);
  const selectedDriverNumber = useRaceStore((s) => s.selectedDriverNumber);
  const setSelectedDriverNumber = useRaceStore((s) => s.setSelectedDriverNumber);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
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
      addToast(isEndurance ? "WEC cars reloaded from DB" : "Drivers reloaded from DB", "info");
    } catch {
      addToast("Failed to reload drivers", "error");
    }
  };

  const handleEditDriver = () => {
    if (selectedDriverNumber === null) {
      addToast("Pilih salah satu driver di grid terlebih dahulu untuk diedit", "warning");
      return;
    }
    const driverToEdit = drivers.find((d) => d.number === selectedDriverNumber);
    if (!driverToEdit) {
      addToast("Kelola mobil WEC melalui panel FIA WEC Endurance", "info");
      return;
    }
    setEditingDriver(driverToEdit);
    setActiveModal("editDriver");
  };

  const handleDeleteDriver = () => {
    if (selectedDriverNumber === null) {
      addToast("Pilih salah satu driver di grid terlebih dahulu untuk dihapus", "warning");
      return;
    }
    const targetNumber = selectedDriverNumber;
    const dbDriver = drivers.find((d) => d.number === targetNumber);
    if (!dbDriver) {
      addToast("Hapus mobil WEC melalui panel FIA WEC Endurance", "info");
      return;
    }
    const nameDisplay = dbDriver.name || `Driver #${targetNumber}`;
    requestConfirmation({
      title: `HAPUS DRIVER #${targetNumber}?`,
      message: `Hapus Driver #${targetNumber} (${nameDisplay}) dari sesi dan database?`,
      confirmText: "HAPUS DRIVER",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.removeDriver(targetNumber);
          if (useRaceStore.getState().selectedDriverNumber === targetNumber) {
            setSelectedDriverNumber(null);
          }
          const fresh = await api.getRaceData();
          setRaceData(fresh);
          addToast(`Driver #${targetNumber} berhasil dihapus`, "success");
        } catch (err: any) {
          addToast(err?.message || "Gagal menghapus driver", "error");
        }
      },
    });
  };

  const handleSelectDriver = (num: number) => {
    if (selectedDriverNumber === num) {
      setSelectedDriverNumber(null);
    } else {
      setSelectedDriverNumber(num);
    }
  };

  return (
    <div
      data-testid="driver-grid"
      className="bg-zinc-900/75 backdrop-blur-md border border-zinc-800/80 rounded-lg p-4 shadow-sm flex flex-col gap-3.5 select-none h-full"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/70 pb-2.5">
        <div className="flex items-center gap-2">
          <Users className="w-3.5 h-3.5 text-zinc-400" />
          <h2 className="font-orbitron font-bold text-xs tracking-wider text-zinc-200 uppercase">
            {isEndurance ? "WEC CARS & ROSTER" : "DRIVERS ROSTER"}
          </h2>
          {isEndurance && (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-f1-bold tracking-widest uppercase bg-red-600/80 text-white font-black">
              WEC
            </span>
          )}
          <span
            data-testid="driver-count"
            className="text-[11px] font-mono font-medium text-zinc-300 bg-zinc-800/90 px-2 py-0.2 rounded border border-zinc-700/60"
          >
            {sortedDrivers.length}
          </span>
        </div>

        {/* Quick Driver Roster Actions */}
        <div className="flex items-center gap-1.5">
          <button
            data-testid="btn-add-driver"
            onClick={() => setActiveModal("addDriver")}
            title="Add New Driver"
            className="flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold font-orbitron bg-amber-500 text-black hover:bg-amber-400 border border-amber-400 transition-colors cursor-pointer"
          >
            <UserPlus className="w-3 h-3" />
            <span>ADD</span>
          </button>
          <button
            data-testid="btn-reload-drivers"
            onClick={handleReload}
            title="Reload from Database"
            className="p-1.5 rounded bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700 transition-colors cursor-pointer"
          >
            <RotateCw className="w-3 h-3" />
          </button>
          <button
            data-testid="btn-edit-driver"
            onClick={handleEditDriver}
            title={
              selectedDriverNumber !== null
                ? `Edit Driver #${selectedDriverNumber}`
                : "Pilih driver terlebih dahulu untuk diedit"
            }
            className={`p-1.5 rounded border transition-colors cursor-pointer flex items-center justify-center ${
              selectedDriverNumber !== null
                ? "bg-amber-500/20 text-amber-400 border-amber-500/50 hover:bg-amber-500/30"
                : "bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 border-zinc-700"
            }`}
          >
            <Pencil className="w-3 h-3" />
          </button>
          <button
            data-testid="btn-delete-driver"
            onClick={handleDeleteDriver}
            disabled={selectedDriverNumber === null}
            title={
              selectedDriverNumber !== null
                ? `Hapus Driver #${selectedDriverNumber}`
                : "Pilih driver terlebih dahulu untuk dihapus"
            }
            className={`p-1.5 rounded border transition-colors cursor-pointer flex items-center justify-center ${
              selectedDriverNumber !== null
                ? "bg-red-500/20 text-red-400 border-red-500/50 hover:bg-red-500/30"
                : "bg-zinc-800/80 text-zinc-500 border-zinc-700/60 opacity-50 cursor-not-allowed"
            }`}
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Driver Cards Grid (Spacious responsive aspect-video layout) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 flex-1 min-h-[340px] overflow-y-auto pr-1 content-start">
        {sortedDrivers.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center py-10 text-center text-zinc-500 text-xs font-sans">
            <Users className="w-6 h-6 text-zinc-700 mb-1.5" />
            <span>{isEndurance ? "No WEC cars registered yet" : "No drivers added to this session"}</span>
          </div>
        ) : (
          sortedDrivers.map((driver) => (
            <DriverCard
              key={driver.number}
              driver={driver}
              isSelected={selectedDriverNumber === driver.number}
              onSelect={() => handleSelectDriver(driver.number)}
            />
          ))
        )}
      </div>

      {/* Race Status / Penalty Summary Section */}
      <div className="border-t border-zinc-800/70 pt-2.5 mt-auto">
        <div className="flex items-center gap-1.5 mb-1.5">
          <ShieldAlert className="w-3 h-3 text-zinc-400" />
          <div className="text-[10px] font-orbitron font-semibold text-zinc-400 uppercase tracking-wider">
            PENALTY SUMMARY
          </div>
        </div>
        <div
          data-testid="penalty-summary"
          className="bg-zinc-950/70 p-2.5 rounded-md border border-zinc-800/70 text-xs font-mono min-h-9 flex flex-col justify-center"
        >
          {penalizedDrivers.length === 0 ? (
            <span className="text-zinc-500 text-[11px] italic">No penalties issued yet.</span>
          ) : (
            <div className="flex flex-col gap-1 text-zinc-300 max-h-20 overflow-y-auto pr-1">
              {penalizedDrivers.map((d) => (
                <div key={d.number} className="flex justify-between items-center py-0.5 px-1 rounded hover:bg-zinc-900/50">
                  <span className="text-zinc-200">
                    #{d.number} {d.name}:
                  </span>
                  <span className="font-bold text-red-400 bg-red-500/10 border border-red-500/30 px-1.5 py-0.2 rounded">
                    +{d.total_penalty_seconds}s
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

