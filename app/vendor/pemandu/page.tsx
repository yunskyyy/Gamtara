"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Compass,
  DollarSign,
  CalendarOff,
  User,
  MessageSquare,
  Check,
  X,
  ShieldAlert,
  Clock,
  CheckCircle2,
  Plus,
  Pencil,
  Trash2,
} from "lucide-react";
import { useBooking } from "@/lib/context/booking-context";
import { useAuth } from "@/lib/context/auth-context";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Toast, ToastType } from "@/components/ui/toast";
import { RolePortalShell, type PortalNavItem } from "@/components/layout/role-portal-shell";
import { AnalyticsChart } from "@/components/ui/analytics-chart";
import { useFeedback } from "@/lib/context/feedback-context";
import { aggregateByPeriod } from "@/lib/utils/analytics-utils";
import {
  ACCOUNT_STATUS,
  GUIDE_REQUEST_STATUS,
  GUIDE_REQUEST_STATUS_LABEL,
  USER_ROLE,
  normalizeGuideRequestStatus,
  splitPlatformRevenue,
} from "@/lib/constants/domain";
import { getDaysOverdue, toLocalIsoDate } from "@/lib/utils/schedule-utils";
import type { SpotRateEntry } from "@/services/tourism-service";

const AVAILABLE_SPOTS = [
  "Pantai Sulamadaha",
  "Gunung Gamalama",
  "Pulau Maitara & Tidore",
  "Danau Tolire Unik",
  "Benteng Tolukko",
  "Batu Angus",
  "Danau Ngade",
];

