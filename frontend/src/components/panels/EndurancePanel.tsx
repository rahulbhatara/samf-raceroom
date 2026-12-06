import React, { useState, useEffect } from "react";
import { Trophy, Plus, Trash2, ArrowRightLeft, ExternalLink, RefreshCw, CheckCircle, Car, Square, Edit2, X } from "lucide-react";
import { api } from "../../services/api";
import { useRaceStore } from "../../stores/raceStore";
import { requestConfirmation } from "../../utils/dialog";
import { CDN_ICONS, DRIVER_PLACEHOLDER_URL } from "../../config/cdn";
import { formatLapTime } from "../../utils/formatters";
import { sanitizeImageUrl } from "../../utils/telemetry";
import { ActionButton, EmptyState, SafeImage } from "../ui/Primitives";
import { EnduranceCarForm } from "./EnduranceCarForm";

const EMPTY_SLOTS: [string, string, string] = ["", "", ""];

export const EndurancePanel: React.FC = () => {
  const [cars, setCars] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingCarNumber, setEditingCarNumber] = useState<number | null>(null);
  const addToast = useRaceStore((s) => s.addToast);
  const teams = useRaceStore((s) => s.teams);
  const setTeams = useRaceStore((s) => s.setTeams);
  const setActivePanel = useRaceStore((s) => s.setActivePanel);
  const enduranceState = useRaceStore((s) => s.enduranceState);
  const sessionMode = useRaceStore((s) => s.sessionMode);

  const [carNumber, setCarNumber] = useState<number | "">("");
  const [gridPos, setGridPos] = useState<number | "">("");
  const [teamSelection, setTeamSelection] = useState("Custom");
  const [teamName, setTeamName] = useState("");
  const [customTeamName, setCustomTeamName] = useState("");
  const [carClass, setCarClass] = useState("HYPERCAR");
  const [color, setColor] = useState("#E10600");
  const [driverNames, setDriverNames] = useState<[string, string, string]>([...EMPTY_SLOTS]);
  const [driverPhotos, setDriverPhotos] = useState<[string, string, string]>([...EMPTY_SLOTS]);

  const loadCars = async () => {
    try {
      setLoading(true);
      const data = await api.getEnduranceCars();
      setCars(data);
    } catch {
      addToast("Gagal memuat daftar mobil ketahanan.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    api
      .getEnduranceCars()
      .then((data) => {
        if (!cancelled) setCars(data);
      })
      .catch(() => {
        if (!cancelled) addToast("Gagal memuat daftar mobil ketahanan.", "error");
      });
    if (teams.length === 0) {
      api
        .getTeams()
        .then((data) => {
          if (!cancelled && data) setTeams(data);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const handleResetForm = () => {
    setShowAddForm(false);
    setEditingCarNumber(null);
    setCarNumber("");
    setGridPos("");
    setTeamName("");
    setCustomTeamName("");
    setTeamSelection("Custom");
    setDriverNames([...EMPTY_SLOTS]);
    setDriverPhotos([...EMPTY_SLOTS]);
  };

  const handleToggleAddForm = () => {
    if (showAddForm && editingCarNumber !== null) {
      handleResetForm();
      return;
    }
    const nextShow = !showAddForm;
    setShowAddForm(nextShow);
    setEditingCarNumber(null);
    if (nextShow && teams.length > 0) {
      setTeamSelection(teams[0].name);
      setTeamName(teams[0].name);
      setCustomTeamName("");
      setColor(teams[0].color || "#E10600");
    } else if (nextShow) {
      setTeamSelection("Custom");
      setTeamName("");
      setCustomTeamName("");
    }
    setDriverNames([...EMPTY_SLOTS]);
    setDriverPhotos([...EMPTY_SLOTS]);
  };

  const handleOpenEdit = (car: any) => {
    setEditingCarNumber(car.car_number);
    setCarNumber(car.car_number);
    setGridPos(car.grid_position || "");
    const matched = teams.find((t) => t.name.toLowerCase() === (car.team_name || "").toLowerCase());
    if (matched) {
      setTeamSelection(matched.name);
      setTeamName(matched.name);
      setCustomTeamName("");
    } else {
      setTeamSelection("Custom");
      setTeamName(car.team_name);
      setCustomTeamName(car.team_name);
    }
    setCarClass(car.car_class || "HYPERCAR");
    setColor(car.color || "#E10600");
    setDriverNames([
      car.driver_1 || car.drivers?.[0] || "",
      car.driver_2 || car.drivers?.[1] || "",
      car.driver_3 || car.drivers?.[2] || "",
    ]);
    setDriverPhotos([
      car.driver_1_photo || car.driver_photos?.[0] || "",
      car.driver_2_photo || car.driver_photos?.[1] || "",
      car.driver_3_photo || car.driver_photos?.[2] || "",
    ]);
    setShowAddForm(true);
  };

  const handleSelectTeam = (val: string) => {
    setTeamSelection(val);
    if (val === "Custom") {
      setTeamName(customTeamName);
    } else {
      setTeamName(val);
      const matched = teams.find((t) => t.name === val);
      if (matched) setColor(matched.color);
    }
  };

  const updateSlot = (
    setter: React.Dispatch<React.SetStateAction<[string, string, string]>>,
    idx: number,
    val: string
  ) => {
    setter((prev) => {
      const next: [string, string, string] = [...prev] as [string, string, string];
      next[idx] = val;
      return next;
    });
  };

  const handleAddCar = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalTeam = teamSelection === "Custom" ? customTeamName.trim() : teamName.trim();
    if (carNumber === "" || Number(carNumber) <= 0 || !finalTeam || !driverNames[0].trim()) {
      addToast("Nomor mobil, nama tim, dan Pembalap 1 wajib diisi.", "warning");
      return;
    }

    const sanitizedPhotos: [string, string, string] = ["", "", ""];
    for (let i = 0; i < 3; i++) {
      const raw = driverPhotos[i].trim();
      if (raw) {
        const clean = sanitizeImageUrl(raw);
        if (!clean) {
          addToast(`URL foto Pembalap ${i + 1} tidak valid.`, "warning");
          return;
        }
        sanitizedPhotos[i] = clean;
      }
    }

    const payload = {
      car_number: Number(carNumber),
      team_name: finalTeam,
      car_class: carClass.trim().toUpperCase(),
      color,
      driver_1: driverNames[0].trim(),
      driver_2: driverNames[1].trim(),
      driver_3: driverNames[2].trim(),
      driver_1_photo: sanitizedPhotos[0],
      driver_2_photo: sanitizedPhotos[1],
      driver_3_photo: sanitizedPhotos[2],
      grid_position: gridPos ? Number(gridPos) : editingCarNumber !== null ? undefined : cars.length + 1,
    };

    try {
      if (editingCarNumber !== null) {
        await api.updateEnduranceCar(payload);
        addToast(`Mobil #${carNumber} berhasil diperbarui.`, "success");
      } else {
        await api.addEnduranceCar(payload);
        addToast(`Mobil #${carNumber} berhasil didaftarkan.`, "success");
      }
      handleResetForm();
      loadCars();
    } catch (err: any) {
      addToast(
        err?.message ||
          (editingCarNumber !== null ? "Gagal memperbarui mobil WEC." : "Gagal mendaftarkan mobil WEC."),
        "error"
      );
    }
  };

  const handleDeleteCar = (cNum: number, tName: string) => {
    requestConfirmation({
      title: `Hapus Mobil #${cNum}?`,
      message: `Hapus mobil #${cNum} (${tName}) dari daftar WEC?`,
      confirmText: "Hapus",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteEnduranceCar(cNum);
          addToast(`Mobil #${cNum} dihapus.`, "info");
          loadCars();
        } catch {
          addToast("Gagal menghapus mobil.", "error");
        }
      },
    });
  };

  const handleClearCars = () => {
    requestConfirmation({
      title: "Hapus Semua Mobil WEC?",
      message: "Apakah Anda yakin ingin menghapus seluruh mobil ketahanan yang terdaftar?",
      confirmText: "Hapus Semua",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.clearEnduranceCars();
          addToast("Seluruh mobil ketahanan dihapus.", "info");
          loadCars();
        } catch {
          addToast("Gagal menghapus daftar mobil.", "error");
        }
      },
    });
  };

  const handleToggleMode = async () => {
    try {
      if (sessionMode === "endurance") {
        await api.setSessionMode("sprint");
        addToast("Beralih ke Mode Balap Sprint.", "info");
      } else {
        await api.setSessionMode("endurance");
        addToast("Mode Ketahanan WEC diaktifkan.", "success");
      }
    } catch {
      addToast("Gagal mengubah mode sesi.", "error");
    }
  };

  const handleManualSwap = async (cNum: number, nextDriver: string) => {
    try {
      await api.manualSwap(cNum, nextDriver);
      addToast(`Pembalap mobil #${cNum} diganti ke ${nextDriver}.`, "success");
    } catch {
      addToast("Gagal mengganti pembalap aktif.", "error");
    }
  };

  return (
    <div data-testid="panel-endurance" className="flex flex-col h-full gap-4 select-none overflow-y-auto pr-1">
      {/* Mode Banner */}
      <div className="p-3.5 rounded-xl bg-[#11161F] border border-[#1E2736] flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="font-orbitron font-bold text-xs text-[#F3F6FA]">Mode Ketahanan WEC</span>
          </div>
          <span
            className={`text-[11px] font-mono font-semibold ${
              sessionMode === "endurance" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            {sessionMode === "endurance" ? enduranceState?.phase || "AKTIF" : "SPRINT"}
          </span>
        </div>

        <div className="flex gap-2">
          <ActionButton
            variant={sessionMode === "endurance" ? "secondary" : "primary"}
            size="sm"
            fullWidth
            onClick={handleToggleMode}
          >
            {sessionMode === "endurance" ? (
              <>
                <Square className="w-3.5 h-3.5" />
                <span>Kembali ke Sprint</span>
              </>
            ) : (
              <>
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Aktifkan Mode WEC</span>
              </>
            )}
          </ActionButton>

          <a
            href="/endurance"
            target="_blank"
            rel="noreferrer"
            className="h-8 px-2.5 rounded-lg text-[11px] font-medium bg-[#161D29] hover:bg-[#1C2534] text-slate-200 border border-[#273244] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            <span>Overlay</span>
          </a>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex gap-2">
        <ActionButton
          variant={showAddForm ? "secondary" : "primary"}
          size="md"
          fullWidth
          onClick={handleToggleAddForm}
        >
          {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showAddForm ? "Tutup Form" : "Daftarkan Mobil WEC"}</span>
        </ActionButton>

        <ActionButton
          variant="secondary"
          size="md"
          onClick={loadCars}
          aria-label="Muat ulang daftar mobil"
          title="Muat ulang"
          className="px-3"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </ActionButton>
      </div>

      {showAddForm && (
        <EnduranceCarForm
          editingCarNumber={editingCarNumber}
          carNumber={carNumber}
          gridPos={gridPos}
          carClass={carClass}
          teamSelection={teamSelection}
          customTeamName={customTeamName}
          color={color}
          driverNames={driverNames}
          driverPhotos={driverPhotos}
          teams={teams}
          carsCount={cars.length}
          onCarNumberChange={setCarNumber}
          onGridPosChange={setGridPos}
          onCarClassChange={setCarClass}
          onSelectTeam={handleSelectTeam}
          onCustomTeamChange={(val) => {
            setCustomTeamName(val);
            setTeamName(val);
          }}
          onColorChange={setColor}
          onDriverNameChange={(idx, val) => updateSlot(setDriverNames, idx, val)}
          onDriverPhotoChange={(idx, val) => updateSlot(setDriverPhotos, idx, val)}
          onOpenTeamsPanel={() => setActivePanel("teams")}
          onCancel={handleResetForm}
          onSubmit={handleAddCar}
        />
      )}

      {/* Cars List */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span className="font-mono tabular-nums">Daftar Mobil ({cars.length})</span>
          {cars.length > 0 && (
            <button
              type="button"
              onClick={handleClearCars}
              className="text-red-400 hover:text-red-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Hapus Semua</span>
            </button>
          )}
        </div>

        {cars.length === 0 ? (
          <EmptyState
            compact
            icon={<Car className="w-5 h-5" />}
            title="Belum ada mobil WEC terdaftar"
            description="Tambahkan mobil ketahanan lengkap dengan kelas dan susunan hingga 3 pembalap."
          />
        ) : (
          cars.map((car) => {
            const roster = car.drivers || [car.driver_1, car.driver_2, car.driver_3].filter(Boolean);
            const liveCar = enduranceState?.cars?.find((c: any) => c.car_number === car.car_number);
            const activeDriver = liveCar?.active_driver || car.driver_1;
            const matchedTeam = teams.find((t) => t.name.toLowerCase() === car.team_name.toLowerCase());
            const teamLogoSrc = sanitizeImageUrl(matchedTeam?.logo_url);

            return (
              <div
                key={car.car_number}
                className="p-3 rounded-xl bg-[#11161F] border border-[#1E2736] flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="w-7 h-7 rounded-md flex items-center justify-center font-f1-bold text-xs text-white shrink-0 tabular-nums"
                      style={{ backgroundColor: car.color || "#F59E0B" }}
                    >
                      #{car.car_number}
                    </div>
                    {teamLogoSrc && (
                      <div className="w-7 h-7 rounded-md bg-[#0E131B] border border-[#273244] p-0.5 shrink-0">
                        <SafeImage
                          src={teamLogoSrc}
                          fallbackSrc={CDN_ICONS.DEFAULT_LOGO}
                          alt={car.team_name}
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-[#F3F6FA] truncate">
                        {car.team_name}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono text-slate-400 tabular-nums">
                        <span>{car.car_class}</span>
                        <span>·</span>
                        <label className="inline-flex items-center gap-1">
                          <span>GRID</span>
                          <input
                            type="number"
                            min="1"
                            key={`grid-${car.car_number}-${car.grid_position}`}
                            defaultValue={car.grid_position || 1}
                            onBlur={async (e) => {
                              const val = parseInt(e.target.value, 10);
                              if (val && val !== car.grid_position) {
                                try {
                                  await api.updateEnduranceCar({
                                    car_number: car.car_number,
                                    grid_position: val,
                                  });
                                  addToast(`Grid mobil #${car.car_number} diperbarui ke P${val}.`, "success");
                                  loadCars();
                                } catch {
                                  addToast("Gagal memperbarui posisi grid.", "error");
                                }
                              }
                            }}
                            className="w-10 px-1 py-0.5 rounded bg-[#161D29] border border-[#273244] text-[10px] text-amber-400 text-center focus:outline-none focus:border-amber-500"
                            title="Ubah posisi grid"
                          />
                        </label>
                        {liveCar?.in_pit && <span className="text-amber-400 font-bold">PIT</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(car)}
                      aria-label={`Ubah mobil #${car.car_number}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161D29] transition-colors cursor-pointer"
                      title="Ubah mobil"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCar(car.car_number, car.team_name)}
                      aria-label={`Hapus mobil #${car.car_number}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      title="Hapus mobil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#1E2736]">
                  {roster.map((driverName: string, dIdx: number) => {
                    const isActive =
                      activeDriver?.toLowerCase().trim() === driverName.toLowerCase().trim();
                    const photos = car.driver_photos || [
                      car.driver_1_photo,
                      car.driver_2_photo,
                      car.driver_3_photo,
                    ];
                    const photoUrl = sanitizeImageUrl(photos?.[dIdx]) || DRIVER_PLACEHOLDER_URL;

                    return (
                      <div
                        key={driverName}
                        className={`px-2 py-1 rounded-md text-[11px] flex items-center gap-1.5 border ${
                          isActive
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40 font-semibold"
                            : "bg-[#161D29] text-slate-300 border-[#273244]"
                        }`}
                      >
                        <div className="w-4 h-5 rounded overflow-hidden bg-[#0E131B] shrink-0">
                          <SafeImage
                            src={photoUrl}
                            fallbackSrc={DRIVER_PLACEHOLDER_URL}
                            alt={driverName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span>{driverName}</span>
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => handleManualSwap(car.car_number, driverName)}
                            aria-label={`Ganti pembalap aktif ke ${driverName}`}
                            className="text-slate-400 hover:text-amber-400 cursor-pointer"
                            title="Ganti ke pembalap ini"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {liveCar && (
                  <div className="flex items-center justify-between pt-2 border-t border-[#1E2736] text-[11px] font-mono text-slate-400 tabular-nums">
                    <span>
                      LAP <strong className="text-white">{liveCar.total_laps}</strong>
                    </span>
                    <span>
                      POS <strong className="text-amber-400">P{liveCar.class_position}</strong> (Ovl P
                      {liveCar.overall_position})
                    </span>
                    <span>
                      Terbaik{" "}
                      <strong className="text-slate-200">
                        {liveCar.best_lap ? formatLapTime(liveCar.best_lap) : "--"}
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
