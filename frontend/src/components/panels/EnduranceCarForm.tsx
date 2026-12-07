import React from "react";
import { Link } from "lucide-react";
import type { TeamItem } from "../../services/api";
import { CDN_ICONS, DRIVER_PLACEHOLDER_URL } from "../../config/cdn";
import { sanitizeImageUrl } from "../../utils/telemetry";
import {
  ActionButton,
  CollapsibleSection,
  INPUT_CLASS,
  LABEL_CLASS,
  SafeImage,
  SELECT_CLASS,
} from "../ui/Primitives";

interface EnduranceCarFormProps {
  editingCarNumber: number | null;
  carNumber: number | "";
  gridPos: number | "";
  carClass: string;
  teamSelection: string;
  customTeamName: string;
  color: string;
  driverNames: [string, string, string];
  driverPhotos: [string, string, string];
  teams: TeamItem[];
  carsCount: number;
  onCarNumberChange: (val: number | "") => void;
  onGridPosChange: (val: number | "") => void;
  onCarClassChange: (val: string) => void;
  onSelectTeam: (val: string) => void;
  onCustomTeamChange: (val: string) => void;
  onColorChange: (val: string) => void;
  onDriverNameChange: (idx: number, val: string) => void;
  onDriverPhotoChange: (idx: number, val: string) => void;
  onOpenTeamsPanel: () => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const EnduranceCarForm: React.FC<EnduranceCarFormProps> = ({
  editingCarNumber,
  carNumber,
  gridPos,
  carClass,
  teamSelection,
  customTeamName,
  color,
  driverNames,
  driverPhotos,
  teams,
  carsCount,
  onCarNumberChange,
  onGridPosChange,
  onCarClassChange,
  onSelectTeam,
  onCustomTeamChange,
  onColorChange,
  onDriverNameChange,
  onDriverPhotoChange,
  onOpenTeamsPanel,
  onCancel,
  onSubmit,
}) => {
  const selectedTeamObj =
    teamSelection !== "Custom" ? teams.find((t) => t.name === teamSelection) : null;

  return (
    <form
      onSubmit={onSubmit}
      className="p-3 rounded-md bg-[#11151C] border border-[#2A3242] flex flex-col gap-3 animate-fade-in"
    >
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className={LABEL_CLASS}>Car #</label>
          <input
            type="number"
            required
            disabled={editingCarNumber !== null}
            value={carNumber}
            onChange={(e) => onCarNumberChange(e.target.value ? Number(e.target.value) : "")}
            placeholder="6"
            className={`${INPUT_CLASS} font-mono tabular-nums`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Grid</label>
          <input
            type="number"
            min="1"
            value={gridPos}
            onChange={(e) => onGridPosChange(e.target.value ? Number(e.target.value) : "")}
            placeholder={String(carsCount + 1)}
            className={`${INPUT_CLASS} font-mono tabular-nums`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Class</label>
          <select
            value={carClass}
            onChange={(e) => onCarClassChange(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="HYPERCAR">HYPERCAR</option>
            <option value="GT PRO">GT PRO</option>
            <option value="LMGT3">LMGT3</option>
            <option value="LMP2">LMP2</option>
            <option value="GT4">GT4</option>
          </select>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-[11px] font-medium text-slate-400">Team</label>
          {teams.length === 0 && (
            <button
              type="button"
              onClick={onOpenTeamsPanel}
              className="text-[11px] text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Manage
            </button>
          )}
        </div>

        <select
          value={teamSelection}
          onChange={(e) => onSelectTeam(e.target.value)}
          className={SELECT_CLASS}
        >
          {teams.map((t) => (
            <option key={t.id} value={t.name}>
              {t.name}
            </option>
          ))}
          <option value="Custom">Custom</option>
        </select>

        {selectedTeamObj && (
          <div className="flex items-center gap-2 mt-1.5 px-2.5 py-1.5 rounded-md bg-[#090B0E] border border-[#1E2430]">
            <SafeImage
              src={sanitizeImageUrl(selectedTeamObj.logo_url) || CDN_ICONS.DEFAULT_LOGO}
              fallbackSrc={CDN_ICONS.DEFAULT_LOGO}
              alt={selectedTeamObj.name}
              className="w-5 h-5 object-contain rounded shrink-0"
            />
            <span className="text-xs font-medium text-slate-200 truncate">
              {selectedTeamObj.name}
            </span>
            <span className="text-[10px] font-mono text-slate-500 ml-auto shrink-0 uppercase">
              {selectedTeamObj.color}
            </span>
          </div>
        )}

        {teamSelection === "Custom" && (
          <input
            type="text"
            required
            value={customTeamName}
            onChange={(e) => onCustomTeamChange(e.target.value)}
            placeholder="Custom team name"
            className={`${INPUT_CLASS} mt-1.5`}
          />
        )}
      </div>

      <div>
        <label className={LABEL_CLASS}>Livery Color</label>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={color}
            onChange={(e) => onColorChange(e.target.value)}
            className="w-8 h-8 rounded border border-[#2A3242] bg-transparent cursor-pointer shrink-0"
          />
          <span className="font-mono text-xs text-slate-300 uppercase">{color}</span>
        </div>
      </div>

      {/* Drivers 1-3 Names */}
      <div className="flex flex-col gap-1.5 pt-2 border-t border-[#1E2430]">
        <span className="text-[11px] font-medium text-slate-400">Drivers</span>
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="flex items-center gap-2">
            <span
              className={`text-[10px] font-mono font-bold w-5 shrink-0 ${
                idx === 0 ? "text-amber-400" : "text-slate-500"
              }`}
            >
              D{idx + 1}
            </span>
            <input
              type="text"
              required={idx === 0}
              value={driverNames[idx]}
              onChange={(e) => onDriverNameChange(idx, e.target.value)}
              placeholder={idx === 0 ? "Driver 1 (required)" : `Driver ${idx + 1} (optional)`}
              className={INPUT_CLASS}
            />
          </div>
        ))}
      </div>

      {/* Collapsible Photo URLs */}
      <CollapsibleSection title="Photos (Optional)" defaultOpen={false}>
        <div className="flex flex-col gap-2 pt-2">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex items-center gap-2">
              <div className="w-7 h-8 rounded border border-[#2A3242] bg-[#090B0E] shrink-0 overflow-hidden">
                <SafeImage
                  src={sanitizeImageUrl(driverPhotos[idx]) || DRIVER_PLACEHOLDER_URL}
                  fallbackSrc={DRIVER_PLACEHOLDER_URL}
                  alt={`Driver ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="relative flex-1">
                <Link
                  className="w-3 h-3 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  type="text"
                  value={driverPhotos[idx]}
                  onChange={(e) => onDriverPhotoChange(idx, e.target.value)}
                  placeholder={`D${idx + 1} photo URL`}
                  className={`${INPUT_CLASS} pl-7 font-mono text-[11px]`}
                />
              </div>
            </div>
          ))}
        </div>
      </CollapsibleSection>

      <div className="flex gap-2 pt-1">
        <ActionButton variant="secondary" size="md" fullWidth onClick={onCancel}>
          Cancel
        </ActionButton>
        <ActionButton type="submit" variant="primary" size="md" fullWidth>
          {editingCarNumber !== null ? "Save" : "Add"}
        </ActionButton>
      </div>
    </form>
  );
};
