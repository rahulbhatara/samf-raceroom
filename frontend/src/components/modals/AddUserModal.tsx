import React, { useState } from "react";
import { UserCheck, Shield } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import {
  ActionButton,
  INPUT_CLASS,
  LABEL_CLASS,
  ModalShell,
  SELECT_CLASS,
} from "../ui/Primitives";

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
      addToast("Username dan kata sandi wajib diisi", "warning");
      return;
    }

    setIsLoading(true);
    try {
      const res = await api.addUser({
        username: username.trim(),
        password: password.trim(),
        role,
        driver_name: "",
        driver_number: 0,
        team: "",
        color: "#ffffff",
      });

      if (res.success) {
        addToast(`Akun "${username.trim()}" berhasil dibuat`, "success");
        const updatedUsers = await api.getUsers();
        setUsers(updatedUsers);
        handleClose();
      } else {
        addToast(res.status || "Gagal membuat akun pengguna", "error");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Aksi gagal dijalankan";
      addToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ModalShell
      testId="add-user-modal"
      title="Tambah Operator Dashboard"
      icon={<Shield className="w-4 h-4" />}
      onClose={handleClose}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="add-user-username" className={LABEL_CLASS}>
            Username
          </label>
          <input
            id="add-user-username"
            type="text"
            data-testid="input-username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="admin_steward"
            required
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="add-user-password" className={LABEL_CLASS}>
            Kata Sandi
          </label>
          <input
            id="add-user-password"
            type="password"
            data-testid="input-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="add-user-role" className={LABEL_CLASS}>
            Peran / Hak Akses
          </label>
          <select
            id="add-user-role"
            data-testid="select-user-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="admin">Administrator / Race Director (Kendali Penuh)</option>
            <option value="driver">Pembalap (Akses HUD & Telemetri)</option>
          </select>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#1E2736]">
          <ActionButton variant="secondary" size="md" onClick={handleClose}>
            Batal
          </ActionButton>

          <ActionButton
            type="submit"
            variant="primary"
            size="md"
            disabled={isLoading}
            data-testid="btn-submit-add-user"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{isLoading ? "Menyimpan..." : "Buat Akun"}</span>
          </ActionButton>
        </div>
      </form>
    </ModalShell>
  );
};
