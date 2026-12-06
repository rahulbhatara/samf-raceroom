import React from "react";
import { Grid, Save, Upload, Trash2, Radio } from "lucide-react";
import { ActionButton, CollapsibleSection, INPUT_CLASS, PanelCard, SafeImage } from "../ui/Primitives";

interface DirectorStartingGridPanelProps {
  showGrid: boolean;
  gridTitleValue: string;
  gridTitleImageValue: string;
  gridTitlePreviewSrc: string;
  savingTitle: boolean;
  isUploadingTitleImage: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onTitleChange: (val: string) => void;
  onImageUrlChange: (val: string) => void;
  onImageFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearImage: () => void;
  onSaveTitle: () => void;
  onToggleGrid: () => void;
}

export const DirectorStartingGridPanel: React.FC<DirectorStartingGridPanelProps> = ({
  showGrid,
  gridTitleValue,
  gridTitleImageValue,
  gridTitlePreviewSrc,
  savingTitle,
  isUploadingTitleImage,
  fileInputRef,
  onTitleChange,
  onImageUrlChange,
  onImageFileChange,
  onClearImage,
  onSaveTitle,
  onToggleGrid,
}) => (
  <PanelCard
    testId="panel-starting-grid"
    title="Presentasi Starting Grid"
    subtitle="Tampilkan susunan grid pra-balap dan rotasi sponsor di overlay OBS"
    icon={<Grid className="w-4 h-4" />}
    headerRight={
      <span
        data-testid="grid-status-badge"
        className={`text-xs font-mono font-semibold ${
          showGrid ? "text-amber-400" : "text-slate-500"
        }`}
      >
        {showGrid ? "TAYANG (ON AIR)" : "SIAGA"}
      </span>
    }
    bodyClassName="gap-4"
  >
    {/* Primary Operator Switch */}
    <ActionButton
      data-testid="btn-toggle-grid"
      variant={showGrid ? "danger" : "primary"}
      size="lg"
      fullWidth
      onClick={onToggleGrid}
      className="font-orbitron tracking-wide"
    >
      <Radio className="w-4 h-4" />
      <span>{showGrid ? "Sembunyikan Starting Grid" : "Tayangkan Starting Grid"}</span>
    </ActionButton>

    {/* Secondary Customization: Collapsible Title & Logo/Banner */}
    <CollapsibleSection
      title="Kustomisasi Judul & Logo Grid"
      summary={gridTitleValue || "STARTING GRID"}
      defaultOpen={false}
    >
      <div className="flex flex-col gap-3 pt-2">
        <div className="flex items-center gap-2">
          <input
            data-testid="input-grid-title"
            type="text"
            value={gridTitleValue}
            onChange={(e) => onTitleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSaveTitle();
            }}
            placeholder="STARTING GRID"
            aria-label="Judul Starting Grid"
            className={`${INPUT_CLASS} flex-1 font-mono uppercase tracking-wider`}
          />
          <ActionButton
            data-testid="btn-save-grid-title"
            variant="secondary"
            size="md"
            onClick={onSaveTitle}
            disabled={savingTitle}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingTitle ? "Menyimpan..." : "Simpan"}</span>
          </ActionButton>
        </div>

        <div className="flex flex-col gap-2">
          <input
            ref={fileInputRef}
            data-testid="input-grid-title-image-file"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
            onChange={onImageFileChange}
            className="hidden"
            id="grid-title-image-upload-director"
          />

          <div className="flex items-center gap-2">
            <label
              htmlFor="grid-title-image-upload-director"
              data-testid="btn-upload-grid-title-image"
              className="h-9 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer border border-dashed border-[#384760] hover:border-amber-500/60 bg-[#161D29] text-slate-200 whitespace-nowrap shrink-0 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400" />
              <span>{isUploadingTitleImage ? "Mengunggah..." : "Unggah Logo"}</span>
            </label>

            <input
              data-testid="input-grid-title-image-url"
              type="text"
              value={gridTitleImageValue}
              onChange={(e) => onImageUrlChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSaveTitle();
              }}
              placeholder="URL gambar opsional"
              aria-label="URL gambar judul grid"
              className={`${INPUT_CLASS} flex-1 font-mono`}
            />

            {gridTitleImageValue && (
              <ActionButton
                data-testid="btn-clear-grid-title-image"
                variant="danger"
                size="md"
                onClick={onClearImage}
                aria-label="Hapus gambar judul"
                title="Hapus gambar judul"
                className="px-2.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </ActionButton>
            )}
          </div>

          {gridTitlePreviewSrc && (
            <div
              data-testid="grid-title-image-preview"
              className="flex items-center gap-3 px-3 py-2 rounded-lg bg-[#0A0D12] border border-[#273244]"
            >
              <SafeImage
                src={gridTitlePreviewSrc}
                alt="Pratinjau judul grid"
                className="h-8 object-contain max-w-[200px]"
                fallbackClassName="h-8 w-16 rounded"
                fallbackLabel="Gagal muat"
              />
              <div className="h-5 w-px bg-[#273244]" />
              <span className="font-orbitron font-bold tracking-wider text-xs uppercase text-[#F3F6FA] truncate">
                {gridTitleValue || "STARTING GRID"}
              </span>
            </div>
          )}
        </div>
      </div>
    </CollapsibleSection>
  </PanelCard>
);
