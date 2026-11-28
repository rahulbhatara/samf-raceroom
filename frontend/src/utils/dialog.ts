import { useRaceStore, type ConfirmModalConfig } from "../stores/raceStore";

/**
 * CEF-Safe confirmation handler.
 * In CEF overlay / FiveM environments, native window.confirm() hangs the game render thread,
 * so this routes to the non-blocking in-app ConfirmModal.
 * In standard browser / test environments, it delegates to window.confirm for fast native confirmation.
 */
export function requestConfirmation(config: ConfirmModalConfig): void {
  const isCef =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("is-cef-overlay");

  if (isCef) {
    useRaceStore.getState().openConfirm(config);
    return;
  }

  if (typeof window !== "undefined" && typeof window.confirm === "function") {
    const confirmed = window.confirm(config.message);
    if (confirmed) {
      config.onConfirm();
    }
    return;
  }

  useRaceStore.getState().openConfirm(config);
}
