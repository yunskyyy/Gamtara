"use client";

import * as React from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Users,
  UserCheck,
  PackageCheck,
  ShieldAlert,
  RefreshCw,
  UserPlus,
  Eye,
  Check,
  X,
  ShieldX,
  DollarSign,
} from "lucide-react";
import { useAuth, type UserProfile } from "@/lib/context/auth-context";
import { useBooking } from "@/lib/context/booking-context";
import { useTourism } from "@/lib/context/tourism-context";
import {
  RolePortalShell,
  type PortalNavItem,
} from "@/components/layout/role-portal-shell";
import {
  ACCOUNT_STATUS,
  DISPUTE_STATUS,
  ITEM_REQUEST_STATUS,
  USER_ROLE,
  type UserRole,
} from "@/lib/constants/domain";
import {
  SIZE_SCHEMA_LABELS,
  type SizeSchemaType,
} from "@/lib/constants/sizes";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface ItemNameRequestRow {
  id: string;
  store_id: string;
  requested_name: string;
  suggested_category: string;
  size_schema: SizeSchemaType;
  notes?: string;
  status: string;
  created_at: string;
  stores?: { store_name?: string | null } | null;
}

export default function AdminDashboardPage() {
  const {
    user,
    registeredUsers,
    approveMitra,
    updateUserStatus,
    refreshUsers,
    isLoaded,
  } = useAuth();
  const { storeOrders, disputes, payouts, resolveDispute, refreshBookings } =
    useBooking();
  const { masterItems, tools, refreshData } = useTourism();

  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  const [activeNav, setActiveNav] = React.useState("overview");
  const [roleFilter, setRoleFilter] = React.useState<"all" | UserRole>("all");
  const [selectedUser, setSelectedUser] = React.useState<UserProfile | null>(null);
  const [itemRequests, setItemRequests] = React.useState<ItemNameRequestRow[]>([]);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  // Add User Modal (SuperAdmin creates user directly as ACTIVE)
  const [isAddUserOpen, setIsAddUserOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [newNik, setNewNik] = React.useState("");
  const [newPhone, setNewPhone] = React.useState("");
  const [newOrigin, setNewOrigin] = React.useState("Ternate");
  const [newAddress, setNewAddress] = React.useState("");
  const [newGender, setNewGender] = React.useState<"Laki-laki" | "Perempuan">("Laki-laki");
  const [newRole, setNewRole] = React.useState<UserRole>(USER_ROLE.VENDOR);
  const [newStoreName, setNewStoreName] = React.useState("");
  const [isCreatingUser, setIsCreatingUser] = React.useState(false);

  // Add Master Item form
  const [masterName, setMasterName] = React.useState("");
  const [masterCat, setMasterCat] = React.useState("Camping");
  const [masterSchema, setMasterSchema] = React.useState<SizeSchemaType>("dimensions");

  const fetchItemRequests = React.useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase
      .from("item_name_requests")
      .select("*, stores(store_name)")
      .order("created_at", { ascending: false });
    if (data) setItemRequests(data as ItemNameRequestRow[]);
  }, [supabase]);

  const handleRefreshAll = React.useCallback(async () => {
    setIsRefreshing(true);
    await Promise.all([
      refreshUsers(),
      refreshBookings(),
      refreshData(),
      fetchItemRequests(),
    ]);
    setIsRefreshing(false);
  }, [refreshUsers, refreshBookings, refreshData, fetchItemRequests]);

  React.useEffect(() => {
    if (isLoaded && user?.role === USER_ROLE.ADMIN) {
      const timer = setTimeout(() => {
        void Promise.all([refreshUsers(), refreshBookings(), fetchItemRequests()]);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [isLoaded, user, refreshUsers, refreshBookings, fetchItemRequests]);

  React.useEffect(() => {
    if (!supabase || user?.role !== USER_ROLE.ADMIN) return;
    const ch = supabase
      .channel("admin_live_updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => {
        void refreshUsers();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "item_name_requests" }, () => {
        void fetchItemRequests();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [supabase, user, refreshUsers, fetchItemRequests]);

  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-[#f4f2eb] flex items-center justify-center font-mono text-xs text-stone-500">
        Memuat Console SuperAdmin...
      </div>
    );
  }

  if (!user || user.role !== USER_ROLE.ADMIN) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-24 px-4 text-center text-stone-900">
        <div className="max-w-md mx-auto bg-white p-8 border border-stone-300 shadow-lg space-y-4">
          <ShieldX className="w-12 h-12 text-rose-600 mx-auto" />
          <h2 className="text-2xl font-extrabold">Akses Ditolak</h2>
          <p className="text-xs text-stone-600">
            Halaman ini adalah Console Khusus SuperAdmin. Anda tidak memiliki otorisasi.
          </p>
          <Link
            href="/"
            className="inline-block bg-[#1d3a28] text-white px-6 py-2.5 font-bold text-xs uppercase tracking-wider"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </main>
    );
  }

  const pendingMitra = registeredUsers.filter(
    (u) => u.status === ACCOUNT_STATUS.PENDING_APPROVAL
  );
  const pendingItemRequests = itemRequests.filter(
    (r) => r.status === ITEM_REQUEST_STATUS.PENDING
  );
  const activeDisputes = disputes.filter(
    (d) => d.status === DISPUTE_STATUS.INVESTIGATING
  );

  const customers = registeredUsers.filter((u) => u.role === USER_ROLE.CUSTOMER);
  const vendors = registeredUsers.filter((u) => u.role === USER_ROLE.VENDOR);
  const guides = registeredUsers.filter((u) => u.role === USER_ROLE.GUIDE);
  const admins = registeredUsers.filter((u) => u.role === USER_ROLE.ADMIN);

  const filteredUsers =
    roleFilter === "all"
      ? registeredUsers
      : registeredUsers.filter((u) => u.role === roleFilter);

  const totalGmv = storeOrders.reduce((sum, o) => sum + Number(o.totalPrice || 0), 0);

  const navItems: PortalNavItem[] = [
    { id: "overview", label: "Ringkasan & Statistik", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "users", label: "Manajemen Pengguna", icon: <Users className="w-4 h-4" />, badge: registeredUsers.length },
    { id: "kyc", label: "Verifikasi Mitra (KYC)", icon: <UserCheck className="w-4 h-4" />, badge: pendingMitra.length },
    { id: "catalog", label: "Master & Request Barang", icon: <PackageCheck className="w-4 h-4" />, badge: pendingItemRequests.length },
    { id: "disputes", label: "Sengketa & Payout", icon: <ShieldAlert className="w-4 h-4" />, badge: activeDisputes.length },
  ];

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingUser(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          password: newPassword,
          nik: newNik,
          phone: newPhone,
          origin: newOrigin,
          address: newAddress,
          gender: newGender,
          role: newRole,
          storeName: newStoreName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.message || "Gagal menambah user.");
        setIsCreatingUser(false);
        return;
      }
      alert(data.message);
      setIsAddUserOpen(false);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewNik("");
      setNewPhone("");
      setNewAddress("");
      setNewStoreName("");
      await refreshUsers();
    } catch {
      alert("Gagal menghubungi server admin.");
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleAddMasterItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !masterName.trim()) return;
    const { error } = await supabase.from("master_items").insert([
      {
        name: masterName.trim(),
        default_category: masterCat,
        size_schema: masterSchema,
        is_active: true,
      },
    ]);
    if (error) {
      alert("Gagal menambah master barang: " + error.message);
      return;
    }
    setMasterName("");
    await refreshData();
  };

  const handleResolveItemRequest = async (
    reqItem: ItemNameRequestRow,
    action: "APPROVED" | "REJECTED"
  ) => {
    if (!supabase) return;
    if (action === "APPROVED") {
      await supabase.from("master_items").upsert(
        [
          {
            name: reqItem.requested_name,
            default_category: reqItem.suggested_category,
            size_schema: reqItem.size_schema || "dimensions",
            is_active: true,
          },
        ],
        { onConflict: "name" }
      );
    }
    await supabase
      .from("item_name_requests")
      .update({ status: action })
      .eq("id", reqItem.id);
    await Promise.all([fetchItemRequests(), refreshData()]);
  };

  return (
    <RolePortalShell
      portalTitle="Pusat Kendali SuperAdmin"
      roleLabel="SUPERADMIN"
      navItems={navItems}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      headerRight={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setIsAddUserOpen(true)}
            className="px-3.5 py-2 bg-[#1d3a28] hover:bg-[#152a1b] text-white text-xs font-mono font-bold uppercase flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" /> Tambah User
          </button>
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="px-3.5 py-2 bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-xs font-mono font-bold uppercase flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      }
    >
      {activeNav === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Total Pengguna</span>
              <p className="text-3xl font-black text-stone-900 mt-1">{registeredUsers.length}</p>
              <p className="text-[11px] text-stone-500 mt-1">
                {customers.length} Wisatawan • {vendors.length} Toko • {guides.length} Pemandu
              </p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Total GMV Transaksi</span>
              <p className="text-2xl font-black text-[#1d3a28] mt-1 font-mono">
                Rp {totalGmv.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] text-stone-500 mt-1">{storeOrders.length} Total Pesanan</p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Unit Alat Aktif</span>
              <p className="text-3xl font-black text-[#c5922e] mt-1">{tools.length}</p>
              <p className="text-[11px] text-stone-500 mt-1">
                {masterItems.length} Nama Standar
              </p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Antrean Persetujuan</span>
              <p className="text-3xl font-black text-rose-600 mt-1">
                {pendingMitra.length + pendingItemRequests.length}
              </p>
              <p className="text-[11px] text-stone-500 mt-1">
                {pendingMitra.length} Mitra • {pendingItemRequests.length} Nama Barang
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-stone-300 p-6 space-y-3">
              <h3 className="font-mono text-xs font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
                Sebaran Pengguna Per Kategori
              </h3>
              <div className="space-y-2 text-xs font-mono">
                <div className="flex justify-between p-2.5 bg-[#f4f2eb]"><span>Wisatawan (Customer)</span><strong>{customers.length}</strong></div>
                <div className="flex justify-between p-2.5 bg-[#f4f2eb]"><span>Penyedia Alat (Vendor)</span><strong>{vendors.length}</strong></div>
                <div className="flex justify-between p-2.5 bg-[#f4f2eb]"><span>Pemandu Wisata (Guide)</span><strong>{guides.length}</strong></div>
                <div className="flex justify-between p-2.5 bg-[#f4f2eb]"><span>SuperAdmin</span><strong>{admins.length}</strong></div>
              </div>
            </div>

            <div className="bg-white border border-stone-300 p-6 space-y-3">
              <h3 className="font-mono text-xs font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
                Aksi Cepat SuperAdmin
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                <button onClick={() => setActiveNav("kyc")} className="p-3 bg-[#f4f2eb] border border-stone-300 hover:bg-stone-200 text-left font-bold cursor-pointer">
                  Verifikasi Mitra ({pendingMitra.length})
                </button>
                <button onClick={() => setActiveNav("catalog")} className="p-3 bg-[#f4f2eb] border border-stone-300 hover:bg-stone-200 text-left font-bold cursor-pointer">
                  Request Barang ({pendingItemRequests.length})
                </button>
                <button onClick={() => setIsAddUserOpen(true)} className="p-3 bg-[#1d3a28] text-white text-left font-bold cursor-pointer">
                  + Tambah User Langsung
                </button>
                <button onClick={() => setActiveNav("disputes")} className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-left font-bold cursor-pointer">
                  Sengketa Aktif ({activeDisputes.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeNav === "users" && (
        <div className="bg-white border border-stone-300 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-stone-200 pb-4">
            <h2 className="font-mono text-xs font-bold uppercase text-[#1d3a28]">
              Manajemen Pengguna Terdaftar ({filteredUsers.length})
            </h2>
            <div className="flex flex-wrap gap-2 text-[11px] font-mono font-bold">
              {(
                [
                  ["all", "Semua"],
                  [USER_ROLE.CUSTOMER, "Wisatawan"],
                  [USER_ROLE.VENDOR, "Penyedia Alat"],
                  [USER_ROLE.GUIDE, "Pemandu"],
                  [USER_ROLE.ADMIN, "Admin"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => setRoleFilter(val)}
                  className={`px-3 py-1.5 border uppercase cursor-pointer ${
                    roleFilter === val
                      ? "bg-[#1d3a28] text-white border-[#1d3a28]"
                      : "bg-[#f4f2eb] text-stone-700 border-stone-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <p className="text-xs font-mono text-stone-500 py-4">Tidak ada pengguna pada kategori ini.</p>
          ) : (
            <div className="space-y-2.5">
              {filteredUsers.map((u) => (
                <div
                  key={u.id}
                  className="p-4 bg-[#f4f2eb] border border-stone-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={u.selfieUrl || u.avatar || "/default-avatar.jpeg"}
                      alt={u.name}
                      className="w-11 h-11 object-cover border border-stone-400 bg-white"
                    />
                    <div>
                      <p className="font-bold text-sm text-stone-900">
                        {u.name}{" "}
                        <span className="ml-1 px-2 py-0.5 bg-stone-200 text-stone-800 font-mono text-[10px] uppercase">
                          {u.role}
                        </span>
                      </p>
                      <p className="font-mono text-stone-600">
                        {u.email} • NIK: {u.nik || "-"} • Status:{" "}
                        <strong className={u.status === ACCOUNT_STATUS.ACTIVE ? "text-emerald-700" : "text-rose-700"}>
                          {u.status}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setSelectedUser(u)}
                      className="px-3 py-1.5 bg-white border border-stone-800 text-stone-900 font-mono text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Detail & KTP
                    </button>
                    {u.role !== USER_ROLE.ADMIN && (
                      u.status !== ACCOUNT_STATUS.ACTIVE ? (
                        <button
                          onClick={() => updateUserStatus(u.id, ACCOUNT_STATUS.ACTIVE)}
                          className="px-3 py-1.5 bg-[#1d3a28] text-white font-mono text-[10px] font-bold uppercase cursor-pointer"
                        >
                          Aktifkan
                        </button>
                      ) : (
                        <button
                          onClick={() => updateUserStatus(u.id, ACCOUNT_STATUS.SUSPENDED)}
                          className="px-3 py-1.5 bg-rose-600 text-white font-mono text-[10px] font-bold uppercase cursor-pointer"
                        >
                          Tangguhkan
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeNav === "kyc" && (
        <div className="bg-white border border-stone-300 p-6 space-y-4">
          <h2 className="font-mono text-xs font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-3">
            Verifikasi Mitra Baru & Dokumen KYC ({pendingMitra.length})
          </h2>
          {pendingMitra.length === 0 ? (
            <p className="text-xs font-mono text-stone-500 py-4">Tidak ada mitra baru yang menunggu verifikasi.</p>
          ) : (
            <div className="space-y-4">
              {pendingMitra.map((m) => (
                <div key={m.id} className="p-4 bg-[#f4f2eb] border border-stone-300 space-y-4 text-xs">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div>
                      <p className="font-bold text-base text-stone-900">
                        {m.name} ({m.role.toUpperCase()})
                      </p>
                      <p className="font-mono text-stone-600">
                        NIK: {m.nik || "-"} • {m.email} • {m.phone || "-"} • {m.origin || "-"}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => approveMitra(m.id)}
                        className="px-4 py-2 bg-[#1d3a28] text-white font-mono font-bold uppercase flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-4 h-4" /> Setujui Mitra
                      </button>
                      <button
                        onClick={() => updateUserStatus(m.id, ACCOUNT_STATUS.SUSPENDED)}
                        className="px-4 py-2 bg-rose-600 text-white font-mono font-bold uppercase flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-4 h-4" /> Tolak
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-300">
                    <div>
                      <span className="font-mono text-[10px] font-bold uppercase block mb-1">Foto Diri (Selfie):</span>
                      {m.selfieUrl ? (
                        <img src={m.selfieUrl} alt="Foto Diri" className="w-full max-h-48 object-contain bg-white border border-stone-300" />
                      ) : (
                        <p className="text-rose-600 font-mono text-[11px]">Belum ada foto diri</p>
                      )}
                    </div>
                    <div>
                      <span className="font-mono text-[10px] font-bold uppercase block mb-1">Foto KTP:</span>
                      {m.ktpUrl ? (
                        <img src={m.ktpUrl} alt="Foto KTP" className="w-full max-h-48 object-contain bg-white border border-stone-300" />
                      ) : (
                        <p className="text-rose-600 font-mono text-[11px]">Belum ada foto KTP</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeNav === "catalog" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-stone-300 p-6 space-y-4">
            <h2 className="font-mono text-xs font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
              Permintaan Nama Barang Baru dari Penyedia ({pendingItemRequests.length})
            </h2>
            {itemRequests.length === 0 ? (
              <p className="text-xs font-mono text-stone-500">Belum ada permintaan nama barang baru.</p>
            ) : (
              <div className="space-y-3">
                {itemRequests.map((reqItem) => (
                  <div key={reqItem.id} className="p-3.5 bg-[#f4f2eb] border border-stone-300 text-xs space-y-2">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-bold text-sm">{reqItem.requested_name}</p>
                        <p className="font-mono text-stone-600">
                          Toko: {reqItem.stores?.store_name || "-"} • Kategori: {reqItem.suggested_category}
                        </p>
                        <p className="font-mono text-stone-500">
                          Standar Ukuran: {SIZE_SCHEMA_LABELS[reqItem.size_schema] || reqItem.size_schema}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 bg-stone-200 font-mono text-[10px] font-bold uppercase">
                        {reqItem.status}
                      </span>
                    </div>
                    {reqItem.status === ITEM_REQUEST_STATUS.PENDING && (
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => handleResolveItemRequest(reqItem, "APPROVED")}
                          className="px-3 py-1.5 bg-[#1d3a28] text-white font-mono text-[10px] font-bold uppercase cursor-pointer"
                        >
                          Setujui & Masukkan Dropdown
                        </button>
                        <button
                          onClick={() => handleResolveItemRequest(reqItem, "REJECTED")}
                          className="px-3 py-1.5 bg-rose-600 text-white font-mono text-[10px] font-bold uppercase cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-stone-300 p-6 space-y-4">
            <h2 className="font-mono text-xs font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
              Daftar Standar Nama Barang ({masterItems.length})
            </h2>
            <form onSubmit={handleAddMasterItem} className="space-y-2 text-xs bg-[#f4f2eb] p-3 border border-stone-300">
              <p className="font-bold uppercase font-mono text-[10px]">+ Tambah Standar Nama Barang</p>
              <input
                type="text"
                required
                placeholder="Nama barang standar..."
                value={masterName}
                onChange={(e) => setMasterName(e.target.value)}
                className="w-full p-2 bg-white border border-stone-300"
              />
              <div className="grid grid-cols-2 gap-2">
                <select value={masterCat} onChange={(e) => setMasterCat(e.target.value)} className="p-2 bg-white border border-stone-300">
                  <option value="Camping">Camping</option>
                  <option value="Bahari">Bahari</option>
                  <option value="Fotografi">Fotografi</option>
                  <option value="Hiking">Hiking</option>
                </select>
                <select
                  value={masterSchema}
                  onChange={(e) => setMasterSchema(e.target.value as SizeSchemaType)}
                  className="p-2 bg-white border border-stone-300"
                >
                  {(Object.keys(SIZE_SCHEMA_LABELS) as SizeSchemaType[]).map((key) => (
                    <option key={key} value={key}>
                      {SIZE_SCHEMA_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className="w-full py-2 bg-[#1d3a28] text-white font-mono font-bold uppercase cursor-pointer">
                Simpan ke Dropdown Vendor
              </button>
            </form>

            <div className="max-h-72 overflow-y-auto space-y-1.5 text-xs">
              {masterItems.map((m) => (
                <div key={m.id} className="p-2.5 bg-[#f4f2eb] border border-stone-200 flex justify-between items-center">
                  <span className="font-bold">{m.name}</span>
                  <span className="font-mono text-[10px] text-stone-600">
                    {m.default_category} • {m.size_schema}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeNav === "disputes" && (
        <div className="space-y-6">
          <div className="bg-white border border-stone-300 p-6 space-y-4">
            <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-2 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" /> Manajemen Sengketa & Klaim Denda ({disputes.length})
            </h3>
            {disputes.length === 0 ? (
              <p className="text-xs text-stone-500 font-mono py-2">Tidak ada laporan sengketa atau klaim kerusakan.</p>
            ) : (
              <div className="space-y-3">
                {disputes.map((d) => (
                  <div key={d.id} className="p-4 bg-[#f4f2eb] border border-stone-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-xs">
                    <div>
                      <p className="font-bold text-sm text-stone-900">{d.orderId} — {d.itemName}</p>
                      <p className="text-stone-600 font-mono">Toko: {d.ownerName} • Penyewa: {d.clientName}</p>
                      <p className="font-bold text-rose-700 font-mono mt-1">Klaim Denda: Rp {d.claimAmount.toLocaleString("id-ID")} • Status: {d.status}</p>
                    </div>
                    {d.status === DISPUTE_STATUS.INVESTIGATING && (
                      <div className="flex gap-2">
                        <button onClick={() => resolveDispute(d.id, DISPUTE_STATUS.APPROVED)} className="px-3.5 py-2 bg-[#1d3a28] text-white font-bold uppercase font-mono flex items-center gap-1 cursor-pointer">
                          <Check className="w-3.5 h-3.5" /> Setujui Klaim
                        </button>
                        <button onClick={() => resolveDispute(d.id, DISPUTE_STATUS.REJECTED)} className="px-3.5 py-2 bg-rose-600 text-white font-bold uppercase font-mono flex items-center gap-1 cursor-pointer">
                          <X className="w-3.5 h-3.5" /> Tolak Klaim
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-stone-300 p-6 space-y-4">
            <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-2 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-[#1d3a28]" /> Jadwal Pencairan Dana Mitra ({payouts.length})
            </h3>
            {payouts.length === 0 ? (
              <p className="text-xs text-stone-500 font-mono py-2">Belum ada jadwal pencairan dana.</p>
            ) : (
              <div className="space-y-3">
                {payouts.map((p) => (
                  <div key={p.id} className="p-4 bg-[#f4f2eb] border border-stone-300 flex justify-between items-center text-xs">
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
      )}

      {/* Modal Detail User Rinci + Foto KYC */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-[#f4f2eb] border border-stone-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex justify-between items-center border-b border-stone-300 pb-3">
              <h3 className="font-mono text-sm font-extrabold uppercase">Detail Lengkap Pengguna</h3>
              <button onClick={() => setSelectedUser(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono bg-white p-4 border border-stone-300">
              <p><strong>Nama:</strong> {selectedUser.name}</p>
              <p><strong>Role:</strong> {selectedUser.role.toUpperCase()}</p>
              <p><strong>Email:</strong> {selectedUser.email}</p>
              <p><strong>Status:</strong> {selectedUser.status}</p>
              <p><strong>NIK:</strong> {selectedUser.nik || "-"}</p>
              <p><strong>Telepon:</strong> {selectedUser.phone || "-"}</p>
              <p><strong>Asal:</strong> {selectedUser.origin || "-"}</p>
              <p><strong>Gender:</strong> {selectedUser.gender}</p>
              <p className="sm:col-span-2"><strong>Alamat:</strong> {selectedUser.address || "-"}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white p-3 border border-stone-300">
                <span className="font-mono text-[10px] font-bold uppercase block mb-2">Foto Diri / Profil</span>
                <img
                  src={selectedUser.selfieUrl || selectedUser.avatar || "/default-avatar.jpeg"}
                  alt="Foto Diri"
                  className="w-full h-48 object-contain bg-stone-100 border border-stone-200"
                />
              </div>
              <div className="bg-white p-3 border border-stone-300">
                <span className="font-mono text-[10px] font-bold uppercase block mb-2">Dokumen KTP</span>
                {selectedUser.ktpUrl ? (
                  <img
                    src={selectedUser.ktpUrl}
                    alt="Foto KTP"
                    className="w-full h-48 object-contain bg-stone-100 border border-stone-200"
                  />
                ) : (
                  <div className="h-48 flex items-center justify-center bg-stone-100 text-stone-500 font-mono">
                    Tidak ada KTP terunggah
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah User oleh SuperAdmin (Otomatis ACTIVE) */}
      {isAddUserOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#f4f2eb] border border-stone-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex justify-between items-center border-b border-stone-300 pb-3">
              <h3 className="font-mono text-sm font-extrabold uppercase">Tambah User Baru (Langsung Aktif)</h3>
              <button onClick={() => setIsAddUserOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block font-bold mb-1">Peran Akun</label>
                <select value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)} className="w-full p-2 bg-white border border-stone-300 font-bold">
                  <option value={USER_ROLE.CUSTOMER}>Wisatawan</option>
                  <option value={USER_ROLE.VENDOR}>Penyedia Alat</option>
                  <option value={USER_ROLE.GUIDE}>Pemandu Wisata</option>
                  <option value={USER_ROLE.ADMIN}>SuperAdmin</option>
                </select>
              </div>
              <div><label className="block font-bold mb-1">Nama Lengkap</label><input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block font-bold mb-1">NIK</label><input type="text" value={newNik} onChange={(e) => setNewNik(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
                <div><label className="block font-bold mb-1">Telepon</label><input type="text" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block font-bold mb-1">Asal Kota</label><input type="text" value={newOrigin} onChange={(e) => setNewOrigin(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
                <div>
                  <label className="block font-bold mb-1">Gender</label>
                  <select value={newGender} onChange={(e) => setNewGender(e.target.value as "Laki-laki" | "Perempuan")} className="w-full p-2 bg-white border border-stone-300">
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
              </div>
              <div><label className="block font-bold mb-1">Alamat</label><input type="text" value={newAddress} onChange={(e) => setNewAddress(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
              {newRole === USER_ROLE.VENDOR && (
                <div><label className="block font-bold mb-1">Nama Toko</label><input type="text" required value={newStoreName} onChange={(e) => setNewStoreName(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
              )}
              <div><label className="block font-bold mb-1">Email</label><input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
              <div><label className="block font-bold mb-1">Kata Sandi (Min. 6 Karakter)</label><input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
              <button type="submit" disabled={isCreatingUser} className="w-full py-3 bg-[#1d3a28] text-white font-mono font-bold uppercase cursor-pointer disabled:opacity-50">
                {isCreatingUser ? "Membuat Akun..." : "Buat Akun & Aktifkan Otomatis"}
              </button>
            </form>
          </div>
        </div>
      )}
    </RolePortalShell>
  );
}
