import React from "react";
import { UserPlus, Trash2, Users } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { ActionButton, EmptyState, IconButton } from "../ui/Primitives";

export const UserManagementPanel: React.FC = () => {
  const users = useRaceStore((s) => s.users);
  const setUsers = useRaceStore((s) => s.setUsers);
  const onlineUsers = useRaceStore((s) => s.onlineUsers);
  const onlineAdmins = useRaceStore((s) => s.onlineAdmins);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const addToast = useRaceStore((s) => s.addToast);

  const handleDeleteUser = (userId: number, username: string) => {
    requestConfirmation({
      title: `Delete "${username}"?`,
      message: `Permanently delete operator account "${username}"?`,
      confirmText: "Delete",
      cancelText: "Cancel",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteUser(userId);
          const fresh = useRaceStore.getState().users.filter((u) => u.id !== userId);
          setUsers(fresh);
          addToast(`Account "${username}" deleted`, "info");
        } catch {
          addToast("Failed to delete account", "error");
        }
      },
    });
  };

  const hasOnline = onlineUsers.length > 0 || onlineAdmins.length > 0;

  return (
    <div data-testid="panel-users" className="flex flex-col h-full gap-3.5 select-none">
      <ActionButton
        data-testid="btn-show-add-user"
        variant="primary"
        size="md"
        fullWidth
        onClick={() => setActiveModal("addUser")}
      >
        <UserPlus className="w-4 h-4" strokeWidth={1.75} />
        <span>Add Operator</span>
      </ActionButton>

      {/* Online Section */}
      <div>
        <div className="text-[11px] font-medium text-slate-400 mb-1.5">Online</div>
        <div
          data-testid="online-users-list"
          className="flex flex-wrap gap-1.5 p-2.5 bg-[#11151C] rounded-md border border-[#1E2430] min-h-10 items-center"
        >
          {!hasOnline ? (
            <span className="text-slate-500 text-xs">None online</span>
          ) : (
            <>
              {onlineAdmins.map((admin) => (
                <span
                  key={admin}
                  data-testid={`online-admin-${admin}`}
                  className="px-2 py-0.5 rounded text-xs font-mono bg-amber-500/15 text-amber-300 border border-amber-500/35"
                >
                  {admin}
                </span>
              ))}
              {onlineUsers.map((num) => (
                <span
                  key={num}
                  data-testid={`online-driver-${num}`}
                  className="px-2 py-0.5 rounded text-xs font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 tabular-nums"
                >
                  #{num}
                </span>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Registered Users */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
          <span className="font-medium">Accounts</span>
          <span className="font-mono tabular-nums">{users.length}</span>
        </div>

        <div data-testid="all-users-list" className="flex-1 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
          {users.length === 0 ? (
            <EmptyState
              compact
              icon={<Users className="w-5 h-5" strokeWidth={1.75} />}
              title="No accounts"
            />
          ) : (
            users.map((user) => (
              <div
                key={user.id}
                data-testid={`user-row-${user.id}`}
                className="px-2.5 py-2 rounded-md bg-[#11151C] border border-[#1E2430] flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-xs text-[#F1F5F9] truncate">
                    {user.username}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {user.role === "admin" ? "Admin" : "Driver"}
                  </div>
                </div>

                <IconButton
                  size="xs"
                  variant="danger"
                  label={`Delete account ${user.username}`}
                  data-testid={`delete-user-${user.id}`}
                  onClick={() => handleDeleteUser(user.id, user.username)}
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                </IconButton>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
