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
      addToast("Username and password required", "warning");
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
        addToast(`Account "${username.trim()}" created`, "success");
        const updatedUsers = await api.getUsers();
        setUsers(updatedUsers);
        handleClose();
      } else {
        addToast(res.status || "Failed to create user", "error");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Action failed";
      addToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ModalShell
      testId="add-user-modal"
      title="Add Operator"
      icon={<Shield className="w-4 h-4" strokeWidth={1.75} />}
      onClose={handleClose}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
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
            Password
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
            Role
          </label>
          <select
            id="add-user-role"
            data-testid="select-user-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="admin">Admin (Full Control)</option>
            <option value="driver">Driver (HUD &amp; Telemetry)</option>
          </select>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#1E2430]">
          <ActionButton variant="secondary" size="md" onClick={handleClose}>
            Cancel
          </ActionButton>

          <ActionButton
            type="submit"
            variant="primary"
            size="md"
            disabled={isLoading}
            data-testid="btn-submit-add-user"
          >
            <UserCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isLoading ? "Saving..." : "Create"}</span>
          </ActionButton>
        </div>
      </form>
    </ModalShell>
  );
};
