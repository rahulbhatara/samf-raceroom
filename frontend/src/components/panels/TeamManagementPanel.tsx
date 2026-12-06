import React, { useState, useEffect } from "react";
import { Shield, Plus, Trash2, Edit2, RefreshCw, X, Check, Link } from "lucide-react";
import { api, type TeamItem } from "../../services/api";
import { useRaceStore } from "../../stores/raceStore";
import { CDN_ICONS, getTeamLogo } from "../../config/cdn";
import { requestConfirmation } from "../../utils/dialog";
import { sanitizeImageUrl } from "../../utils/telemetry";
import { ActionButton, EmptyState, INPUT_CLASS, LABEL_CLASS, SafeImage } from "../ui/Primitives";

const PRESET_COLORS = [
  "#E10600",
  "#00D2BE",
  "#3B82F6",
  "#FF8000",
  "#F59E0B",
  "#10B981",
  "#EC4899",
  "#8B5CF6",
  "#00E5FF",
  "#FFFFFF",
  "#1E41FF",
  "#000000",
];

export const TeamManagementPanel: React.FC = () => {
  const teams = useRaceStore((s) => s.teams);
  const setTeams = useRaceStore((s) => s.setTeams);
  const addToast = useRaceStore((s) => s.addToast);

  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingTeam, setEditingTeam] = useState<TeamItem | null>(null);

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
      addToast("Gagal memuat daftar tim.", "error");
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
      addToast("Nama tim wajib diisi.", "warning");
      return;
    }

    const trimmedLogo = logoUrl.trim();
    const safeLogo = trimmedLogo ? sanitizeImageUrl(trimmedLogo) : "";
    if (trimmedLogo && !safeLogo) {
      addToast("URL logo harus diawali http(s):// atau path relatif /.", "warning");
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
        addToast(`Tim '${name}' berhasil diperbarui.`, "success");
      } else {
        await api.addTeam(formData);
        addToast(`Tim '${name}' berhasil ditambahkan.`, "success");
      }

      handleCloseForm();
      await loadTeams();
    } catch (err: any) {
      addToast(err.message || "Gagal menyimpan tim.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (t: TeamItem) => {
    requestConfirmation({
      title: `Hapus Tim '${t.name}'?`,
      message: `Hapus tim '${t.name}' dari daftar?`,
      confirmText: "Hapus Tim",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteTeam(t.id);
          addToast(`Tim '${t.name}' berhasil dihapus.`, "success");
          await loadTeams();
        } catch (err: any) {
          addToast(err.message || "Gagal menghapus tim.", "error");
        }
      },
    });
  };

  return (
    <div data-testid="panel-teams" className="flex flex-col h-full gap-4 select-none overflow-y-auto pr-1">
      {/* Action Header */}
      <div className="flex items-center gap-2">
        {!showForm ? (
          <ActionButton
            data-testid="btn-add-team"
            variant="primary"
            size="md"
            fullWidth
            onClick={handleOpenAdd}
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Tim</span>
          </ActionButton>
        ) : (
          <ActionButton variant="secondary" size="md" fullWidth onClick={handleCloseForm}>
            <X className="w-4 h-4" />
            <span>Tutup Form</span>
          </ActionButton>
        )}

        <ActionButton
          variant="secondary"
          size="md"
          onClick={loadTeams}
          disabled={loading}
          aria-label="Muat ulang tim"
          title="Muat ulang"
          className="px-3"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </ActionButton>
      </div>

      {/* Add / Edit Inline Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="p-3.5 rounded-xl bg-[#11161F] border border-[#273244] flex flex-col gap-3 animate-fade-in"
        >
          <div>
            <label className={LABEL_CLASS}>Nama Tim</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Ferrari AF Corse"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Warna Livery</label>
            <div className="flex items-center gap-2 mb-2">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-8 h-8 rounded border border-[#273244] bg-transparent cursor-pointer shrink-0"
              />
              <span className="font-mono text-xs text-slate-300">{color.toUpperCase()}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  aria-label={`Pilih warna ${c}`}
                  onClick={() => setColor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-5 h-5 rounded-md border transition-transform cursor-pointer ${
                    color.toUpperCase() === c.toUpperCase()
                      ? "scale-110 border-white ring-2 ring-amber-400"
                      : "border-black/50 hover:scale-105"
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-medium text-slate-400">URL Logo (Opsional)</label>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl("")}
                  className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                >
                  Kosongkan
                </button>
              )}
            </div>

            <div className="relative">
              <Link className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://example.com/logo.png"
                className={`${INPUT_CLASS} pl-8 font-mono`}
              />
            </div>

            <div className="mt-2 border border-[#1E2736] rounded-lg p-2 flex items-center gap-2.5 bg-[#0E131B]">
              <div className="w-10 h-10 rounded-md border border-[#273244] bg-[#161D29] p-1 flex items-center justify-center shrink-0">
                <SafeImage
                  src={sanitizeImageUrl(logoUrl) || CDN_ICONS.DEFAULT_LOGO}
                  fallbackSrc={CDN_ICONS.DEFAULT_LOGO}
                  alt="Pratinjau logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-200">Pratinjau Logo</div>
                <div className="text-[10px] text-slate-500 truncate font-mono">
                  {logoUrl || "Menggunakan logo default SAMC"}
                </div>
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-2 border-t border-[#1E2736]">
            <ActionButton variant="secondary" size="md" fullWidth onClick={handleCloseForm}>
              Batal
            </ActionButton>
            <ActionButton type="submit" variant="primary" size="md" fullWidth disabled={isSubmitting}>
              <Check className="w-3.5 h-3.5" />
              <span>{isSubmitting ? "Menyimpan..." : "Simpan"}</span>
            </ActionButton>
          </div>
        </form>
      )}

      {/* Teams List */}
      <div className="flex flex-col gap-2 flex-1">
        {teams.length === 0 ? (
          <EmptyState
            compact
            icon={<Shield className="w-5 h-5" />}
            title="Belum ada tim terdaftar"
            description="Buat profil tim dan warna livery untuk mempercepat pendaftaran pembalap."
          />
        ) : (
          teams.map((t) => (
            <div
              key={t.id}
              data-testid={`team-card-${t.id}`}
              className="p-3 rounded-xl border border-[#1E2736] bg-[#11161F] hover:border-[#2C384D] transition-colors flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg border border-[#273244] bg-[#0E131B] p-1 shrink-0 flex items-center justify-center">
                  <SafeImage
                    src={getTeamLogo(t.name, t.logo_url)}
                    fallbackSrc={CDN_ICONS.DEFAULT_LOGO}
                    alt={t.name}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-[#F3F6FA] truncate">{t.name}</span>
                    <span
                      style={{ backgroundColor: t.color }}
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                      title={t.color}
                    />
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                    <span>{t.drivers_count ?? 0} pembalap</span>
                    <span>·</span>
                    <span>{t.cars_count ?? 0} mobil WEC</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(t)}
                  aria-label={`Ubah tim ${t.name}`}
                  title="Ubah tim"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161D29] transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(t)}
                  aria-label={`Hapus tim ${t.name}`}
                  title="Hapus tim"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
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
