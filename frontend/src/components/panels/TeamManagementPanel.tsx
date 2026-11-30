import React, { useState, useEffect } from "react";
import { Shield, Plus, Trash2, Edit2, RefreshCw, X, Check, Link } from "lucide-react";
import { api, type TeamItem } from "../../services/api";
import { useRaceStore } from "../../stores/raceStore";
import { CDN_BASE_URL, CDN_ICONS, getTeamLogo } from "../../config/cdn";
import { requestConfirmation } from "../../utils/dialog";
import { sanitizeImageUrl } from "../../utils/telemetry";

const PRESET_COLORS = [
  "#E10600", // F1 Red / Ferrari
  "#00D2BE", // Mercedes Teal
  "#3B82F6", // Electric Blue
  "#FF8000", // McLaren Papaya
  "#F59E0B", // Amber
  "#10B981", // Emerald Green
  "#EC4899", // Vibrant Pink
  "#8B5CF6", // Purple
  "#00E5FF", // Neon Cyan
  "#FFFFFF", // White
  "#1E41FF", // Red Bull Blue
  "#000000", // Black
];

export const TeamManagementPanel: React.FC = () => {
  const teams = useRaceStore((s) => s.teams);
  const setTeams = useRaceStore((s) => s.setTeams);
  const addToast = useRaceStore((s) => s.addToast);

  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingTeam, setEditingTeam] = useState<TeamItem | null>(null);

  // Form states
  const [name, setName] = useState("");
  const [color, setColor] = useState("#E10600");
  const [logoUrl, setLogoUrl] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadTeams = async () => {
    try {
      setLoading(true);
      const data = await api.getTeams();
      setTeams(data);
    } catch {
      addToast("Gagal memuat daftar tim", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeams();
  }, []);

  const handleOpenAdd = () => {
    setEditingTeam(null);
    setName("");
    setColor("#E10600");
    setLogoUrl("");
    setShowForm(true);
  };

  const handleOpenEdit = (t: TeamItem) => {
    setEditingTeam(t);
    setName(t.name);
    setColor(t.color);
    setLogoUrl(t.logo_url || "");
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingTeam(null);
    setName("");
    setLogoUrl("");
    setIsSubmitting(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      addToast("Nama tim wajib diisi", "warning");
      return;
    }

    const trimmedLogo = logoUrl.trim();
    const safeLogo = trimmedLogo ? sanitizeImageUrl(trimmedLogo) : CDN_ICONS.DEFAULT_LOGO;
    if (trimmedLogo && !safeLogo) {
      addToast("URL logo harus diawali http(s):// atau path relatif /", "warning");
      return;
    }

    try {
      setIsSubmitting(true);
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("color", color);
      formData.append("logo_url", safeLogo);

      if (editingTeam) {
        formData.append("team_id", String(editingTeam.id));
        await api.updateTeam(formData);
        addToast(`Tim '${name}' berhasil diperbarui`, "success");
      } else {
        await api.addTeam(formData);
        addToast(`Tim '${name}' berhasil ditambahkan`, "success");
      }

      handleCloseForm();
      await loadTeams();
    } catch (err: any) {
      addToast(err.message || "Gagal menyimpan tim", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (t: TeamItem) => {
    requestConfirmation({
      title: `HAPUS TIM '${t.name}'?`,
      message: `Hapus tim '${t.name}'? File logo akan dihapus dari server.`,
      confirmText: "HAPUS TIM",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteTeam(t.id);
          addToast(`Tim '${t.name}' berhasil dihapus`, "success");
          await loadTeams();
        } catch (err: any) {
          addToast(err.message || "Gagal menghapus tim", "error");
        }
      },
    });
  };

  return (
    <div data-testid="panel-teams" className="flex flex-col h-full gap-4 select-none overflow-y-auto pr-1">
      {/* Top Banner */}
      <div className="p-3 rounded-xl bg-gradient-to-r from-zinc-900/80 via-zinc-900/60 to-zinc-950/80 border border-zinc-800 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-amber-400" />
          <div className="font-orbitron font-bold text-xs tracking-wider text-white">
              TEAM & LIVERY
            </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={loadTeams}
            disabled={loading}
            title="Muat ulang"
            className="p-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          {!showForm && (
            <button
              data-testid="btn-add-team"
              onClick={handleOpenAdd}
              className="flex items-center gap-1 py-1.5 px-3 rounded-lg text-[10px] font-orbitron font-bold bg-amber-500 hover:bg-amber-400 text-black transition-all cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>TIM</span>
            </button>
          )}
        </div>
      </div>

      {/* Add / Edit Form Modal-like inline drawer */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="p-4 rounded-xl bg-zinc-900/90 border border-amber-500/40 flex flex-col gap-3 shadow-lg animate-in fade-in duration-150"
        >
          {/* Team Name */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-orbitron text-zinc-400">TIM</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Ferrari AF Corse"
              className="bg-zinc-950 border border-zinc-800 focus:border-amber-400 rounded-lg px-3 py-1.5 text-xs text-zinc-100 outline-none"
            />
          </div>

          {/* Livery Color Picker */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-orbitron text-zinc-400">OUTLINE COLOR</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-8 h-8 rounded border border-zinc-700 bg-transparent cursor-pointer shrink-0"
              />
              <span className="font-mono text-xs text-zinc-300 font-bold px-2 py-1 rounded bg-zinc-950 border border-zinc-800">
                {color.toUpperCase()}
              </span>
            </div>
            {/* Color palette */}
            <div className="flex flex-wrap gap-1.5 mt-1">
              {PRESET_COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setColor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-5 h-5 rounded-full border transition-transform ${
                    color.toUpperCase() === c.toUpperCase()
                      ? "scale-110 border-white ring-2 ring-amber-400"
                      : "border-black/50 hover:scale-105"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Logo CDN URL Input & Live Preview */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-orbitron text-zinc-400">
                LOGO
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setLogoUrl(CDN_ICONS.DEFAULT_LOGO)}
                  className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-mono transition-colors cursor-pointer"
                  title="Gunakan logo default SAMC"
                >
                  Default
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const fallbackName = name.trim() || "NamaTim";
                    setLogoUrl(`${CDN_BASE_URL}/${encodeURIComponent(fallbackName)}.png`);
                  }}
                  className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-amber-400 font-mono transition-colors cursor-pointer"
                  title="Generate link dari jsDelivr"
                >
                  Template
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder={`${CDN_BASE_URL}/NamaTim.png`}
                  className="w-full bg-zinc-950 border border-zinc-700 focus:border-amber-400 rounded-lg pl-8 pr-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none transition-colors font-mono"
                />
              </div>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl("")}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white cursor-pointer"
                  title="Hapus URL"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Live Preview Box */}
            <div className="border border-zinc-800 rounded-xl p-2.5 flex items-center gap-3 bg-zinc-950/60">
              <div className="w-12 h-12 rounded-lg border border-zinc-800 bg-zinc-900/80 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src={sanitizeImageUrl(logoUrl) || CDN_ICONS.DEFAULT_LOGO}
                  alt="Preview"
                  className="w-10 h-10 object-contain drop-shadow"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== CDN_ICONS.DEFAULT_LOGO) {
                      img.src = CDN_ICONS.DEFAULT_LOGO;
                    }
                  }}
                />
              </div>
              <div className="flex flex-col text-left overflow-hidden">
                <span className="text-[11px] font-bold text-zinc-200 truncate">
                  Preview
                </span>
                <span className="text-[9px] text-zinc-400 truncate font-mono">
                  {logoUrl || CDN_ICONS.DEFAULT_LOGO}
                </span>
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex gap-2 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={handleCloseForm}
              className="flex-1 py-1.5 rounded-lg text-xs font-sans bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-1.5 rounded-lg text-xs font-orbitron font-bold bg-amber-500 hover:bg-amber-400 text-black transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Menyimpan...</span>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>SIMPAN</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Teams List */}
      <div className="flex flex-col gap-2 flex-1">
        {teams.length === 0 ? (
          <div className="h-48 flex flex-col items-center justify-center text-center p-6 rounded-xl border border-zinc-800 bg-zinc-900/30 text-zinc-500 text-xs">
            <Shield className="w-8 h-8 text-zinc-700 mb-2" />
            <span className="font-orbitron font-bold text-zinc-400">BELUM ADA TIM TERDAFTAR</span>
          </div>
        ) : (
          teams.map((t) => (
            <div
              key={t.id}
              data-testid={`team-card-${t.id}`}
              className="p-3 rounded-xl border border-zinc-800 bg-zinc-900/50 hover:bg-zinc-900/80 transition-all flex items-center justify-between gap-3 group shadow-sm"
            >
              {/* Left: Logo & Details */}
              <div className="flex items-center gap-3 overflow-hidden">
                <div
                  style={{ borderColor: `${t.color}40`, backgroundColor: `${t.color}15` }}
                  className="w-10 h-10 rounded-lg border p-1 shrink-0 flex items-center justify-center overflow-hidden"
                >
                  <img
                    src={getTeamLogo(t.name, t.logo_url)}
                    alt={t.name}
                    className="w-8 h-8 object-contain"
                    onError={(e) => {
                      const img = e.target as HTMLImageElement;
                      if (!img.dataset.retried) {
                        img.dataset.retried = "true";
                        img.src = CDN_ICONS.DEFAULT_LOGO;
                      } else {
                        img.style.display = "none";
                      }
                    }}
                  />
                </div>
                <div className="flex flex-col truncate">
                  <div className="flex items-center gap-2">
                    <span className="font-f1-bold font-bold text-xs text-zinc-100 truncate">
                      {t.name}
                    </span>
                    <span
                      style={{ backgroundColor: t.color }}
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/50"
                      title={t.color}
                    />
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-zinc-400 font-mono mt-0.5">
                    <span>{t.drivers_count ?? 0} drivers</span>
                    <span>•</span>
                    <span>{t.cars_count ?? 0} cars WEC</span>
                  </div>
                </div>
              </div>

              {/* Right: Actions */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => handleOpenEdit(t)}
                  title="Edit Tim"
                  className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleDelete(t)}
                  title="Hapus Tim"
                  className="p-1.5 rounded-md text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
