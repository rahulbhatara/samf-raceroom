import React from "react";
import { Users, RotateCw, Pencil, Trash2, ShieldAlert, UserPlus } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import type { DriverState } from "../../types/race";
import { DriverCard } from "./DriverCard";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { getClassPriority } from "../../constants/classes";
import { filterRosterByMode } from "../../utils/telemetry";
import { ActionButton, EmptyState, PanelCard } from "../ui/Primitives";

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
      addToast(
        isEndurance ? "Daftar mobil WEC dimuat ulang." : "Daftar pembalap dimuat ulang.",
        "info"
      );
    } catch {
      addToast("Gagal memuat ulang daftar pembalap.", "error");
    }
  };

  const handleEditDriver = () => {
    if (selectedDriverNumber === null) {
      addToast("Pilih salah satu pembalap terlebih dahulu untuk diubah.", "warning");
      return;
    }
    const driverToEdit = drivers.find((d) => d.number === selectedDriverNumber);
    if (!driverToEdit) {
      addToast("Kelola mobil WEC melalui panel Ketahanan WEC.", "info");
      return;
    }
    setEditingDriver(driverToEdit);
    setActiveModal("editDriver");
  };

  const handleDeleteDriver = () => {
    if (selectedDriverNumber === null) {
      addToast("Pilih salah satu pembalap terlebih dahulu untuk dihapus.", "warning");
      return;
    }
    const targetNumber = selectedDriverNumber;
    const dbDriver = drivers.find((d) => d.number === targetNumber);
    if (!dbDriver) {
      addToast("Hapus mobil WEC melalui panel Ketahanan WEC.", "info");
      return;
    }
    const nameDisplay = dbDriver.name || `Pembalap #${targetNumber}`;
    requestConfirmation({
      title: `Hapus Pembalap #${targetNumber}?`,
      message: `Hapus ${nameDisplay} (#${targetNumber}) dari sesi dan database?`,
      confirmText: "Hapus",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.removeDriver(targetNumber);
          if (useRaceStore.getState().selectedDriverNumber === targetNumber) {
            setSelectedDriverNumber(null);
          }
          const fresh = await api.getRaceData();
          setRaceData(fresh);
          addToast(`Pembalap #${targetNumber} berhasil dihapus.`, "success");
        } catch (err: any) {
          addToast(err?.message || "Gagal menghapus pembalap.", "error");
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
      title={isEndurance ? "Daftar Mobil WEC" : "Daftar Pembalap"}
      icon={<Users className="w-4 h-4" />}
      headerRight={
        <div className="flex items-center gap-1.5">
          <span
            data-testid="driver-count"
            className="text-xs font-mono text-slate-400 mr-1 tabular-nums"
          >
            {sortedDrivers.length} {isEndurance ? "mobil" : "pembalap"}
          </span>

          <ActionButton
            data-testid="btn-add-driver"
            variant="primary"
            size="sm"
            onClick={() => (isEndurance ? setActivePanel("endurance") : setActiveModal("addDriver"))}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Tambah</span>
          </ActionButton>

          <ActionButton
            data-testid="btn-reload-drivers"
            variant="secondary"
            size="sm"
            onClick={handleReload}
            aria-label="Muat ulang daftar"
            title="Muat ulang dari database"
            className="px-2"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </ActionButton>

          <ActionButton
            data-testid="btn-edit-driver"
            variant="secondary"
            size="sm"
            onClick={handleEditDriver}
            aria-label={
              selectedDriverNumber !== null
                ? `Ubah Pembalap #${selectedDriverNumber}`
                : "Ubah pembalap terpilih"
            }
            title={
              selectedDriverNumber !== null
                ? `Ubah Pembalap #${selectedDriverNumber}`
                : "Pilih pembalap terlebih dahulu"
            }
            className={`px-2 ${
              selectedDriverNumber !== null ? "border-amber-500/50 text-amber-400" : ""
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
          </ActionButton>

          <ActionButton
            data-testid="btn-delete-driver"
            variant="danger"
            size="sm"
            disabled={selectedDriverNumber === null}
            onClick={handleDeleteDriver}
            aria-label={
              selectedDriverNumber !== null
                ? `Hapus Pembalap #${selectedDriverNumber}`
                : "Hapus pembalap terpilih"
            }
            title={
              selectedDriverNumber !== null
                ? `Hapus Pembalap #${selectedDriverNumber}`
                : "Pilih pembalap terlebih dahulu"
            }
            className="px-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </ActionButton>
        </div>
      }
      className="h-full select-none"
      bodyClassName="gap-4"
    >
      {/* Roster Grid or Balanced Empty State */}
      {sortedDrivers.length === 0 ? (
        <div className="flex-1 flex items-center justify-center min-h-[280px]">
          <EmptyState
            icon={<Users className="w-5 h-5" />}
            title={isEndurance ? "Belum ada mobil WEC terdaftar" : "Belum ada pembalap di sesi ini"}
            description={
              isEndurance
                ? "Daftarkan mobil ketahanan melalui panel WEC untuk mulai memantau grid dan pergantian pembalap."
                : "Tambahkan pembalap ke grid atau muat ulang data tersimpan untuk memulai sesi balap."
            }
            action={
              <ActionButton
                variant="primary"
                size="sm"
                onClick={() => (isEndurance ? setActivePanel("endurance") : setActiveModal("addDriver"))}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isEndurance ? "Buka Panel WEC" : "Tambah Pembalap Pertama"}</span>
              </ActionButton>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 flex-1 min-h-[280px] overflow-y-auto pr-1 content-start">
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
      <div className="border-t border-[#1E2736] pt-3 mt-auto">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <ShieldAlert className="w-3.5 h-3.5 text-slate-500" />
            <span>Ringkasan Penalti</span>
          </div>
          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
            {penalizedDrivers.length} aktif
          </span>
        </div>

        <div
          data-testid="penalty-summary"
          className="bg-[#0E131B] px-3 py-2 rounded-lg border border-[#1E2736] text-xs min-h-9 flex flex-col justify-center"
        >
          {penalizedDrivers.length === 0 ? (
            <span className="text-slate-500 text-[11px]">
              Belum ada penalti waktu yang tercatat pada sesi ini.
            </span>
          ) : (
            <div className="flex flex-col gap-1 max-h-24 overflow-y-auto pr-1 tabular-nums">
              {penalizedDrivers.map((d) => (
                <div
                  key={d.number}
                  className="flex justify-between items-center py-0.5 text-slate-300"
                >
                  <span className="truncate">
                    <strong className="font-mono text-slate-100 mr-1.5">#{d.number}</strong>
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
