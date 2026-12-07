import React, { useState, useEffect, useRef, useMemo } from "react";
import { ExternalLink, Copy, LayoutDashboard, LogOut, Check } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { raceWebSocket } from "../../services/websocket";
import { requestConfirmation, requestLogout } from "../../utils/dialog";
import { sanitizeImageUrl } from "../../utils/telemetry";
import type { SponsorBannerData } from "../obs/obsTypes";
import { AppTopBar } from "../layout/AppTopBar";
import { ActionButton, IconButton } from "../ui/Primitives";
import { DirectorLiveControls, type DirectorDriverItem } from "./DirectorLiveControls";
import { DirectorStartingGridPanel } from "./DirectorStartingGridPanel";
import { DirectorSponsorsPanel } from "./DirectorSponsorsPanel";

const RACE_STATE_MAP = {
  Racing: { label: "Racing", tone: "green" as const },
  Finished: { label: "Finished", tone: "red" as const },
  PreRace: { label: "Pre-Race", tone: "amber" as const },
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
        name: c.active_driver || c.team_name || `Car #${c.car_number}`,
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
        nextState ? "Overlay active" : "Clean Feed enabled",
        "info"
      );
    } catch {
      addToast("Failed to toggle overlay", "error");
    }
  };

  const handleResumeAuto = async () => {
    try {
      await api.setBroadcastFocus(null);
      setBroadcastFocus(null);
      addToast("Auto director resumed", "success");
    } catch {
      addToast("Failed to resume auto director", "error");
    }
  };

  const handleSetFocus = async (carNumber: number) => {
    try {
      await api.setBroadcastFocus(carNumber);
      setBroadcastFocus(carNumber);
      addToast(`Focus locked to #${carNumber}`, "info");
    } catch {
      addToast(`Failed to focus #${carNumber}`, "error");
    }
  };

  const handleToggleGrid = async () => {
    const nextState = !showGrid;
    try {
      await api.setBroadcastGrid(nextState);
      setShowGrid(nextState);
      addToast(nextState ? "Starting Grid on air" : "Starting Grid hidden", "info");
    } catch {
      addToast("Failed to toggle Starting Grid", "error");
    }
  };

  const handleSaveGridTitle = async () => {
    if (isUploadingTitleImage) {
      addToast("Wait for upload to finish", "warning");
      return;
    }
    const title = (gridTitleDraft ?? gridTitle).trim() || "STARTING GRID";
    const rawImageUrl = (gridTitleImageDraft ?? gridTitleImage ?? "").trim();
    if (rawImageUrl.startsWith("blob:")) {
      addToast("Image upload incomplete", "warning");
      return;
    }
    const imageUrl = rawImageUrl ? sanitizeImageUrl(rawImageUrl) : "";
    if (rawImageUrl && !imageUrl) {
      addToast("Invalid image URL", "warning");
      return;
    }
    setSavingTitle(true);
    try {
      const res = await api.setGridTitleImage(imageUrl, title);
      setGridTitle(res?.grid_title ?? title);
      setGridTitleImage(res?.grid_title_image ?? imageUrl);
      setGridTitleDraft(null);
      setGridTitleImageDraft(null);
      addToast(`Grid title saved: ${title}`, "success");
    } catch {
      addToast("Failed to save grid title", "error");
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
        addToast("Grid logo uploaded", "success");
      } else {
        revokeBlobRef(titleBlobUrlRef);
        setGridTitleImageDraft(null);
        addToast("Logo upload failed", "error");
      }
    } catch (err: unknown) {
      revokeBlobRef(titleBlobUrlRef);
      setGridTitleImageDraft(null);
      const msg = err instanceof Error ? err.message : "Logo upload failed";
      addToast(msg, "error");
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
        addToast("Banner uploaded", "success");
      } else {
        revokeBlobRef(sponsorBlobUrlRef);
        setPreviewImage(null);
        addToast("Banner upload failed", "error");
      }
    } catch (err: unknown) {
      revokeBlobRef(sponsorBlobUrlRef);
      setPreviewImage(null);
      const msg = err instanceof Error ? err.message : "Banner upload failed";
      addToast(msg, "error");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveSponsor = async () => {
    const cleanUrl = sanitizeImageUrl(sponsorLogoUrl);
    if (!cleanUrl) {
      addToast("Upload a banner or enter a valid URL", "warning");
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
      addToast(`Banner "${name}" added`, "success");

      revokeBlobRef(sponsorBlobUrlRef);
      setSponsorName("");
      setSponsorHeadline("");
      setSponsorSubtitle("");
      setSponsorLogoUrl("");
      setPreviewImage(null);
      setShowAddForm(false);
      if (fileInputRef.current) fileInputRef.current.value = "";

      await fetchSponsors();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save banner";
      addToast(msg, "error");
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
      addToast(`Banner "${s.name}" ${nextActive ? "enabled" : "disabled"}`, "info");
      await fetchSponsors();
    } catch {
      addToast("Failed to update banner", "error");
    }
  };

  const handleDeleteSponsor = (s: SponsorBannerData) => {
    if (!s.id) return;
    requestConfirmation({
      title: `Delete "${s.name}"?`,
      message: `Remove sponsor banner "${s.name}" from rotation?`,
      confirmText: "Delete",
      cancelText: "Cancel",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteSponsor(s.id!);
          addToast(`Banner "${s.name}" deleted`, "success");
          await fetchSponsors();
        } catch {
          addToast("Failed to delete banner", "error");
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
      addToast("Failed to reorder banners", "error");
    }
  };

  const handleCopyObsUrl = () => {
    if (typeof window === "undefined") return;
    const fullUrl = `${window.location.origin}/obs`;
    navigator.clipboard
      .writeText(fullUrl)
      .then(() => {
        setCopiedUrl(true);
        addToast("OBS overlay URL copied", "info");
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => {
          copiedTimerRef.current = null;
          setCopiedUrl(false);
        }, 2000);
      })
      .catch(() => {
        addToast("Clipboard copy failed", "error");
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
      className="bg-[#090B0E] min-h-screen text-[#F1F5F9] flex flex-col font-sans selection:bg-amber-500 selection:text-black"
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
              title="Open OBS Browser Source (/obs)"
              className="h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 bg-[#171C26] text-slate-200 hover:text-white hover:bg-[#1E2533] border border-[#2A3242] inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
              <span>/obs</span>
            </a>

            <ActionButton
              data-testid="btn-copy-obs-url"
              variant="secondary"
              size="sm"
              onClick={handleCopyObsUrl}
              title="Copy OBS Browser Source URL"
            >
              {copiedUrl ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
              ) : (
                <Copy className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
              )}
              <span className="hidden sm:inline">{copiedUrl ? "Copied" : "Copy URL"}</span>
            </ActionButton>

            <ActionButton
              data-testid="btn-goto-dashboard"
              variant="secondary"
              size="sm"
              onClick={handleGoToDashboard}
              className="md:hidden"
            >
              <LayoutDashboard className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Control</span>
            </ActionButton>

            <IconButton
              size="sm"
              variant="danger"
              label="Sign out"
              data-testid="logout-btn"
              onClick={requestLogout}
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
            </IconButton>
          </div>
        }
      />

      <main className="p-3.5 sm:p-5 flex-1 flex flex-col gap-3.5 max-w-[1440px] w-full mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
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

          <div className="lg:col-span-6 flex flex-col gap-3.5">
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
