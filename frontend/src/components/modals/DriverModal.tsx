import React, { useState, useEffect } from "react";
import { Car, Shield, Link } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { LIVERY_COLORS } from "../../constants/teams";
import { DRIVER_PLACEHOLDER_URL } from "../../config/cdn";
import { sanitizeImageUrl } from "../../utils/telemetry";
import {
  ActionButton,
  INPUT_CLASS,
  LABEL_CLASS,
  ModalShell,
  SELECT_CLASS,
  SafeImage,
} from "../ui/Primitives";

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
      api
        .getTeams()
        .then((data) => {
          if (data) setTeams(data);
        })
        .catch(() => {});
    }
  }, [isOpen, teams.length, setTeams]);

  useEffect(() => {
    if (isEdit && editingDriver) {
      setName(editingDriver.name);
      setNumber(String(editingDriver.number));
      const matched = teams.find(
        (t) => t.name.toLowerCase() === editingDriver.team.toLowerCase()
      );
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
      const finalTeam = team === "Custom" ? customTeam.trim() || "Independen" : team;

      if (!name.trim()) {
        addToast("Nama pembalap wajib diisi", "warning");
        setIsLoading(false);
        return;
      }

      if (isNaN(carNum) || carNum <= 0) {
        addToast("Nomor mobil harus berupa angka positif", "warning");
        setIsLoading(false);
        return;
      }

      const trimmedPhoto = photoUrl.trim();
      const safePhoto = trimmedPhoto ? sanitizeImageUrl(trimmedPhoto) : "";
      if (trimmedPhoto && !safePhoto) {
        addToast("URL foto harus berupa tautan http(s) atau path relatif yang valid", "warning");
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
        addToast(`Pembalap #${carNum} "${name.trim()}" diperbarui`, "success");
      } else {
        if (drivers.some((d) => d.number === carNum)) {
          addToast(`Mobil #${carNum} sudah terdaftar di grid`, "error");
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
        addToast(`Pembalap #${carNum} "${name.trim()}" ditambahkan ke grid`, "success");
      }

      const raceData = await api.getRaceData();
      setRaceData(raceData);
      handleClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan data pembalap";
      addToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  const selectedTeamObj = team !== "Custom" ? teams.find((t) => t.name === team) : undefined;
  const safeLogoUrl = selectedTeamObj ? sanitizeImageUrl(selectedTeamObj.logo_url) : "";
  const safePreviewPhoto = sanitizeImageUrl(photoUrl) || DRIVER_PLACEHOLDER_URL;

  return (
    <ModalShell
      testId="driver-modal"
      title={isEdit ? `Edit Pembalap #${editingDriver?.number}` : "Tambah Pembalap"}
      icon={<Car className="w-4 h-4" />}
      onClose={handleClose}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="driver-number" className={LABEL_CLASS}>
              Nomor Mobil (#)
            </label>
            <input
              id="driver-number"
              type="number"
              data-testid="input-driver-number"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              placeholder="16"
              required
              min={1}
              max={999}
              className={`${INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="driver-grid" className={LABEL_CLASS}>
              Posisi GRID
            </label>
            <input
              id="driver-grid"
              type="number"
              data-testid="input-grid-position"
              value={gridPosition}
              onChange={(e) => setGridPosition(e.target.value)}
              placeholder="1"
              required
              min={1}
              max={50}
              className={`${INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="driver-name" className={LABEL_CLASS}>
            Nama Pembalap
          </label>
          <input
            id="driver-name"
            type="text"
            data-testid="input-driver-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Claude Vincent"
            required
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="driver-team" className="text-[11px] font-medium text-slate-400">
              Tim Balap
            </label>
            <button
              type="button"
              onClick={() => {
                handleClose();
                setActivePanel("teams");
              }}
              className="text-[11px] font-medium text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer transition-colors"
              title="Buka Panel Manajemen Tim"
            >
              <Shield className="w-3 h-3" />
              <span>Kelola Tim</span>
            </button>
          </div>

          {teams.length === 0 && (
            <div className="p-2.5 mb-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300 flex items-center justify-between gap-2">
              <span>Belum ada daftar tim tersimpan.</span>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  setActivePanel("teams");
                }}
                className="px-2.5 py-1 rounded-md bg-amber-500 text-[#0A0D12] text-[10px] font-bold hover:bg-amber-400 transition-colors shrink-0 cursor-pointer"
              >
                Buka Tim
              </button>
            </div>
          )}

          <select
            id="driver-team"
            data-testid="select-driver-team"
            value={team}
            onChange={(e) => handleSelectTeam(e.target.value)}
            className={SELECT_CLASS}
          >
            {teams.map((t) => (
              <option key={t.id} value={t.name}>
                {t.name}
              </option>
            ))}
            <option value="Custom">Tim Kustom</option>
          </select>

          {selectedTeamObj && (
            <div className="flex items-center gap-2.5 mt-2 px-3 py-2 rounded-lg bg-[#0E131B] border border-[#1E2736]">
              {safeLogoUrl ? (
                <SafeImage
                  src={safeLogoUrl}
                  alt={selectedTeamObj.name}
                  className="w-6 h-6 object-contain rounded shrink-0"
                  fallbackClassName="w-6 h-6 rounded shrink-0"
                />
              ) : (
                <div
                  className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                  style={{ backgroundColor: selectedTeamObj.color }}
                />
              )}
              <span className="text-xs font-medium text-slate-200 truncate">
                {selectedTeamObj.name}
              </span>
              <span className="text-[10px] font-mono text-slate-500 ml-auto uppercase">
                {selectedTeamObj.color}
              </span>
            </div>
          )}

          {team === "Custom" && (
            <input
              type="text"
              data-testid="input-custom-team"
              value={customTeam}
              onChange={(e) => setCustomTeam(e.target.value)}
              placeholder="Masukkan nama tim"
              className={`${INPUT_CLASS} mt-2`}
            />
          )}
        </div>

        <div>
          <label htmlFor="driver-color" className={LABEL_CLASS}>
            Warna Aksen Mobil
          </label>
          <div className="flex items-center gap-2 mb-2">
            <div
              className="w-8 h-8 rounded-lg border border-[#2C384D] shrink-0"
              style={{ backgroundColor: color }}
            />
            <input
              id="driver-color"
              type="text"
              data-testid="input-driver-color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="#3B82F6"
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LIVERY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Pilih warna ${c}`}
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                className={`w-6 h-6 rounded-md border transition-transform cursor-pointer ${
                  color.toLowerCase() === c.toLowerCase()
                    ? "scale-110 border-white ring-2 ring-amber-400/60"
                    : "border-[#273244] hover:scale-105"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-3 border-t border-[#1E2736]">
          <div className="flex items-center justify-between">
            <label htmlFor="driver-photo" className="text-[11px] font-medium text-slate-400">
              URL Foto Pembalap (Opsional)
            </label>
            {photoUrl && (
              <button
                type="button"
                onClick={() => setPhotoUrl("")}
                className="text-[10px] px-2 py-0.5 rounded bg-[#161D29] border border-[#273244] text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="relative">
            <Link className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="driver-photo"
              type="text"
              data-testid="input-driver-photo"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="https://example.com/pembalap.png"
              className={`${INPUT_CLASS} pl-8.5 font-mono`}
            />
          </div>

          <div className="border border-[#1E2736] rounded-xl p-2.5 flex items-center gap-3 bg-[#0E131B]">
            <div
              className="w-11 h-13 rounded-lg border-2 bg-[#0A0D12] flex items-center justify-center shrink-0 overflow-hidden"
              style={{ borderColor: color || "#E63946" }}
            >
              <SafeImage
                src={safePreviewPhoto}
                fallbackSrc={DRIVER_PLACEHOLDER_URL}
                alt={name || "Foto Pembalap"}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex flex-col text-left min-w-0">
              <span className="text-[11px] font-semibold text-slate-200 truncate">
                Pratinjau Avatar
              </span>
              <span className="text-[10px] text-slate-500 truncate font-mono">
                {photoUrl || "Menggunakan avatar bawaan lokal"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#1E2736]">
          <ActionButton variant="secondary" size="md" onClick={handleClose}>
            Batal
          </ActionButton>

          <ActionButton
            type="submit"
            variant="primary"
            size="md"
            disabled={isLoading}
            data-testid="btn-submit-driver"
          >
            {isLoading ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Tambah Pembalap"}
          </ActionButton>
        </div>
      </form>
    </ModalShell>
  );
};
