import React, { useState } from "react";
import { X, UserCheck, Shield } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";

export const AddUserModal: React.FC = () => {
  const activeModal = useRaceStore((s) => s.activeModal);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const setUsers = useRaceStore((s) => s.setUsers);
  const addToast = useRaceStore((s) => s.addToast);

  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [role, setRole] = useState<string>("admin");
  const [isLoading, setIsLoading] = useState<boolean>(false);

  if (activeModal !== "addUser") return null;

  const handleClose = () => {
    setUsername("");
    setPassword("");
    setRole("admin");
    setIsLoading(false);
    setActiveModal(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      addToast("Username and password required", "warning");
      return;
    }

    setIsLoading(true);
    try {
      const res = await api.addUser({
        username: username.trim(),
        password: password.trim(),
        role: role,
        driver_name: "",
        driver_number: 0,
        team: "",
        color: "#ffffff",
      });

      if (res.success) {
        addToast(`User "${username}" (${role}) created successfully`, "success");
        const updatedUsers = await api.getUsers();
        setUsers(updatedUsers);
        handleClose();
      } else {
        addToast(res.status || "Failed to create user", "error");
      }
    } catch (err: any) {
      addToast(err.message || "Action failed", "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      data-testid="add-user-modal"
      className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150"
    >
      <div className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl p-6 relative">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800/80 mb-5">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-400" />
            <h2 className="font-orbitron font-bold text-sm text-zinc-100 tracking-wider">
              ADD DASHBOARD OPERATOR
            </h2>
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">USERNAME</label>
            <input
              type="text"
              data-testid="input-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin_steward"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">PASSWORD</label>
            <input
              type="password"
              data-testid="input-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">ROLE / PERMISSION</label>
            <select
              data-testid="select-user-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-amber-500 transition-colors cursor-pointer"
            >
              <option value="admin">Administrator / Race Director (Full Control)</option>
              <option value="steward">Race Steward (Penalties & Flags)</option>
              <option value="operator">Operator (Read-Only / Broadcast)</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-800/80">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-medium rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isLoading}
              data-testid="btn-submit-add-user"
              className="px-5 py-2 text-xs font-bold font-orbitron rounded-xl bg-amber-500 text-black hover:bg-amber-400 active:scale-[0.98] transition-all shadow-md disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{isLoading ? "CREATING..." : "CREATE OPERATOR"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
