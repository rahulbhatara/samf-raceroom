import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Tv,
  Radio,
  ExternalLink,
  Copy,
  LayoutDashboard,
  LogOut,
  Play,
  Sparkles,
  Eye,
  Grid,
  Save,
  Upload,
  Plus,
  Trash2,
  Image as ImageIcon,
  ChevronUp,
  ChevronDown,
  Check,
} from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { raceWebSocket } from "../../services/websocket";
import { requestConfirmation, requestLogout } from "../../utils/dialog";
import { sanitizeImageUrl } from "../../utils/telemetry";
import type { SponsorBannerData } from "../obs/obsTypes";

const STATUS_BADGE_CLASS: Record<string, string> = {
  connected: "bg-emerald-500/15 text-emerald-400 border-emerald-500/40",
  reconnecting: "bg-amber-500/15 text-amber-400 border-amber-500/40",
  disconnected: "bg-red-500/15 text-red-400 border-red-500/40",
};

const RACE_STATE_BADGE_CLASS: Record<string, string> = {
  Racing: "bg-emerald-500/15 text-emerald-400 border-emerald-500/40",
  Finished: "bg-red-500/15 text-red-400 border-red-500/40",
  PreRace: "bg-amber-500/15 text-amber-400 border-amber-500/40",
};

interface ActiveDriverItem {
  number: number;
  name: string;
  team?: string;
  color: string;
}

