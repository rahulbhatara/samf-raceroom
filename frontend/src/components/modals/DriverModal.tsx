import React, { useState, useEffect } from "react";
import { X, Car, Shield, Link } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { LIVERY_COLORS } from "../../constants/teams";
import { DRIVER_PLACEHOLDER_URL, CDN_BASE_URL } from "../../config/cdn";
import { sanitizeImageUrl } from "../../utils/telemetry";

export const DriverModal: React.FC = () => {
  const activeModal = useRaceStore((s) => s.activeModal);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const setActivePanel = useRaceStore((s) => s.setActivePanel);
  const editingDriver = useRaceStore((s) => s.editingDriver);
  const setEditingDriver = useRaceStore((s) => s.setEditingDriver);
  const drivers = useRaceStore((s) => s.drivers);
  const teams = useRaceStore((s) => s.teams);
  const setTeams = useRaceStore((s) => s.setTeams);
  const setRaceData = useRaceStore((s) => s.setRaceData);
  const addToast = useRaceStore((s) => s.addToast);

  const isEdit = activeModal === "editDriver";
  const isOpen = activeModal === "addDriver" || isEdit;

  const [name, setName] = useState<string>("");
  const [number, setNumber] = useState<string>("");
  const [team, setTeam] = useState<string>("");
  const [customTeam, setCustomTeam] = useState<string>("");
  const [color, setColor] = useState<string>("#E63946");
  const [gridPosition, setGridPosition] = useState<string>("1");
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && teams.length === 0) {
      api.getTeams().then((data) => {
        if (data) setTeams(data);
      }).catch(() => {});
    }
  }, [isOpen, teams.length, setTeams]);

  useEffect(() => {
    if (isEdit && editingDriver) {
      setName(editingDriver.name);
      setNumber(String(editingDriver.number));
      const matched = teams.find((t) => t.name.toLowerCase() === editingDriver.team.toLowerCase());
      if (matched) {
        setTeam(matched.name);
        setCustomTeam("");
      } else {
        setTeam("Custom");
        setCustomTeam(editingDriver.team);
      }
      setColor(editingDriver.color || "#FFFFFF");
      setGridPosition(String(editingDriver.grid_position || 1));
      setPhotoUrl(editingDriver.photo_url || "");
    } else if (activeModal === "addDriver") {
      setName("");
      setNumber("");
      setPhotoUrl("");
      if (teams.length > 0) {
        setTeam(teams[0].name);
        setCustomTeam("");
        setColor(teams[0].color || "#E63946");
      } else {
        setTeam("Custom");
        setCustomTeam("");
        setColor("#E63946");
      }
      setGridPosition(String(drivers.length + 1));
    }
  }, [activeModal, editingDriver, isEdit, drivers.length, teams]);

  if (!isOpen) return null;

  const handleClose = () => {
    setEditingDriver(null);
    setActiveModal(null);
    setIsLoading(false);
  };

  const handleSelectTeam = (teamName: string) => {
    setTeam(teamName);
    if (teamName === "Custom") return;
    const matched = teams.find((t) => t.name === teamName);
    if (matched) {
      setColor(matched.color);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const carNum = parseInt(number, 10);
      const gridPos = parseInt(gridPosition, 10) || drivers.length + 1;
      const finalTeam = team === "Custom" ? customTeam.trim() || "Independent" : team;

      if (!name.trim()) {
        addToast("Driver name is required", "warning");
        setIsLoading(false);
        return;
      }

      if (isNaN(carNum) || carNum <= 0) {
        addToast("Car number must be a valid positive number", "warning");
        setIsLoading(false);
        return;
      }

      const trimmedPhoto = photoUrl.trim();
      const safePhoto = trimmedPhoto ? sanitizeImageUrl(trimmedPhoto) : "";
      if (trimmedPhoto && !safePhoto) {
        addToast("Photo URL must be a valid http(s) or relative URL", "warning");
        setIsLoading(false);
        return;
      }

      if (isEdit && editingDriver) {
        await api.updateDriver({
          number: editingDriver.number,
          new_number: carNum !== editingDriver.number ? carNum : undefined,
          name: name.trim(),
          team: finalTeam,
          color: color || "#FFFFFF",
          grid_position: gridPos,
          photo_url: safePhoto,
        });
        addToast(`Driver #${carNum} "${name}" updated`, "success");
      } else {
        // Check for duplicate number in current roster
        if (drivers.some((d) => d.number === carNum)) {
          addToast(`Car #${carNum} already exists on the grid`, "error");
          setIsLoading(false);
          return;
        }

        await api.addDriver({
          number: carNum,
          name: name.trim(),
          team: finalTeam,
          color: color || "#FFFFFF",
          grid_position: gridPos,
          photo_url: safePhoto,
        });
        addToast(`Driver #${carNum} "${name}" added to grid`, "success");
      }

      // Reload fresh race data
      const raceData = await api.getRaceData();
      setRaceData(raceData);
      handleClose();
    } catch (err: any) {
      addToast(err.message || "Failed to save driver", "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      data-testid="driver-modal"
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150"
    >
      <div className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl p-6 relative max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800/80 mb-5">
          <div className="flex items-center gap-2">
            <Car className="w-4 h-4 text-amber-400" />
            <h2 className="font-orbitron font-bold text-sm text-zinc-100 tracking-wider">
              {isEdit ? `EDIT #${editingDriver?.number}` : "ADD DRIVER"}
            </h2>
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-mono text-zinc-400 mb-1.5">#</label>
              <input
                type="number"
                data-testid="input-driver-number"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="16"
                required
                min={1}
                max={999}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-zinc-400 mb-1.5">GRID</label>
              <input
                type="number"
                data-testid="input-grid-position"
                value={gridPosition}
                onChange={(e) => setGridPosition(e.target.value)}
                placeholder="1"
                required
                min={1}
                max={50}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">NAME</label>
            <input
              type="text"
              data-testid="input-driver-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Claude Vincent"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-mono text-zinc-400">TEAM</label>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  setActivePanel("teams");
                }}
                className="text-[10px] font-mono text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer transition-colors"
                title="Buka Panel Manajemen Tim"
              >
                <Shield className="w-3 h-3" />
                <span>Teams</span>
              </button>
            </div>

            {teams.length === 0 && (
              <div className="p-3 mb-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300/90 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    setActivePanel("teams");
                  }}
                  className="self-start px-2.5 py-1 rounded-lg bg-amber-500 text-black text-[10px] font-orbitron font-bold hover:bg-amber-400 transition-colors"
                >
                  BUKA MANAJEMEN TIM
                </button>
              </div>
            )}

            <select
              data-testid="select-driver-team"
              value={team}
              onChange={(e) => handleSelectTeam(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500 transition-colors cursor-pointer"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
              <option value="Custom">Custom</option>
            </select>

            {team !== "Custom" && (() => {
              const selectedTeamObj = teams.find((t) => t.name === team);
              if (!selectedTeamObj) return null;
              const safeLogoUrl = sanitizeImageUrl(selectedTeamObj.logo_url);
              return (
                <div className="flex items-center gap-2.5 mt-2 px-3 py-2 rounded-xl bg-zinc-900/60 border border-zinc-800/80">
                  {safeLogoUrl ? (
                    <img
                      src={safeLogoUrl}
                      alt={selectedTeamObj.name}
                      className="w-6 h-6 object-contain rounded"
                    />
                  ) : (
                    <div
                      className="w-4 h-4 rounded-full border border-white/20 shrink-0"
                      style={{ backgroundColor: selectedTeamObj.color }}
                    />
                  )}
                  <span className="text-xs font-semibold text-zinc-200">{selectedTeamObj.name}</span>
                  <span className="text-[10px] font-mono text-zinc-500 ml-auto">{selectedTeamObj.color}</span>
                </div>
              );
            })()}

            {team === "Custom" && (
              <input
                type="text"
                data-testid="input-custom-team"
                value={customTeam}
                onChange={(e) => setCustomTeam(e.target.value)}
                placeholder="Enter team name"
                className="w-full mt-2 px-3.5 py-2 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">OUTLINE COLOR</label>
            <div className="flex items-center gap-2 mb-2">
              <div
                className="w-7 h-7 rounded-lg border border-zinc-700 shadow-xs shrink-0"
                style={{ backgroundColor: color }}
              />
              <input
                type="text"
                data-testid="input-driver-color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="#3B82F6"
                className="flex-1 px-3 py-1.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs font-mono text-zinc-100 focus:outline-none focus:border-amber-500"
              />
            </div>
            {/* Palette swatches */}
            <div className="flex flex-wrap gap-1.5">
              {LIVERY_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-6 h-6 rounded-md border transition-transform ${
                    color.toLowerCase() === c.toLowerCase()
                      ? "scale-110 border-white ring-2 ring-amber-400/50"
                      : "border-zinc-700/60 hover:scale-105"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Driver Photo (CDN URL & Live Preview) */}
          <div className="flex flex-col gap-1.5 pt-1 border-t border-zinc-800/80">
            <div className="flex items-center justify-between">
              <label className="text-xs font-mono text-zinc-400">
                PHOTO
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const clean = (name.trim() || `driver_${number || "car"}`).replace(/\s+/g, "_");
                    setPhotoUrl(`${CDN_BASE_URL}/${encodeURIComponent(clean)}.png`);
                  }}
                  className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-amber-400 font-mono transition-colors cursor-pointer"
                  title="Generate template link dari CDN"
                >
                  Template
                </button>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl("")}
                    className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white font-mono transition-colors cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="relative">
              <Link className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="input-driver-photo"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder={`${CDN_BASE_URL}/driver_name.png`}
                className="w-full pl-8.5 pr-3 py-2 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
              />
            </div>

            {/* Live Avatar Preview Container */}
            <div className="border border-zinc-800 rounded-xl p-2.5 flex items-center gap-3 bg-zinc-900/50 mt-0.5">
              <div
                className="w-12 h-14 rounded-lg border-2 bg-zinc-950 flex items-center justify-center shrink-0 overflow-hidden shadow-md"
                style={{ borderColor: color || "#E63946" }}
              >
                <img
                  src={sanitizeImageUrl(photoUrl) || DRIVER_PLACEHOLDER_URL}
                  alt={name || "Driver"}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== DRIVER_PLACEHOLDER_URL) {
                      img.src = DRIVER_PLACEHOLDER_URL;
                    }
                  }}
                />
              </div>
              <div className="flex flex-col text-left overflow-hidden">
                <span className="text-[11px] font-bold text-zinc-200 truncate">
                  Preview
                </span>
                <span className="text-[9px] text-zinc-400 truncate font-mono">
                  {photoUrl || DRIVER_PLACEHOLDER_URL}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-800/80 mt-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-medium rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isLoading}
              data-testid="btn-submit-driver"
              className="px-5 py-2 text-xs font-bold font-orbitron rounded-xl bg-amber-500 text-black hover:bg-amber-400 active:scale-[0.98] transition-all shadow-md disabled:opacity-50 cursor-pointer"
            >
              {isLoading
                ? "Saving..."
                : isEdit
                ? "SAVE"
                : "ADD"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
