import React, { useState, useEffect } from "react";
import { Shield, Plus, Trash2, Edit2, RefreshCw, X, Check, Link } from "lucide-react";
import { api, type TeamItem } from "../../services/api";
import { useRaceStore } from "../../stores/raceStore";
import { CDN_ICONS, getTeamLogo } from "../../config/cdn";
import { requestConfirmation } from "../../utils/dialog";
import { sanitizeImageUrl } from "../../utils/telemetry";
import {
  ActionButton,
  EmptyState,
  IconButton,
  INPUT_CLASS,
  LABEL_CLASS,
  SafeImage,
} from "../ui/Primitives";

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
      addToast("Failed to load teams", "error");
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
      addToast("Team name required", "warning");
      return;
    }

    const trimmedLogo = logoUrl.trim();
    const safeLogo = trimmedLogo ? sanitizeImageUrl(trimmedLogo) : "";
    if (trimmedLogo && !safeLogo) {
      addToast("Invalid logo URL", "warning");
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
        addToast(`Team "${name.trim()}" updated`, "success");
      } else {
        await api.addTeam(formData);
        addToast(`Team "${name.trim()}" added`, "success");
      }

      handleCloseForm();
      await loadTeams();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save team";
      addToast(msg, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (t: TeamItem) => {
    requestConfirmation({
      title: `Delete "${t.name}"?`,
      message: `Remove team "${t.name}" from saved presets?`,
      confirmText: "Delete",
      cancelText: "Cancel",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteTeam(t.id);
          addToast(`Team "${t.name}" deleted`, "success");
          await loadTeams();
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Failed to delete team";
          addToast(msg, "error");
        }
      },
    });
  };

  return (
    <div data-testid="panel-teams" className="flex flex-col h-full gap-3.5 select-none overflow-y-auto pr-0.5">
      {/* Action Header */}
      <div className="flex items-center gap-1.5">
        {!showForm ? (
          <ActionButton
            data-testid="btn-add-team"
            variant="primary"
            size="md"
            fullWidth
            onClick={handleOpenAdd}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Add Team</span>
          </ActionButton>
        ) : (
          <ActionButton variant="secondary" size="md" fullWidth onClick={handleCloseForm}>
            <X className="w-4 h-4" strokeWidth={1.75} />
            <span>Close</span>
          </ActionButton>
        )}

        <IconButton
          size="md"
          variant="default"
          label="Reload teams"
          onClick={loadTeams}
          disabled={loading}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} strokeWidth={1.75} />
        </IconButton>
      </div>

      {/* Add / Edit Inline Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="p-3 rounded-md bg-[#11151C] border border-[#2A3242] flex flex-col gap-3 animate-fade-in"
        >
          <div>
            <label className={LABEL_CLASS}>Team Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ferrari AF Corse"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Livery Color</label>
            <div className="flex items-center gap-2 mb-2">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-8 h-8 rounded border border-[#2A3242] bg-transparent cursor-pointer shrink-0"
              />
              <span className="font-mono text-xs text-slate-300">{color.toUpperCase()}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  aria-label={`Select color ${c}`}
                  title={c}
                  onClick={() => setColor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-5 h-5 rounded border transition-colors cursor-pointer ${
                    color.toUpperCase() === c.toUpperCase()
                      ? "border-white ring-1 ring-amber-400"
                      : "border-black/50 hover:border-slate-300"
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-400">Logo URL (Optional)</label>
              {logoUrl && (
                <IconButton
                  size="xs"
                  variant="ghost"
                  label="Clear logo URL"
                  onClick={() => setLogoUrl("")}
                >
                  <X className="w-3 h-3" strokeWidth={1.75} />
                </IconButton>
              )}
            </div>

            <div className="relative">
              <Link
                className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://example.com/logo.png"
                className={`${INPUT_CLASS} pl-8 font-mono`}
              />
            </div>

            <div className="mt-2 border border-[#1E2430] rounded-md p-2 flex items-center gap-2.5 bg-[#090B0E]">
              <div className="w-9 h-9 rounded border border-[#2A3242] bg-[#171C26] p-1 flex items-center justify-center shrink-0">
                <SafeImage
                  src={sanitizeImageUrl(logoUrl) || CDN_ICONS.DEFAULT_LOGO}
                  fallbackSrc={CDN_ICONS.DEFAULT_LOGO}
                  alt="Logo preview"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-200">Preview</div>
                <div className="text-[10px] text-slate-500 truncate font-mono">
                  {logoUrl || "Default logo"}
                </div>
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-2 border-t border-[#1E2430]">
            <ActionButton variant="secondary" size="md" fullWidth onClick={handleCloseForm}>
              Cancel
            </ActionButton>
            <ActionButton type="submit" variant="primary" size="md" fullWidth disabled={isSubmitting}>
              <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isSubmitting ? "Saving..." : "Save"}</span>
            </ActionButton>
          </div>
        </form>
      )}

      {/* Teams List */}
      <div className="flex flex-col gap-1.5 flex-1">
        {teams.length === 0 ? (
          <EmptyState
            compact
            icon={<Shield className="w-5 h-5" strokeWidth={1.75} />}
            title="No teams"
          />
        ) : (
          teams.map((t) => (
            <div
              key={t.id}
              data-testid={`team-card-${t.id}`}
              className="p-2.5 rounded-md border border-[#1E2430] bg-[#11151C] hover:border-[#2A3242] transition-colors flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded border border-[#2A3242] bg-[#090B0E] p-1 shrink-0 flex items-center justify-center">
                  <SafeImage
                    src={getTeamLogo(t.name, t.logo_url)}
                    fallbackSrc={CDN_ICONS.DEFAULT_LOGO}
                    alt={t.name}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-[#F1F5F9] truncate">{t.name}</span>
                    <span
                      style={{ backgroundColor: t.color }}
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                      title={t.color}
                    />
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                    <span>{t.drivers_count ?? 0} drivers</span>
                    <span>·</span>
                    <span>{t.cars_count ?? 0} WEC</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <IconButton
                  size="xs"
                  variant="ghost"
                  label={`Edit team ${t.name}`}
                  onClick={() => handleOpenEdit(t)}
                >
                  <Edit2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                </IconButton>
                <IconButton
                  size="xs"
                  variant="danger"
                  label={`Delete team ${t.name}`}
                  onClick={() => handleDelete(t)}
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                </IconButton>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
