import React, { useState, useEffect } from "react";
import { Trophy, Plus, Trash2, ArrowRightLeft, ExternalLink, RefreshCw, CheckCircle, Car, Square, Edit2, X } from "lucide-react";
import { api } from "../../services/api";
import { useRaceStore } from "../../stores/raceStore";
import { requestConfirmation } from "../../utils/dialog";
import { CDN_ICONS, DRIVER_PLACEHOLDER_URL } from "../../config/cdn";
import { formatLapTime } from "../../utils/formatters";
import { sanitizeImageUrl } from "../../utils/telemetry";
import { ActionButton, EmptyState, IconButton, SafeImage } from "../ui/Primitives";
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
      addToast("Failed to load WEC cars", "error");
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
        if (!cancelled) addToast("Failed to load WEC cars", "error");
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
      addToast("Car #, team, and Driver 1 required", "warning");
      return;
    }

    const sanitizedPhotos: [string, string, string] = ["", "", ""];
    for (let i = 0; i < 3; i++) {
      const raw = driverPhotos[i].trim();
      if (raw) {
        const clean = sanitizeImageUrl(raw);
        if (!clean) {
          addToast(`Invalid Driver ${i + 1} photo URL`, "warning");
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
        addToast(`Car #${carNumber} updated`, "success");
      } else {
        await api.addEnduranceCar(payload);
        addToast(`Car #${carNumber} added`, "success");
      }
      handleResetForm();
      loadCars();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : editingCarNumber !== null
          ? "Failed to update car"
          : "Failed to add car";
      addToast(msg, "error");
    }
  };

  const handleDeleteCar = (cNum: number, tName: string) => {
    requestConfirmation({
      title: `Delete Car #${cNum}?`,
      message: `Remove car #${cNum} (${tName}) from WEC grid?`,
      confirmText: "Delete",
      cancelText: "Cancel",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteEnduranceCar(cNum);
          addToast(`Car #${cNum} removed`, "info");
          loadCars();
        } catch {
          addToast("Failed to remove car", "error");
        }
      },
    });
  };

  const handleClearCars = () => {
    requestConfirmation({
      title: "Clear All WEC Cars?",
      message: "Remove every registered endurance car from the session?",
      confirmText: "Clear All",
      cancelText: "Cancel",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.clearEnduranceCars();
          addToast("All WEC cars cleared", "info");
          loadCars();
        } catch {
          addToast("Failed to clear cars", "error");
        }
      },
    });
  };

  const handleToggleMode = async () => {
    try {
      if (sessionMode === "endurance") {
        await api.setSessionMode("sprint");
        addToast("Switched to Sprint mode", "info");
      } else {
        await api.setSessionMode("endurance");
        addToast("WEC mode active", "success");
      }
    } catch {
      addToast("Failed to switch mode", "error");
    }
  };

  const handleManualSwap = async (cNum: number, nextDriver: string) => {
    try {
      await api.manualSwap(cNum, nextDriver);
      addToast(`#${cNum} driver swapped to ${nextDriver}`, "success");
    } catch {
      addToast("Driver swap failed", "error");
    }
  };

  return (
    <div data-testid="panel-endurance" className="flex flex-col h-full gap-3.5 select-none overflow-y-auto pr-0.5">
      {/* Mode Banner */}
      <div className="p-3 rounded-md bg-[#11151C] border border-[#1E2430] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
            <span className="font-orbitron font-bold text-xs tracking-wide text-[#F1F5F9]">WEC Mode</span>
          </div>
          <span
            className={`text-[11px] font-mono font-semibold ${
              sessionMode === "endurance" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            {sessionMode === "endurance" ? enduranceState?.phase || "ACTIVE" : "SPRINT"}
          </span>
        </div>

        <div className="flex gap-1.5">
          <ActionButton
            variant={sessionMode === "endurance" ? "secondary" : "primary"}
            size="sm"
            fullWidth
            onClick={handleToggleMode}
          >
            {sessionMode === "endurance" ? (
              <>
                <Square className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Switch to Sprint</span>
              </>
            ) : (
              <>
                <CheckCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Enable WEC</span>
              </>
            )}
          </ActionButton>

          <a
            href="/endurance"
            target="_blank"
            rel="noreferrer"
            className="h-7 px-2.5 rounded-md text-[11px] font-medium bg-[#171C26] hover:bg-[#1E2533] text-slate-200 border border-[#2A3242] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <ExternalLink className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
            <span>Overlay</span>
          </a>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex gap-1.5">
        <ActionButton
          variant={showAddForm ? "secondary" : "primary"}
          size="md"
          fullWidth
          onClick={handleToggleAddForm}
        >
          {showAddForm ? <X className="w-4 h-4" strokeWidth={1.75} /> : <Plus className="w-4 h-4" strokeWidth={1.75} />}
          <span>{showAddForm ? "Close" : "Add Car"}</span>
        </ActionButton>

        <IconButton
          size="md"
          variant="default"
          label="Reload WEC cars"
          onClick={loadCars}
          disabled={loading}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} strokeWidth={1.75} />
        </IconButton>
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
          <span className="font-mono tabular-nums">Cars ({cars.length})</span>
          {cars.length > 0 && (
            <button
              type="button"
              onClick={handleClearCars}
              className="text-red-400 hover:text-red-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" strokeWidth={1.75} />
              <span>Clear All</span>
            </button>
          )}
        </div>

        {cars.length === 0 ? (
          <EmptyState
            compact
            icon={<Car className="w-5 h-5" strokeWidth={1.75} />}
            title="No WEC cars"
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
                className="p-2.5 rounded-md bg-[#11151C] border border-[#1E2430] flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="w-7 h-7 rounded flex items-center justify-center font-f1-bold text-xs text-white shrink-0 tabular-nums"
                      style={{ backgroundColor: car.color || "#F59E0B" }}
                    >
                      #{car.car_number}
                    </div>
                    {teamLogoSrc && (
                      <div className="w-7 h-7 rounded bg-[#090B0E] border border-[#2A3242] p-0.5 shrink-0">
                        <SafeImage
                          src={teamLogoSrc}
                          fallbackSrc={CDN_ICONS.DEFAULT_LOGO}
                          alt={car.team_name}
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-[#F1F5F9] truncate">
                        {car.team_name}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-mono text-slate-400 tabular-nums">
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
                                  addToast(`#${car.car_number} grid set to P${val}`, "success");
                                  loadCars();
                                } catch {
                                  addToast("Failed to update grid", "error");
                                }
                              }
                            }}
                            className="w-10 px-1 py-0.5 rounded bg-[#171C26] border border-[#2A3242] text-[10px] text-amber-400 text-center focus:outline-none focus:border-amber-500"
                            title="Grid position"
                          />
                        </label>
                        {liveCar?.in_pit && <span className="text-amber-400 font-bold">PIT</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <IconButton
                      size="xs"
                      variant="ghost"
                      label={`Edit car #${car.car_number}`}
                      onClick={() => handleOpenEdit(car)}
                    >
                      <Edit2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>
                    <IconButton
                      size="xs"
                      variant="danger"
                      label={`Delete car #${car.car_number}`}
                      onClick={() => handleDeleteCar(car.car_number, car.team_name)}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#1E2430]">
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
                        className={`px-2 py-1 rounded text-[11px] flex items-center gap-1.5 border ${
                          isActive
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40 font-semibold"
                            : "bg-[#171C26] text-slate-300 border-[#2A3242]"
                        }`}
                      >
                        <div className="w-4 h-5 rounded overflow-hidden bg-[#090B0E] shrink-0">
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
                            aria-label={`Swap active driver to ${driverName}`}
                            className="text-slate-400 hover:text-amber-400 cursor-pointer"
                            title={`Swap to ${driverName}`}
                          >
                            <ArrowRightLeft className="w-3 h-3" strokeWidth={1.75} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {liveCar && (
                  <div className="flex items-center justify-between pt-2 border-t border-[#1E2430] text-[11px] font-mono text-slate-400 tabular-nums">
                    <span>
                      LAP <strong className="text-white">{liveCar.total_laps}</strong>
                    </span>
                    <span>
                      POS <strong className="text-amber-400">P{liveCar.class_position}</strong> (Ovl P
                      {liveCar.overall_position})
                    </span>
                    <span>
                      Best{" "}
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