export default function PemanduDashboardPage() {
  const router = useRouter();
  const { user, isLoaded } = useAuth();
  const { guideRequests, runGuideAction, refreshBookings } = useBooking();
  const { confirmDialog } = useFeedback();
  const [activeNav, setActiveNav] = React.useState("overview");
  const [chartGranularity, setChartGranularity] = React.useState<"month" | "week">("month");

  // 1. Profil Pemandu (dibuat sekali, diedit terpisah dari CRUD tarif)
  const [languages, setLanguages] = React.useState("Bahasa Indonesia");
  const [experienceYears, setExperienceYears] = React.useState("2");
  const [certification, setCertification] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [masteredSpots, setMasteredSpots] = React.useState<string[]>(["Pantai Sulamadaha"]);

  // 2. CRUD Tarif per Spot Wisata (1 Spot = 1 Harga, hanya dari Spot yang dikuasai di Profil!)
  const [spotRates, setSpotRates] = React.useState<SpotRateEntry[]>([]);
  const [formSpot, setFormSpot] = React.useState("");
  const [formSpotPrice, setFormSpotPrice] = React.useState("150000");
  const [editingSpotName, setEditingSpotName] = React.useState<string | null>(null);

  // 3. Ketersediaan per Tanggal (Blokir tanggal tertentu)
  const [blockedDates, setBlockedDates] = React.useState<string[]>([]);
  const [newBlockedDate, setNewBlockedDate] = React.useState(toLocalIsoDate());

  const [completedTours, setCompletedTours] = React.useState(0);
  const [isSaving, setIsSaving] = React.useState(false);

  const [toastMsg, setToastMsg] = React.useState("");
  const [toastType, setToastType] = React.useState<ToastType>("info");
  const [isToastVisible, setIsToastVisible] = React.useState(false);

  const showToast = (msg: string, type: ToastType) => {
    setToastMsg(msg);
    setToastType(type);
    setIsToastVisible(true);
  };

  React.useEffect(() => {
    async function loadGuideProfile() {
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !user?.id || user.role !== USER_ROLE.GUIDE) return;
      const { data } = await supabase
        .from("guide_profiles")
        .select("*")
        .eq("profile_id", user.id)
        .single();
      if (data) {
        setLanguages(data.languages || "Bahasa Indonesia");
        setExperienceYears(String(data.experience_years ?? 0));
        setCertification(data.certification || "");
        setDescription(data.description || "");
        const spots =
          Array.isArray(data.specialty_spots) && data.specialty_spots.length > 0
            ? data.specialty_spots
            : ["Pantai Sulamadaha"];
        setMasteredSpots(spots);
        setFormSpot(spots[0] || "");
        setSpotRates(Array.isArray(data.spot_rates) ? (data.spot_rates as SpotRateEntry[]) : []);
        setBlockedDates(Array.isArray(data.blocked_dates) ? data.blocked_dates : []);
        setCompletedTours(Number(data.completed_tours || 0));
      }
      void refreshBookings();
    }
    if (isLoaded && user) void loadGuideProfile();
  }, [isLoaded, user, refreshBookings]);

  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-[#f4f2eb] flex items-center justify-center font-mono text-xs text-stone-500">
        Memuat Portal Pemandu Wisata...
      </div>
    );
  }

  if (!user || user.role !== USER_ROLE.GUIDE) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-24 px-4 text-center text-stone-900">
        <div className="max-w-md mx-auto bg-white p-8 border border-stone-300 shadow-lg space-y-4">
          <ShieldAlert className="w-12 h-12 text-rose-600 mx-auto" />
          <h2 className="text-2xl font-extrabold">Akses Ditolak</h2>
          <p className="text-xs text-stone-600">Halaman ini khusus untuk Mitra Pemandu Wisata.</p>
          <button onClick={() => router.push("/")} className="bg-[#1d3a28] text-white px-6 py-2.5 font-bold text-xs uppercase tracking-wider cursor-pointer">
            Kembali ke Beranda
          </button>
        </div>
      </main>
    );
  }

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-24 px-4 text-center text-stone-900">
        <div className="max-w-md mx-auto bg-white p-8 border border-stone-300 shadow-lg space-y-4">
          <Clock className="w-12 h-12 text-[#c5922e] mx-auto" />
          <h2 className="text-2xl font-extrabold">
            {user.status === ACCOUNT_STATUS.PENDING_APPROVAL
              ? "Menunggu Verifikasi SuperAdmin"
              : "Akun Ditangguhkan"}
          </h2>
          <p className="text-xs text-stone-600">
            {user.status === ACCOUNT_STATUS.PENDING_APPROVAL
              ? "Pendaftaran dan dokumen KTP Anda sedang diperiksa oleh SuperAdmin GAMTARA."
              : "Akun pemandu Anda saat ini sedang ditangguhkan oleh SuperAdmin."}
          </p>
          <button onClick={() => router.push("/")} className="bg-[#1d3a28] text-white px-6 py-2.5 font-bold text-xs uppercase tracking-wider cursor-pointer">
            Kembali ke Beranda
          </button>
        </div>
      </main>
    );
  }

  const pendingCount = guideRequests.filter(
    (r) => normalizeGuideRequestStatus(r.status) === GUIDE_REQUEST_STATUS.PENDING
  ).length;
  const paidOrCompleted = guideRequests.filter((r) => {
    const n = normalizeGuideRequestStatus(r.status);
    return n === GUIDE_REQUEST_STATUS.PAID || n === GUIDE_REQUEST_STATUS.COMPLETED;
  });
  const totalGross = paidOrCompleted.reduce((s, r) => s + Number(r.price || 0), 0);
  const totalFee = paidOrCompleted.reduce((s, r) => s + Number(r.platformFee || 0), 0);
  const totalNet = paidOrCompleted.reduce((s, r) => s + Number(r.netAmount || 0), 0);

  const guideTimeChart = aggregateByPeriod(
    paidOrCompleted.map((r) => ({
      dateStr: r.tourDate,
      gross: Number(r.price || 0),
      net: Number(r.netAmount || 0),
    })),
    chartGranularity
  );

  const guideSpotChart = spotRates.map((sr) => {
    const spotReqs = paidOrCompleted.filter((r) => r.selectedDestination === sr.spot);
    const spotGross = spotReqs.reduce((s, r) => s + Number(r.price || 0), 0);
    const split = splitPlatformRevenue(spotGross);
    return {
      key: sr.spot,
      label: sr.spot,
      gross: split.gross,
      net: split.netAmount,
      count: spotReqs.length,
    };
  });

  const handleSaveProfileOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !user?.id) return;
    setIsSaving(true);

    // Pastikan spotRates hanya mempertahankan spot yang masih dikuasai di profil
    const cleanedRates = spotRates.filter((sr) => masteredSpots.includes(sr.spot));
    const minRate =
      cleanedRates.length > 0 ? Math.min(...cleanedRates.map((r) => Number(r.price))) : 0;

    const { error } = await supabase.from("guide_profiles").upsert(
      [
        {
          profile_id: user.id,
          languages,
          experience_years: Number(experienceYears) || 0,
          certification,
          description,
          specialty_spots: masteredSpots.length > 0 ? masteredSpots : ["Pantai Sulamadaha"],
          spot_rates: cleanedRates,
          rate_per_day: minRate,
        },
      ],
      { onConflict: "profile_id" }
    );

    setIsSaving(false);
    if (error) {
      showToast("Gagal menyimpan profil: " + error.message, "error");
    } else {
      setSpotRates(cleanedRates);
      if (!masteredSpots.includes(formSpot)) setFormSpot(masteredSpots[0] || "");
      showToast("Profil Pemandu berhasil disimpan!", "success");
    }
  };

  const persistSpotRates = async (nextRates: SpotRateEntry[]) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !user?.id) return;
    const minRate =
      nextRates.length > 0 ? Math.min(...nextRates.map((r) => Number(r.price))) : 0;
    const { error } = await supabase
      .from("guide_profiles")
      .update({
        spot_rates: nextRates,
        rate_per_day: minRate,
      })
      .eq("profile_id", user.id);

    if (error) {
      showToast("Gagal menyimpan tarif spot: " + error.message, "error");
      return;
    }
    setSpotRates(nextRates);
    showToast("Tarif spot wisata diperbarui!", "success");
  };

  const handleSaveSpotRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSpot = editingSpotName || formSpot || masteredSpots[0];
    const priceNum = Number(formSpotPrice);
    if (!targetSpot || Number.isNaN(priceNum) || priceNum < 50000) {
      showToast("Pilih spot dan isi tarif minimal Rp 50.000.", "error");
      return;
    }
    const filtered = spotRates.filter((sr) => sr.spot !== targetSpot);
    const next = [...filtered, { spot: targetSpot, price: priceNum }];
    await persistSpotRates(next);
    setEditingSpotName(null);
    setFormSpotPrice("150000");
  };

  const handleDeleteSpotRate = async (spot: string) => {
    const confirmed = await confirmDialog({
      title: "Hapus Tarif Spot",
      message: `Hapus tarif pemandu untuk spot wisata "${spot}"?`,
      confirmLabel: "Ya, Hapus Tarif",
      cancelLabel: "Batal",
      destructive: true,
    });
    if (!confirmed) return;
    await persistSpotRates(spotRates.filter((sr) => sr.spot !== spot));
  };

  const persistBlockedDates = async (nextDates: string[]) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !user?.id) return;
    const sorted = Array.from(new Set(nextDates)).sort();
    const { error } = await supabase
      .from("guide_profiles")
      .update({ blocked_dates: sorted })
      .eq("profile_id", user.id);
    if (error) {
      showToast("Gagal memperbarui jadwal: " + error.message, "error");
      return;
    }
    setBlockedDates(sorted);
    showToast("Ketersediaan tanggal diperbarui!", "success");
  };

  const navItems: PortalNavItem[] = [
    { id: "overview", label: "Statistik & Keuangan", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "permintaan", label: "Permintaan Wisata", icon: <Compass className="w-4 h-4" />, badge: pendingCount },
    { id: "tarif", label: "CRUD Tarif Per Spot", icon: <DollarSign className="w-4 h-4" />, badge: spotRates.length },
    { id: "jadwal", label: "Ketersediaan Tanggal", icon: <CalendarOff className="w-4 h-4" />, badge: blockedDates.length },
    { id: "profil", label: "Profil & Keahlian", icon: <User className="w-4 h-4" /> },
  ];

  return (
    <RolePortalShell
      portalTitle="Portal Pemandu Wisata"
      roleLabel="PEMANDU WISATA"
      navItems={navItems}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
    >
      {spotRates.length === 0 && (
        <div className="mb-6 p-4 bg-amber-100 border border-amber-400 text-amber-900 text-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <strong>Tarif Spot Belum Diatur:</strong> Tambahkan tarif per spot wisata di tab <strong>CRUD Tarif Per Spot</strong> agar profil Anda tampil di katalog wisatawan.
          </div>
          <button
            onClick={() => setActiveNav("tarif")}
            className="px-3.5 min-h-[40px] bg-[#1d3a28] text-white font-mono text-[10px] font-bold uppercase shrink-0 cursor-pointer"
          >
            Atur Tarif Spot
          </button>
        </div>
      )}

      {activeNav === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Pendapatan Kotor Tur</span>
              <p className="text-xl sm:text-2xl font-black text-stone-900 font-mono mt-1">
                Rp {totalGross.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Potongan Platform (10%)</span>
              <p className="text-xl sm:text-2xl font-black text-rose-700 font-mono mt-1">
                -Rp {totalFee.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="bg-white border-2 border-[#1d3a28] p-5">
              <span className="font-mono text-[10px] text-[#1d3a28] font-bold uppercase">Pendapatan Bersih Pemandu</span>
              <p className="text-xl sm:text-2xl font-black text-[#1d3a28] font-mono mt-1">
                Rp {totalNet.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Tur Selesai / Antrean</span>
              <p className="text-2xl font-black text-stone-900 mt-1">
                {completedTours} Selesai • {pendingCount} Baru
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-stone-300 p-3">
            <span className="font-mono text-[11px] font-bold uppercase text-stone-700">
              {"// Visualisasi Pendapatan Pemandu"}
            </span>
            <div className="flex border border-stone-300">
              <button
                type="button"
                onClick={() => setChartGranularity("month")}
                className={`px-3 min-h-[40px] font-mono text-[11px] font-bold uppercase cursor-pointer ${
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
                className={`px-3 min-h-[40px] font-mono text-[11px] font-bold uppercase cursor-pointer ${
                  chartGranularity === "week"
                    ? "bg-[#1d3a28] text-white"
                    : "bg-[#f4f2eb] text-stone-700"
                }`}
              >
                Per Minggu
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <AnalyticsChart
              title={`Tren Pendapatan Tur (${chartGranularity === "month" ? "Per Bulan" : "Per Minggu"})`}
              subtitle="Pendapatan kotor & bersih (90%) dari tur terbayar / selesai"
              data={guideTimeChart}
              variant="line"
            />
            <AnalyticsChart
              title="Statistik Pendapatan Per Spot Wisata"
              subtitle="Performa masing-masing spot wisata yang dikuasai"
              data={guideSpotChart}
              variant="bar"
              emptyMessage="Belum ada tarif spot atau transaksi tur terdaftar."
            />
          </div>

          <div className="bg-white border border-stone-300 p-5 space-y-3 text-xs">
            <h3 className="font-mono font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
              Rincian Pendapatan Per Spot Wisata
            </h3>
            {spotRates.length === 0 ? (
              <p className="font-mono text-stone-500">Belum ada tarif spot terdaftar.</p>
            ) : (
              spotRates.map((sr) => {
                const spotReqs = paidOrCompleted.filter((r) => r.selectedDestination === sr.spot);
                const spotGross = spotReqs.reduce((s, r) => s + Number(r.price || 0), 0);
                const split = splitPlatformRevenue(spotGross);
                return (
                  <div key={sr.spot} className="p-3 bg-[#f4f2eb] border border-stone-200 flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                    <div>
                      <p className="font-bold text-stone-900">{sr.spot}</p>
                      <p className="font-mono text-[11px] text-stone-600">
                        Tarif: Rp {Number(sr.price).toLocaleString("id-ID")} • {spotReqs.length} tur terbayar
                      </p>
                    </div>
                    <div className="font-mono text-[11px] flex flex-wrap gap-3">
                      <span>Kotor: Rp {split.gross.toLocaleString("id-ID")}</span>
                      <strong className="text-[#1d3a28]">Bersih: Rp {split.netAmount.toLocaleString("id-ID")}</strong>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {activeNav === "permintaan" && (
        <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4">
          <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28] border-b border-stone-200 pb-3 flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#c5922e]" /> Permintaan Dampingan Klien (Real-Time)
          </h3>

          {guideRequests.length === 0 ? (
            <p className="text-xs text-stone-500 font-mono py-2">Belum ada permintaan masuk dari klien.</p>
          ) : (
            guideRequests.map((req) => {
              const normalized = normalizeGuideRequestStatus(req.status);
              const overdueDays =
                normalized === GUIDE_REQUEST_STATUS.PAID ? getDaysOverdue(req.tourDate) : 0;

              return (
                <div key={req.id} className="p-4 bg-[#f4f2eb] border border-stone-300 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                    <div>
                      <p className="font-bold text-sm text-stone-900">Klien: {req.clientName} ({req.id})</p>
                      <p className="text-stone-600 font-mono">
                        Destinasi: <strong>{req.selectedDestination}</strong> • Tanggal: <strong>{req.tourDate}</strong> • Tarif: Rp {req.price.toLocaleString("id-ID")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {overdueDays > 0 && (
                        <span className="px-2 py-0.5 bg-rose-600 text-white font-mono text-[10px] font-bold uppercase">
                          LEWAT BATAS {overdueDays} HARI
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 bg-stone-200 text-stone-800 font-mono text-[10px] font-bold uppercase">
                        {GUIDE_REQUEST_STATUS_LABEL[normalized]}
                      </span>
                    </div>
                  </div>

                  {req.questionnaire && (
                    <div className="bg-white p-2.5 border border-stone-200 text-[11px]">
                      <strong>Kuesioner Klien:</strong> Peserta: {req.questionnaire.participants || "-"} • Titik Kumpul: {req.questionnaire.pickupPoint || "-"}
                      {req.questionnaire.notes ? ` • Catatan: ${req.questionnaire.notes}` : ""}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {normalized === GUIDE_REQUEST_STATUS.PENDING && (
                      <>
                        <button
                          onClick={async () => {
                            const res = await runGuideAction({ action: "approve", requestId: req.id });
                            showToast(res.message || "Disetujui!", res.success ? "success" : "error");
                          }}
                          className="px-3.5 py-2 bg-[#1d3a28] text-white font-bold text-xs uppercase flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Setujui
                        </button>
                        <button
                          onClick={async () => {
                            const res = await runGuideAction({ action: "reject", requestId: req.id });
                            showToast(res.message || "Ditolak", "info");
                          }}
                          className="px-3.5 py-2 bg-rose-600 text-white font-bold text-xs uppercase flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Tolak
                        </button>
                      </>
                    )}
                    {normalized === GUIDE_REQUEST_STATUS.PAID && (
                      <>
                        <Link href={`/chat/${req.id}`} className="px-4 py-2 bg-[#1d3a28] text-white font-bold text-xs uppercase flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5" /> Buka Room Chat
                        </Link>
                        <button
                          onClick={async () => {
                            const res = await runGuideAction({ action: "complete", requestId: req.id });
                            if (res.success) setCompletedTours((c) => c + 1);
                            showToast(res.message || "Tur selesai!", res.success ? "success" : "error");
                          }}
                          className="px-3.5 py-2 bg-stone-900 text-white font-bold text-xs uppercase flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Selesaikan Tur
                        </button>
                      </>
                    )}
                    {normalized === GUIDE_REQUEST_STATUS.COMPLETED && (
                      <Link href={`/chat/${req.id}`} className="px-4 py-2 bg-white border border-stone-400 text-stone-700 font-bold text-xs uppercase flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" /> Riwayat Chat
                      </Link>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {activeNav === "tarif" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-stone-300 p-5 space-y-4 h-fit text-xs">
            <h3 className="font-mono font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
              {editingSpotName ? `Edit Tarif: ${editingSpotName}` : "Tambah / Atur Tarif per Spot (1 Spot = 1 Harga)"}
            </h3>
            <p className="text-[11px] text-stone-600">
              Daftar spot di bawah ini otomatis diambil dari <strong>Spot Wisata yang Dikuasai</strong> pada tab <strong>Profil & Keahlian</strong>.
            </p>
            <form onSubmit={handleSaveSpotRate} className="space-y-3">
              <div>
                <label className="block font-bold mb-1">Pilih Spot Wisata yang Dikuasai</label>
                <select
                  disabled={!!editingSpotName}
                  value={editingSpotName || formSpot || masteredSpots[0] || ""}
                  onChange={(e) => setFormSpot(e.target.value)}
                  className="w-full p-2.5 bg-[#f4f2eb] border border-stone-300 font-bold disabled:opacity-60"
                >
                  {masteredSpots.map((sp) => (
                    <option key={sp} value={sp}>{sp}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Tarif Pemandu untuk Spot Ini (Rp)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  required
                  value={formSpotPrice}
                  onChange={(e) => setFormSpotPrice(e.target.value.replace(/\D/g, ""))}
                  className="w-full p-2.5 min-h-[42px] bg-white border border-stone-300 font-mono"
                />
              </div>
              <div className="flex gap-2">
                {editingSpotName && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSpotName(null);
                      setFormSpotPrice("150000");
                    }}
                    className="px-4 min-h-[42px] border border-stone-400 font-mono font-bold uppercase cursor-pointer"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 min-h-[42px] bg-[#1d3a28] text-white font-mono text-[clamp(0.7rem,1.1vw,0.8rem)] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> {editingSpotName ? "Update Tarif" : "Simpan Tarif Spot"}
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-stone-300 p-5 space-y-3 text-xs">
            <h3 className="font-mono font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
              Daftar Tarif Spot Aktif ({spotRates.length})
            </h3>
            {spotRates.length === 0 ? (
              <p className="font-mono text-stone-500 py-4">Belum ada tarif spot. Tambahkan di formulir sebelah.</p>
            ) : (
              spotRates.map((sr) => (
                <div key={sr.spot} className="p-3.5 bg-[#f4f2eb] border border-stone-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <p className="font-bold text-sm text-stone-900">{sr.spot}</p>
                    <p className="font-mono text-[#1d3a28] font-bold">
                      Rp {Number(sr.price).toLocaleString("id-ID")} (Bersih 90%: Rp {splitPlatformRevenue(Number(sr.price)).netAmount.toLocaleString("id-ID")})
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setEditingSpotName(sr.spot);
                        setFormSpotPrice(String(sr.price));
                      }}
                      className="px-3 py-1.5 bg-white border border-stone-400 font-mono text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                    <button
                      onClick={() => void handleDeleteSpotRate(sr.spot)}
                      className="px-3 py-1.5 bg-rose-600 text-white font-mono text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Hapus
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeNav === "jadwal" && (
        <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4 max-w-2xl text-xs">
          <h3 className="font-mono font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
            Ketersediaan Per Tanggal (Blokir Tanggal Libur / Sibuk)
          </h3>
          <p className="text-stone-600">
            Tanggal yang diblokir tidak dapat diajukan oleh wisatawan pada katalog pemandu.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="date"
              min={toLocalIsoDate()}
              value={newBlockedDate}
              onChange={(e) => setNewBlockedDate(e.target.value)}
              className="flex-1 p-2.5 bg-[#f4f2eb] border border-stone-300 font-mono"
            />
            <button
              type="button"
              onClick={() => void persistBlockedDates([...blockedDates, newBlockedDate])}
              className="px-4 min-h-[42px] bg-[#1d3a28] text-white font-mono font-bold uppercase cursor-pointer"
            >
              + Tandai Tidak Tersedia
            </button>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            {blockedDates.length === 0 ? (
              <p className="font-mono text-stone-500">Semua tanggal tersedia.</p>
            ) : (
              blockedDates.map((d) => (
                <span key={d} className="px-3 py-1.5 bg-rose-50 border border-rose-300 text-rose-800 font-mono font-bold flex items-center gap-2">
                  {d}
                  <button
                    type="button"
                    onClick={() => void persistBlockedDates(blockedDates.filter((x) => x !== d))}
                    className="hover:text-rose-950 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>
      )}

      {activeNav === "profil" && (
        <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4 max-w-2xl text-xs">
          <h3 className="font-bold font-mono uppercase tracking-wider text-[#1d3a28] border-b border-stone-200 pb-3">
            Profil & Keahlian Pemandu (Terpisah dari Tarif & Jadwal)
          </h3>
          <form onSubmit={handleSaveProfileOnly} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Bahasa yang Dikuasai</label>
                <input type="text" required value={languages} onChange={(e) => setLanguages(e.target.value)} className="w-full p-2.5 border border-stone-300" />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Pengalaman (Tahun)</label>
                <input type="text" inputMode="numeric" pattern="[0-9]*" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value.replace(/\D/g, "").slice(0, 2))} className="w-full p-2.5 min-h-[42px] border border-stone-300 font-mono" />
              </div>
            </div>
            <div>
              <label className="block font-bold text-stone-700 mb-1">Sertifikasi / Lisensi (Opsional)</label>
              <input type="text" value={certification} onChange={(e) => setCertification(e.target.value)} placeholder="Mis. HPI Maluku Utara / Sertifikat Selam" className="w-full p-2.5 border border-stone-300" />
            </div>
            <div>
              <label className="block font-bold text-stone-700 mb-1">Pengalaman & Bio Pemandu</label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ceritakan pengalaman rute dan keahlian Anda..." className="w-full p-2.5 border border-stone-300" rows={3} />
            </div>
            <div>
              <label className="block font-bold text-stone-700 mb-2">
                Spot Wisata yang Dikuasai (Spot ini yang akan muncul di tab CRUD Tarif)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#f4f2eb] p-3 border border-stone-300">
                {AVAILABLE_SPOTS.map((spot) => {
                  const checked = masteredSpots.includes(spot);
                  return (
                    <label key={spot} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setMasteredSpots((prev) =>
                            checked ? prev.filter((s) => s !== spot) : [...prev, spot]
                          )
                        }
                        className="accent-[#1d3a28]"
                      />
                      <span>{spot}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <button type="submit" disabled={isSaving} className="w-full min-h-[44px] py-3 bg-[#1d3a28] hover:bg-[#152a1b] text-white font-bold text-[clamp(0.75rem,1.1vw,0.85rem)] uppercase tracking-wider mt-2 disabled:opacity-50 cursor-pointer">
              {isSaving ? "Menyimpan..." : "Simpan Profil Pemandu"}
            </button>
          </form>
        </div>
      )}

      <Toast message={toastMsg} type={toastType} isVisible={isToastVisible} onClose={() => setIsToastVisible(false)} />
    </RolePortalShell>
  );
}
