import React from "react";
import { UserPlus, Trash2 } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";

export const UserManagementPanel: React.FC = () => {
  const users = useRaceStore((s) => s.users);
  const setUsers = useRaceStore((s) => s.setUsers);
  const onlineUsers = useRaceStore((s) => s.onlineUsers);
  const onlineAdmins = useRaceStore((s) => s.onlineAdmins);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const addToast = useRaceStore((s) => s.addToast);

  const handleDeleteUser = (userId: number, username: string) => {
    requestConfirmation({
      title: `DELETE USER "${username}"?`,
      message: `Delete user "${username}"?`,
      confirmText: "DELETE USER",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteUser(userId);
          const fresh = useRaceStore.getState().users.filter((u) => u.id !== userId);
          setUsers(fresh);
          addToast(`User ${username} deleted`, "info");
        } catch {
          addToast("Failed to delete user", "error");
        }
      },
    });
  };

  const hasOnline = onlineUsers.length > 0 || onlineAdmins.length > 0;

  return (
    <div data-testid="panel-users" className="flex flex-col h-full gap-5">
      {/* Add User Action */}
      <button
        data-testid="btn-show-add-user"
        onClick={() => setActiveModal("addUser")}
        className="w-full py-3 px-4 rounded-xl text-xs font-bold font-orbitron tracking-wider bg-amber-500 text-black hover:bg-amber-400 active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(245,158,11,0.3)] cursor-pointer"
      >
        <UserPlus className="w-4 h-4" />
        <span>OPERATOR</span>
      </button>

      {/* Online Users Section */}
      <div>
        <div className="text-[11px] font-orbitron font-semibold text-zinc-400 tracking-wider mb-2">
          ONLINE
        </div>
        <div
          data-testid="online-users-list"
          className="flex flex-wrap gap-2 p-3 bg-zinc-900/60 rounded-xl border border-zinc-800/80 min-h-11"
        >
          {!hasOnline ? (
            <span className="text-zinc-500 text-xs italic">Empty</span>
          ) : (
            <>
              {onlineAdmins.map((admin) => (
                <div
                  key={admin}
                  data-testid={`online-admin-${admin}`}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono bg-amber-500/20 text-amber-300 border border-amber-500/40"
                >
                  <span className="font-semibold">{admin}</span>
                </div>
              ))}
              {onlineUsers.map((num) => (
                <div
                  key={num}
                  data-testid={`online-driver-${num}`}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                >
                  <span className="font-semibold">#{num}</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Registered Users List */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between text-[11px] font-orbitron font-semibold text-zinc-400 tracking-wider mb-2">
          <div className="flex items-center gap-2">
            <span>USERS</span>
            <span className="font-mono text-zinc-500">({users.length})</span>
          </div>
        </div>

        <div
          data-testid="all-users-list"
          className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1"
        >
          {users.length === 0 ? (
            <div className="text-center py-8 text-zinc-500 text-xs">Empty</div>
          ) : (
            users.map((user) => (
              <div
                key={user.id}
                data-testid={`user-row-${user.id}`}
                className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800/80 flex items-center justify-between gap-3 hover:border-zinc-700 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-zinc-200 truncate">
                      {user.username}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-medium bg-amber-500/20 text-amber-400 border border-amber-500/40">
                      {user.role}
                    </span>
                  </div>
                </div>

                <button
                  data-testid={`delete-user-${user.id}`}
                  onClick={() => handleDeleteUser(user.id, user.username)}
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                  title="Delete User"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
