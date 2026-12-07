import React from "react";
import { Image as ImageIcon, Plus, X, Upload, Save, ChevronUp, ChevronDown, Trash2 } from "lucide-react";
import { sanitizeImageUrl } from "../../utils/telemetry";
import type { SponsorBannerData } from "../obs/obsTypes";
import {
  ActionButton,
  EmptyState,
  IconButton,
  INPUT_CLASS,
  PanelCard,
  SafeImage,
} from "../ui/Primitives";

interface DirectorSponsorsPanelProps {
  sponsorsList: SponsorBannerData[];
  loadingSponsors: boolean;
  showAddForm: boolean;
  sponsorName: string;
  sponsorHeadline: string;
  sponsorSubtitle: string;
  sponsorLogoUrl: string;
  sponsorPreviewSrc: string;
  isUploading: boolean;
  isSavingSponsor: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onToggleAddForm: () => void;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSponsorNameChange: (val: string) => void;
  onSponsorLogoUrlChange: (val: string) => void;
  onSponsorHeadlineChange: (val: string) => void;
  onSponsorSubtitleChange: (val: string) => void;
  onSaveSponsor: () => void;
  onMoveOrder: (s: SponsorBannerData, dir: "up" | "down") => void;
  onToggleActive: (s: SponsorBannerData) => void;
  onDeleteSponsor: (s: SponsorBannerData) => void;
}

