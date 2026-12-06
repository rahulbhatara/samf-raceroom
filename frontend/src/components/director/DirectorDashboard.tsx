import React, { useState, useEffect, useRef, useMemo } from "react";
import { ExternalLink, Copy, LayoutDashboard, LogOut, Check } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { raceWebSocket } from "../../services/websocket";
import { requestConfirmation, requestLogout } from "../../utils/dialog";
import { sanitizeImageUrl } from "../../utils/telemetry";
import type { SponsorBannerData } from "../obs/obsTypes";
import { AppTopBar } from "../layout/AppTopBar";
import { ActionButton } from "../ui/Primitives";
import { DirectorLiveControls, type DirectorDriverItem } from "./DirectorLiveControls";
import { DirectorStartingGridPanel } from "./DirectorStartingGridPanel";
import { DirectorSponsorsPanel } from "./DirectorSponsorsPanel";

const RACE_STATE_MAP = {
  Racing: { label: "Balapan", tone: "green" as const },
  Finished: { label: "Selesai", tone: "red" as const },
  PreRace: { label: "Pra-Balap", tone: "amber" as const },
};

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

  const titleBlobUrlRef = useRef<string | null>(null);
  const sponsorBlobUrlRef = useRef<string | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revokeBlobRef = (ref: React.MutableRefObject<string | null>) => {
    if (ref.current) {
      URL.revokeObjectURL(ref.current);
      ref.current = null;
    }
  };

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
      if (Array.isArray(data)) setSponsorsList(data);
    } catch {
      // Silently handled
    } finally {
      setLoadingSponsors(false);
    }
  };

  const activeDriverList = useMemo<DirectorDriverItem[]>(() => {
    if (sessionMode === "endurance" && Array.isArray(enduranceState?.cars) && enduranceState.cars.length > 0) {
      return enduranceState.cars.map((c: any) => ({
        number: c.car_number,
        name: c.active_driver || c.team_name || `Mobil #${c.car_number}`,
        team: c.team_name,
        color: c.color || "#F59E0B",
      }));
    }
    return drivers.map((d) => ({
      number: d.number,
      name: d.name,
      team: d.team,
      color: d.color || "#F59E0B",
    }));
  }, [sessionMode, enduranceState?.cars, drivers]);

  const handleToggleGraphics = async () => {
    const nextState = !graphicsActive;
    try {
      await api.setGraphicsActive(nextState);
      setGraphicsActive(nextState);
      addToast(
        nextState ? "Grafis overlay siaran diaktifkan." : "Mode Clean Feed aktif (grafis disembunyikan).",
        "info"
      );
    } catch {
      addToast("Gagal memperbarui status grafis siaran.", "error");
    }
  };

  const handleResumeAuto = async () => {
    try {
      await api.setBroadcastFocus(null);
      setBroadcastFocus(null);
      addToast("Mode sutradara otomatis dilanjutkan.", "success");
    } catch {
      addToast("Gagal melanjutkan mode sutradara otomatis.", "error");
    }
  };

  const handleSetFocus = async (carNumber: number) => {
    try {
      await api.setBroadcastFocus(carNumber);
      setBroadcastFocus(carNumber);
      addToast(`Fokus telemetri dikunci ke mobil #${carNumber}.`, "info");
    } catch {
      addToast(`Gagal mengunci fokus ke mobil #${carNumber}.`, "error");
    }
  };

  const handleToggleGrid = async () => {
    const nextState = !showGrid;
    try {
      await api.setBroadcastGrid(nextState);
      setShowGrid(nextState);
      addToast(
        nextState ? "Starting Grid tayang di overlay OBS." : "Starting Grid disembunyikan.",
        "info"
      );
    } catch {
      addToast("Gagal mengubah status Starting Grid.", "error");
    }
  };

  const handleSaveGridTitle = async () => {
    if (isUploadingTitleImage) {
      addToast("Tunggu proses unggah gambar judul selesai.", "warning");
      return;
    }
    const title = (gridTitleDraft ?? gridTitle).trim() || "STARTING GRID";
    const rawImageUrl = (gridTitleImageDraft ?? gridTitleImage ?? "").trim();
    if (rawImageUrl.startsWith("blob:")) {
      addToast("Unggahan gambar judul belum selesai atau gagal.", "warning");
      return;
    }
    const imageUrl = rawImageUrl ? sanitizeImageUrl(rawImageUrl) : "";
    if (rawImageUrl && !imageUrl) {
      addToast("URL gambar judul tidak valid.", "warning");
      return;
    }
    setSavingTitle(true);
    try {
      const res = await api.setGridTitleImage(imageUrl, title);
      setGridTitle(res?.grid_title ?? title);
      setGridTitleImage(res?.grid_title_image ?? imageUrl);
      setGridTitleDraft(null);
      setGridTitleImageDraft(null);
      addToast(`Judul Starting Grid disimpan: ${title}`, "success");
    } catch {
      addToast("Gagal menyimpan judul Starting Grid.", "error");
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
        addToast("Gambar judul grid berhasil diunggah.", "success");
      } else {
        revokeBlobRef(titleBlobUrlRef);
        setGridTitleImageDraft(null);
        addToast("Gagal mengunggah gambar judul grid.", "error");
      }
    } catch (err: any) {
      revokeBlobRef(titleBlobUrlRef);
      setGridTitleImageDraft(null);
      addToast(err.message || "Gagal mengunggah gambar judul grid.", "error");
    } finally {
      setIsUploadingTitleImage(false);
      e.target.value = "";
    }
  };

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
        addToast("Banner 18:5 berhasil diunggah.", "success");
      } else {
        revokeBlobRef(sponsorBlobUrlRef);
        setPreviewImage(null);
        addToast("Gagal mengunggah gambar banner.", "error");
      }
    } catch (err: any) {
      revokeBlobRef(sponsorBlobUrlRef);
      setPreviewImage(null);
      addToast(err.message || "Gagal mengunggah gambar banner.", "error");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveSponsor = async () => {
    const cleanUrl = sanitizeImageUrl(sponsorLogoUrl);
    if (!cleanUrl) {
      addToast("Unggah file banner atau isi URL gambar yang valid.", "warning");
      return;
    }
    const name = sponsorName.trim() || "BANNER SPONSOR";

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
      addToast(`Banner sponsor '${name}' berhasil ditambahkan.`, "success");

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
      addToast(err.message || "Gagal menyimpan banner sponsor.", "error");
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
      addToast(`Status banner '${s.name}' diperbarui.`, "info");
      await fetchSponsors();
    } catch {
      addToast("Gagal memperbarui status banner.", "error");
    }
  };

  const handleDeleteSponsor = (s: SponsorBannerData) => {
    if (!s.id) return;
    requestConfirmation({
      title: `Hapus Banner '${s.name}'?`,
      message: `Hapus banner sponsor '${s.name}' dari rotasi siaran?`,
      confirmText: "Hapus",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteSponsor(s.id!);
          addToast(`Banner '${s.name}' dihapus.`, "success");
          await fetchSponsors();
        } catch {
          addToast("Gagal menghapus banner sponsor.", "error");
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
      addToast("Gagal mengubah urutan sponsor.", "error");
    }
  };

  const handleCopyObsUrl = () => {
    if (typeof window === "undefined") return;
    const fullUrl = `${window.location.origin}/obs`;
    navigator.clipboard
      .writeText(fullUrl)
      .then(() => {
        setCopiedUrl(true);
        addToast("URL overlay OBS berhasil disalin.", "info");
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => {
          copiedTimerRef.current = null;
          setCopiedUrl(false);
        }, 2000);
      })
      .catch(() => {
        addToast("Gagal menyalin URL OBS.", "error");
      });
  };

  const handleGoToDashboard = () => {
    setCurrentRoute("dashboard");
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", "/dashboard");
    }
  };

  const gridTitlePreviewSrc = sanitizeImageUrl(gridTitleImageDraft ?? gridTitleImage ?? "", {
    allowBlob: true,
  });
  const sponsorPreviewSrc = sanitizeImageUrl(sponsorLogoUrl || previewImage || "", {
    allowBlob: true,
  });
  const stateInfo = RACE_STATE_MAP[raceState] || RACE_STATE_MAP.PreRace;

  return (
    <div
      data-testid="director-dashboard-root"
      className="bg-[#0A0D12] min-h-screen text-[#F3F6FA] flex flex-col font-sans selection:bg-amber-500 selection:text-black"
    >
      <AppTopBar
        activeView="director"
        testId="director-header"
        showAdminNav
        connectionStatus={connectionStatus}
        raceStateLabel={stateInfo.label}
        raceStateTone={stateInfo.tone}
        leaderLap={leaderLap}
        totalLaps={totalLaps}
        rightSlot={
          <div className="flex items-center gap-1.5">
            <a
              data-testid="btn-open-obs"
              href="/obs"
              target="_blank"
              rel="noreferrer"
              className="h-8 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 bg-[#161D29] text-slate-200 hover:text-white hover:bg-[#1C2534] border border-[#273244] inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
              <span>Buka /obs</span>
            </a>

            <ActionButton
              data-testid="btn-copy-obs-url"
              variant="secondary"
              size="sm"
              onClick={handleCopyObsUrl}
              title="Salin URL Browser Source OBS"
            >
              {copiedUrl ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span className="hidden sm:inline">{copiedUrl ? "Tersalin" : "Salin URL OBS"}</span>
            </ActionButton>

            <ActionButton
              data-testid="btn-goto-dashboard"
              variant="secondary"
              size="sm"
              onClick={handleGoToDashboard}
              className="md:hidden"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Kendali</span>
            </ActionButton>

            <ActionButton
              data-testid="logout-btn"
              variant="ghost"
              size="sm"
              onClick={requestLogout}
              aria-label="Keluar"
              title="Keluar"
              className="px-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10"
            >
              <LogOut className="w-3.5 h-3.5" />
            </ActionButton>
          </div>
        }
      />

      <main className="p-4 sm:p-6 flex-1 flex flex-col gap-5 max-w-[1440px] w-full mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-6 flex flex-col">
            <DirectorLiveControls
              graphicsActive={graphicsActive}
              broadcastFocus={broadcastFocus}
              drivers={activeDriverList}
              onToggleGraphics={handleToggleGraphics}
              onResumeAuto={handleResumeAuto}
              onSetFocus={handleSetFocus}
            />
          </div>

          <div className="lg:col-span-6 flex flex-col gap-4">
            <DirectorStartingGridPanel
              showGrid={showGrid}
              gridTitleValue={gridTitleDraft ?? gridTitle}
              gridTitleImageValue={gridTitleImageDraft ?? gridTitleImage ?? ""}
              gridTitlePreviewSrc={gridTitlePreviewSrc}
              savingTitle={savingTitle}
              isUploadingTitleImage={isUploadingTitleImage}
              fileInputRef={gridTitleImageInputRef}
              onTitleChange={setGridTitleDraft}
              onImageUrlChange={setGridTitleImageDraft}
              onImageFileChange={handleGridTitleImageChange}
              onClearImage={() => {
                revokeBlobRef(titleBlobUrlRef);
                setGridTitleImageDraft("");
                if (gridTitleImageInputRef.current) gridTitleImageInputRef.current.value = "";
              }}
              onSaveTitle={handleSaveGridTitle}
              onToggleGrid={handleToggleGrid}
            />

            <DirectorSponsorsPanel
              sponsorsList={sponsorsList}
              loadingSponsors={loadingSponsors}
              showAddForm={showAddForm}
              sponsorName={sponsorName}
              sponsorHeadline={sponsorHeadline}
              sponsorSubtitle={sponsorSubtitle}
              sponsorLogoUrl={sponsorLogoUrl}
              sponsorPreviewSrc={sponsorPreviewSrc}
              isUploading={isUploading}
              isSavingSponsor={isSavingSponsor}
              fileInputRef={fileInputRef}
              onToggleAddForm={() => setShowAddForm((v) => !v)}
              onFileChange={handleFileChange}
              onSponsorNameChange={setSponsorName}
              onSponsorLogoUrlChange={(val) => {
                setSponsorLogoUrl(val);
                setPreviewImage(val);
              }}
              onSponsorHeadlineChange={setSponsorHeadline}
              onSponsorSubtitleChange={setSponsorSubtitle}
              onSaveSponsor={handleSaveSponsor}
              onMoveOrder={handleMoveOrder}
              onToggleActive={handleToggleActive}
              onDeleteSponsor={handleDeleteSponsor}
            />
          </div>
        </div>
      </main>
    </div>
  );
};

export default DirectorDashboard;
