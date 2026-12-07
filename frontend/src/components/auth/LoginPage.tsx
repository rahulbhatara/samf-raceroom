import React, { useState } from "react";
import { User, Lock, Eye, EyeOff, LogIn, AlertCircle, ExternalLink } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api, type ApiError } from "../../services/api";
import { CDN_ICONS } from "../../config/cdn";
import { ActionButton, INPUT_CLASS, LABEL_CLASS, SafeImage } from "../ui/Primitives";

export const LoginPage: React.FC = () => {
  const setCurrentRoute = useRaceStore((s) => s.setCurrentRoute);
  const setIsAuthenticated = useRaceStore((s) => s.setIsAuthenticated);
  const setCurrentUser = useRaceStore((s) => s.setCurrentUser);
  const addToast = useRaceStore((s) => s.addToast);

  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmedUser = username.trim();
    const trimmedPass = password.trim();
    if (!trimmedUser || !trimmedPass) {
      setErrorMessage("Enter username and password.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await api.login(trimmedUser, trimmedPass);
      if (
        typeof res === "string" &&
        (res.includes("Invalid username or password") || res.includes("Too many failed attempts"))
      ) {
        const msg = res.includes("Too many failed attempts")
          ? "Too many failed attempts. Wait 1 minute."
          : "Invalid username or password.";
        setErrorMessage(msg);
        addToast(msg, "error");
        return;
      }

      // Require server-verified session profile — never fall back to client-assumed admin access
      const profile = await api.getMe();
      if (!profile || !profile.username || !profile.role) {
        const msg = "Session verification failed.";
        setErrorMessage(msg);
        addToast(msg, "error");
        return;
      }

      if (profile.role !== "admin") {
        if (typeof window !== "undefined") {
          window.location.assign("/driver_hud");
        }
        return;
      }

      const wantsDirector =
        typeof window !== "undefined" &&
        (window.location.pathname === "/director" ||
          window.location.pathname.startsWith("/director/"));

      addToast(`Signed in as ${profile.username}`, "success");
      setCurrentUser(profile);
      setCurrentRoute(wantsDirector ? "director" : "dashboard");
      setIsAuthenticated(true);
      if (typeof window !== "undefined") {
        window.history.pushState(null, "", wantsDirector ? "/director" : "/dashboard");
      }
    } catch (err) {
      const apiErr = err as ApiError;
      const msg =
        apiErr?.status === 429
          ? "Too many failed attempts. Wait 1 minute."
          : apiErr?.status === 401
            ? "Invalid username or password."
            : apiErr?.message || "Authentication service unavailable.";
      setErrorMessage(msg);
      addToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      data-testid="login-page"
      className="min-h-screen bg-[#090B0E] text-[#F1F5F9] flex flex-col items-center justify-center p-4 select-none"
    >
      <main className="w-full max-w-sm bg-[#11151C] border border-[#1E2430] rounded-lg p-6">
        {/* Brand */}
        <div className="flex items-center gap-3 pb-5 mb-5 border-b border-[#1E2430]">
          <div className="w-10 h-10 rounded-md bg-[#171C26] border border-[#2A3242] flex items-center justify-center p-1.5 shrink-0">
            <SafeImage
              src={CDN_ICONS.DEFAULT_LOGO}
              alt="SAMC"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <h1 className="font-orbitron font-bold text-sm tracking-wide text-[#F1F5F9] truncate">
              SAMC RaceRoom
            </h1>
            <p className="text-[11px] font-mono text-[#64748B] uppercase tracking-wider mt-0.5">
              Race Control
            </p>
          </div>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div
            data-testid="login-error-alert"
            role="alert"
            className="mb-4 px-3 py-2 rounded-md bg-red-500/10 border border-red-500/35 text-red-400 text-xs flex items-center gap-2"
          >
            <AlertCircle strokeWidth={1.75} className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleLogin} className="flex flex-col gap-3.5">
          <div>
            <label htmlFor="login-username" className={LABEL_CLASS}>
              Username
            </label>
            <div className="relative">
              <User strokeWidth={1.75} className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-username"
                type="text"
                data-testid="input-login-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Username"
                autoComplete="username"
                required
                autoFocus
                className={`${INPUT_CLASS} h-9 pl-8`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className={LABEL_CLASS}>
              Password
            </label>
            <div className="relative">
              <Lock strokeWidth={1.75} className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                data-testid="input-login-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoComplete="current-password"
                required
                className={`${INPUT_CLASS} h-9 pl-8 pr-9`}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                title={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#F1F5F9] transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff strokeWidth={1.75} className="w-3.5 h-3.5" />
                ) : (
                  <Eye strokeWidth={1.75} className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <ActionButton
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={isLoading}
            data-testid="btn-login-submit"
            className="mt-1 font-orbitron tracking-wide"
          >
            <LogIn strokeWidth={1.75} className="w-3.5 h-3.5" />
            <span>{isLoading ? "Signing In..." : "Sign In"}</span>
          </ActionButton>
        </form>

        {/* Footer */}
        <div className="mt-5 pt-3.5 border-t border-[#1E2430] flex items-center justify-between text-[11px] text-[#64748B]">
          <span className="font-mono">SAMC</span>
          <a
            href="/stats"
            className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-amber-400 transition-colors"
          >
            <span>Live Telemetry</span>
            <ExternalLink strokeWidth={1.75} className="w-3 h-3" />
          </a>
        </div>
      </main>
    </div>
  );
};