export const DirectorSponsorsPanel: React.FC<DirectorSponsorsPanelProps> = ({
  sponsorsList,
  loadingSponsors,
  showAddForm,
  sponsorName,
  sponsorHeadline,
  sponsorSubtitle,
  sponsorLogoUrl,
  sponsorPreviewSrc,
  isUploading,
  isSavingSponsor,
  fileInputRef,
  onToggleAddForm,
  onFileChange,
  onSponsorNameChange,
  onSponsorLogoUrlChange,
  onSponsorHeadlineChange,
  onSponsorSubtitleChange,
  onSaveSponsor,
  onMoveOrder,
  onToggleActive,
  onDeleteSponsor,
}) => {
  const activeCount = sponsorsList.filter(
    (s) => s.isActive !== false && (s as any).is_active !== false
  ).length;

  return (
    <PanelCard
      testId="panel-sponsors"
      title="Sponsors (18:5)"
      icon={<ImageIcon className="w-4 h-4" strokeWidth={1.75} />}
      headerRight={
        <div className="flex items-center gap-2">
          <span
            data-testid="sponsor-count-badge"
            className="text-[11px] font-mono text-amber-400 tabular-nums"
          >
            {activeCount} active
          </span>
          <ActionButton
            data-testid="btn-toggle-add-sponsor"
            variant={showAddForm ? "secondary" : "primary"}
            size="sm"
            onClick={onToggleAddForm}
          >
            {showAddForm ? (
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            ) : (
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
            <span>{showAddForm ? "Close" : "Add"}</span>
          </ActionButton>
        </div>
      }
      className="flex-1"
      bodyClassName="gap-3"
    >
      {/* Upload / Add Sponsor Form */}
      {showAddForm && (
        <div
          data-testid="form-add-sponsor"
          className="flex flex-col gap-2.5 p-3 rounded-md bg-[#090B0E] border border-[#2A3242] animate-fade-in"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={onFileChange}
            className="hidden"
            id="sponsor-file-upload-director"
          />
          <label
            htmlFor="sponsor-file-upload-director"
            className="w-full py-2 px-3 rounded-md border border-dashed border-[#3A455A] hover:border-amber-500/60 bg-[#171C26] text-slate-200 text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
            <span>{isUploading ? "Uploading..." : "Upload Banner (18:5)"}</span>
          </label>

          {sponsorPreviewSrc && (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-slate-400">Preview 18:5</span>
              <div
                className="w-full rounded-md bg-[#0D1015] border border-[#2A3242] overflow-hidden flex items-center justify-center relative"
                style={{ aspectRatio: "18 / 5" }}
              >
                <SafeImage
                  src={sponsorPreviewSrc}
                  alt="Sponsor banner preview"
                  className="w-full h-full object-contain"
                  fallbackLabel="Load error"
                />
                {sponsorHeadline && (
                  <span className="absolute top-1.5 left-2 text-[10px] font-mono text-amber-400 font-bold bg-black/75 px-1.5 py-0.5 rounded">
                    {sponsorHeadline}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <input
              data-testid="input-sponsor-name"
              type="text"
              placeholder="Sponsor name (e.g. LSNN)"
              value={sponsorName}
              onChange={(e) => onSponsorNameChange(e.target.value)}
              className={INPUT_CLASS}
            />
            <input
              data-testid="input-sponsor-url"
              type="text"
              placeholder="Image URL (optional)"
              value={sponsorLogoUrl}
              onChange={(e) => onSponsorLogoUrlChange(e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
            <input
              data-testid="input-sponsor-headline"
              type="text"
              placeholder="Headline (optional)"
              value={sponsorHeadline}
              onChange={(e) => onSponsorHeadlineChange(e.target.value)}
              className={INPUT_CLASS}
            />
            <input
              data-testid="input-sponsor-subtitle"
              type="text"
              placeholder="Subtitle (optional)"
              value={sponsorSubtitle}
              onChange={(e) => onSponsorSubtitleChange(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <ActionButton
            data-testid="btn-save-sponsor"
            variant="primary"
            size="md"
            fullWidth
            onClick={onSaveSponsor}
            disabled={isSavingSponsor || isUploading}
            className="mt-0.5 font-orbitron tracking-wide"
          >
            <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isSavingSponsor ? "Saving..." : "Save"}</span>
          </ActionButton>
        </div>
      )}

      {/* Sponsor List or Empty State */}
      <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-0.5 flex-1">
        {sponsorsList.length === 0 ? (
          <EmptyState
            compact
            icon={<ImageIcon className="w-5 h-5" strokeWidth={1.75} />}
            title={loadingSponsors ? "Loading..." : "No banners"}
            action={
              !showAddForm && !loadingSponsors ? (
                <ActionButton variant="secondary" size="sm" onClick={onToggleAddForm}>
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Add Banner</span>
                </ActionButton>
              ) : undefined
            }
          />
        ) : (
          sponsorsList.map((s, idx) => {
            const active = s.isActive !== false && (s as any).is_active !== false;
            const imgUrl = sanitizeImageUrl(s.logoUrl || s.logo_url);
            return (
              <div
                key={s.id || idx}
                data-testid={`sponsor-item-${s.id || idx}`}
                className={`p-2 rounded-md border transition-colors flex flex-col gap-1.5 ${
                  active
                    ? "bg-[#171C26] border-[#2A3242] text-slate-100"
                    : "bg-[#0D1015] border-[#1E2430] opacity-60 text-slate-400"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">{s.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <IconButton
                      size="xs"
                      variant="ghost"
                      label={`Move ${s.name} up`}
                      onClick={() => onMoveOrder(s, "up")}
                    >
                      <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>
                    <IconButton
                      size="xs"
                      variant="ghost"
                      label={`Move ${s.name} down`}
                      onClick={() => onMoveOrder(s, "down")}
                    >
                      <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>
                    <button
                      type="button"
                      data-testid={`btn-toggle-sponsor-active-${s.id || idx}`}
                      title={active ? "Disable banner" : "Enable banner"}
                      onClick={() => onToggleActive(s)}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border cursor-pointer transition-colors ${
                        active
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                          : "bg-[#11151C] text-slate-400 border-[#2A3242]"
                      }`}
                    >
                      {active ? "ON" : "OFF"}
                    </button>
                    <IconButton
                      size="xs"
                      variant="danger"
                      label={`Delete banner ${s.name}`}
                      data-testid={`btn-delete-sponsor-${s.id || idx}`}
                      onClick={() => onDeleteSponsor(s)}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>
                  </div>
                </div>

                {imgUrl && (
                  <div
                    className="w-full rounded bg-[#090B0E] border border-[#1E2430] overflow-hidden flex items-center justify-center"
                    style={{ aspectRatio: "18 / 5", maxHeight: "48px" }}
                  >
                    <SafeImage
                      src={imgUrl}
                      alt={s.name}
                      className="w-full h-full object-contain"
                      fallbackLabel="Unavailable"
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </PanelCard>
  );
};
