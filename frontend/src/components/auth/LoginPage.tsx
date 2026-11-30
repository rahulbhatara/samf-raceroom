import React, { useState } from "react";
import { User, Lock, Eye, EyeOff, LogIn } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api, type ApiError } from "../../services/api";
import { CDN_ICONS } from "../../config/cdn";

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
      setErrorMessage("Please enter both username and password");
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
          ? "Too many failed attempts. Please wait 1 minute."
          : "Invalid username or password";
        setErrorMessage(msg);
        addToast(msg, "error");
        return;
      }

      // Require server-verified session profile — never fall back to client-assumed admin access
      const profile = await api.getMe();
      if (!profile || !profile.username || !profile.role) {
        const msg = "Session could not be verified. Please try signing in again.";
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

      addToast(`Welcome back, ${profile.username}!`, "success");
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
          ? "Too many failed attempts. Please wait 1 minute."
          : apiErr?.status === 401
            ? "Invalid username or password"
            : apiErr?.message || "Failed to connect to authentication service";
      setErrorMessage(msg);
      addToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      data-testid="login-page"
      className="min-h-screen bg-[#090a0f] text-zinc-100 flex flex-col items-center justify-center p-6 relative select-none font-sans"
    >
      {/* Background Ambience */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(245,158,11,0.08),transparent_70%)] pointer-events-none" />

      <div className="w-full max-w-md bg-zinc-950/80 backdrop-blur-xl border border-zinc-800/90 rounded-3xl p-8 shadow-2xl relative z-10">
        {/* Brand Logo & Title */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-linear-to-br from-amber-500/20 to-zinc-900 border border-amber-500/30 flex items-center justify-center mb-4 shadow-[0_0_25px_rgba(245,158,11,0.2)]">
            <img
              src={CDN_ICONS.DEFAULT_LOGO}
              alt="SAMC Logo"
              className="h-10 w-auto object-contain drop-shadow"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          </div>

          <h1 className="font-orbitron font-bold text-xl tracking-wider text-zinc-100 uppercase">
            RACE CONTROL
          </h1>
          <p className="text-xs text-zinc-400 mt-1 tracking-wide">
            SAMC Race Director & Steward Authentication
          </p>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div
            data-testid="login-error-alert"
            className="mb-5 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium flex items-center justify-center text-center animate-in fade-in duration-150"
          >
            {errorMessage}
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5 font-semibold">
              USERNAME
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                data-testid="input-login-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                required
                autoFocus
                className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5 font-semibold">
              PASSWORD
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? "text" : "password"}
                data-testid="input-login-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                className="w-full pl-10 pr-10 py-3 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            data-testid="btn-login-submit"
            className="w-full mt-2 py-3.5 px-4 rounded-xl text-xs font-bold font-orbitron tracking-wider bg-linear-to-r from-amber-500 to-amber-600 text-black hover:from-amber-400 hover:to-amber-500 active:scale-[0.99] transition-all shadow-[0_0_20px_rgba(245,158,11,0.35)] flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <LogIn className="w-4 h-4" />
            <span>{isLoading ? "SIGNING IN..." : "SIGN IN"}</span>
          </button>
        </form>

        {/* Footer */}
        <div className="mt-6 text-center text-[11px] text-zinc-600 font-mono">
          © 2026 SAMC RaceRoom — Enterprise Edition
        </div>
      </div>
    </div>
  );
};
