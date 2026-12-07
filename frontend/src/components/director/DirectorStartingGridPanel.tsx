import React from "react";
import { Grid, Save, Upload, Trash2, Radio } from "lucide-react";
import {
  ActionButton,
  CollapsibleSection,
  IconButton,
  INPUT_CLASS,
  PanelCard,
  SafeImage,
} from "../ui/Primitives";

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
    title="Starting Grid"
    icon={<Grid className="w-4 h-4" strokeWidth={1.75} />}
    headerRight={
      <span
        data-testid="grid-status-badge"
        className={`text-[11px] font-mono font-semibold ${
          showGrid ? "text-amber-400" : "text-slate-500"
        }`}
      >
        {showGrid ? "ON AIR" : "STANDBY"}
      </span>
    }
    bodyClassName="gap-3"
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
      <Radio className="w-4 h-4" strokeWidth={1.75} />
      <span>{showGrid ? "Hide Grid" : "Show Grid"}</span>
    </ActionButton>

    {/* Secondary Customization: Collapsible Title & Logo */}
    <CollapsibleSection
      title="Title & Logo"
      summary={gridTitleValue || "STARTING GRID"}
      defaultOpen={false}
    >
      <div className="flex flex-col gap-2.5 pt-2">
        <div className="flex items-center gap-1.5">
          <input
            data-testid="input-grid-title"
            type="text"
            value={gridTitleValue}
            onChange={(e) => onTitleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSaveTitle();
            }}
            placeholder="STARTING GRID"
            aria-label="Starting Grid title"
            className={`${INPUT_CLASS} flex-1 font-mono uppercase tracking-wider`}
          />
          <ActionButton
            data-testid="btn-save-grid-title"
            variant="secondary"
            size="md"
            onClick={onSaveTitle}
            disabled={savingTitle}
          >
            <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{savingTitle ? "Saving..." : "Save"}</span>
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

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="grid-title-image-upload-director"
              data-testid="btn-upload-grid-title-image"
              className="h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer border border-dashed border-[#3A455A] hover:border-amber-500/60 bg-[#171C26] text-slate-200 whitespace-nowrap shrink-0 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
              <span>{isUploadingTitleImage ? "Uploading..." : "Upload"}</span>
            </label>

            <input
              data-testid="input-grid-title-image-url"
              type="text"
              value={gridTitleImageValue}
              onChange={(e) => onImageUrlChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSaveTitle();
              }}
              placeholder="Optional image URL"
              aria-label="Grid logo image URL"
              className={`${INPUT_CLASS} flex-1 font-mono`}
            />

            {gridTitleImageValue && (
              <IconButton
                size="md"
                variant="danger"
                label="Clear title image"
                data-testid="btn-clear-grid-title-image"
                onClick={onClearImage}
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              </IconButton>
            )}
          </div>

          {gridTitlePreviewSrc && (
            <div
              data-testid="grid-title-image-preview"
              className="flex items-center gap-2.5 px-2.5 py-2 rounded-md bg-[#090B0E] border border-[#2A3242]"
            >
              <SafeImage
                src={gridTitlePreviewSrc}
                alt="Grid title preview"
                className="h-7 object-contain max-w-[180px]"
                fallbackClassName="h-7 w-14 rounded"
                fallbackLabel="Load error"
              />
              <div className="h-4 w-px bg-[#2A3242]" />
              <span className="font-orbitron font-bold tracking-wider text-xs uppercase text-[#F1F5F9] truncate">
                {gridTitleValue || "STARTING GRID"}
              </span>
            </div>
          )}
        </div>
      </div>
    </CollapsibleSection>
  </PanelCard>
);
