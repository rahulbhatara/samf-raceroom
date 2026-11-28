import React, { useState, useEffect } from "react";
import { Trophy, Plus, Trash2, ArrowRightLeft, ExternalLink, RefreshCw, CheckCircle, Car, Square, Edit2, Link, X } from "lucide-react";
import { api } from "../../services/api";
import { useRaceStore } from "../../stores/raceStore";
import { requestConfirmation } from "../../utils/dialog";
import { DRIVER_PLACEHOLDER_URL, CDN_BASE_URL } from "../../config/cdn";
import { formatLapTime } from "../../utils/formatters";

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

  // Form State
  const [carNumber, setCarNumber] = useState<number | "">("");
  const [gridPos, setGridPos] = useState<number | "">("");
  const [teamSelection, setTeamSelection] = useState("Custom");
  const [teamName, setTeamName] = useState("");
  const [customTeamName, setCustomTeamName] = useState("");
  const [carClass, setCarClass] = useState("HYPERCAR");
  const [color, setColor] = useState("#E10600");
  const [driver1, setDriver1] = useState("");
  const [driver2, setDriver2] = useState("");
  const [driver3, setDriver3] = useState("");
  const [driver1Photo, setDriver1Photo] = useState("");
  const [driver2Photo, setDriver2Photo] = useState("");
  const [driver3Photo, setDriver3Photo] = useState("");

  const loadCars = async () => {
    try {
      setLoading(true);
      const data = await api.getEnduranceCars();
      setCars(data);
    } catch {
      addToast("Failed to load endurance cars", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCars();
    if (teams.length === 0) {
      api.getTeams().then((data) => {
        if (data) setTeams(data);
      }).catch(() => {});
    }
  }, []);

  const handleResetForm = () => {
    setShowAddForm(false);
    setEditingCarNumber(null);
    setCarNumber("");
    setGridPos("");
    setTeamName("");
    setCustomTeamName("");
    setTeamSelection("Custom");
    setDriver1("");
    setDriver2("");
    setDriver3("");
    setDriver1Photo("");
    setDriver2Photo("");
    setDriver3Photo("");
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
    setDriver1("");
    setDriver2("");
    setDriver3("");
    setDriver1Photo("");
    setDriver2Photo("");
    setDriver3Photo("");
  };

  const handleOpenEdit = (car: any) => {
    setEditingCarNumber(car.car_number);
    setCarNumber(car.car_number);
    setGridPos(car.grid_position || "");
    const isTeamMatched = teams.some((t) => t.name.toLowerCase() === car.team_name.toLowerCase());
    if (isTeamMatched) {
      const matched = teams.find((t) => t.name.toLowerCase() === car.team_name.toLowerCase())!;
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
    setDriver1(car.driver_1 || car.drivers?.[0] || "");
    setDriver2(car.driver_2 || car.drivers?.[1] || "");
    setDriver3(car.driver_3 || car.drivers?.[2] || "");
    setDriver1Photo(car.driver_1_photo || car.driver_photos?.[0] || "");
    setDriver2Photo(car.driver_2_photo || car.driver_photos?.[1] || "");
    setDriver3Photo(car.driver_3_photo || car.driver_photos?.[2] || "");
    setShowAddForm(true);
  };

  const handleSelectTeam = (val: string) => {
    setTeamSelection(val);
    if (val === "Custom") {
      setTeamName(customTeamName);
    } else {
      setTeamName(val);
      const matched = teams.find((t) => t.name === val);
      if (matched) {
        setColor(matched.color);
      }
    }
  };

  const handleCustomTeamChange = (val: string) => {
    setCustomTeamName(val);
    setTeamName(val);
  };

  const handleAddCar = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalTeam = teamSelection === "Custom" ? customTeamName.trim() : teamName.trim();
    if (!carNumber || !finalTeam || !driver1.trim()) {
      addToast("Car number, team name, and Driver 1 are required", "warning");
      return;
    }

    try {
      if (editingCarNumber !== null) {
        await api.updateEnduranceCar({
          car_number: Number(carNumber),
          team_name: finalTeam,
          car_class: carClass.trim().toUpperCase(),
          color,
          driver_1: driver1.trim(),
          driver_2: driver2.trim(),
          driver_3: driver3.trim(),
          driver_1_photo: driver1Photo.trim(),
          driver_2_photo: driver2Photo.trim(),
          driver_3_photo: driver3Photo.trim(),
          grid_position: gridPos ? Number(gridPos) : undefined,
        });
        addToast(`Car #${carNumber} updated`, "success");
      } else {
        await api.addEnduranceCar({
          car_number: Number(carNumber),
          team_name: finalTeam,
          car_class: carClass.trim().toUpperCase(),
          color,
          driver_1: driver1.trim(),
          driver_2: driver2.trim(),
          driver_3: driver3.trim(),
          driver_1_photo: driver1Photo.trim(),
          driver_2_photo: driver2Photo.trim(),
          driver_3_photo: driver3Photo.trim(),
          grid_position: gridPos ? Number(gridPos) : cars.length + 1,
        });
        addToast(`Car #${carNumber} registered`, "success");
      }
      handleResetForm();
      loadCars();
    } catch {
      addToast(editingCarNumber ? "Failed to update endurance car" : "Failed to register endurance car", "error");
    }
  };

  const handleDeleteCar = (cNum: number, tName: string) => {
    requestConfirmation({
      title: `DELETE CAR #${cNum}?`,
      message: `Delete Car #${cNum} (${tName})?`,
      confirmText: "DELETE CAR",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteEnduranceCar(cNum);
          addToast(`Car #${cNum} deleted`, "info");
          loadCars();
        } catch {
          addToast("Failed to delete car", "error");
        }
      },
    });
  };

  const handleClearCars = () => {
    requestConfirmation({
      title: "CLEAR ALL ENDURANCE CARS?",
      message: "Are you sure you want to clear ALL endurance cars?",
      confirmText: "CLEAR ALL",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.clearEnduranceCars();
          addToast("All endurance cars cleared", "info");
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
        addToast("Switched to Sprint Race Mode", "info");
      } else {
        await api.setSessionMode("endurance");
        addToast("WEC Endurance Mode Activated!", "success");
      }
    } catch {
      addToast("Failed to switch session mode", "error");
    }
  };

  const handleManualSwap = async (cNum: number, nextDriver: string) => {
    try {
      await api.manualSwap(cNum, nextDriver);
      addToast(`Car #${cNum} driver swapped to ${nextDriver}`, "success");
    } catch {
      addToast("Failed to swap driver", "error");
    }
  };

  return (
    <div data-testid="panel-endurance" className="flex flex-col h-full gap-4 select-none overflow-y-auto pr-1">
      {/* Top Banner & Mode Switch */}
      <div className="p-3 rounded-xl bg-gradient-to-r from-red-950/40 via-zinc-900/60 to-zinc-900/40 border border-red-500/30 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-red-500" />
            <span className="font-orbitron font-bold text-xs tracking-wider text-white">
              FIA WEC ENDURANCE
            </span>
          </div>
          <span className={`px-2 py-0.5 rounded text-[9px] font-f1-bold tracking-widest uppercase border ${
            sessionMode === "endurance"
              ? "bg-red-500/20 text-red-400 border-red-500/30"
              : "bg-zinc-800 text-zinc-400 border-zinc-700"
          }`}>
            {sessionMode === "endurance" ? (enduranceState?.phase || "ACTIVE") : "SPRINT"}
          </span>
        </div>

        <div className="flex gap-2 mt-1">
          <button
            onClick={handleToggleMode}
            className={`flex-1 py-2 px-2.5 rounded-lg text-[10px] font-orbitron font-bold tracking-wider transition-all flex items-center justify-center gap-1 cursor-pointer shadow-sm ${
              sessionMode === "endurance"
                ? "bg-amber-600 hover:bg-amber-500 text-black font-extrabold"
                : "bg-red-600 hover:bg-red-500 text-white"
            }`}
          >
            {sessionMode === "endurance" ? (
              <>
                <Square className="w-3.5 h-3.5 fill-black" />
                <span>SPRINT</span>
              </>
            ) : (
              <>
                <CheckCircle className="w-3.5 h-3.5" />
                <span>WEC</span>
              </>
            )}
          </button>

          <a
            href="/endurance"
            target="_blank"
            rel="noreferrer"
            className="py-2 px-3 rounded-lg text-[10px] font-orbitron font-bold tracking-wider bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-all flex items-center justify-center gap-1 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>OVERLAY</span>
          </a>
        </div>
      </div>

      {/* Action Bar: Register Car Toggle */}
      <div className="flex gap-2">
        <button
          onClick={handleToggleAddForm}
          className="flex-1 py-2.5 px-3 rounded-xl text-xs font-orbitron font-bold tracking-wider bg-amber-500 hover:bg-amber-400 text-black active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_0_12px_rgba(245,158,11,0.2)]"
        >
          {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showAddForm ? "CLOSE FORM" : "REGISTER CAR"}</span>
        </button>

        <button
          onClick={loadCars}
          className="py-2.5 px-3 rounded-xl text-xs font-orbitron font-bold bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 text-zinc-300 transition-all flex items-center justify-center cursor-pointer"
          title="Reload Cars"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Add / Edit Car Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddCar}
          className="p-3.5 rounded-xl bg-zinc-900/90 border border-zinc-700/80 flex flex-col gap-2.5 animate-in fade-in duration-200 shadow-xl"
        >
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] font-mono text-zinc-400">CAR #</label>
              <input
                type="number"
                required
                disabled={editingCarNumber !== null}
                value={carNumber}
                onChange={(e) => setCarNumber(e.target.value ? Number(e.target.value) : "")}
                placeholder="e.g. 6"
                className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-xs text-white focus:outline-none focus:border-amber-500 font-mono disabled:opacity-60"
              />
            </div>
            <div>
              <label className="text-[10px] font-mono text-zinc-400">GRID</label>
              <input
                type="number"
                min="1"
                value={gridPos}
                onChange={(e) => setGridPos(e.target.value ? Number(e.target.value) : "")}
                placeholder={String(cars.length + 1)}
                className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] font-mono text-zinc-400">CLASS</label>
              <select
                value={carClass}
                onChange={(e) => setCarClass(e.target.value)}
                className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-xs text-white focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                <option value="HYPERCAR">HYPERCAR</option>
                <option value="GT PRO">GT PRO</option>
                <option value="LMGT3">LMGT3</option>
                <option value="LMP2">LMP2</option>
                <option value="GT4">GT4</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[10px] font-mono text-zinc-400">TEAM</label>
            {teams.length === 0 && (
              <div className="p-2 mb-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => setActivePanel("teams")}
                  className="self-start px-2 py-0.5 rounded bg-amber-500 text-black text-[9px] font-orbitron font-bold hover:bg-amber-400 transition-colors"
                >
                  BUKA MANAJEMEN TIM
                </button>
              </div>
            )}

            <select
              value={teamSelection}
              onChange={(e) => handleSelectTeam(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-xs text-white focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
              <option value="Custom">Custom</option>
            </select>

            {teamSelection !== "Custom" && (() => {
              const selectedTeamObj = teams.find((t) => t.name === teamSelection);
              if (!selectedTeamObj) return null;
              return (
                <div className="flex items-center gap-2 mt-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-950/80 border border-zinc-800">
                  {selectedTeamObj.logo_url ? (
                    <img
                      src={selectedTeamObj.logo_url}
                      alt={selectedTeamObj.name}
                      className="w-5 h-5 object-contain rounded"
                    />
                  ) : (
                    <div
                      className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                      style={{ backgroundColor: selectedTeamObj.color }}
                    />
                  )}
                  <span className="text-xs font-medium text-zinc-200">{selectedTeamObj.name}</span>
                  <span className="text-[10px] font-mono text-zinc-500 ml-auto">{selectedTeamObj.color}</span>
                </div>
              );
            })()}

            {teamSelection === "Custom" && (
              <input
                type="text"
                required
                value={customTeamName}
                onChange={(e) => handleCustomTeamChange(e.target.value)}
                placeholder="e.g. Porsche Penske Motorsport"
                className="w-full mt-1.5 px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            )}
          </div>

          <div>
            <label className="text-[10px] font-mono text-zinc-400">OUTLINE COLOR</label>
            <div className="flex items-center gap-2 mt-0.5">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-8 h-8 rounded border border-zinc-700 bg-transparent cursor-pointer"
              />
              <span className="font-mono text-xs text-zinc-300">{color}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-1.5 border-t border-zinc-800">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-orbitron text-zinc-400 tracking-wider">
                DRIVERS
              </span>
            </div>

            {/* Driver 1 */}
            <div className="p-2 rounded-lg bg-zinc-950/70 border border-zinc-800 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-mono font-bold text-amber-400 uppercase">D1</span>
                {driver1Photo && (
                  <button
                    type="button"
                    onClick={() => setDriver1Photo("")}
                    className="text-[9px] text-zinc-500 hover:text-white cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="flex gap-2 items-center">
                <div className="w-9 h-11 rounded border border-zinc-700 bg-zinc-900 shrink-0 overflow-hidden flex items-center justify-center">
                  <img
                    src={driver1Photo || DRIVER_PLACEHOLDER_URL}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={(e) => { e.currentTarget.src = DRIVER_PLACEHOLDER_URL; }}
                  />
                </div>
                <div className="flex-1 flex flex-col gap-1">
                  <input
                    type="text"
                    required
                    value={driver1}
                    onChange={(e) => setDriver1(e.target.value)}
                    placeholder="Driver 1"
                    className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                  <div className="relative">
                    <Link className="w-2.5 h-2.5 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={driver1Photo}
                      onChange={(e) => setDriver1Photo(e.target.value)}
                      placeholder={`${CDN_BASE_URL}/driver1.png`}
                      className="w-full pl-6 pr-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-300 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Driver 2 */}
            <div className="p-2 rounded-lg bg-zinc-950/70 border border-zinc-800 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-mono font-bold text-zinc-400 uppercase">D2</span>
                {driver2Photo && (
                  <button
                    type="button"
                    onClick={() => setDriver2Photo("")}
                    className="text-[9px] text-zinc-500 hover:text-white cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="flex gap-2 items-center">
                <div className="w-9 h-11 rounded border border-zinc-700 bg-zinc-900 shrink-0 overflow-hidden flex items-center justify-center">
                  <img
                    src={driver2Photo || DRIVER_PLACEHOLDER_URL}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={(e) => { e.currentTarget.src = DRIVER_PLACEHOLDER_URL; }}
                  />
                </div>
                <div className="flex-1 flex flex-col gap-1">
                  <input
                    type="text"
                    value={driver2}
                    onChange={(e) => setDriver2(e.target.value)}
                    placeholder="Driver 2"
                    className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                  <div className="relative">
                    <Link className="w-2.5 h-2.5 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={driver2Photo}
                      onChange={(e) => setDriver2Photo(e.target.value)}
                      placeholder={`${CDN_BASE_URL}/driver2.png`}
                      className="w-full pl-6 pr-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-300 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Driver 3 */}
            <div className="p-2 rounded-lg bg-zinc-950/70 border border-zinc-800 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-mono font-bold text-zinc-400 uppercase">D3</span>
                {driver3Photo && (
                  <button
                    type="button"
                    onClick={() => setDriver3Photo("")}
                    className="text-[9px] text-zinc-500 hover:text-white cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="flex gap-2 items-center">
                <div className="w-9 h-11 rounded border border-zinc-700 bg-zinc-900 shrink-0 overflow-hidden flex items-center justify-center">
                  <img
                    src={driver3Photo || DRIVER_PLACEHOLDER_URL}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={(e) => { e.currentTarget.src = DRIVER_PLACEHOLDER_URL; }}
                  />
                </div>
                <div className="flex-1 flex flex-col gap-1">
                  <input
                    type="text"
                    value={driver3}
                    onChange={(e) => setDriver3(e.target.value)}
                    placeholder="Driver 3"
                    className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                  <div className="relative">
                    <Link className="w-2.5 h-2.5 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={driver3Photo}
                      onChange={(e) => setDriver3Photo(e.target.value)}
                      placeholder={`${CDN_BASE_URL}/driver3.png`}
                      className="w-full pl-6 pr-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-300 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex gap-2 mt-1">
            <button
              type="button"
              onClick={handleResetForm}
              className="flex-1 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-sans text-xs transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-orbitron font-bold text-xs tracking-wider transition-all cursor-pointer shadow-md"
            >
              {editingCarNumber !== null ? "SIMPAN" : "SAVE"}
            </button>
          </div>
        </form>
      )}

      {/* Cars List */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <span className="font-mono text-[11px] text-zinc-400 tracking-wider">
            CARS ({cars.length})
          </span>
          {cars.length > 0 && (
            <button
              onClick={handleClearCars}
              className="text-[10px] font-mono text-red-400 hover:text-red-300 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>CLEAR ALL</span>
            </button>
          )}
        </div>

        {cars.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 px-4 rounded-xl border border-dashed border-zinc-800 text-zinc-500 text-xs font-mono">
            <Car className="w-8 h-8 opacity-40 mb-2" />
            <span>NO ENDURANCE CARS REGISTERED</span>
          </div>
        ) : (
          cars.map((car) => {
            const roster = car.drivers || [car.driver_1, car.driver_2, car.driver_3].filter(Boolean);
            const liveCar = enduranceState?.cars?.find((c: any) => c.car_number === car.car_number);
            const activeDriver = liveCar?.active_driver || car.driver_1;
            const matchedTeam = teams.find((t) => t.name.toLowerCase() === car.team_name.toLowerCase());

            return (
              <div
                key={car.car_number}
                className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800/80 hover:border-zinc-700 transition-all flex flex-col gap-2"
              >
                {/* Header: #Number, Team, Class, Actions */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center font-f1-bold text-xs text-white shadow-sm shrink-0"
                      style={{ backgroundColor: car.color || "#E10600" }}
                    >
                      #{car.car_number}
                    </div>
                    {matchedTeam?.logo_url && (
                      <img
                        src={matchedTeam.logo_url}
                        alt=""
                        className="w-7 h-7 object-contain rounded bg-zinc-950/80 p-0.5 border border-zinc-800 shrink-0"
                      />
                    )}
                    <div className="flex flex-col">
                      <span className="font-orbitron font-bold text-xs text-white leading-tight">
                        {car.team_name}
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="px-1.5 py-0.2 rounded text-[8px] font-f1-bold tracking-wider bg-zinc-800 text-zinc-300 border border-zinc-700 uppercase">
                          {car.car_class}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="text-[8px] font-mono text-zinc-400">GRID:</span>
                          <input
                            type="number"
                            min="1"
                            key={`grid-${car.car_number}-${car.grid_position}`}
                            defaultValue={car.grid_position || 1}
                            onBlur={async (e) => {
                              const val = parseInt(e.target.value, 10);
                              if (val && val !== car.grid_position) {
                                try {
                                  await api.updateEnduranceCar({ car_number: car.car_number, grid_position: val });
                                  addToast(`Car #${car.car_number} grid updated to P${val}`, "success");
                                  loadCars();
                                } catch {
                                  addToast("Failed to update grid position", "error");
                                }
                              }
                            }}
                            className="w-10 px-1 py-0.2 rounded bg-zinc-950 border border-zinc-700 text-[9px] font-mono text-amber-400 text-center focus:outline-none focus:border-amber-500"
                            title="Edit Grid Position"
                          />
                        </div>
                        {liveCar?.in_pit && (
                          <span className="px-1.5 py-0.2 rounded text-[8px] font-f1-bold tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            PIT
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEdit(car)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all cursor-pointer"
                      title="Edit Car & Photos"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteCar(car.car_number, car.team_name)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-zinc-800 transition-all cursor-pointer"
                      title="Delete Car"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Roster & Active Driver */}
                <div className="flex flex-col gap-1 pt-1.5 border-t border-zinc-800/60">
                  <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-wider">
                    Roster
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {roster.map((driverName: string, dIdx: number) => {
                      const isActive = activeDriver?.toLowerCase().trim() === driverName.toLowerCase().trim();
                      const photos = car.driver_photos || [car.driver_1_photo, car.driver_2_photo, car.driver_3_photo];
                      const photoUrl = photos?.[dIdx] || DRIVER_PLACEHOLDER_URL;

                      return (
                        <div
                          key={driverName}
                          className={`px-2 py-1 rounded text-[10px] font-mono flex items-center gap-1.5 transition-all ${
                            isActive
                              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-bold"
                              : "bg-zinc-950 text-zinc-400 border border-zinc-800"
                          }`}
                        >
                          <div className="w-4 h-5 rounded overflow-hidden bg-zinc-900 border border-white/20 shrink-0">
                            <img
                              src={photoUrl}
                              alt=""
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                if (e.currentTarget.src !== DRIVER_PLACEHOLDER_URL) {
                                  e.currentTarget.src = DRIVER_PLACEHOLDER_URL;
                                }
                              }}
                            />
                          </div>
                          <span>{driverName}</span>
                          {isActive && <span className="text-[8px] tracking-widest text-emerald-400 uppercase font-black">• ACTIVE</span>}
                          {!isActive && (
                            <button
                              onClick={() => handleManualSwap(car.car_number, driverName)}
                              className="text-[9px] text-zinc-500 hover:text-amber-400 ml-0.5 cursor-pointer"
                              title="Manual Swap to this driver"
                            >
                              <ArrowRightLeft className="w-2.5 h-2.5 inline" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live Stats if running */}
                {liveCar && (
                  <div className="flex items-center justify-between pt-1 border-t border-zinc-800/40 text-[10px] font-mono text-zinc-400">
                    <span>LAPS: <strong className="text-white">{liveCar.total_laps}</strong></span>
                    <span>POS: <strong className="text-amber-400">P{liveCar.class_position}</strong> (Ovl P{liveCar.overall_position})</span>
                    <span>BEST: <strong className="text-zinc-200">{liveCar.best_lap ? formatLapTime(liveCar.best_lap) : "--"}</strong></span>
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