export const DirectorDashboard: React.FC = () => {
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

  const connectionStatus = useRaceStore((s) => s.connectionStatus);
  const raceState = useRaceStore((s) => s.raceState);
  const leaderLap = useRaceStore((s) => s.leaderLap);
  const totalLaps = useRaceStore((s) => s.totalLaps);
  const setRaceData = useRaceStore((s) => s.setRaceData);
  const setTeams = useRaceStore((s) => s.setTeams);
  const setCurrentRoute = useRaceStore((s) => s.setCurrentRoute);

  const [copiedUrl, setCopiedUrl] = useState(false);

  // Grid title drafts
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

  // Track object URLs & copy timer for cleanup
  const titleBlobUrlRef = useRef<string | null>(null);
  const sponsorBlobUrlRef = useRef<string | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revokeBlobRef = (ref: React.MutableRefObject<string | null>) => {
    if (ref.current) {
      URL.revokeObjectURL(ref.current);
      ref.current = null;
    }
  };

  // Connect WebSocket and fetch initial data
  useEffect(() => {
    let cancelled = false;
    raceWebSocket.connect();

    const fetchInitial = async () => {
      try {
        const [raceData, teams, sponsors] = await Promise.all([
          api.getRaceData().catch(() => null),
          api.getTeams().catch(() => null),
          api.getSponsors().catch(() => null),
        ]);
        if (cancelled) return;
        if (raceData) setRaceData(raceData);
        if (teams) setTeams(teams);
        if (Array.isArray(sponsors)) setSponsorsList(sponsors);
      } catch {
        // Silently handled
      }
    };

    fetchInitial();

    return () => {
      cancelled = true;
      raceWebSocket.disconnect();
      revokeBlobRef(titleBlobUrlRef);
      revokeBlobRef(sponsorBlobUrlRef);
      if (copiedTimerRef.current) {
        clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, [setRaceData, setTeams]);

  const fetchSponsors = async () => {
    try {
      setLoadingSponsors(true);
      const data = await api.getSponsors();
      if (Array.isArray(data)) {
        setSponsorsList(data);
      }
    } catch {
      // Silently handled
    } finally {
      setLoadingSponsors(false);
    }
  };

  // Drivers for focus selector
  const activeDriverList = useMemo<ActiveDriverItem[]>(() => {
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

  // Master graphics toggle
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

  // Autonomous Director resume
  const handleResumeAuto = async () => {
    try {
      await api.setBroadcastFocus(null);
      setBroadcastFocus(null);
      addToast("Autonomous Broadcast Director Resumed", "success");
    } catch {
      addToast("Failed to resume auto broadcast director", "error");
    }
  };

  // Focus Driver lock
  const handleSetFocus = async (carNumber: number) => {
    try {
      await api.setBroadcastFocus(carNumber);
      setBroadcastFocus(carNumber);
      addToast(`Broadcast Focus locked to Car #${carNumber}`, "info");
    } catch {
      addToast(`Failed to set broadcast focus to #${carNumber}`, "error");
    }
  };

  // Toggle Starting Grid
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

  // Save Starting Grid title
  const handleSaveGridTitle = async () => {
    if (isUploadingTitleImage) {
      addToast("Tunggu proses upload gambar judul selesai", "warning");
      return;
    }
    const title = (gridTitleDraft ?? gridTitle).trim() || "STARTING GRID";
    const rawImageUrl = (gridTitleImageDraft ?? gridTitleImage ?? "").trim();
    if (rawImageUrl.startsWith("blob:")) {
      addToast("Upload gambar judul belum selesai atau gagal", "warning");
      return;
    }
    const imageUrl = rawImageUrl ? sanitizeImageUrl(rawImageUrl) : "";
    if (rawImageUrl && !imageUrl) {
      addToast("URL gambar judul tidak valid", "warning");
      return;
    }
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
    revokeBlobRef(titleBlobUrlRef);
    const localUrl = URL.createObjectURL(file);
    titleBlobUrlRef.current = localUrl;
    setGridTitleImageDraft(localUrl);
    try {
      setIsUploadingTitleImage(true);
      const formData = new FormData();
      formData.append("file", file);
      const res = await api.uploadSponsorImage(formData);
      if (res && res.url) {
        revokeBlobRef(titleBlobUrlRef);
        setGridTitleImageDraft(res.url);
        addToast("Gambar judul grid berhasil diupload ke server", "success");
      } else {
        revokeBlobRef(titleBlobUrlRef);
        setGridTitleImageDraft(null);
        addToast("Gagal upload gambar judul grid", "error");
      }
    } catch (err: any) {
      revokeBlobRef(titleBlobUrlRef);
      setGridTitleImageDraft(null);
      addToast(err.message || "Gagal upload gambar judul grid", "error");
    } finally {
      setIsUploadingTitleImage(false);
      e.target.value = "";
    }
  };

  // Sponsor handlers
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    revokeBlobRef(sponsorBlobUrlRef);
    const localUrl = URL.createObjectURL(file);
    sponsorBlobUrlRef.current = localUrl;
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
        revokeBlobRef(sponsorBlobUrlRef);
        setSponsorLogoUrl(res.url);
        setPreviewImage(res.url);
        addToast("Gambar banner 18:5 berhasil diupload ke server", "success");
      } else {
        revokeBlobRef(sponsorBlobUrlRef);
        setPreviewImage(null);
        addToast("Gagal upload gambar banner", "error");
      }
    } catch (err: any) {
      revokeBlobRef(sponsorBlobUrlRef);
      setPreviewImage(null);
      addToast(err.message || "Gagal upload gambar banner", "error");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveSponsor = async () => {
    const cleanUrl = sanitizeImageUrl(sponsorLogoUrl);
    if (!cleanUrl) {
      addToast("Pilih file gambar banner hingga selesai terunggah atau isi URL gambar yang valid", "warning");
      return;
    }
    const name = sponsorName.trim() || "SPONSOR BANNER";

    try {
      setIsSavingSponsor(true);
      const formData = new FormData();
      formData.append("name", name);
      formData.append("logo_url", cleanUrl);
      formData.append("aspect_ratio", "18:5");
      formData.append("headline", sponsorHeadline.trim());
      formData.append("subtitle", sponsorSubtitle.trim());
      formData.append("display_order", String(sponsorsList.length + 1));
      formData.append("is_active", "true");

      await api.addSponsor(formData);
      addToast(`Banner sponsor '${name}' berhasil ditambahkan`, "success");

      revokeBlobRef(sponsorBlobUrlRef);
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

    const reordered = [...sponsorsList];
    [reordered[currentIndex], reordered[targetIndex]] = [reordered[targetIndex], reordered[currentIndex]];

    const updates = reordered
      .map((item, idx) => {
        const desiredOrder = idx + 1;
        const existingOrder = item.displayOrder ?? (item as any).display_order;
        if (!item.id || existingOrder === desiredOrder) return null;
        const form = new FormData();
        form.append("sponsor_id", String(item.id));
        form.append("display_order", String(desiredOrder));
        return api.updateSponsor(form);
      })
      .filter((p): p is Promise<any> => p !== null);

    if (updates.length === 0) return;

    try {
      await Promise.all(updates);
      await fetchSponsors();
    } catch {
      addToast("Gagal mengubah urutan sponsor", "error");
    }
  };

  const handleCopyObsUrl = () => {
    if (typeof window === "undefined") return;
    const fullUrl = `${window.location.origin}/obs`;
    navigator.clipboard.writeText(fullUrl).then(() => {
      setCopiedUrl(true);
      addToast("URL Overlay OBS berhasil disalin ke clipboard", "info");
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => {
        copiedTimerRef.current = null;
        setCopiedUrl(false);
      }, 2000);
    }).catch(() => {
      addToast("Gagal menyalin URL", "error");
    });
  };

  const handleGoToDashboard = () => {
    setCurrentRoute("dashboard");
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", "/dashboard");
    }
  };

  const gridTitlePreviewSrc = sanitizeImageUrl(gridTitleImageDraft ?? gridTitleImage ?? "", { allowBlob: true });
  const sponsorPreviewSrc = sanitizeImageUrl(sponsorLogoUrl || previewImage || "", { allowBlob: true });

  return (
    <div
      data-testid="director-dashboard-root"
      className="bg-[#090a0f] min-h-screen text-zinc-100 flex flex-col font-sans selection:bg-amber-500 selection:text-black"
    >
      {/* Studio Header */}
      <header
        data-testid="director-header"
        className="bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800/80 px-5 py-3 sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 select-none"
      >
        {/* Brand & Studio Title */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-purple-950/40 border border-purple-500/30 text-purple-300">
            <Tv className="w-4 h-4 text-purple-400 animate-pulse" />
            <span className="font-orbitron font-bold text-xs tracking-wider">DIRECTOR CONTROL ROOM</span>
          </div>

          <div
            data-testid="connection-badge"
            className={`flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-mono border ${STATUS_BADGE_CLASS[connectionStatus] || STATUS_BADGE_CLASS.disconnected}`}
          >
            <Radio className="w-3 h-3" />
            <span className="capitalize font-medium">{connectionStatus}</span>
          </div>

          <div
            data-testid="race-state-badge"
            className={`flex items-center h-7 px-2.5 rounded-md text-xs font-orbitron font-bold tracking-wider uppercase border ${RACE_STATE_BADGE_CLASS[raceState] || RACE_STATE_BADGE_CLASS.PreRace}`}
          >
            {raceState === "PreRace" ? "PRE-RACE" : (raceState || "").toUpperCase()}
          </div>

          <div
            data-testid="lap-badge"
            className="flex items-center h-7 px-2.5 rounded-md text-xs font-mono font-bold bg-zinc-900/80 border border-zinc-800 text-zinc-200"
          >
            LAP {leaderLap}/{totalLaps}
          </div>
        </div>

        {/* Quick Actions & Navigation */}
        <div className="flex items-center gap-2">
          <a
            data-testid="btn-open-obs"
            href="/obs"
            target="_blank"
            rel="noreferrer"
            className="py-1.5 px-3 rounded-lg text-xs font-orbitron font-semibold text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-purple-400" />
            <span>BUKA /obs</span>
          </a>

          <button
            data-testid="btn-copy-obs-url"
            onClick={handleCopyObsUrl}
            title="Salin URL Browser Source untuk OBS Studio"
            className="py-1.5 px-3 rounded-lg text-xs font-orbitron font-semibold text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
            <span>{copiedUrl ? "TERSALIN" : "SALIN URL OBS"}</span>
          </button>

          <button
            data-testid="btn-goto-dashboard"
            onClick={handleGoToDashboard}
            className="py-1.5 px-3 rounded-lg text-xs font-orbitron font-semibold text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LayoutDashboard className="w-3.5 h-3.5 text-blue-400" />
            <span>RACE CONTROL</span>
          </button>

          <button
            data-testid="logout-btn"
            onClick={requestLogout}
            title="Logout"
            className="py-1.5 px-2.5 rounded-lg text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 border border-zinc-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Studio Grid */}
      <main className="p-4 sm:p-6 flex-1 flex flex-col gap-6 max-w-7xl w-full mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* ─── COLUMN 1: MASTER GRAPHICS & AUTONOMOUS DIRECTOR ────────────────── */}
          <div className="flex flex-col gap-6">
            {/* Master Graphics Card */}
            <div data-testid="panel-master-graphics" className="p-5 bg-zinc-900/60 rounded-xl border border-zinc-800/80 flex flex-col gap-4 shadow-lg">
              <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3">
                <div className="flex items-center gap-2 text-xs font-orbitron font-bold text-zinc-200 tracking-wider">
                  <Eye className="w-4 h-4 text-blue-400" />
                  <span>MASTER BROADCAST GRAPHICS (CLEAN FEED)</span>
                </div>
                <span
                  data-testid="graphics-status-badge"
                  className={`px-2.5 py-1 rounded text-[10px] font-orbitron font-bold tracking-wider uppercase border ${
                    graphicsActive
                      ? "bg-blue-500/20 text-blue-300 border-blue-500/40 shadow-xs"
                      : "bg-rose-500/20 text-rose-400 border-rose-500/40 shadow-xs"
                  }`}
                >
                  {graphicsActive ? "ACTIVE GRAPHICS" : "CLEAN FEED (OFF)"}
                </span>
              </div>

              <p className="text-xs font-sans text-zinc-400 leading-relaxed">
                Clean Feed menyembunyikan semua overlay grafis (timing tower, starting grid, banners, telemetry) untuk kebutuhan clean video recording atau multi-view production.
              </p>

              <button
                data-testid="btn-toggle-graphics"
                onClick={handleToggleGraphics}
                className={`w-full py-3 px-4 rounded-xl text-xs font-orbitron font-bold tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer border ${
                  graphicsActive
                    ? "bg-blue-600/20 text-blue-300 border-blue-500/40 hover:bg-blue-600/30"
                    : "bg-rose-600/20 text-rose-300 border-rose-500/40 hover:bg-rose-600/30"
                }`}
              >
                <Eye className="w-4 h-4" />
                <span>{graphicsActive ? "SWITCH TO CLEAN FEED (HIDE GRAPHICS)" : "ENABLE GRAPHICS (SHOW OVERLAY)"}</span>
              </button>
            </div>

            {/* Autonomous Director & Focus Override Card */}
            <div data-testid="panel-focus-override" className="p-5 bg-zinc-900/60 rounded-xl border border-zinc-800/80 flex flex-col gap-4 shadow-lg flex-1">
              <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3">
                <div className="flex items-center gap-2 text-xs font-orbitron font-bold text-zinc-200 tracking-wider">
                  <Tv className="w-4 h-4 text-amber-400" />
                  <span>AUTONOMOUS DIRECTOR & FOCUS OVERRIDE</span>
                </div>

                <div data-testid="broadcast-status-badge">
                  {broadcastFocus ? (
                    <span className="px-2.5 py-1 rounded text-[10px] font-orbitron font-bold tracking-wider uppercase bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center gap-1.5 shadow-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                      MANUAL #{broadcastFocus}
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded text-[10px] font-orbitron font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1.5 shadow-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      AUTO DIRECTOR
                    </span>
                  )}
                </div>
              </div>

              <button
                data-testid="btn-resume-auto"
                onClick={handleResumeAuto}
                className={`w-full py-3 px-4 rounded-xl text-xs font-orbitron font-bold tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  broadcastFocus
                    ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_16px_rgba(16,185,129,0.3)] animate-pulse"
                    : "bg-emerald-950/40 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-900/40"
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>RESUME AUTO DIRECTOR</span>
              </button>

              <div className="flex flex-col gap-2 mt-1">
                <span className="text-[11px] font-orbitron uppercase text-zinc-400 tracking-wider">
                  LOCK COCKPIT TELEMETRY FOCUS:
                </span>

                {activeDriverList.length === 0 ? (
                  <div className="text-xs font-mono text-zinc-500 py-4 text-center italic">
                    No active drivers on track
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-1">
                    {activeDriverList.map((d) => {
                      const isSelected = broadcastFocus === d.number;
                      return (
                        <button
                          key={d.number}
                          data-testid={`btn-focus-car-${d.number}`}
                          onClick={() => handleSetFocus(d.number)}
                          className={`py-2 px-2.5 rounded-lg text-xs font-mono flex items-center justify-between transition-all border cursor-pointer ${
                            isSelected
                              ? "bg-amber-500/30 text-amber-300 border-amber-400 shadow-md font-bold"
                              : "bg-zinc-950/70 hover:bg-zinc-800 text-zinc-300 border-zinc-800"
                          }`}
                          style={{ borderLeft: `4px solid ${d.color}` }}
                        >
                          <span className="font-bold text-sm">#{d.number}</span>
                          <span className="text-[11px] text-zinc-300 truncate max-w-[90px]">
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

          {/* ─── COLUMN 2: STARTING GRID & SPONSOR BANNERS ──────────────────────── */}
          <div className="flex flex-col gap-6">
            {/* Pre-Race Starting Grid Presentation */}
            <div data-testid="panel-starting-grid" className="p-5 bg-zinc-900/60 rounded-xl border border-zinc-800/80 flex flex-col gap-4 shadow-lg">
              <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3">
                <div className="flex items-center gap-2 text-xs font-orbitron font-bold text-zinc-200 tracking-wider">
                  <Grid className="w-4 h-4 text-purple-400" />
                  <span>PRE-RACE STARTING GRID PRESENTATION</span>
                </div>
                <span
                  data-testid="grid-status-badge"
                  className={`px-2.5 py-1 rounded text-[10px] font-orbitron font-bold tracking-wider uppercase border flex items-center gap-1.5 ${
                    showGrid
                      ? "bg-purple-500/20 text-purple-300 border-purple-500/40 shadow-xs"
                      : "bg-zinc-800/60 text-zinc-400 border-zinc-700/60"
                  }`}
                >
                  {showGrid && <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse" />}
                  {showGrid ? "ON AIR (LIVE)" : "STANDBY (OFF)"}
                </span>
              </div>

              {/* Title Input & Save */}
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
                  className="flex-1 min-w-0 py-2.5 px-3 rounded-lg text-xs font-mono uppercase tracking-wider bg-zinc-950/70 text-zinc-200 placeholder:text-zinc-500 border border-zinc-800 focus:border-purple-500/60 focus:outline-none"
                />
                <button
                  data-testid="btn-save-grid-title"
                  onClick={handleSaveGridTitle}
                  disabled={savingTitle}
                  className="py-2.5 px-4 rounded-lg text-xs font-orbitron font-bold tracking-wider flex items-center gap-1.5 transition-all cursor-pointer border bg-purple-950/40 text-purple-300 border-purple-500/40 hover:bg-purple-900/50 disabled:opacity-50 shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingTitle ? "SAVING..." : "SAVE TITLE"}</span>
                </button>
              </div>

              {/* Image Upload & URL */}
              <div className="flex flex-col gap-2">
                <input
                  ref={gridTitleImageInputRef}
                  data-testid="input-grid-title-image-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                  onChange={handleGridTitleImageChange}
                  className="hidden"
                  id="grid-title-image-upload-director"
                />
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="grid-title-image-upload-director"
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
                    className="flex-1 min-w-0 py-2 px-2.5 rounded-lg text-xs font-mono bg-zinc-950/70 text-zinc-200 placeholder:text-zinc-500 border border-zinc-800 focus:border-purple-500/60 focus:outline-none"
                  />
                  {(gridTitleImageDraft ?? gridTitleImage) && (
                    <button
                      data-testid="btn-clear-grid-title-image"
                      title="Hapus gambar judul"
                      onClick={() => {
                        revokeBlobRef(titleBlobUrlRef);
                        setGridTitleImageDraft("");
                        if (gridTitleImageInputRef.current) gridTitleImageInputRef.current.value = "";
                      }}
                      className="p-2 rounded-lg hover:bg-rose-950/50 text-rose-400 hover:text-rose-300 border border-zinc-800 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {gridTitlePreviewSrc && (
                  <div
                    data-testid="grid-title-image-preview"
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-black/40 border border-white/10"
                  >
                    <img
                      src={gridTitlePreviewSrc}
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

              {/* Master Starting Grid Switch */}
              <button
                data-testid="btn-toggle-grid"
                onClick={handleToggleGrid}
                className={`w-full py-3 px-4 rounded-xl text-xs font-orbitron font-bold tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer border ${
                  showGrid
                    ? "bg-purple-600 hover:bg-purple-500 text-white border-purple-400 shadow-[0_0_16px_rgba(168,85,247,0.4)]"
                    : "bg-purple-950/40 text-purple-300 border-purple-500/40 hover:bg-purple-900/50"
                }`}
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>{showGrid ? "HIDE STARTING GRID (STANDBY)" : "SHOW STARTING GRID (ON AIR)"}</span>
              </button>
            </div>

            {/* 18:5 Sponsor Banners Studio */}
            <div data-testid="panel-sponsors" className="p-5 bg-zinc-900/60 rounded-xl border border-zinc-800/80 flex flex-col gap-4 shadow-lg flex-1">
              <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3">
                <div className="flex items-center gap-2 text-xs font-orbitron font-bold text-zinc-200 tracking-wider">
                  <ImageIcon className="w-4 h-4 text-amber-400" />
                  <span>SPONSOR BANNERS STUDIO (18:5)</span>
                </div>
                <span
                  data-testid="sponsor-count-badge"
                  className="px-2.5 py-1 rounded text-[10px] font-orbitron font-bold tracking-wider uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30"
                >
                  {sponsorsList.filter((s) => s.isActive !== false && (s as any).is_active !== false).length} AKTIF
                </span>
              </div>

              {/* Add Banner Toggle */}
              <button
                data-testid="btn-toggle-add-sponsor"
                onClick={() => setShowAddForm(!showAddForm)}
                className="w-full py-2.5 px-3 rounded-lg text-xs font-orbitron font-bold tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer border bg-amber-950/30 text-amber-300 border-amber-500/40 hover:bg-amber-900/40"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddForm ? "TUTUP FORM UPLOAD" : "UPLOAD BANNER SPONSOR (18:5)"}</span>
              </button>

              {/* Upload Form */}
              {showAddForm && (
                <div
                  data-testid="form-add-sponsor"
                  className="flex flex-col gap-2.5 p-3.5 rounded-lg bg-zinc-950/80 border border-zinc-800 animate-in fade-in"
                >
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleFileChange}
                      className="hidden"
                      id="sponsor-file-upload-director"
                    />
                    <label
                      htmlFor="sponsor-file-upload-director"
                      className="w-full py-2.5 px-3 rounded-lg border border-dashed border-amber-500/50 hover:border-amber-400 bg-amber-500/5 hover:bg-amber-500/10 text-amber-200 text-xs font-mono flex items-center justify-center gap-2 cursor-pointer transition-all"
                    >
                      <Upload className="w-4 h-4 text-amber-400" />
                      <span>{isUploading ? "MENGUNGGAH..." : "PILIH GAMBAR DARI PERANGKAT (18:5)"}</span>
                    </label>
                  </div>

                  {sponsorPreviewSrc && (
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] font-mono text-zinc-400">PREVIEW RASIO 18:5:</span>
                      <div
                        className="w-full rounded bg-black/90 border border-white/40 overflow-hidden flex items-center justify-center relative shadow-inner"
                        style={{ aspectRatio: "18 / 5" }}
                      >
                        <img
                          src={sponsorPreviewSrc}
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
                    placeholder="Headline / Label (opsional)"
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

              {/* Sponsor list */}
              <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
                {sponsorsList.length === 0 ? (
                  <div className="text-xs font-mono text-zinc-500 py-3 text-center italic">
                    {loadingSponsors ? "Memuat sponsor..." : "Belum ada banner sponsor"}
                  </div>
                ) : (
                  sponsorsList.map((s, idx) => {
                    const active = s.isActive !== false && (s as any).is_active !== false;
                    const imgUrl = sanitizeImageUrl(s.logoUrl || s.logo_url);
                    return (
                      <div
                        key={s.id || idx}
                        data-testid={`sponsor-item-${s.id || idx}`}
                        className={`p-2.5 rounded-lg border transition-all flex flex-col gap-1.5 ${
                          active
                            ? "bg-zinc-950/70 border-zinc-800 text-zinc-200"
                            : "bg-zinc-950/30 border-zinc-800/40 opacity-60 text-zinc-400"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono font-bold truncate max-w-[200px]">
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
                              className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold cursor-pointer ${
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

                        {imgUrl && (
                          <div
                            className="w-full rounded bg-black/90 border border-white/20 overflow-hidden flex items-center justify-center relative shadow-xs"
                            style={{ aspectRatio: "18 / 5", maxHeight: "55px" }}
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
          </div>
        </div>
      </main>
    </div>
  );
};

export default DirectorDashboard;
