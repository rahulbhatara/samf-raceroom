import { useRaceStore, type ConfirmModalConfig } from "../stores/raceStore";
import { api } from "../services/api";

/**
 * Routes all destructive confirmations through the non-blocking in-app ConfirmModal
 * so dialogs work consistently across browsers, iframes, and FiveM CEF.
 */
export function requestConfirmation(config: ConfirmModalConfig): void {
  useRaceStore.getState().openConfirm(config);
}

/**
 * Shared logout confirmation flow used across AdminDashboard and DirectorDashboard.
 */
export function requestLogout(): void {
  requestConfirmation({
    title: "Keluar dari Sesi?",
    message: "Apakah Anda yakin ingin keluar dari panel kendali balap?",
    confirmText: "Keluar",
    cancelText: "Batal",
    variant: "warning",
    onConfirm: async () => {
      try {
        await api.logout();
      } catch {
        // Proceed with local session clear even on network error
      }
      const store = useRaceStore.getState();
      store.setIsAuthenticated(false);
      store.setCurrentUser(null);
      store.setCurrentRoute("login");
      if (typeof window !== "undefined") {
        window.history.pushState(null, "", "/login");
      }
    },
  });
}
