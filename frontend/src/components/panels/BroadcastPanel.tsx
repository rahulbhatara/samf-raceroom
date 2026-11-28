import React, { useState, useEffect, useRef } from "react";
import {
  Tv,
  Play,
  Eye,
  Grid,
  Sparkles,
  Save,
  Upload,
  Plus,
  Trash2,
  Image as ImageIcon,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import type { SponsorBannerData } from "../obs/obsTypes";

interface ActiveDriverItem {
  number: number;
  name: string;
  team?: string;
  color: string;
}

export const BroadcastPanel: React.FC = () => {
  const addToast = useRaceStore((s) => s.addToast);
  const sessionMode = useRaceStore((s) => s.sessionMode);
  const drivers = useRaceStore((s) => s.drivers);
  const enduranceState = useRaceStore((s) => s.enduranceState);
  const broadcastFocus = useRaceStore((s) => s.broadcastFocus);
  const setBroadcastFocus = useRaceStore((s) => s.setBroadcastFocus);
  const graphicsActive = useRaceStore((s) => s.graphicsActive);
  const setGraphicsActive = useRaceStore((s) => s.setGraphicsActive);
  const showGrid = useRaceStore((s) => s.showGrid);
  const setShowGrid = useRaceStore((s) => s.setShowGrid);
  const gridTitle = useRaceStore((s) => s.gridTitle);
  const setGridTitle = useRaceStore((s) => s.setGridTitle);
  const gridTitleImage = useRaceStore((s) => s.gridTitleImage);
  const setGridTitleImage = useRaceStore((s) => s.setGridTitleImage);

  const [gridTitleDraft, setGridTitleDraft] = useState<string | null>(null);
  const [gridTitleImageDraft, setGridTitleImageDraft] = useState<string | null>(null);
  const [isUploadingTitleImage, setIsUploadingTitleImage] = useState(false);
  const [savingTitle, setSavingTitle] = useState(false);
  const gridTitleImageInputRef = useRef<HTMLInputElement | null>(null);

  // Sponsor banners state
  const [sponsorsList, setSponsorsList] = useState<SponsorBannerData[]>([]);
  const [loadingSponsors, setLoadingSponsors] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [sponsorName, setSponsorName] = useState("");
  const [sponsorHeadline, setSponsorHeadline] = useState("");
  const [sponsorSubtitle, setSponsorSubtitle] = useState("");
  const [sponsorLogoUrl, setSponsorLogoUrl] = useState("");
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSavingSponsor, setIsSavingSponsor] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchSponsors = async () => {
    try {
      setLoadingSponsors(true);
      const data = await api.getSponsors();
      if (Array.isArray(data)) {
        setSponsorsList(data);
      }
    } catch {
      // Handled silently
    } finally {
      setLoadingSponsors(false);
    }
  };

  useEffect(() => {
    fetchSponsors();
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const localUrl = URL.createObjectURL(file);
    setPreviewImage(localUrl);

    if (!sponsorName.trim()) {
      const cleanStem = file.name.replace(/\.[^/.]+$/, "").replace(/[_\-]/g, " ");
      setSponsorName(cleanStem.toUpperCase());
    }

    try {
      setIsUploading(true);
      const formData = new FormData();
      formData.append("file", file);
      const res = await api.uploadSponsorImage(formData);
      if (res && res.url) {
        setSponsorLogoUrl(res.url);
        addToast("Gambar banner 18:5 berhasil diupload ke server", "success");
      }
    } catch (err: any) {
      addToast(err.message || "Gagal upload gambar banner", "error");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSaveSponsor = async () => {
    const url = sponsorLogoUrl.trim() || previewImage;
    if (!url) {
      addToast("Pilih file gambar banner atau isi URL gambar", "warning");
      return;
    }
    const name = sponsorName.trim() || "SPONSOR BANNER";

    try {
      setIsSavingSponsor(true);
      const formData = new FormData();
      formData.append("name", name);
      formData.append("logo_url", sponsorLogoUrl.trim() || url);
      formData.append("aspect_ratio", "18:5");
      formData.append("headline", sponsorHeadline.trim());
      formData.append("subtitle", sponsorSubtitle.trim());
      formData.append("display_order", String(sponsorsList.length + 1));
      formData.append("is_active", "true");

      await api.addSponsor(formData);
      addToast(`Banner sponsor '${name}' berhasil ditambahkan`, "success");

      setSponsorName("");
      setSponsorHeadline("");
      setSponsorSubtitle("");
      setSponsorLogoUrl("");
      setPreviewImage(null);
      setShowAddForm(false);
      if (fileInputRef.current) fileInputRef.current.value = "";

      await fetchSponsors();
    } catch (err: any) {
      addToast(err.message || "Gagal menyimpan sponsor banner", "error");
    } finally {
      setIsSavingSponsor(false);
    }
  };

  const handleToggleActive = async (s: SponsorBannerData) => {
    if (!s.id) return;
    const currentActive = s.isActive !== false && (s as any).is_active !== false;
    const nextActive = !currentActive;
    try {
      const formData = new FormData();
      formData.append("sponsor_id", String(s.id));
      formData.append("is_active", String(nextActive));
      await api.updateSponsor(formData);
      addToast(`Status banner '${s.name}' diperbarui`, "info");
      await fetchSponsors();
    } catch {
      addToast("Gagal memperbarui status sponsor", "error");
    }
  };

  const handleDeleteSponsor = (s: SponsorBannerData) => {
    if (!s.id) return;
    requestConfirmation({
      title: `HAPUS BANNER '${s.name}'?`,
      message: `Hapus banner sponsor '${s.name}' dari siaran?`,
      confirmText: "HAPUS",
      onConfirm: async () => {
        try {
          await api.deleteSponsor(s.id!);
          addToast(`Banner '${s.name}' dihapus`, "success");
          await fetchSponsors();
        } catch {
          addToast("Gagal menghapus banner sponsor", "error");
        }
      },
    });
  };

  const handleMoveOrder = async (s: SponsorBannerData, direction: "up" | "down") => {
    if (!s.id) return;
    const currentIndex = sponsorsList.findIndex((item) => item.id === s.id);
    if (currentIndex === -1) return;
    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= sponsorsList.length) return;
    const targetSponsor = sponsorsList[targetIndex];
    if (!targetSponsor.id) return;

    const currentOrder = s.displayOrder ?? (s as any).display_order ?? currentIndex + 1;
    const targetOrder = targetSponsor.displayOrder ?? (targetSponsor as any).display_order ?? targetIndex + 1;

    try {
      const form1 = new FormData();
      form1.append("sponsor_id", String(s.id));
      form1.append("display_order", String(targetOrder));

      const form2 = new FormData();
      form2.append("sponsor_id", String(targetSponsor.id));
      form2.append("display_order", String(currentOrder === targetOrder ? (direction === "up" ? targetOrder - 1 : targetOrder + 1) : currentOrder));

      await Promise.all([api.updateSponsor(form1), api.updateSponsor(form2)]);
      await fetchSponsors();
    } catch {
      // Handled silently
    }
  };

  // Derive driver list for focus override buttons
  const activeDriverList = React.useMemo<ActiveDriverItem[]>(() => {
    if (sessionMode === "endurance" && Array.isArray(enduranceState?.cars) && enduranceState.cars.length > 0) {
      return enduranceState.cars.map((c: any) => ({
        number: c.car_number,
        name: c.active_driver || c.team_name || `Car #${c.car_number}`,
        team: c.team_name,
        color: c.color || "#E10600",
      }));
    }
    return drivers.map((d) => ({
      number: d.number,
      name: d.name,
      team: d.team,
      color: d.color || "#E10600",
    }));
  }, [sessionMode, enduranceState?.cars, drivers]);

  // Handle Toggle Starting Grid
  const handleToggleGrid = async () => {
    const nextState = !showGrid;
    try {
      await api.setBroadcastGrid(nextState);
      setShowGrid(nextState);
      addToast(
        nextState
          ? "Pre-Race Starting Grid On-Air (Broadcast Overlay)"
          : "Starting Grid Hidden (Resumed Normal Director)",
        "info"
      );
    } catch {
      addToast("Failed to toggle Starting Grid presentation", "error");
    }
  };

  // Handle Save Starting Grid Title
  const handleSaveGridTitle = async () => {
    const title = (gridTitleDraft ?? gridTitle).trim() || "STARTING GRID";
    const imageUrl = (gridTitleImageDraft ?? gridTitleImage ?? "").trim();
    setSavingTitle(true);
    try {
      const res = await api.setGridTitleImage(imageUrl, title);
      setGridTitle(res?.grid_title ?? title);
      setGridTitleImage(res?.grid_title_image ?? imageUrl);
      setGridTitleDraft(null);
      setGridTitleImageDraft(null);
      addToast(`Starting Grid title saved: ${title}`, "success");
    } catch {
      addToast("Failed to save Starting Grid title", "error");
    } finally {
      setSavingTitle(false);
    }
  };

  const handleGridTitleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const localUrl = URL.createObjectURL(file);
    setGridTitleImageDraft(localUrl);
    try {
      setIsUploadingTitleImage(true);
      const formData = new FormData();
      formData.append("file", file);
      const res = await api.uploadSponsorImage(formData);
      if (res && res.url) {
        setGridTitleImageDraft(res.url);
        addToast("Gambar judul grid berhasil diupload ke server", "success");
      }
    } catch (err: any) {
      addToast(err.message || "Gagal upload gambar judul grid", "error");
    } finally {
      setIsUploadingTitleImage(false);
    }
  };

  // Handle Toggle Clean Feed
  const handleToggleGraphics = async () => {
    const nextState = !graphicsActive;
    try {
      await api.setGraphicsActive(nextState);
      setGraphicsActive(nextState);
      addToast(
        nextState ? "Broadcast Graphics Enabled" : "Clean Feed Mode Activated (Graphics Hidden)",
        "info"
      );
    } catch {
      addToast("Failed to update broadcast graphics state", "error");
    }
  };

  // Handle Focus Driver
  const handleSetFocus = async (carNumber: number) => {
    try {
      await api.setBroadcastFocus(carNumber);
      setBroadcastFocus(carNumber);
      addToast(`Broadcast Focus locked to Car #${carNumber}`, "info");
    } catch {
      addToast(`Failed to set broadcast focus to #${carNumber}`, "error");
    }
  };

  // Handle Resume Auto Director
  const handleResumeAuto = async () => {
    try {
      await api.setBroadcastFocus(null);
      setBroadcastFocus(null);
      addToast("Autonomous Broadcast Director Resumed", "success");
    } catch {
      addToast("Failed to resume auto broadcast director", "error");
    }
  };

  return (
    <div data-testid="panel-broadcast" className="flex flex-col gap-5 select-none">
      {/* ─── 1. PRE-RACE STARTING GRID PRESENTATION ─────────────────── */}
      <div className="p-3.5 bg-zinc-900/60 rounded-xl border border-zinc-800/80 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-orbitron font-semibold text-zinc-300 tracking-wider">
            <Grid className="w-3.5 h-3.5 text-purple-400" />
            <span>STARTING GRID PRESENTATION</span>
          </div>
          <span
            data-testid="grid-status-badge"
            className={`px-2 py-0.5 rounded text-[9px] font-orbitron font-bold tracking-wider uppercase border flex items-center gap-1.5 ${
              showGrid
                ? "bg-purple-500/20 text-purple-300 border-purple-500/40 shadow-xs"
                : "bg-zinc-800/60 text-zinc-400 border-zinc-700/60"
            }`}
          >
            {showGrid && <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse" />}
            {showGrid ? "ON AIR (LIVE)" : "STANDBY (OFF)"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            data-testid="input-grid-title"
            type="text"
            value={gridTitleDraft ?? gridTitle}
            onChange={(e) => setGridTitleDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSaveGridTitle();
            }}
            placeholder="STARTING GRID"
            className="flex-1 min-w-0 py-2 px-2.5 rounded-lg text-xs font-mono uppercase tracking-wider bg-zinc-950/60 text-zinc-200 placeholder:text-zinc-500 border border-zinc-800 focus:border-purple-500/60 focus:outline-none"
          />
          <button
            data-testid="btn-save-grid-title"
            onClick={handleSaveGridTitle}
            disabled={savingTitle}
            className="py-2 px-3 rounded-lg text-xs font-orbitron font-bold tracking-wider flex items-center gap-1.5 transition-all cursor-pointer border bg-purple-950/40 text-purple-300 border-purple-500/40 hover:bg-purple-900/50 disabled:opacity-50 shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingTitle ? "SAVING..." : "SAVE"}</span>
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <input
            ref={gridTitleImageInputRef}
            data-testid="input-grid-title-image-file"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
            onChange={handleGridTitleImageChange}
            className="hidden"
            id="grid-title-image-upload"
          />
          <div className="flex items-center gap-2">
            <label
              htmlFor="grid-title-image-upload"
              data-testid="btn-upload-grid-title-image"
              className="py-2 px-3 rounded-lg text-xs font-orbitron font-bold tracking-wider flex items-center gap-1.5 transition-all cursor-pointer border border-dashed border-purple-500/50 hover:border-purple-400 bg-purple-500/5 hover:bg-purple-500/10 text-purple-200 shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isUploadingTitleImage ? "MENGUNGGAH..." : "LOGO/GAMBAR"}</span>
            </label>
            <input
              data-testid="input-grid-title-image-url"
              type="text"
              value={gridTitleImageDraft ?? gridTitleImage ?? ""}
              onChange={(e) => setGridTitleImageDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveGridTitle();
              }}
              placeholder="URL gambar opsional (atau upload)"
              className="flex-1 min-w-0 py-2 px-2.5 rounded-lg text-xs font-mono bg-zinc-950/60 text-zinc-200 placeholder:text-zinc-500 border border-zinc-800 focus:border-purple-500/60 focus:outline-none"
            />
            {(gridTitleImageDraft ?? gridTitleImage) && (
              <button
                data-testid="btn-clear-grid-title-image"
                title="Hapus gambar judul"
                onClick={() => {
                  setGridTitleImageDraft("");
                  if (gridTitleImageInputRef.current) gridTitleImageInputRef.current.value = "";
                }}
                className="p-2 rounded-lg hover:bg-rose-950/50 text-rose-400 hover:text-rose-300 border border-zinc-800 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {(gridTitleImageDraft ?? gridTitleImage) && (
            <div
              data-testid="grid-title-image-preview"
              className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-black/40 border border-white/10"
            >
              <img
                src={gridTitleImageDraft ?? gridTitleImage ?? ""}
                alt="Preview judul grid"
                className="h-9 object-contain max-w-[280px]"
              />
              <div className="h-6 w-[2px] bg-white/30" />
              <span className="font-extrabold tracking-widest text-lg uppercase text-white truncate">
                {(gridTitleDraft ?? gridTitle) || "STARTING GRID"}
              </span>
            </div>
          )}
        </div>

        <button
          data-testid="btn-toggle-grid"
          onClick={handleToggleGrid}
          className={`w-full py-2.5 px-3 rounded-lg text-xs font-orbitron font-bold tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer border ${
            showGrid
              ? "bg-purple-600 hover:bg-purple-500 text-white border-purple-400 shadow-[0_0_14px_rgba(168,85,247,0.4)]"
              : "bg-purple-950/40 text-purple-300 border-purple-500/40 hover:bg-purple-900/50"
          }`}
        >
          <Sparkles className="w-4 h-4 text-amber-300" />
          <span>{showGrid ? "HIDE STARTING GRID" : "SHOW STARTING GRID"}</span>
        </button>
      </div>

      {/* ─── 2. STARTING GRID SPONSOR BANNERS (18:5) ────────────────── */}
      <div className="p-3.5 bg-zinc-900/60 rounded-xl border border-zinc-800/80 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-orbitron font-semibold text-zinc-300 tracking-wider">
            <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
            <span>SPONSOR BANNERS (18:5)</span>
          </div>
          <span
            data-testid="sponsor-count-badge"
            className="px-2 py-0.5 rounded text-[9px] font-orbitron font-bold tracking-wider uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30"
          >
            {sponsorsList.filter((s) => s.isActive !== false && (s as any).is_active !== false).length} AKTIF
          </span>
        </div>

        {/* Broadcast Sequence Tip */}
        <div className="p-2 rounded-lg bg-black/40 border border-white/5 text-[10px] font-mono text-zinc-400 leading-relaxed">
          <span className="text-purple-400 font-bold">ALUR SIARAN:</span> P1-P3 (Row 1) → P4-P6 (Row 2) →{" "}
          <span className="text-amber-300 font-bold">Banner 18:5</span> → Row lanjutan. Bergantian jika &gt;1 banner.
        </div>

        {/* Add Banner Toggle Button */}
        <button
          data-testid="btn-toggle-add-sponsor"
          onClick={() => setShowAddForm(!showAddForm)}
          className="w-full py-2 px-3 rounded-lg text-xs font-orbitron font-bold tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer border bg-amber-950/30 text-amber-300 border-amber-500/40 hover:bg-amber-900/40"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAddForm ? "TUTUP FORM UPLOAD" : "UPLOAD BANNER SPONSOR (18:5)"}</span>
        </button>

        {/* Upload & Create Form */}
        {showAddForm && (
          <div
            data-testid="form-add-sponsor"
            className="flex flex-col gap-2.5 p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 animate-in fade-in"
          >
            {/* File Input */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleFileChange}
                className="hidden"
                id="sponsor-file-upload"
              />
              <label
                htmlFor="sponsor-file-upload"
                className="w-full py-2.5 px-3 rounded-lg border border-dashed border-amber-500/50 hover:border-amber-400 bg-amber-500/5 hover:bg-amber-500/10 text-amber-200 text-xs font-mono flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Upload className="w-4 h-4 text-amber-400" />
                <span>{isUploading ? "MENGUNGGAH..." : "PILIH GAMBAR DARI PERANGKAT (18:5)"}</span>
              </label>
            </div>

            {/* 18:5 Live Preview Container */}
            {(previewImage || sponsorLogoUrl) && (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-mono text-zinc-400">PREVIEW RASIO 18:5:</span>
                <div
                  className="w-full rounded bg-black/90 border border-white/40 overflow-hidden flex items-center justify-center relative shadow-inner"
                  style={{ aspectRatio: "18 / 5" }}
                >
                  <img
                    src={sponsorLogoUrl || previewImage || ""}
                    alt="Preview"
                    className="w-full h-full object-contain"
                  />
                  {sponsorHeadline && (
                    <span className="absolute top-1 left-2 text-[9px] font-mono text-amber-400 font-bold bg-black/60 px-1 rounded">
                      {sponsorHeadline}
                    </span>
                  )}
                  {sponsorName && (
                    <span className="absolute bottom-1 left-2 text-[10px] font-bold text-white uppercase bg-black/60 px-1 rounded truncate max-w-[80%]">
                      {sponsorName}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Text Inputs */}
            <input
              data-testid="input-sponsor-name"
              type="text"
              placeholder="Nama Sponsor (misal: LSNN TELEVISION)"
              value={sponsorName}
              onChange={(e) => setSponsorName(e.target.value)}
              className="py-1.5 px-2.5 rounded text-xs font-mono bg-zinc-900 border border-zinc-700 text-zinc-200 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <input
              data-testid="input-sponsor-url"
              type="text"
              placeholder="URL Gambar Alternatif (opsional)"
              value={sponsorLogoUrl}
              onChange={(e) => {
                setSponsorLogoUrl(e.target.value);
                setPreviewImage(e.target.value);
              }}
              className="py-1.5 px-2.5 rounded text-xs font-mono bg-zinc-900 border border-zinc-700 text-zinc-200 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <input
              data-testid="input-sponsor-headline"
              type="text"
              placeholder="Headline / Label (opsional, misal: OFFICIAL PARTNER)"
              value={sponsorHeadline}
              onChange={(e) => setSponsorHeadline(e.target.value)}
              className="py-1.5 px-2.5 rounded text-xs font-mono bg-zinc-900 border border-zinc-700 text-zinc-200 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <input
              data-testid="input-sponsor-subtitle"
              type="text"
              placeholder="Subtitle (opsional)"
              value={sponsorSubtitle}
              onChange={(e) => setSponsorSubtitle(e.target.value)}
              className="py-1.5 px-2.5 rounded text-xs font-mono bg-zinc-900 border border-zinc-700 text-zinc-200 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />

            <button
              data-testid="btn-save-sponsor"
              onClick={handleSaveSponsor}
              disabled={isSavingSponsor || isUploading}
              className="mt-1 py-2 px-3 rounded-lg text-xs font-orbitron font-bold tracking-wider bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-black flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingSponsor ? "MENYIMPAN..." : "SIMPAN BANNER"}</span>
            </button>
          </div>
        )}

        {/* Existing Sponsors List */}
        <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
          {sponsorsList.length === 0 ? (
            <div className="text-xs font-mono text-zinc-500 py-2 text-center italic">
              {loadingSponsors ? "Memuat sponsor..." : "Belum ada banner sponsor diupload"}
            </div>
          ) : (
            sponsorsList.map((s, idx) => {
              const active = s.isActive !== false && (s as any).is_active !== false;
              const imgUrl = s.logoUrl || s.logo_url;
              return (
                <div
                  key={s.id || idx}
                  data-testid={`sponsor-item-${s.id || idx}`}
                  className={`p-2 rounded-lg border transition-all flex flex-col gap-1.5 ${
                    active
                      ? "bg-zinc-950/70 border-zinc-800 text-zinc-200"
                      : "bg-zinc-950/30 border-zinc-800/40 opacity-60 text-zinc-400"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold truncate max-w-[170px]">
                      {s.name}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        title="Geser Urutan Naik"
                        onClick={() => handleMoveOrder(s, "up")}
                        className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                      >
                        <ChevronUp className="w-3 h-3" />
                      </button>
                      <button
                        title="Geser Urutan Turun"
                        onClick={() => handleMoveOrder(s, "down")}
                        className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                      <button
                        data-testid={`btn-toggle-sponsor-active-${s.id || idx}`}
                        title={active ? "Nonaktifkan Banner" : "Aktifkan Banner"}
                        onClick={() => handleToggleActive(s)}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold cursor-pointer ${
                          active
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        {active ? "AKTIF" : "OFF"}
                      </button>
                      <button
                        data-testid={`btn-delete-sponsor-${s.id || idx}`}
                        title="Hapus Banner"
                        onClick={() => handleDeleteSponsor(s)}
                        className="p-1 rounded hover:bg-rose-950/50 text-rose-400 hover:text-rose-300 ml-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* 18:5 Mini Preview */}
                  {imgUrl && (
                    <div
                      className="w-full rounded bg-black/90 border border-white/20 overflow-hidden flex items-center justify-center relative shadow-xs"
                      style={{ aspectRatio: "18 / 5", maxHeight: "50px" }}
                    >
                      <img
                        src={imgUrl}
                        alt={s.name}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ─── 2. MASTER GRAPHICS CONTROL (CLEAN FEED) ────────────────── */}
      <div className="p-3.5 bg-zinc-900/60 rounded-xl border border-zinc-800/80 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-orbitron font-semibold text-zinc-300 tracking-wider">
            <Eye className="w-3.5 h-3.5 text-blue-400" />
            <span>MASTER GRAPHICS OVERLAY</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded text-[9px] font-orbitron font-bold tracking-wider uppercase border ${
              graphicsActive
                ? "bg-blue-500/20 text-blue-300 border-blue-500/40"
                : "bg-rose-500/20 text-rose-400 border-rose-500/40"
            }`}
          >
            {graphicsActive ? "ACTIVE GRAPHICS" : "CLEAN FEED (OFF)"}
          </span>
        </div>

        <button
          data-testid="btn-toggle-graphics"
          onClick={handleToggleGraphics}
          className={`w-full py-2.5 px-3 rounded-lg text-xs font-orbitron font-bold tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer border ${
            graphicsActive
              ? "bg-blue-600/20 text-blue-300 border-blue-500/40 hover:bg-blue-600/30"
              : "bg-rose-600/20 text-rose-300 border-rose-500/40 hover:bg-rose-600/30"
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{graphicsActive ? "SWITCH TO CLEAN FEED" : "ENABLE GRAPHICS"}</span>
        </button>
      </div>

      {/* ─── 3. AUTONOMOUS DIRECTOR & FOCUS OVERRIDE ────────────────── */}
      <div className="p-3.5 bg-zinc-900/60 rounded-xl border border-zinc-800/80 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-orbitron font-semibold text-zinc-300 tracking-wider">
            <Tv className="w-3.5 h-3.5 text-amber-400" />
            <span>DIRECTOR & FOCUS OVERRIDE</span>
          </div>

          <div data-testid="broadcast-status-badge">
            {broadcastFocus ? (
              <span className="px-2 py-0.5 rounded text-[9px] font-orbitron font-bold tracking-wider uppercase bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center gap-1.5 shadow-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                MANUAL #{broadcastFocus}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded text-[9px] font-orbitron font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1.5 shadow-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                AUTO DIRECTOR
              </span>
            )}
          </div>
        </div>

        <button
          data-testid="btn-resume-auto"
          onClick={handleResumeAuto}
          className={`w-full py-2 px-3 rounded-lg text-xs font-orbitron font-bold tracking-wider flex items-center justify-center gap-2 transition-all ${
            broadcastFocus
              ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_12px_rgba(16,185,129,0.3)] animate-pulse"
              : "bg-emerald-950/40 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-900/40"
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>RESUME AUTO DIRECTOR</span>
        </button>

        {/* Focus Driver Quick Selection */}
        <div>
          <div className="text-[10px] font-mono uppercase text-zinc-400 tracking-wider mb-1.5">
            LOCK COCKPIT FOCUS TO CAR:
          </div>

          {activeDriverList.length === 0 ? (
            <div className="text-xs font-mono text-zinc-500 py-1 italic">
              No active drivers on track
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
              {activeDriverList.map((d) => {
                const isSelected = broadcastFocus === d.number;
                return (
                  <button
                    key={d.number}
                    data-testid={`btn-focus-car-${d.number}`}
                    onClick={() => handleSetFocus(d.number)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-mono flex items-center justify-between transition-all border ${
                      isSelected
                        ? "bg-amber-500/30 text-amber-300 border-amber-400 shadow-xs"
                        : "bg-zinc-950/60 hover:bg-zinc-800 text-zinc-300 border-zinc-800"
                    }`}
                    style={{ borderLeft: `3px solid ${d.color}` }}
                  >
                    <span className="font-bold">#{d.number}</span>
                    <span className="text-[10px] text-zinc-400 truncate max-w-[80px]">
                      {d.name.split(" ").pop()}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
