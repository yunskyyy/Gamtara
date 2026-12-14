"use client";

import * as React from "react";
import Link from "next/link";
import { Navbar } from "@/components/features/landing/navbar";
import { useAuth } from "@/lib/context/auth-context";
import { useBooking } from "@/lib/context/booking-context";
import {
  ShieldAlert,
  DollarSign,
  UserCheck,
  Check,
  X,
  ShieldX,
  RefreshCw,
  Users,
} from "lucide-react";
import { ACCOUNT_STATUS, DISPUTE_STATUS, USER_ROLE } from "@/lib/constants/domain";

export default function AdminDashboardPage() {
  const { user, registeredUsers, approveMitra, updateUserStatus, refreshUsers, isLoaded } = useAuth();
  const { disputes, payouts, resolveDispute, refreshBookings } = useBooking();
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const handleRefreshAll = React.useCallback(async () => {
    setIsRefreshing(true);
    await Promise.all([refreshUsers(), refreshBookings()]);
    setIsRefreshing(false);
  }, [refreshUsers, refreshBookings]);

  React.useEffect(() => {
    if (isLoaded && user?.role === USER_ROLE.ADMIN) {
      void Promise.all([refreshUsers(), refreshBookings()]);
    }
  }, [isLoaded, user, refreshUsers, refreshBookings]);

  if (isLoaded && (!user || user.role !== USER_ROLE.ADMIN)) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-32 px-4 text-center text-stone-900">
        <Navbar />
        <div className="max-w-md mx-auto bg-white p-8 rounded-none border border-stone-300 shadow-lg mt-12 space-y-4">
          <ShieldX className="w-12 h-12 text-rose-600 mx-auto" />
          <h2 className="text-2xl font-extrabold">Akses Ditolak</h2>
          <p className="text-xs text-stone-600">Halaman ini adalah Pusat Kendali SuperAdmin. Anda tidak memiliki otorisasi.</p>
          <Link href="/" className="inline-block bg-[#1d3a28] text-white px-6 py-2.5 rounded-none font-bold text-xs uppercase tracking-wider">
            Kembali ke Beranda
          </Link>
        </div>
      </main>
    );
  }

  const pendingMitra = registeredUsers.filter((u) => u.status === ACCOUNT_STATUS.PENDING_APPROVAL);
  const totalVendors = registeredUsers.filter((u) => u.role === USER_ROLE.VENDOR).length;
  const totalGuides = registeredUsers.filter((u) => u.role === USER_ROLE.GUIDE).length;
  const totalCustomers = registeredUsers.filter((u) => u.role === USER_ROLE.CUSTOMER).length;

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-32 pb-32 px-4 sm:px-10 text-stone-900 font-sans">
      <Navbar />
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="border-b border-stone-300 pb-6 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <span className="font-mono text-xs text-[#1d3a28] font-bold uppercase">{"// PUSAT KENDALI SUPERADMIN"}</span>
            <h1 className="text-4xl font-extrabold tracking-tight mt-1">Dashboard Manajemen & Dispute</h1>
          </div>
          <button
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="px-4 py-2 bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-xs font-mono font-bold uppercase flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            {isRefreshing ? "Memuat..." : "Muat Ulang Data"}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-stone-300 p-4">
            <span className="font-mono text-[10px] text-stone-500 uppercase">Total Pengguna</span>
            <p className="text-2xl font-extrabold text-stone-900 mt-1">{registeredUsers.length}</p>
          </div>
          <div className="bg-white border border-stone-300 p-4">
            <span className="font-mono text-[10px] text-stone-500 uppercase">Wisatawan</span>
            <p className="text-2xl font-extrabold text-[#1d3a28] mt-1">{totalCustomers}</p>
          </div>
          <div className="bg-white border border-stone-300 p-4">
            <span className="font-mono text-[10px] text-stone-500 uppercase">Penyedia Alat</span>
            <p className="text-2xl font-extrabold text-[#c5922e] mt-1">{totalVendors}</p>
          </div>
          <div className="bg-white border border-stone-300 p-4">
            <span className="font-mono text-[10px] text-stone-500 uppercase">Pemandu Wisata</span>
            <p className="text-2xl font-extrabold text-[#1d3a28] mt-1">{totalGuides}</p>
          </div>
        </div>

        <div className="bg-white border border-stone-300 rounded-none p-6 space-y-4">
          <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-2 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#1d3a28]" /> {"// VERIFIKASI MITRA BARU"} ({pendingMitra.length})
          </h3>
          {pendingMitra.length === 0 ? (
            <p className="text-xs text-stone-500 font-mono py-2">Tidak ada mitra baru yang menunggu verifikasi.</p>
          ) : (
            <div className="space-y-3">
              {pendingMitra.map((m) => (
                <div key={m.id} className="p-4 bg-[#f4f2eb] border border-stone-300 rounded-none flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-xs">
                  <div>
                    <p className="font-bold text-sm text-stone-900">{m.name} ({m.role.toUpperCase()})</p>
                    <p className="text-stone-600 font-mono">{m.email} • {m.phone || "-"} • {m.origin || "-"}</p>
                  </div>
                  <button onClick={() => approveMitra(m.id)} className="px-4 py-2 bg-[#1d3a28] hover:bg-[#152a1b] text-white text-xs font-bold uppercase font-mono rounded-none flex items-center gap-1.5 cursor-pointer">
                    <Check className="w-4 h-4" /> Setujui Mitra
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-stone-300 rounded-none p-6 space-y-4">
          <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-2 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1d3a28]" /> {"// DAFTAR SEMUA AKUN TERDAFTAR"} ({registeredUsers.length})
          </h3>
          {registeredUsers.length === 0 ? (
            <p className="text-xs text-stone-500 font-mono py-2">Belum ada akun terdaftar.</p>
          ) : (
            <div className="space-y-2">
              {registeredUsers.map((u) => (
                <div key={u.id} className="p-3 bg-[#f4f2eb] border border-stone-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs">
                  <div>
                    <p className="font-bold text-stone-900">
                      {u.name}{" "}
                      <span className="font-mono text-[10px] px-2 py-0.5 bg-stone-200 text-stone-800 uppercase ml-1">
                        {u.role}
                      </span>
                    </p>
                    <p className="text-stone-600 font-mono">{u.email} • Status: <strong>{u.status}</strong></p>
                  </div>
                  {u.role !== USER_ROLE.ADMIN && (
                    <div className="flex gap-2">
                      {u.status !== ACCOUNT_STATUS.ACTIVE ? (
                        <button onClick={() => updateUserStatus(u.id, ACCOUNT_STATUS.ACTIVE)} className="px-3 py-1.5 bg-[#1d3a28] text-white font-mono text-[10px] font-bold uppercase cursor-pointer">
                          Aktifkan
                        </button>
                      ) : (
                        <button onClick={() => updateUserStatus(u.id, ACCOUNT_STATUS.SUSPENDED)} className="px-3 py-1.5 bg-rose-600 text-white font-mono text-[10px] font-bold uppercase cursor-pointer">
                          Tangguhkan
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-stone-300 rounded-none p-6 space-y-4">
          <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-2 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600" /> {"// MANAJEMEN SENGKETA & KLAIM DENDA"} ({disputes.length})
          </h3>
          {disputes.length === 0 ? (
            <p className="text-xs text-stone-500 font-mono py-2">Tidak ada laporan sengketa atau klaim kerusakan.</p>
          ) : (
            <div className="space-y-3">
              {disputes.map((d) => (
                <div key={d.id} className="p-4 bg-[#f4f2eb] border border-stone-300 rounded-none flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-xs">
                  <div>
                    <p className="font-bold text-sm text-stone-900">{d.orderId} — {d.itemName}</p>
                    <p className="text-stone-600 font-mono">Toko: {d.ownerName} • Penyewa: {d.clientName}</p>
                    <p className="font-bold text-rose-700 font-mono mt-1">Klaim Denda: Rp {d.claimAmount.toLocaleString("id-ID")} • Status: {d.status}</p>
                  </div>
                  {d.status === DISPUTE_STATUS.INVESTIGATING && (
                    <div className="flex gap-2">
                      <button onClick={() => resolveDispute(d.id, DISPUTE_STATUS.APPROVED)} className="px-3.5 py-2 bg-[#1d3a28] text-white font-bold uppercase font-mono rounded-none flex items-center gap-1 cursor-pointer">
                        <Check className="w-3.5 h-3.5" /> Setujui Klaim
                      </button>
                      <button onClick={() => resolveDispute(d.id, DISPUTE_STATUS.REJECTED)} className="px-3.5 py-2 bg-rose-600 text-white font-bold uppercase font-mono rounded-none flex items-center gap-1 cursor-pointer">
                        <X className="w-3.5 h-3.5" /> Tolak Klaim
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-stone-300 rounded-none p-6 space-y-4">
          <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-2 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-[#1d3a28]" /> {"// JADWAL PENCAIRAN DANA MITRA"} ({payouts.length})
          </h3>
          {payouts.length === 0 ? (
            <p className="text-xs text-stone-500 font-mono py-2">Belum ada jadwal pencairan dana.</p>
          ) : (
            <div className="space-y-3">
              {payouts.map((p) => (
                <div key={p.id} className="p-4 bg-[#f4f2eb] border border-stone-300 rounded-none flex justify-between items-center text-xs">
                  <div>
                    <p className="font-bold text-sm text-stone-900">{p.partnerName} ({p.role.toUpperCase()})</p>
                    <p className="font-mono text-[#1d3a28] font-bold">Rp {p.amount.toLocaleString("id-ID")}</p>
                  </div>
                  <span className="px-3 py-1 bg-stone-200 text-stone-800 font-mono text-[10px] font-bold uppercase">{p.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
