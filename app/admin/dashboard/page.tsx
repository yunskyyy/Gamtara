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
  Send,
  Ban,
  ClipboardList,
} from "lucide-react";
import { useAuth, type UserProfile } from "@/lib/context/auth-context";
import { useFeedback } from "@/lib/context/feedback-context";
import {
  useBooking,
  type DisputeItem,
  type StoreOrderGroup,
} from "@/lib/context/booking-context";
import { useTourism } from "@/lib/context/tourism-context";
import { AnalyticsChart } from "@/components/ui/analytics-chart";
import { aggregateByPeriod, type ChartDatum } from "@/lib/utils/analytics-utils";
import {
  RolePortalShell,
  type PortalNavItem,
} from "@/components/layout/role-portal-shell";
import {
  ACCOUNT_STATUS,
  BOOKING_STATUS,
  DISPUTE_STATUS,
  DISPUTE_STATUS_LABEL,
  GUIDE_REQUEST_STATUS,
  ITEM_REQUEST_STATUS,
  PAYOUT_STATUS,
  USER_ROLE,
  getBookingStatusLabel,
  normalizeGuideRequestStatus,
  splitPlatformRevenue,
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

const PAID_BOOKING_STATUSES = new Set<string>([
  BOOKING_STATUS.PAID,
  BOOKING_STATUS.IN_USE,
  BOOKING_STATUS.COMPLETED,
  BOOKING_STATUS.OVERDUE,
  BOOKING_STATUS.DISPUTE_UNPAID,
]);

export default function AdminDashboardPage() {
  const {
    user,
    registeredUsers,
    approveMitra,
    updateUserStatus,
    refreshUsers,
    isLoaded,
  } = useAuth();
  const {
    storeOrders,
    guideRequests,
    disputes,
    payouts,
    runDisputeAction,
    runPayoutAction,
    refreshBookings,
  } = useBooking();
  const { masterItems, tools, guides, refreshData } = useTourism();
  const { notify, confirmDialog } = useFeedback();

  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  const [activeNav, setActiveNav] = React.useState("overview");
  const [chartGranularity, setChartGranularity] = React.useState<"month" | "week">("month");
  const [auditTab, setAuditTab] = React.useState<"transaksi" | "alat" | "pemandu" | "peminjam">("transaksi");
  const [selectedAuditOrder, setSelectedAuditOrder] = React.useState<StoreOrderGroup | null>(null);
  const [roleFilter, setRoleFilter] = React.useState<"all" | UserRole>("all");
  const [selectedStoreId, setSelectedStoreId] = React.useState<string>("all");
  const [selectedGuideId, setSelectedGuideId] = React.useState<string>("all");

  const [selectedUser, setSelectedUser] = React.useState<UserProfile | null>(null);
  const [reviewingDispute, setReviewingDispute] = React.useState<DisputeItem | null>(null);
  const [adjustedFine, setAdjustedFine] = React.useState("0");
  const [adminNotes, setAdminNotes] = React.useState("");
  const [payoutRefInputs, setPayoutRefInputs] = React.useState<Record<string, string>>({});
  const [itemRequests, setItemRequests] = React.useState<ItemNameRequestRow[]>([]);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);

  // Add User Modal (SuperAdmin invites user as ACTIVE, user sets first password via /set-password)
  const [isAddUserOpen, setIsAddUserOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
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
    (d) =>
      d.status === DISPUTE_STATUS.INVESTIGATING ||
      d.status === DISPUTE_STATUS.APPROVED
  );
  const scheduledPayouts = payouts.filter((p) => p.status === PAYOUT_STATUS.SCHEDULED);

  const customers = registeredUsers.filter((u) => u.role === USER_ROLE.CUSTOMER);
  const vendors = registeredUsers.filter((u) => u.role === USER_ROLE.VENDOR);
  const guideUsers = registeredUsers.filter((u) => u.role === USER_ROLE.GUIDE);

  const filteredUsers =
    roleFilter === "all"
      ? registeredUsers
      : registeredUsers.filter((u) => u.role === roleFilter);

  // ========================================================================
  // STATISTIK KEUANGAN RINCI (Alat, Pemandu, Keseluruhan, Per Toko, Per Barang, Per Pemandu)
  // ========================================================================
  const paidStoreOrders = storeOrders.filter((o) => PAID_BOOKING_STATUSES.has(o.status));
  const paidGuideReqs = guideRequests.filter((r) => {
    const n = normalizeGuideRequestStatus(r.status);
    return n === GUIDE_REQUEST_STATUS.PAID || n === GUIDE_REQUEST_STATUS.COMPLETED;
  });

  const storeGrossTotal = paidStoreOrders.reduce((s, o) => s + o.totalPrice, 0);
  const storeFeeTotal = paidStoreOrders.reduce((s, o) => s + o.platformFee, 0);
  const storeNetTotal = paidStoreOrders.reduce((s, o) => s + o.netAmount, 0);

  const guideGrossTotal = paidGuideReqs.reduce((s, r) => s + r.price, 0);
  const guideFeeTotal = paidGuideReqs.reduce((s, r) => s + r.platformFee, 0);
  const guideNetTotal = paidGuideReqs.reduce((s, r) => s + r.netAmount, 0);

  const overallGross = storeGrossTotal + guideGrossTotal;
  const overallPlatformFee = storeFeeTotal + guideFeeTotal;
  const overallPartnerNet = storeNetTotal + guideNetTotal;

  // Daftar Toko unik dari tools & orders
  const storeOptionsMap = new Map<string, string>();
  tools.forEach((t) => storeOptionsMap.set(t.vendorId, t.ownerName));
  paidStoreOrders.forEach((o) => {
    if (o.storeId) storeOptionsMap.set(o.storeId, o.ownerName);
  });
  const storeOptions = Array.from(storeOptionsMap.entries());

  const filteredStoreOrders =
    selectedStoreId === "all"
      ? paidStoreOrders
      : paidStoreOrders.filter((o) => o.storeId === selectedStoreId);
  const filteredStoreGross = filteredStoreOrders.reduce((s, o) => s + o.totalPrice, 0);
  const filteredStoreFee = filteredStoreOrders.reduce((s, o) => s + o.platformFee, 0);
  const filteredStoreNet = filteredStoreOrders.reduce((s, o) => s + o.netAmount, 0);

  // Pendapatan bersih per barang (untuk toko terpilih atau semua toko)
  const relevantTools =
    selectedStoreId === "all"
      ? tools
      : tools.filter((t) => t.vendorId === selectedStoreId);
  const perProductFinance = relevantTools.map((tool) => {
    let gross = 0;
    let count = 0;
    for (const ord of filteredStoreOrders) {
      if (!ord.items.some((i) => i.id === tool.id)) continue;
      count += 1;
      const days =
        ord.startDate !== "-" && ord.endDate !== "-"
          ? Math.max(
              1,
              Math.ceil(
                (new Date(`${ord.endDate}T00:00:00`).getTime() -
                  new Date(`${ord.startDate}T00:00:00`).getTime()) /
                  (1000 * 60 * 60 * 24)
              ) + 1
            )
          : 1;
      const rawItemGross = tool.price * days;
      const orderItemsSum = ord.items.reduce((s, it) => s + Number(it.price || 0) * days, 0);
      const itemDiscountShare =
        orderItemsSum > 0
          ? Math.round((rawItemGross / orderItemsSum) * Number(ord.discountAmount || 0))
          : 0;
      gross += Math.max(0, rawItemGross - itemDiscountShare);
    }
    return { tool, count, ...splitPlatformRevenue(gross) };
  });

  // Daftar Pemandu unik
  const guideOptionsMap = new Map<string, string>();
  guides.forEach((g) => guideOptionsMap.set(g.id, g.name));
  paidGuideReqs.forEach((r) => guideOptionsMap.set(r.guideId, r.guideName));
  const guideOptions = Array.from(guideOptionsMap.entries());

  const filteredGuideReqs =
    selectedGuideId === "all"
      ? paidGuideReqs
      : paidGuideReqs.filter((r) => r.guideId === selectedGuideId);
  const filteredGuideGross = filteredGuideReqs.reduce((s, r) => s + r.price, 0);
  const filteredGuideFee = filteredGuideReqs.reduce((s, r) => s + r.platformFee, 0);
  const filteredGuideNet = filteredGuideReqs.reduce((s, r) => s + r.netAmount, 0);

  // Agregasi Grafik Visual: Per Bulan / Per Minggu, Per Alat, Per Tempat / Pemandu
  const overallTimeChart: ChartDatum[] = aggregateByPeriod(
    [
      ...paidStoreOrders.map((o) => ({
        dateStr: o.startDate,
        gross: o.totalPrice,
        net: o.netAmount,
      })),
      ...paidGuideReqs.map((r) => ({
        dateStr: r.tourDate,
        gross: r.price,
        net: r.netAmount,
      })),
    ],
    chartGranularity
  );

  const perToolChart: ChartDatum[] = perProductFinance
    .filter((p) => p.gross > 0 || p.count > 0)
    .sort((a, b) => b.gross - a.gross)
    .slice(0, 8)
    .map((p) => ({
      key: p.tool.id,
      label: p.tool.name,
      gross: p.gross,
      net: p.netAmount,
      count: p.count,
    }));

  const perPlaceMap = new Map<string, ChartDatum>();
  for (const r of filteredGuideReqs) {
    const key = r.selectedDestination || "Lainnya";
    const cur = perPlaceMap.get(key) || { key, label: key, gross: 0, net: 0, count: 0 };
    cur.gross += r.price;
    cur.net += r.netAmount;
    cur.count += 1;
    perPlaceMap.set(key, cur);
  }
  const perPlaceChart: ChartDatum[] = Array.from(perPlaceMap.values()).sort(
    (a, b) => b.gross - a.gross
  );

  const navItems: PortalNavItem[] = [
    { id: "overview", label: "Statistik & Grafik", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "audit", label: "Audit Transaksi & Aset", icon: <ClipboardList className="w-4 h-4" />, badge: storeOrders.length },
    { id: "users", label: "Manajemen Pengguna", icon: <Users className="w-4 h-4" />, badge: registeredUsers.length },
    { id: "kyc", label: "Verifikasi Mitra (KYC)", icon: <UserCheck className="w-4 h-4" />, badge: pendingMitra.length },
    { id: "catalog", label: "Master & Request Barang", icon: <PackageCheck className="w-4 h-4" />, badge: pendingItemRequests.length },
    { id: "disputes", label: "Sengketa & Payout", icon: <ShieldAlert className="w-4 h-4" />, badge: activeDisputes.length + scheduledPayouts.length },
  ];

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newNik && !/^\d{16}$/.test(newNik)) {
      notify("NIK harus tepat 16 digit angka (tanpa huruf/simbol).", "error");
      return;
    }
    setIsCreatingUser(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          nik: newNik,
          phone: newPhone,
          origin: newOrigin,
          address: newAddress,
          gender: newGender,
          role: newRole,
          storeName: newStoreName,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        notify(
          data?.message || `Gagal mengundang user (HTTP ${res.status}).`,
          "error"
        );
        setIsCreatingUser(false);
        return;
      }
      notify(data.message, "success");
      setIsAddUserOpen(false);
      setNewName("");
      setNewEmail("");
      setNewNik("");
      setNewPhone("");
      setNewAddress("");
      setNewStoreName("");
      await refreshUsers();
    } catch {
      notify("Gagal menghubungi server admin. Periksa koneksi jaringan Anda.", "error");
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
      notify("Gagal menambah master barang: " + error.message, "error");
      return;
    }
    notify(`Master barang "${masterName.trim()}" berhasil ditambahkan.`, "success");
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
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setIsAddUserOpen(true)}
            className="px-3 py-2 bg-[#1d3a28] hover:bg-[#152a1b] text-white text-[11px] sm:text-xs font-mono font-bold uppercase flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" /> Tambah User
          </button>
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="px-3 py-2 bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-[11px] sm:text-xs font-mono font-bold uppercase flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      }
    >
      {activeNav === "overview" && (
        <div className="space-y-6">
          {/* Ringkasan Keuangan Keseluruhan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Pendapatan Keseluruhan (Kotor)</span>
              <p className="text-2xl font-black text-stone-900 font-mono mt-1">
                Rp {overallGross.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] text-stone-500 mt-1">
                {paidStoreOrders.length} Sewa Alat + {paidGuideReqs.length} Jasa Pemandu
              </p>
            </div>
            <div className="bg-white border-2 border-[#1d3a28] p-5">
              <span className="font-mono text-[10px] text-[#1d3a28] font-bold uppercase">Pendapatan Bersih Platform (10%)</span>
              <p className="text-2xl font-black text-[#1d3a28] font-mono mt-1">
                Rp {overallPlatformFee.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] text-stone-500 mt-1">
                Bersih Mitra (90%): Rp {overallPartnerNet.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Semua Pemilik Barang</span>
              <p className="text-xl font-black text-[#c5922e] font-mono mt-1">
                Rp {storeGrossTotal.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] text-stone-600 font-mono mt-1">
                Bersih Toko: Rp {storeNetTotal.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Semua Pemandu Wisata</span>
              <p className="text-xl font-black text-[#1d3a28] font-mono mt-1">
                Rp {guideGrossTotal.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] text-stone-600 font-mono mt-1">
                Bersih Pemandu: Rp {guideNetTotal.toLocaleString("id-ID")}
              </p>
            </div>
          </div>

          {/* Grafik Visual Riwayat: Per Bulan / Per Minggu, Per Alat, & Per Tempat */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-stone-300 p-4">
              <div>
                <h3 className="font-mono text-xs font-bold uppercase text-[#1d3a28]">
                  Visualisasi Riwayat & Kinerja Pendapatan
                </h3>
                <p className="text-[11px] text-stone-500">
                  Pilih agregasi waktu bulanan atau mingguan untuk melihat tren pendapatan kotor & bersih.
                </p>
              </div>
              <div className="flex border border-stone-300">
                <button
                  type="button"
                  onClick={() => setChartGranularity("month")}
                  className={`px-3.5 min-h-[40px] font-mono text-xs font-bold uppercase cursor-pointer ${
                    chartGranularity === "month"
                      ? "bg-[#1d3a28] text-white"
                      : "bg-[#f4f2eb] text-stone-700"
                  }`}
                >
                  Per Bulan
                </button>
                <button
                  type="button"
                  onClick={() => setChartGranularity("week")}
                  className={`px-3.5 min-h-[40px] font-mono text-xs font-bold uppercase cursor-pointer ${
                    chartGranularity === "week"
                      ? "bg-[#1d3a28] text-white"
                      : "bg-[#f4f2eb] text-stone-700"
                  }`}
                >
                  Per Minggu
                </button>
              </div>
            </div>

            <AnalyticsChart
              title={`Grafik Pendapatan Keseluruhan (${chartGranularity === "month" ? "Bulanan" : "Mingguan"})`}
              subtitle="Gabungan sewa alat toko + jasa pemandu wisata"
              data={overallTimeChart}
              variant="line"
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <AnalyticsChart
                title="Grafik Pendapatan Per Alat (Top Unit)"
                subtitle={selectedStoreId === "all" ? "Semua toko" : "Toko terpilih"}
                data={perToolChart}
                variant="bar"
              />
              <AnalyticsChart
                title="Grafik Pendapatan Per Tempat / Destinasi Pemandu"
                subtitle={selectedGuideId === "all" ? "Semua pemandu" : "Pemandu terpilih"}
                data={perPlaceChart}
                variant="bar"
              />
            </div>
          </div>

          {/* Filter Rinci Per Toko Barang & Per Barang */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-stone-300 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-stone-200 pb-3">
                <h3 className="font-mono text-xs font-bold uppercase text-[#1d3a28]">
                  Filter Toko Barang & Pendapatan Per Barang
                </h3>
                <select
                  value={selectedStoreId}
                  onChange={(e) => setSelectedStoreId(e.target.value)}
                  className="p-2 bg-[#f4f2eb] border border-stone-300 text-xs font-bold w-full sm:w-auto"
                >
                  <option value="all">Semua Toko ({storeOptions.length})</option>
                  {storeOptions.map(([id, name]) => (
                    <option key={id} value={id}>{name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-mono bg-[#f4f2eb] p-3 border border-stone-200">
                <div><span className="text-[10px] text-stone-500 block">Kotor</span><strong>Rp {filteredStoreGross.toLocaleString("id-ID")}</strong></div>
                <div><span className="text-[10px] text-stone-500 block">Fee 10%</span><strong className="text-rose-700">Rp {filteredStoreFee.toLocaleString("id-ID")}</strong></div>
                <div><span className="text-[10px] text-stone-500 block">Bersih Toko</span><strong className="text-[#1d3a28]">Rp {filteredStoreNet.toLocaleString("id-ID")}</strong></div>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
                {perProductFinance.length === 0 ? (
                  <p className="font-mono text-stone-500">Belum ada unit barang pada filter ini.</p>
                ) : (
                  perProductFinance.map(({ tool, count, gross, netAmount }) => (
                    <div key={tool.id} className="p-2.5 bg-[#f9f8f3] border border-stone-200 flex justify-between items-center gap-2">
                      <div className="min-w-0">
                        <p className="font-bold truncate">{tool.name} {tool.sizeType ? `(${tool.sizeType})` : ""}</p>
                        <p className="font-mono text-[10px] text-stone-500">{tool.ownerName} • {count} sewa</p>
                      </div>
                      <div className="text-right font-mono text-[11px] shrink-0">
                        <span className="block text-stone-500">Kotor: Rp {gross.toLocaleString("id-ID")}</span>
                        <strong className="text-[#1d3a28]">Bersih: Rp {netAmount.toLocaleString("id-ID")}</strong>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Filter Rinci Per Pemandu */}
            <div className="bg-white border border-stone-300 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-stone-200 pb-3">
                <h3 className="font-mono text-xs font-bold uppercase text-[#1d3a28]">
                  Filter Pemandu Wisata & Pendapatan Bersih
                </h3>
                <select
                  value={selectedGuideId}
                  onChange={(e) => setSelectedGuideId(e.target.value)}
                  className="p-2 bg-[#f4f2eb] border border-stone-300 text-xs font-bold w-full sm:w-auto"
                >
                  <option value="all">Semua Pemandu ({guideOptions.length})</option>
                  {guideOptions.map(([id, name]) => (
                    <option key={id} value={id}>{name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-mono bg-[#f4f2eb] p-3 border border-stone-200">
                <div><span className="text-[10px] text-stone-500 block">Kotor</span><strong>Rp {filteredGuideGross.toLocaleString("id-ID")}</strong></div>
                <div><span className="text-[10px] text-stone-500 block">Fee 10%</span><strong className="text-rose-700">Rp {filteredGuideFee.toLocaleString("id-ID")}</strong></div>
                <div><span className="text-[10px] text-stone-500 block">Bersih Pemandu</span><strong className="text-[#1d3a28]">Rp {filteredGuideNet.toLocaleString("id-ID")}</strong></div>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
                {filteredGuideReqs.length === 0 ? (
                  <p className="font-mono text-stone-500">Belum ada transaksi pemandu terbayar pada filter ini.</p>
                ) : (
                  filteredGuideReqs.map((r) => (
                    <div key={r.id} className="p-2.5 bg-[#f9f8f3] border border-stone-200 flex justify-between items-center gap-2">
                      <div>
                        <p className="font-bold">{r.guideName} → {r.selectedDestination}</p>
                        <p className="font-mono text-[10px] text-stone-500">{r.tourDate} • Klien: {r.clientName}</p>
                      </div>
                      <div className="text-right font-mono text-[11px] shrink-0">
                        <span className="block text-stone-500">Kotor: Rp {r.price.toLocaleString("id-ID")}</span>
                        <strong className="text-[#1d3a28]">Bersih: Rp {r.netAmount.toLocaleString("id-ID")}</strong>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Ringkasan Pengguna */}
          <div className="bg-white border border-stone-300 p-5 flex flex-wrap gap-4 justify-between items-center text-xs font-mono">
            <span>Total Pengguna: <strong>{registeredUsers.length}</strong> ({customers.length} Wisatawan • {vendors.length} Toko • {guideUsers.length} Pemandu)</span>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setActiveNav("audit")} className="px-3 min-h-[40px] bg-[#1d3a28] text-white font-bold cursor-pointer">
                Buka Audit Transaksi & Aset
              </button>
              <button onClick={() => setActiveNav("kyc")} className="px-3 min-h-[40px] bg-[#f4f2eb] border border-stone-300 font-bold cursor-pointer">
                Antrean KYC ({pendingMitra.length})
              </button>
              <button onClick={() => setActiveNav("disputes")} className="px-3 min-h-[40px] bg-rose-50 border border-rose-200 text-rose-800 font-bold cursor-pointer">
                Sengketa ({activeDisputes.length}) • Payout ({scheduledPayouts.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {activeNav === "audit" && (
        <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-stone-200 pb-4">
            <div>
              <h2 className="font-mono text-xs font-bold uppercase text-[#1d3a28]">
                Audit Terpisah SuperAdmin (RBAC Detail View)
              </h2>
              <p className="text-[11px] text-stone-500">
                Pantau detail transaksi, item yang dipinjamkan, inventori alat, pemandu, dan peminjam secara terpisah.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-mono font-bold">
              {(
                [
                  ["transaksi", `Transaksi & Item (${storeOrders.length})`],
                  ["alat", `Alat / Inventori (${tools.length})`],
                  ["pemandu", `Pemandu (${guides.length})`],
                  ["peminjam", `Peminjam (${customers.length})`],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  onClick={() => setAuditTab(tabId)}
                  className={`px-3 min-h-[40px] border uppercase cursor-pointer ${
                    auditTab === tabId
                      ? "bg-[#1d3a28] text-white border-[#1d3a28]"
                      : "bg-[#f4f2eb] text-stone-700 border-stone-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {auditTab === "transaksi" && (
            <div className="space-y-3 text-xs">
              {storeOrders.length === 0 ? (
                <p className="font-mono text-stone-500 py-4">Belum ada transaksi tercatat.</p>
              ) : (
                storeOrders.map((ord) => (
                  <div key={ord.bookingId} className="p-4 bg-[#f4f2eb] border border-stone-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div>
                      <p className="font-bold text-sm text-stone-900">
                        {ord.orderId} — Peminjam: {ord.clientName}
                      </p>
                      <p className="font-mono text-stone-600">
                        Toko: {ord.ownerName} • Jadwal: {ord.startDate} s/d {ord.endDate}
                      </p>
                      <p className="text-stone-700 mt-0.5">
                        <strong>Item Dipinjamkan ({ord.items.length}):</strong>{" "}
                        {ord.items.map((i) => i.name).join(", ")}
                      </p>
                      <p className="font-mono text-[11px] text-[#1d3a28] mt-1 font-bold">
                        Total: Rp {ord.totalPrice.toLocaleString("id-ID")} (Bersih Toko: Rp {ord.netAmount.toLocaleString("id-ID")}) • {getBookingStatusLabel(ord.status)}
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedAuditOrder(ord)}
                      className="px-3.5 min-h-[40px] bg-white border border-stone-800 text-stone-900 font-mono text-[11px] font-bold uppercase flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" /> Detail Audit
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {auditTab === "alat" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {tools.map((t) => (
                <div key={t.id} className="p-3.5 bg-[#f4f2eb] border border-stone-300 flex gap-3 items-center">
                  <img src={t.img} alt={t.name} className="w-16 h-16 object-cover border border-stone-300 shrink-0 bg-white" />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm truncate">{t.name}</p>
                    <p className="font-mono text-[11px] text-stone-600">
                      Toko: {t.ownerName} • Kategori: {t.category}
                    </p>
                    <p className="font-mono text-[11px] text-[#1d3a28] font-bold">
                      Rp {t.price.toLocaleString("id-ID")}/hari • {t.sizeType || "Standar"} • {t.rentCount}x sewa
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {auditTab === "pemandu" && (
            <div className="space-y-3 text-xs">
              {guides.length === 0 ? (
                <p className="font-mono text-stone-500 py-4">Belum ada pemandu aktif terdaftar.</p>
              ) : (
                guides.map((g) => (
                  <div key={g.id} className="p-4 bg-[#f4f2eb] border border-stone-300 flex flex-col sm:flex-row justify-between gap-3">
                    <div>
                      <p className="font-bold text-sm">{g.name} ({g.lang})</p>
                      <p className="font-mono text-stone-600">
                        Pengalaman: {g.experienceYears || 0} thn • Tur Selesai: {g.completedTours}x • Status: {g.status}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {(g.spotRates || []).map((sr) => (
                          <span key={sr.spot} className="px-2 py-0.5 bg-white border border-stone-300 font-mono text-[10px]">
                            {sr.spot}: Rp {Number(sr.price).toLocaleString("id-ID")}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="font-mono text-[11px] text-stone-600 shrink-0">
                      Tgl Blokir: {g.blockedDates && g.blockedDates.length > 0 ? g.blockedDates.join(", ") : "Tidak ada"}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {auditTab === "peminjam" && (
            <div className="space-y-2.5 text-xs">
              {customers.map((c) => {
                const cOrders = storeOrders.filter((o) => o.clientName === c.name);
                const cGuides = guideRequests.filter((r) => r.clientName === c.name);
                const totalSpend =
                  cOrders.reduce((s, o) => s + o.totalPrice, 0) +
                  cGuides.reduce((s, r) => s + r.price, 0);
                return (
                  <div key={c.id} className="p-3.5 bg-[#f4f2eb] border border-stone-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                    <div>
                      <p className="font-bold text-sm">{c.name}</p>
                      <p className="font-mono text-stone-600">
                        {c.email} • NIK: {c.nik || "-"} • {c.phone || "-"} • Status: <strong>{c.status}</strong>
                      </p>
                    </div>
                    <div className="font-mono text-[11px] text-right">
                      <span className="block">{cOrders.length} order alat • {cGuides.length} request pemandu</span>
                      <strong className="text-[#1d3a28]">Total Nilai: Rp {totalSpend.toLocaleString("id-ID")}</strong>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeNav === "users" && (
        <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-5">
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
                      <p className="font-mono text-stone-600 break-all">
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
        <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4">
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
          <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4">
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
                          Tipe Ukuran: {SIZE_SCHEMA_LABELS[reqItem.size_schema] || reqItem.size_schema}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 bg-stone-200 font-mono text-[10px] font-bold uppercase">
                        {reqItem.status}
                      </span>
                    </div>
                    {reqItem.status === ITEM_REQUEST_STATUS.PENDING && (
                      <div className="flex flex-wrap gap-2 pt-1">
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

          <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                <div key={m.id} className="p-2.5 bg-[#f4f2eb] border border-stone-200 flex justify-between items-center gap-2">
                  <span className="font-bold">{m.name}</span>
                  <span className="font-mono text-[10px] text-stone-600 shrink-0">
                    {m.default_category}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeNav === "disputes" && (
        <div className="space-y-6">
          <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4">
            <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-2 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" /> Manajemen Sengketa & Bukti Kerusakan ({disputes.length})
            </h3>
            {disputes.length === 0 ? (
              <p className="text-xs text-stone-500 font-mono py-2">Tidak ada laporan sengketa atau klaim kerusakan.</p>
            ) : (
              <div className="space-y-3">
                {disputes.map((d) => {
                  const isOverdueDue =
                    d.status === DISPUTE_STATUS.APPROVED &&
                    d.dueDate &&
                    new Date(d.dueDate) < new Date();
                  return (
                    <div key={d.id} className="p-4 bg-[#f4f2eb] border border-stone-300 space-y-3 text-xs">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                        <div>
                          <p className="font-bold text-sm text-stone-900">{d.orderId} — {d.itemName}</p>
                          <p className="text-stone-600 font-mono">Toko: {d.ownerName} • Penyewa: {d.clientName}</p>
                          {d.damageNotes && <p className="text-stone-700 mt-1">Catatan Toko: <strong>{d.damageNotes}</strong></p>}
                          {d.adminNotes && <p className="text-[#1d3a28] mt-0.5">Putusan Admin: <strong>{d.adminNotes}</strong></p>}
                          <p className="font-bold text-rose-700 font-mono mt-1">
                            Klaim Denda: Rp {d.claimAmount.toLocaleString("id-ID")} •{" "}
                            {DISPUTE_STATUS_LABEL[d.status] || d.status}
                            {isOverdueDue ? " (LEWAT JATUH TEMPO)" : ""}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => {
                              setReviewingDispute(d);
                              setAdjustedFine(String(d.claimAmount));
                              setAdminNotes(d.adminNotes || "");
                            }}
                            className="px-3.5 py-2 bg-white border border-stone-800 text-stone-900 font-bold uppercase font-mono flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Tinjau Bukti Foto & Putusan
                          </button>

                          {d.status === DISPUTE_STATUS.APPROVED && (
                            <>
                              <button
                                disabled={isBusy}
                                onClick={async () => {
                                  setIsBusy(true);
                                  const res = await runDisputeAction({ action: "confirm_paid", disputeId: d.id });
                                  setIsBusy(false);
                                  notify(res.message || "Status sengketa diperbarui.", res.success ? "success" : "error");
                                }}
                                className="px-3.5 py-2 rounded-lg bg-[#1d3a28] text-white font-semibold uppercase font-mono flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Tandai Lunas
                              </button>
                              <button
                                disabled={isBusy}
                                onClick={async () => {
                                  const ok = await confirmDialog({
                                    title: "Suspend Akun Gagal Bayar",
                                    message: `Tandai gagal bayar dan tangguhkan akun ${d.clientName} untuk sengketa ${d.orderId}?`,
                                    confirmLabel: "Ya, Suspend Akun",
                                    cancelLabel: "Batal",
                                    destructive: true,
                                  });
                                  if (!ok) return;
                                  setIsBusy(true);
                                  const res = await runDisputeAction({ action: "suspend_default", disputeId: d.id });
                                  setIsBusy(false);
                                  notify(res.message || "Akun berhasil ditangguhkan.", res.success ? "success" : "error");
                                }}
                                className="px-3.5 py-2 rounded-lg bg-rose-700 text-white font-semibold uppercase font-mono flex items-center gap-1 cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" /> Gagal Bayar / Suspend
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4">
            <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-2 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-[#1d3a28]" /> Jadwal Pencairan Dana Mitra ({payouts.length})
            </h3>
            {payouts.length === 0 ? (
              <p className="text-xs text-stone-500 font-mono py-2">
                Belum ada jadwal pencairan dana. Pencairan otomatis muncul setelah transaksi/tur atau sengketa selesai.
              </p>
            ) : (
              <div className="space-y-3">
                {payouts.map((p) => (
                  <div key={p.id} className="p-4 bg-[#f4f2eb] border border-stone-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs">
                    <div>
                      <p className="font-bold text-sm text-stone-900">
                        {p.partnerName} ({p.role.toUpperCase()})
                      </p>
                      <p className="font-mono text-[#1d3a28] font-bold text-sm">
                        Rp {p.amount.toLocaleString("id-ID")}
                      </p>
                      {p.referenceNote && (
                        <p className="font-mono text-[11px] text-stone-600">Catatan: {p.referenceNote}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      {p.status !== PAYOUT_STATUS.PAID ? (
                        <>
                          <input
                            type="text"
                            placeholder="No. Referensi Transfer..."
                            value={payoutRefInputs[p.id] || ""}
                            onChange={(e) =>
                              setPayoutRefInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="p-2 bg-white border border-stone-300 text-xs flex-1 sm:w-44"
                          />
                          <button
                            disabled={isBusy}
                            onClick={async () => {
                              setIsBusy(true);
                              const res = await runPayoutAction({
                                action: "mark_paid",
                                payoutId: p.id,
                                referenceNote: payoutRefInputs[p.id] || "Transfer selesai",
                              });
                              setIsBusy(false);
                              notify(res.message || "Payout ditandai lunas.", res.success ? "success" : "error");
                            }}
                            className="px-3.5 py-2 rounded-lg bg-[#1d3a28] text-white font-mono text-[11px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" /> Transfer & Tandai Lunas
                          </button>
                          {p.status !== PAYOUT_STATUS.HOLD && (
                            <button
                              disabled={isBusy}
                              onClick={async () => {
                                setIsBusy(true);
                                const res = await runPayoutAction({
                                  action: "hold",
                                  payoutId: p.id,
                                  referenceNote: payoutRefInputs[p.id] || "Ditahan Admin",
                                });
                                setIsBusy(false);
                                notify(res.message || "Payout ditahan.", res.success ? "success" : "error");
                              }}
                              className="px-3 py-2 rounded-lg bg-amber-500 text-stone-950 font-mono text-[11px] font-bold uppercase cursor-pointer"
                            >
                              Tahan
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold uppercase">
                          SUDAH DITRANSFER
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Tinjau Bukti Foto Sebelum/Sesudah & Putusan Sengketa */}
      {reviewingDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-[#f4f2eb] border border-stone-800 p-6 space-y-4 max-h-[92vh] overflow-y-auto text-xs">
            <div className="flex justify-between items-center border-b border-stone-300 pb-3">
              <h3 className="font-mono text-sm font-extrabold uppercase">
                Sidang Bukti Sengketa: {reviewingDispute.orderId}
              </h3>
              <button onClick={() => setReviewingDispute(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <div className="bg-white p-3 border border-stone-300 font-mono space-y-1">
              <p><strong>Barang:</strong> {reviewingDispute.itemName}</p>
              <p><strong>Toko:</strong> {reviewingDispute.ownerName} • <strong>Penyewa:</strong> {reviewingDispute.clientName}</p>
              <p><strong>Catatan Kerusakan Toko:</strong> {reviewingDispute.damageNotes || "-"}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white p-3 border border-stone-300">
                <span className="font-mono text-[10px] font-bold uppercase block mb-2">
                  Foto Sebelum Dipakai (Check-In)
                </span>
                {reviewingDispute.photoBefore ? (
                  <a href={reviewingDispute.photoBefore} target="_blank" rel="noreferrer">
                    <img src={reviewingDispute.photoBefore} alt="Foto Sebelum" className="w-full h-48 object-contain bg-stone-100 border" />
                  </a>
                ) : (
                  <div className="h-48 flex items-center justify-center bg-stone-100 text-stone-500 font-mono">
                    Toko tidak mengunggah foto Check-In
                  </div>
                )}
              </div>
              <div className="bg-white p-3 border border-stone-300">
                <span className="font-mono text-[10px] font-bold uppercase block mb-2">
                  Foto Sesudah Kembali (Check-Out)
                </span>
                {reviewingDispute.photoAfter ? (
                  <a href={reviewingDispute.photoAfter} target="_blank" rel="noreferrer">
                    <img src={reviewingDispute.photoAfter} alt="Foto Sesudah" className="w-full h-48 object-contain bg-stone-100 border" />
                  </a>
                ) : (
                  <div className="h-48 flex items-center justify-center bg-stone-100 text-stone-500 font-mono">
                    Toko tidak mengunggah foto Check-Out
                  </div>
                )}
              </div>
            </div>

            {reviewingDispute.status === DISPUTE_STATUS.INVESTIGATING && (
              <div className="space-y-3 bg-white p-4 border border-stone-300">
                <div>
                  <label className="block font-bold mb-1">Nominal Denda Final Keputusan Admin (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={adjustedFine}
                    onChange={(e) => setAdjustedFine(e.target.value)}
                    className="w-full p-2 bg-[#f4f2eb] border border-stone-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Putusan / Catatan Resmi Admin</label>
                  <textarea
                    rows={2}
                    placeholder="Jelaskan dasar keputusan berdasarkan bukti foto sebelum & sesudah..."
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    className="w-full p-2 bg-[#f4f2eb] border border-stone-300"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    disabled={isBusy}
                    onClick={async () => {
                      setIsBusy(true);
                      const res = await runDisputeAction({
                        action: "approve_claim",
                        disputeId: reviewingDispute.id,
                        adjustedFine: Number(adjustedFine) || 0,
                        adminNotes,
                      });
                      setIsBusy(false);
                      notify(res.message || "Klaim sengketa disetujui.", res.success ? "success" : "error");
                      if (res.success) setReviewingDispute(null);
                    }}
                    className="flex-1 py-2.5 rounded-lg bg-[#1d3a28] text-white font-mono font-bold uppercase cursor-pointer"
                  >
                    Setujui Klaim & Tagih Penyewa
                  </button>
                  <button
                    disabled={isBusy}
                    onClick={async () => {
                      setIsBusy(true);
                      const res = await runDisputeAction({
                        action: "reject_claim",
                        disputeId: reviewingDispute.id,
                        adminNotes,
                      });
                      setIsBusy(false);
                      notify(res.message || "Klaim sengketa ditolak.", res.success ? "success" : "error");
                      if (res.success) setReviewingDispute(null);
                    }}
                    className="flex-1 py-2.5 rounded-lg bg-rose-600 text-white font-mono font-bold uppercase cursor-pointer"
                  >
                    Tolak Klaim & Cairkan Sewa Toko
                  </button>
                </div>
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
              <p className="break-all"><strong>Email:</strong> {selectedUser.email}</p>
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

      {/* Modal Audit Detail Transaksi */}
      {selectedAuditOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="w-full max-w-xl bg-[#f4f2eb] border border-stone-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex justify-between items-center border-b border-stone-300 pb-3">
              <h3 className="font-mono text-sm font-extrabold uppercase">
                Detail Audit Transaksi: {selectedAuditOrder.orderId}
              </h3>
              <button onClick={() => setSelectedAuditOrder(null)} className="p-2 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="bg-white p-4 border border-stone-300 space-y-1.5 font-mono">
              <p><strong>Peminjam:</strong> {selectedAuditOrder.clientName}</p>
              <p><strong>Toko Penyedia:</strong> {selectedAuditOrder.ownerName}</p>
              <p><strong>Jadwal:</strong> {selectedAuditOrder.startDate} s/d {selectedAuditOrder.endDate}</p>
              <p><strong>Status:</strong> {getBookingStatusLabel(selectedAuditOrder.status)}</p>
              <p><strong>Metode & Lokasi:</strong> {selectedAuditOrder.deliveryType || "pickup"} • {selectedAuditOrder.agreedLocation || selectedAuditOrder.meetingPoint || "-"}</p>
            </div>
            <div className="bg-white p-4 border border-stone-300 space-y-1.5">
              <p className="font-mono text-[10px] font-bold uppercase text-stone-500">Kuesioner Peminjam</p>
              <p>Tujuan: <strong>{selectedAuditOrder.questionnaire?.destination || "-"}</strong></p>
              {selectedAuditOrder.questionnaire?.participants && (
                <p>Peserta Rombongan: <strong>{selectedAuditOrder.questionnaire.participants}</strong></p>
              )}
              <p>Pengalaman: {selectedAuditOrder.questionnaire?.experience || "-"}</p>
              {selectedAuditOrder.questionnaire?.notes && <p>Catatan: {selectedAuditOrder.questionnaire.notes}</p>}
            </div>
            <div className="bg-white p-4 border border-stone-300 space-y-1.5">
              <p className="font-mono text-[10px] font-bold uppercase text-stone-500">Item Dipinjamkan ({selectedAuditOrder.items.length} Unit)</p>
              {selectedAuditOrder.items.map((it) => (
                <div key={it.id} className="flex justify-between font-mono border-b border-stone-100 py-1">
                  <span>{it.name}</span>
                  <span>Rp {it.price.toLocaleString("id-ID")}/hari</span>
                </div>
              ))}
              <div className="pt-2 font-mono space-y-0.5 text-[11px]">
                <div className="flex justify-between"><span>Kotor (Total Bayar):</span><strong>Rp {selectedAuditOrder.totalPrice.toLocaleString("id-ID")}</strong></div>
                <div className="flex justify-between text-rose-700"><span>Fee Platform (10%):</span><strong>Rp {selectedAuditOrder.platformFee.toLocaleString("id-ID")}</strong></div>
                <div className="flex justify-between text-[#1d3a28]"><span>Bersih Toko (90%):</span><strong>Rp {selectedAuditOrder.netAmount.toLocaleString("id-ID")}</strong></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah User oleh SuperAdmin (Otomatis ACTIVE + Tombol Mata Password + Validasi NIK Angka) */}
      {isAddUserOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#f4f2eb] border border-stone-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex justify-between items-center border-b border-stone-300 pb-3">
              <h3 className="font-mono text-sm font-extrabold uppercase">Tambah User Baru (Langsung Aktif)</h3>
              <button onClick={() => setIsAddUserOpen(false)} className="p-1.5 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block font-bold mb-1">Peran Akun</label>
                <select value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)} className="w-full min-h-[42px] p-2 bg-white border border-stone-300 font-bold">
                  <option value={USER_ROLE.CUSTOMER}>Wisatawan</option>
                  <option value={USER_ROLE.VENDOR}>Penyedia Alat</option>
                  <option value={USER_ROLE.GUIDE}>Pemandu Wisata</option>
                  <option value={USER_ROLE.ADMIN}>SuperAdmin</option>
                </select>
              </div>
              <div><label className="block font-bold mb-1">Nama Lengkap</label><input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full min-h-[42px] p-2 bg-white border border-stone-300" /></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">NIK (16 Digit Angka)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{16}"
                    maxLength={16}
                    value={newNik}
                    onChange={(e) => setNewNik(e.target.value.replace(/\D/g, "").slice(0, 16))}
                    placeholder="Hanya 16 digit angka"
                    className="w-full min-h-[42px] p-2 bg-white border border-stone-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Telepon</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value.replace(/[^\d+]/g, "").slice(0, 15))}
                    placeholder="08xxxxxxxxxx"
                    className="w-full min-h-[42px] p-2 bg-white border border-stone-300 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block font-bold mb-1">Asal Kota</label><input type="text" value={newOrigin} onChange={(e) => setNewOrigin(e.target.value)} className="w-full min-h-[42px] p-2 bg-white border border-stone-300" /></div>
                <div>
                  <label className="block font-bold mb-1">Gender</label>
                  <select value={newGender} onChange={(e) => setNewGender(e.target.value as "Laki-laki" | "Perempuan")} className="w-full min-h-[42px] p-2 bg-white border border-stone-300">
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
              </div>
              <div><label className="block font-bold mb-1">Alamat</label><input type="text" value={newAddress} onChange={(e) => setNewAddress(e.target.value)} className="w-full min-h-[42px] p-2 bg-white border border-stone-300" /></div>
              {newRole === USER_ROLE.VENDOR && (
                <div><label className="block font-bold mb-1">Nama Toko</label><input type="text" required value={newStoreName} onChange={(e) => setNewStoreName(e.target.value)} className="w-full min-h-[42px] p-2 bg-white border border-stone-300" /></div>
              )}
              <div><label className="block font-bold mb-1">Email (Undangan Aktivasi)</label><input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="nama@email.com" className="w-full min-h-[42px] p-2 bg-white border border-stone-300 rounded-lg" /></div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-[#1d3a28] leading-relaxed">
                Kata sandi tidak dibuat oleh SuperAdmin. Sistem akan mengirim email undangan resmi agar user menyetel kata sandi pertama kali secara aman di halaman <strong>/set-password</strong>.
              </div>
              <button type="submit" disabled={isCreatingUser} className="w-full min-h-[44px] py-3 rounded-lg bg-[#1d3a28] hover:bg-[#152a1b] text-white font-semibold uppercase cursor-pointer transition-colors disabled:opacity-50">
                {isCreatingUser ? "Mengirim Undangan..." : "Kirim Undangan & Aktifkan Akun"}
              </button>
            </form>
          </div>
        </div>
      )}
    </RolePortalShell>
  );
}
