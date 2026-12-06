import React, { useMemo, useState } from "react";
import { Gavel, Car, RotateCcw, Zap, Ban } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { filterRosterByMode } from "../../utils/telemetry";
import { ActionButton, EmptyState, INPUT_CLASS, PanelCard } from "../ui/Primitives";

const PRESET_VIOLATIONS = [
  { id: "Track Limits", label: "Batas Trek" },
  { id: "Jump Start", label: "Jump Start" },
  { id: "Corner Cutting", label: "Potong Tikungan" },
  { id: "Illegal Overtake", label: "Salip Ilegal" },
  { id: "Unsafe Rejoin", label: "Masuk Trek Bahaya" },
  { id: "Contact", label: "Kontak Ringan" },
  { id: "Collision", label: "Tabrakan" },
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
      addToast("Pilih pembalap terlebih dahulu.", "warning");
      return;
    }

    const targetNumber = selectedDriverNumber;
    const nextState = selectedDriver ? !selectedDriver.black_flag : true;
    try {
      await api.setBlackFlag(targetNumber, nextState);
      addToast(
        `Bendera Hitam (DSQ) ${nextState ? "diterapkan" : "dicabut"} untuk #${targetNumber}.`,
        nextState ? "error" : "success"
      );
    } catch {
      addToast("Gagal memperbarui Bendera Hitam.", "error");
    }
  };

  const handleGiveBack = async () => {
    if (selectedDriverNumber === null) {
      addToast("Pilih pembalap terlebih dahulu.", "warning");
      return;
    }

    const targetNumber = selectedDriverNumber;
    try {
      await api.giveBack(targetNumber);
      addToast(`Peringatan kembalikan posisi dikirim ke #${targetNumber}.`, "warning");
    } catch {
      addToast("Gagal mengirim peringatan kembalikan posisi.", "error");
    }
  };

  const handleApplyPenalty = async () => {
    if (selectedDriverNumber === null) {
      addToast("Pilih pembalap terlebih dahulu.", "warning");
      return;
    }

    const violation = selectedViolation || customViolation.trim();
    if (!violation) {
      addToast("Pilih jenis pelanggaran terlebih dahulu.", "warning");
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
      addToast(`Penalti ${violation} (${secText}) diterapkan ke #${targetNumber}.`, "success");

      setSelectedViolation("");
      setCustomViolation("");
      setSelectedTime(0);
      setCustomTime("");
    } catch {
      addToast("Gagal menerapkan penalti.", "error");
    }
  };

  return (
    <PanelCard
      testId="penalty-panel"
      title="Kendali Penalti"
      icon={<Gavel className="w-4 h-4" />}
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
      bodyClassName="gap-4"
    >
      {!selectedDriver ? (
        <div className="flex-1 flex flex-col justify-between gap-4">
          <div className="flex-1 flex items-center justify-center">
            <EmptyState
              compact
              icon={<Car className="w-5 h-5" />}
              title="Belum ada pembalap dipilih"
              description={
                availableDrivers.length > 0
                  ? "Klik kartu pembalap di grid atau pilih cepat di bawah untuk memberi penalti atau peringatan."
                  : "Setelah pembalap terdaftar di sesi ini, Anda dapat menjatuhkan penalti waktu atau DSQ dari sini."
              }
            />
          </div>

          {availableDrivers.length > 0 && (
            <div className="border-t border-[#1E2736] pt-3">
              <div className="text-[11px] font-medium text-slate-400 mb-2">
                Pilih Pembalap Cepat
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                {availableDrivers.map((d) => (
                  <button
                    key={d.number}
                    type="button"
                    onClick={() => setSelectedDriverNumber(d.number)}
                    className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-[#161D29] border border-[#273244] hover:border-amber-500/50 hover:bg-[#1C2534] text-left transition-colors cursor-pointer tabular-nums"
                  >
                    <span className="text-xs text-slate-200 truncate">
                      <strong className="font-mono text-white mr-1">#{d.number}</strong>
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
        <div className="flex flex-col gap-4 flex-1">
          {/* Violation Type */}
          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-2">
              Jenis Pelanggaran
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
                    className={`py-2 px-2 rounded-lg text-[11px] font-medium transition-colors border cursor-pointer truncate ${
                      isSelected
                        ? "bg-amber-500 text-[#0A0D12] border-amber-400 font-bold"
                        : isDsq
                          ? "bg-[#161D29] text-red-300 border-[#273244] hover:border-red-500/50 hover:bg-red-500/10"
                          : "bg-[#161D29] text-slate-300 border-[#273244] hover:border-[#384760] hover:text-white"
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
              placeholder="Atau ketik pelanggaran khusus..."
              onChange={(e) => {
                setCustomViolation(e.target.value);
                setSelectedViolation("");
              }}
              className={`${INPUT_CLASS} mt-2`}
            />
          </div>

          {/* Time Penalty */}
          <div>
            <div className="text-[11px] font-medium text-slate-400 mb-2">
              Penalti Waktu (detik)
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
                    className={`flex-1 h-9 rounded-lg text-xs font-mono font-bold transition-colors border cursor-pointer ${
                      isSelected
                        ? "bg-amber-500 text-[#0A0D12] border-amber-400"
                        : "bg-[#161D29] text-slate-300 border-[#273244] hover:border-[#384760] hover:text-white"
                    }`}
                  >
                    +{seconds}s
                  </button>
                );
              })}

              <div className="flex items-center gap-1 bg-[#161D29] h-9 px-2 rounded-lg border border-[#273244]">
                <input
                  type="number"
                  data-testid="input-custom-time"
                  min="0"
                  placeholder="0"
                  aria-label="Penalti waktu khusus dalam detik"
                  value={customTime}
                  onChange={(e) => {
                    setCustomTime(e.target.value);
                    setSelectedTime(0);
                  }}
                  className="w-9 text-center text-xs font-mono font-bold bg-transparent text-[#F3F6FA] placeholder:text-slate-500 focus:outline-none"
                />
                <span className="text-[10px] font-mono text-slate-500">s</span>
              </div>
            </div>
          </div>

          {/* Quick Directives: Give Back & Black Flag */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1E2736]">
            <ActionButton
              data-testid="btn-give-back"
              variant="secondary"
              size="md"
              onClick={handleGiveBack}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Beri Jalan</span>
            </ActionButton>

            <ActionButton
              data-testid="btn-black-flag"
              variant="danger"
              size="md"
              onClick={handleToggleBlackFlag}
              className={selectedDriver.black_flag ? "bg-red-600 text-white border-red-500" : ""}
            >
              <Ban className="w-3.5 h-3.5" />
              <span>{selectedDriver.black_flag ? "Cabut DSQ" : "Bendera Hitam"}</span>
            </ActionButton>
          </div>

          {/* Primary Apply CTA */}
          <div className="mt-auto pt-1">
            <ActionButton
              data-testid="btn-apply-penalty"
              variant="primary"
              size="lg"
              fullWidth
              onClick={handleApplyPenalty}
              className="font-orbitron tracking-wide"
            >
              <Zap className="w-4 h-4 fill-current" />
              <span>Terapkan Penalti</span>
            </ActionButton>
          </div>
        </div>
      )}
    </PanelCard>
  );
};
