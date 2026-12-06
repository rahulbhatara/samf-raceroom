import React from "react";
import { UserPlus, Trash2, Users } from "lucide-react";
import { useRaceStore } from "../../stores/raceStore";
import { api } from "../../services/api";
import { requestConfirmation } from "../../utils/dialog";
import { ActionButton, EmptyState } from "../ui/Primitives";

export const UserManagementPanel: React.FC = () => {
  const users = useRaceStore((s) => s.users);
  const setUsers = useRaceStore((s) => s.setUsers);
  const onlineUsers = useRaceStore((s) => s.onlineUsers);
  const onlineAdmins = useRaceStore((s) => s.onlineAdmins);
  const setActiveModal = useRaceStore((s) => s.setActiveModal);
  const addToast = useRaceStore((s) => s.addToast);

  const handleDeleteUser = (userId: number, username: string) => {
    requestConfirmation({
      title: `Hapus Akun "${username}"?`,
      message: `Apakah Anda yakin ingin menghapus akun "${username}"?`,
      confirmText: "Hapus",
      cancelText: "Batal",
      variant: "danger",
      onConfirm: async () => {
        try {
          await api.deleteUser(userId);
          const fresh = useRaceStore.getState().users.filter((u) => u.id !== userId);
          setUsers(fresh);
          addToast(`Akun ${username} berhasil dihapus.`, "info");
        } catch {
          addToast("Gagal menghapus akun.", "error");
        }
      },
    });
  };

  const hasOnline = onlineUsers.length > 0 || onlineAdmins.length > 0;

  return (
    <div data-testid="panel-users" className="flex flex-col h-full gap-4 select-none">
      <ActionButton
        data-testid="btn-show-add-user"
        variant="primary"
        size="md"
        fullWidth
        onClick={() => setActiveModal("addUser")}
      >
        <UserPlus className="w-4 h-4" />
        <span>Tambah Operator</span>
      </ActionButton>

      {/* Online Section */}
      <div>
        <div className="text-[11px] font-medium text-slate-400 mb-2">Sedang Terhubung</div>
        <div
          data-testid="online-users-list"
          className="flex flex-wrap gap-1.5 p-3 bg-[#11161F] rounded-xl border border-[#1E2736] min-h-11"
        >
          {!hasOnline ? (
            <span className="text-slate-500 text-xs">Tidak ada sesi aktif.</span>
          ) : (
            <>
              {onlineAdmins.map((admin) => (
                <span
                  key={admin}
                  data-testid={`online-admin-${admin}`}
                  className="px-2 py-0.5 rounded-md text-xs font-mono bg-amber-500/15 text-amber-300 border border-amber-500/35"
                >
                  {admin}
                </span>
              ))}
              {onlineUsers.map((num) => (
                <span
                  key={num}
                  data-testid={`online-driver-${num}`}
                  className="px-2 py-0.5 rounded-md text-xs font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 tabular-nums"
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
        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
          <span className="font-medium">Akun Terdaftar</span>
          <span className="font-mono tabular-nums">{users.length}</span>
        </div>

        <div data-testid="all-users-list" className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
          {users.length === 0 ? (
            <EmptyState
              compact
              icon={<Users className="w-5 h-5" />}
              title="Belum ada akun terdaftar"
            />
          ) : (
            users.map((user) => (
              <div
                key={user.id}
                data-testid={`user-row-${user.id}`}
                className="px-3 py-2.5 rounded-xl bg-[#11161F] border border-[#1E2736] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-xs text-[#F3F6FA] truncate">
                    {user.username}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {user.role === "admin" ? "Administrator" : "Pembalap"}
                  </div>
                </div>

                <button
                  type="button"
                  data-testid={`delete-user-${user.id}`}
                  aria-label={`Hapus akun ${user.username}`}
                  onClick={() => handleDeleteUser(user.id, user.username)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                  title="Hapus akun"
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
