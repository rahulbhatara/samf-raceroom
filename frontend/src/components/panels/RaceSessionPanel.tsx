import React, { useRef } from "react";
import { Upload, MapPin, RotateCcw, Brush, Timer, Flag, ExternalLink, Tv, CheckCircle2 } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { ActionButton } from "../ui/Primitives";

const MODE_LABELS: Record<string, string> = {
  sprint: "Sprint",
  qualifying: "Kualifikasi",
  endurance: "Ketahanan WEC",
};

export const RaceSessionPanel: React.FC = () => {
  const trackName = useRaceStore((s) => s.trackName);
  const setTrackName = useRaceStore((s) => s.setTrackName);
  const addToast = useRaceStore((s) => s.addToast);
  const sessionMode = useRaceStore((s) => s.sessionMode);
  const setActivePanel = useRaceStore((s) => s.setActivePanel);
  const setCurrentRoute = useRaceStore((s) => s.setCurrentRoute);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const content = ev.target?.result as string;
        const res = await api.uploadTrackDef(content);
        if (res.track_name) {
          setTrackName(res.track_name);
          addToast(`Sirkuit dimuat: ${res.track_name}`, "success");
        } else {
          addToast(res.error || "Gagal memuat definisi sirkuit.", "error");
        }
      } catch (err: any) {
        addToast(err?.message || "Gagal membaca file definisi sirkuit.", "error");
      }
    };
    reader.readAsText(file);
  };

  const handleSetGrid = async () => {
    try {
      await api.setGrid();
      addToast("Posisi Starting Grid disimpan.", "success");
    } catch {
      addToast("Gagal menyimpan posisi grid.", "error");
    }
  };

  const handleRestartRace = () => {
    requestConfirmation({
      title: "Mulai Ulang Sesi?",
      message: "Posisi dan catatan lap akan diatur ulang, tetapi daftar pembalap tetap dipertahankan.",
      confirmText: "Mulai Ulang",
      cancelText: "Batal",
      variant: "warning",
      onConfirm: async () => {
        try {
          await api.restartRace();
          addToast("Sesi balap dimulai ulang.", "success");
        } catch {
          addToast("Gagal memulai ulang sesi balap.", "error");
        }
      },
    });
  };

  const handleResetPenalties = () => {
    requestConfirmation({
      title: "Hapus Semua Penalti?",
      message: "Seluruh penalti waktu untuk semua pembalap akan dihapus.",
      confirmText: "Hapus Semua",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.resetPenalties();
          addToast("Seluruh penalti telah dibersihkan.", "success");
        } catch {
          addToast("Gagal menghapus penalti.", "error");
        }
      },
    });
  };

  return (
    <div data-testid="panel-race" className="flex flex-col gap-5 h-full overflow-y-auto pr-1 select-none">
      {/* Track Definition Upload */}
      <section className="flex flex-col gap-2">
        <div className="text-[11px] font-medium text-slate-400">Definisi Sirkuit</div>
        <div className="p-3.5 bg-[#11161F] rounded-xl border border-[#1E2736] flex flex-col gap-2.5">
          <input
            type="file"
            ref={fileInputRef}
            data-testid="trackdef-upload"
            accept=".trackdef.json,.json"
            onChange={handleFileUpload}
            className="hidden"
          />

          <button
            type="button"
            data-testid="btn-upload-trackdef"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2.5 px-3 rounded-lg border border-dashed border-[#384760] hover:border-amber-500/60 text-xs font-medium text-slate-200 hover:text-white flex items-center justify-center gap-2 transition-colors bg-[#161D29] cursor-pointer"
          >
            <Upload className="w-4 h-4 text-amber-400" />
            <span>Pilih file .trackdef.json</span>
          </button>

          <div data-testid="loaded-track-name" className="text-xs font-mono text-center">
            {trackName ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{trackName}</span>
              </span>
            ) : (
              <span className="text-slate-500">Belum ada sirkuit dimuat</span>
            )}
          </div>
        </div>
      </section>

      {/* Session Mode */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-slate-400">Mode Sesi</span>
          <span className="font-mono text-amber-400 font-semibold">
            {MODE_LABELS[sessionMode] || sessionMode}
          </span>
        </div>

        <div className="p-3.5 bg-[#11161F] rounded-xl border border-[#1E2736] flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-2">
            <ActionButton
              data-testid="btn-mode-qualifying"
              variant={sessionMode === "qualifying" ? "primary" : "secondary"}
              size="md"
              onClick={async () => {
                try {
                  await api.setSessionMode("qualifying");
                  addToast("Mode Kualifikasi diaktifkan.", "success");
                } catch {
                  addToast("Gagal mengaktifkan mode kualifikasi.", "error");
                }
              }}
            >
              <Timer className="w-3.5 h-3.5" />
              <span>Kualifikasi</span>
            </ActionButton>

            <ActionButton
              data-testid="btn-mode-sprint"
              variant={sessionMode === "sprint" ? "primary" : "secondary"}
              size="md"
              onClick={async () => {
                try {
                  await api.setSessionMode("sprint");
                  addToast("Mode Balap Sprint diaktifkan.", "success");
                } catch {
                  addToast("Gagal mengaktifkan mode sprint.", "error");
                }
              }}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Sprint</span>
            </ActionButton>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1E2736]">
            <a
              href="/qualifying"
              target="_blank"
              rel="noreferrer"
              className="h-8 px-2 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white bg-[#161D29] hover:bg-[#1C2534] border border-[#273244] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3 text-slate-400" />
              <span>/qualifying</span>
            </a>
            <a
              href="/scoreboard"
              target="_blank"
              rel="noreferrer"
              className="h-8 px-2 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white bg-[#161D29] hover:bg-[#1C2534] border border-[#273244] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3 text-slate-400" />
              <span>/scoreboard</span>
            </a>
          </div>
        </div>
      </section>

      {/* Race Controls */}
      <section className="flex flex-col gap-2">
        <div className="text-[11px] font-medium text-slate-400">Kontrol Sesi</div>
        <div className="grid grid-cols-2 gap-2">
          <ActionButton data-testid="btn-set-grid" variant="secondary" size="md" onClick={handleSetGrid}>
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
            <span>Simpan Grid</span>
          </ActionButton>

          <ActionButton
            data-testid="btn-restart-session"
            variant="secondary"
            size="md"
            onClick={handleRestartRace}
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            <span>Mulai Ulang</span>
          </ActionButton>
        </div>

        <ActionButton
          data-testid="btn-reset-penalties"
          variant="danger"
          size="md"
          fullWidth
          onClick={handleResetPenalties}
        >
          <Brush className="w-3.5 h-3.5" />
          <span>Hapus Semua Penalti</span>
        </ActionButton>
      </section>

      {/* Broadcast Director Shortcut */}
      <section className="pt-2 border-t border-[#1E2736]">
        <ActionButton
          data-testid="btn-open-dedicated-broadcast"
          variant="secondary"
          size="md"
          fullWidth
          onClick={() => {
            setActivePanel(null);
            setCurrentRoute("director");
            if (typeof window !== "undefined") {
              window.history.pushState(null, "", "/director");
            }
          }}
        >
          <Tv className="w-4 h-4 text-amber-400" />
          <span>Buka Studio Siaran (/director)</span>
        </ActionButton>
      </section>
    </div>
  );
};
