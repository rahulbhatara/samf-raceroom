import React, { useState } from "react";
import { User, Lock, Eye, EyeOff, LogIn, AlertCircle } from "lucide-react";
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
      setErrorMessage("Masukkan nama pengguna dan kata sandi.");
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
          ? "Terlalu banyak percobaan gagal. Tunggu 1 menit."
          : "Nama pengguna atau kata sandi salah.";
        setErrorMessage(msg);
        addToast(msg, "error");
        return;
      }

      // Require server-verified session profile — never fall back to client-assumed admin access
      const profile = await api.getMe();
      if (!profile || !profile.username || !profile.role) {
        const msg = "Sesi gagal diverifikasi. Silakan masuk kembali.";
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

      addToast(`Selamat datang kembali, ${profile.username}.`, "success");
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
          ? "Terlalu banyak percobaan gagal. Tunggu 1 menit."
          : apiErr?.status === 401
            ? "Nama pengguna atau kata sandi salah."
            : apiErr?.message || "Gagal terhubung ke layanan autentikasi.";
      setErrorMessage(msg);
      addToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      data-testid="login-page"
      className="min-h-screen bg-[#0A0D12] text-[#F3F6FA] flex flex-col items-center justify-center p-6 select-none"
    >
      <main className="w-full max-w-md bg-[#11161F] border border-[#1E2736] rounded-2xl p-8">
        {/* Brand Identity */}
        <div className="flex flex-col items-center text-center mb-7">
          <div className="w-14 h-14 rounded-xl bg-[#161D29] border border-[#273244] flex items-center justify-center p-2.5 mb-4">
            <SafeImage
              src={CDN_ICONS.DEFAULT_LOGO}
              alt="Logo SAMC"
              className="w-full h-full object-contain"
            />
          </div>

          <h1 className="font-orbitron font-bold text-lg tracking-wide text-[#F3F6FA]">
            SAMC RaceRoom
          </h1>
          <p className="text-xs text-slate-400 mt-1.5">
            Masuk sebagai Direktur Balap atau Steward
          </p>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div
            data-testid="login-error-alert"
            role="alert"
            className="mb-5 px-3.5 py-2.5 rounded-lg bg-red-500/10 border border-red-500/35 text-red-300 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <div>
            <label htmlFor="login-username" className={LABEL_CLASS}>
              Nama Pengguna
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-username"
                type="text"
                data-testid="input-login-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan nama pengguna"
                autoComplete="username"
                required
                autoFocus
                className={`${INPUT_CLASS} pl-9 py-2.5`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className={LABEL_CLASS}>
              Kata Sandi
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                data-testid="input-login-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                autoComplete="current-password"
                required
                className={`${INPUT_CLASS} pl-9 pr-10 py-2.5`}
              />
              <button
                type="button"
                aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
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
            className="mt-2 font-orbitron tracking-wide"
          >
            <LogIn className="w-4 h-4" />
            <span>{isLoading ? "Memverifikasi..." : "Masuk"}</span>
          </ActionButton>
        </form>

        {/* Quiet Footer Links */}
        <div className="mt-6 pt-4 border-t border-[#1E2736] flex items-center justify-between text-[11px] text-slate-500">
          <span>SAMC Race Control</span>
          <a
            href="/statistik"
            className="text-slate-400 hover:text-amber-400 transition-colors"
          >
            Lihat Telemetri Publik
          </a>
        </div>
      </main>
    </div>
  );
};
