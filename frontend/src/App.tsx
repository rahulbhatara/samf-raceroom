import React, { useEffect, useMemo, Suspense, lazy } from "react";
import { ToastContainer } from "./components/common/Toast";
import { api } from "./services/api";
import { useRaceStore } from "./stores/raceStore";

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

function resolveRouteFromUrl(
  currentRoute: string
): "obs" | "stats" | "director" | null {
  if (currentRoute === "obs" || currentRoute === "broadcast") return "obs";
  if (currentRoute === "statistik" || currentRoute === "stats") return "stats";
  if (currentRoute === "director") return "director";

  if (typeof window === "undefined") return null;

  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash;
  const view = (params.get("view") || "").toLowerCase();
  const wantsObs =
    params.has("obs") || params.has("broadcast") || view === "obs" || view === "broadcast";

  if (
    path === "/obs" ||
    path.startsWith("/obs/") ||
    path === "/broadcast" ||
    path.startsWith("/broadcast/") ||
    wantsObs ||
    hash.includes("obs") ||
    hash.includes("broadcast")
  ) {
    return "obs";
  }

  const wantsStats =
    params.has("stats") ||
    params.has("statistik") ||
    view === "stats" ||
    view === "statistik";

  if (
    path === "/statistik" ||
    path.startsWith("/statistik/") ||
    path === "/stats" ||
    path.startsWith("/stats/") ||
    wantsStats ||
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

  return null;
}

export const App: React.FC = () => {
  const currentRoute = useRaceStore((s) => s.currentRoute);

  const resolvedRoute = useMemo(
    () => resolveRouteFromUrl(currentRoute),
    [currentRoute]
  );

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

  const isAuthenticated = useRaceStore((s) => s.isAuthenticated);
  const authLoading = useRaceStore((s) => s.authLoading);
  const setAuthLoading = useRaceStore((s) => s.setAuthLoading);
  const setIsAuthenticated = useRaceStore((s) => s.setIsAuthenticated);
  const setCurrentUser = useRaceStore((s) => s.setCurrentUser);

  // 1. Initial Session Check on Mount
  useEffect(() => {
    const checkSession = async () => {
      try {
        const me = await api.getMe();
        if (me && me.role === "admin") {
          setCurrentUser(me);
          setIsAuthenticated(true);
        } else {
          setIsAuthenticated(false);
        }
      } catch {
        setIsAuthenticated(false);
      } finally {
        setAuthLoading(false);
      }
    };

    checkSession();
  }, [setCurrentUser, setIsAuthenticated, setAuthLoading]);

  if (authLoading) {
    return (
      <div
        data-testid="auth-loader"
        className="min-h-screen bg-[#090a0f] text-zinc-100 flex flex-col items-center justify-center font-orbitron"
      >
        <div className="w-12 h-12 border-2 border-amber-500/20 border-t-amber-500 rounded-full animate-spin mb-4 shadow-[0_0_20px_rgba(245,158,11,0.25)]" />
        <div className="text-xs tracking-widest text-zinc-400">INITIALIZING RACE CONTROL...</div>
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

  if (resolvedRoute === "director") {
    return (
      <Suspense fallback={null}>
        <DirectorDashboard />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={null}>
      <AdminDashboard />
    </Suspense>
  );
};

export default App;
