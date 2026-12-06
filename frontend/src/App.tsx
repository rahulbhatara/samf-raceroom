import React, { useEffect, useMemo, Suspense, lazy } from "react";
import { ToastContainer } from "./components/common/Toast";
import { ConfirmModal } from "./components/modals/ConfirmModal";
import { api } from "./services/api";
import { useRaceStore, type AppRoute } from "./stores/raceStore";

const AdminDashboard = lazy(() => import("./components/dashboard/AdminDashboard"));
const DirectorDashboard = lazy(() => import("./components/director/DirectorDashboard"));
const ObsBroadcastOverlay = lazy(() =>
  import("./components/obs/ObsBroadcastOverlay").then((m) => ({ default: m.ObsBroadcastOverlay }))
);
const LiveStatsMonitoring = lazy(() =>
  import("./components/stats/LiveStatsMonitoring").then((m) => ({ default: m.LiveStatsMonitoring }))
);
const LoginPage = lazy(() =>
  import("./components/auth/LoginPage").then((m) => ({ default: m.LoginPage }))
);

function detectUrlRoute(): AppRoute | null {
  if (typeof window === "undefined") return null;

  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash;
  const view = (params.get("view") || "").toLowerCase();

  if (
    path === "/obs" ||
    path.startsWith("/obs/") ||
    path === "/broadcast" ||
    path.startsWith("/broadcast/") ||
    params.has("obs") ||
    params.has("broadcast") ||
    view === "obs" ||
    view === "broadcast" ||
    hash.includes("obs") ||
    hash.includes("broadcast")
  ) {
    return "obs";
  }

  if (
    path === "/statistik" ||
    path.startsWith("/statistik/") ||
    path === "/stats" ||
    path.startsWith("/stats/") ||
    params.has("stats") ||
    params.has("statistik") ||
    view === "stats" ||
    view === "statistik" ||
    hash.includes("statistik") ||
    hash.includes("stats")
  ) {
    return "stats";
  }

  if (
    path === "/director" ||
    path.startsWith("/director/") ||
    params.has("director") ||
    view === "director" ||
    hash.includes("director")
  ) {
    return "director";
  }

  if (path === "/dashboard" || path.startsWith("/dashboard/")) {
    return "dashboard";
  }

  if (path === "/login" || path.startsWith("/login/")) {
    return "login";
  }

  return null;
}

function resolveRoute(currentRoute: AppRoute): "obs" | "stats" | "director" | "dashboard" | "login" {
  if (currentRoute === "obs" || currentRoute === "broadcast") return "obs";
  if (currentRoute === "statistik" || currentRoute === "stats") return "stats";
  if (currentRoute === "director") return "director";
  if (currentRoute === "dashboard") return "dashboard";

  const fromUrl = detectUrlRoute();
  if (fromUrl === "obs" || fromUrl === "broadcast") return "obs";
  if (fromUrl === "stats" || fromUrl === "statistik") return "stats";
  if (fromUrl === "director") return "director";
  return "login";
}

export const App: React.FC = () => {
  const currentRoute = useRaceStore((s) => s.currentRoute);
  const isAuthenticated = useRaceStore((s) => s.isAuthenticated);
  const authLoading = useRaceStore((s) => s.authLoading);
  const setAuthLoading = useRaceStore((s) => s.setAuthLoading);
  const setIsAuthenticated = useRaceStore((s) => s.setIsAuthenticated);
  const setCurrentUser = useRaceStore((s) => s.setCurrentUser);
  const setCurrentRoute = useRaceStore((s) => s.setCurrentRoute);

  const resolvedRoute = useMemo(() => resolveRoute(currentRoute), [currentRoute]);
  const isPublicRoute = resolvedRoute === "obs" || resolvedRoute === "stats";

  // Sync .is-cef-overlay transparency class cleanly when entering/leaving /obs
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (resolvedRoute === "obs") {
      root.classList.add("is-cef-overlay");
      root.style.background = "transparent";
      root.style.backgroundColor = "transparent";
      root.style.pointerEvents = "none";
      root.style.userSelect = "none";
    } else {
      root.classList.remove("is-cef-overlay");
      root.style.removeProperty("background");
      root.style.removeProperty("background-color");
      root.style.removeProperty("pointer-events");
      root.style.removeProperty("user-select");
      root.style.removeProperty("-webkit-user-select");
    }
  }, [resolvedRoute]);

  // Sync browser Back/Forward navigation with store route
  useEffect(() => {
    const handlePopState = () => {
      const next = detectUrlRoute();
      if (next) {
        setCurrentRoute(next);
      } else {
        setCurrentRoute(useRaceStore.getState().isAuthenticated ? "dashboard" : "login");
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [setCurrentRoute]);

  // Initial session check on mount (skipped on public OBS/Stats overlays)
  useEffect(() => {
    if (isPublicRoute) {
      setAuthLoading(false);
      return;
    }

    let cancelled = false;
    const checkSession = async () => {
      try {
        const me = await api.getMe();
        if (cancelled) return;
        if (me && me.role === "admin") {
          setCurrentUser(me);
          const urlRoute = detectUrlRoute();
          if (urlRoute === "director") {
            setCurrentRoute("director");
          } else {
            setCurrentRoute("dashboard");
          }
          setIsAuthenticated(true);
        } else {
          setCurrentUser(null);
          setIsAuthenticated(false);
        }
      } catch {
        if (!cancelled) {
          setCurrentUser(null);
          setIsAuthenticated(false);
        }
      } finally {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    };

    checkSession();
    return () => {
      cancelled = true;
    };
  }, [isPublicRoute, setCurrentUser, setIsAuthenticated, setAuthLoading, setCurrentRoute]);

  if (resolvedRoute === "obs") {
    return (
      <Suspense fallback={null}>
        <ObsBroadcastOverlay />
      </Suspense>
    );
  }

  if (resolvedRoute === "stats") {
    return (
      <Suspense fallback={null}>
        <LiveStatsMonitoring />
      </Suspense>
    );
  }

  if (authLoading) {
    return (
      <div
        data-testid="auth-loader"
        className="min-h-screen bg-[#0A0D12] text-[#F3F6FA] flex flex-col items-center justify-center gap-4"
      >
        <div className="w-10 h-10 border-2 border-[#1E2736] border-t-amber-500 rounded-full animate-spin" />
        <div className="text-xs font-orbitron tracking-wider text-slate-400">
          Memuat Kendali Balap...
        </div>
      </div>
    );
  }

  if (!isAuthenticated || currentRoute === "login") {
    return (
      <Suspense fallback={null}>
        <LoginPage />
        <ToastContainer />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={null}>
      {resolvedRoute === "director" ? <DirectorDashboard /> : <AdminDashboard />}
      <ConfirmModal />
      <ToastContainer />
    </Suspense>
  );
};

export default App;
