import React from "react";
import { Image as ImageIcon, Plus, Upload, Save, ChevronUp, ChevronDown, Trash2 } from "lucide-react";
import { sanitizeImageUrl } from "../../utils/telemetry";
import type { SponsorBannerData } from "../obs/obsTypes";
import { ActionButton, EmptyState, INPUT_CLASS, PanelCard, SafeImage } from "../ui/Primitives";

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
      title="Banner Sponsor (18:5)"
      subtitle="Rotasi banner widescreen pada transisi Starting Grid"
      icon={<ImageIcon className="w-4 h-4" />}
      headerRight={
        <div className="flex items-center gap-2">
          <span
            data-testid="sponsor-count-badge"
            className="text-xs font-mono text-amber-400 tabular-nums"
          >
            {activeCount} aktif
          </span>
          <ActionButton
            data-testid="btn-toggle-add-sponsor"
            variant={showAddForm ? "secondary" : "primary"}
            size="sm"
            onClick={onToggleAddForm}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showAddForm ? "Tutup Form" : "Tambah Banner"}</span>
          </ActionButton>
        </div>
      }
      className="flex-1"
      bodyClassName="gap-4"
    >
      {/* Upload / Add Sponsor Form */}
      {showAddForm && (
        <div
          data-testid="form-add-sponsor"
          className="flex flex-col gap-2.5 p-3.5 rounded-xl bg-[#0E131B] border border-[#273244] animate-fade-in"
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
            className="w-full py-2.5 px-3 rounded-lg border border-dashed border-[#384760] hover:border-amber-500/60 bg-[#161D29] text-slate-200 text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4 text-amber-400" />
            <span>{isUploading ? "Mengunggah gambar..." : "Pilih Gambar Banner (Rasio 18:5)"}</span>
          </label>

          {sponsorPreviewSrc && (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-slate-400">Pratinjau 18:5</span>
              <div
                className="w-full rounded-lg bg-[#0A0D12] border border-[#273244] overflow-hidden flex items-center justify-center relative"
                style={{ aspectRatio: "18 / 5" }}
              >
                <SafeImage
                  src={sponsorPreviewSrc}
                  alt="Pratinjau banner sponsor"
                  className="w-full h-full object-contain"
                  fallbackLabel="Pratinjau tidak dapat dimuat"
                />
                {sponsorHeadline && (
                  <span className="absolute top-1.5 left-2 text-[10px] font-mono text-amber-400 font-bold bg-black/75 px-1.5 py-0.5 rounded">
                    {sponsorHeadline}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              data-testid="input-sponsor-name"
              type="text"
              placeholder="Nama sponsor (cth. LSNN)"
              value={sponsorName}
              onChange={(e) => onSponsorNameChange(e.target.value)}
              className={INPUT_CLASS}
            />
            <input
              data-testid="input-sponsor-url"
              type="text"
              placeholder="URL gambar alternatif (opsional)"
              value={sponsorLogoUrl}
              onChange={(e) => onSponsorLogoUrlChange(e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
            <input
              data-testid="input-sponsor-headline"
              type="text"
              placeholder="Judul kecil / label (opsional)"
              value={sponsorHeadline}
              onChange={(e) => onSponsorHeadlineChange(e.target.value)}
              className={INPUT_CLASS}
            />
            <input
              data-testid="input-sponsor-subtitle"
              type="text"
              placeholder="Subjudul (opsional)"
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
            className="mt-1 font-orbitron tracking-wide"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSavingSponsor ? "Menyimpan..." : "Simpan Banner"}</span>
          </ActionButton>
        </div>
      )}

      {/* Sponsor List or Empty State */}
      <div className="flex flex-col gap-2 max-h-64 overflow-y-auto pr-1 flex-1">
        {sponsorsList.length === 0 ? (
          <EmptyState
            compact
            icon={<ImageIcon className="w-5 h-5" />}
            title={loadingSponsors ? "Memuat daftar sponsor..." : "Belum ada banner sponsor"}
            description="Tambahkan banner widescreen 18:5 agar tampil otomatis di sela baris Starting Grid."
            action={
              !showAddForm && !loadingSponsors ? (
                <ActionButton variant="secondary" size="sm" onClick={onToggleAddForm}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Unggah Banner Pertama</span>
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
                className={`p-2.5 rounded-lg border transition-colors flex flex-col gap-2 ${
                  active
                    ? "bg-[#161D29] border-[#273244] text-slate-100"
                    : "bg-[#0E131B] border-[#1E2736] opacity-60 text-slate-400"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">{s.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Geser ${s.name} naik`}
                      title="Geser naik"
                      onClick={() => onMoveOrder(s, "up")}
                      className="p-1 rounded hover:bg-[#1C2534] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Geser ${s.name} turun`}
                      title="Geser turun"
                      onClick={() => onMoveOrder(s, "down")}
                      className="p-1 rounded hover:bg-[#1C2534] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid={`btn-toggle-sponsor-active-${s.id || idx}`}
                      title={active ? "Nonaktifkan banner" : "Aktifkan banner"}
                      onClick={() => onToggleActive(s)}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border cursor-pointer transition-colors ${
                        active
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                          : "bg-[#161D29] text-slate-400 border-[#273244]"
                      }`}
                    >
                      {active ? "Aktif" : "Nonaktif"}
                    </button>
                    <button
                      type="button"
                      data-testid={`btn-delete-sponsor-${s.id || idx}`}
                      aria-label={`Hapus banner ${s.name}`}
                      title="Hapus banner"
                      onClick={() => onDeleteSponsor(s)}
                      className="p-1 rounded hover:bg-red-500/15 text-slate-400 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {imgUrl && (
                  <div
                    className="w-full rounded-md bg-[#0A0D12] border border-[#1E2736] overflow-hidden flex items-center justify-center"
                    style={{ aspectRatio: "18 / 5", maxHeight: "52px" }}
                  >
                    <SafeImage
                      src={imgUrl}
                      alt={s.name}
                      className="w-full h-full object-contain"
                      fallbackLabel="Gambar tidak tersedia"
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
