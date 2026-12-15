"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Compass,
  Settings,
  MessageSquare,
  Check,
  X,
  ShieldAlert,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { useBooking } from "@/lib/context/booking-context";
import { useAuth } from "@/lib/context/auth-context";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Toast, ToastType } from "@/components/ui/toast";
import { RolePortalShell, type PortalNavItem } from "@/components/layout/role-portal-shell";
import {
  ACCOUNT_STATUS,
  GUIDE_REQUEST_STATUS,
  GUIDE_REQUEST_STATUS_LABEL,
  USER_ROLE,
  normalizeGuideRequestStatus,
} from "@/lib/constants/domain";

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
  const { guideRequests, updateGuideStatus, refreshBookings } = useBooking();
  const [activeNav, setActiveNav] = React.useState("overview");

  const [rate, setRate] = React.useState("0");
  const [languages, setLanguages] = React.useState("Bahasa Indonesia");
  const [description, setDescription] = React.useState("");
  const [selectedSpots, setSelectedSpots] = React.useState<string[]>(["Pantai Sulamadaha"]);
  const [availability, setAvailability] = React.useState<"available" | "busy">("available");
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
        setRate(String(data.rate_per_day ?? 0));
        setLanguages(data.languages || "Bahasa Indonesia");
        setDescription(data.description || "");
        setSelectedSpots(
          Array.isArray(data.specialty_spots) && data.specialty_spots.length > 0
            ? data.specialty_spots
            : ["Pantai Sulamadaha"]
        );
        setAvailability(data.availability_status === "busy" ? "busy" : "available");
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
  const activeTours = guideRequests.filter(
    (r) => normalizeGuideRequestStatus(r.status) === GUIDE_REQUEST_STATUS.PAID
  );
  const completedFromReqs = guideRequests.filter(
    (r) => normalizeGuideRequestStatus(r.status) === GUIDE_REQUEST_STATUS.COMPLETED
  );
  const totalRevenue = [...activeTours, ...completedFromReqs].reduce(
    (sum, r) => sum + Number(r.price || 0),
    0
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericRate = Number(rate);
    if (Number.isNaN(numericRate) || numericRate < 50000) {
      showToast("Atur tarif harian minimal Rp 50.000 agar muncul di katalog wisatawan.", "error");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !user?.id) {
      showToast("Koneksi Supabase belum diatur.", "error");
      return;
    }
    setIsSaving(true);

    const { error } = await supabase.from("guide_profiles").upsert(
      [
        {
          profile_id: user.id,
          rate_per_day: numericRate,
          languages,
          description,
          specialty_spots: selectedSpots.length > 0 ? selectedSpots : ["Pantai Sulamadaha"],
          availability_status: availability,
        },
      ],
      { onConflict: "profile_id" }
    );

    if (error) {
      showToast("Gagal memperbarui profil: " + error.message, "error");
    } else {
      showToast("Profil & Tarif Pemandu berhasil disimpan!", "success");
    }
    setIsSaving(false);
  };

  const handleFinishTour = async (requestId: string) => {
    await updateGuideStatus(requestId, GUIDE_REQUEST_STATUS.COMPLETED);
    const supabase = getSupabaseBrowserClient();
    if (supabase && user?.id) {
      const nextCompleted = completedTours + 1;
      setCompletedTours(nextCompleted);
      await supabase
        .from("guide_profiles")
        .update({ completed_tours: nextCompleted })
        .eq("profile_id", user.id);
    }
    showToast("Tur ditandai selesai!", "success");
  };

  const navItems: PortalNavItem[] = [
    { id: "overview", label: "Statistik Pemandu", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "permintaan", label: "Permintaan Wisata", icon: <Compass className="w-4 h-4" />, badge: pendingCount },
    { id: "profil", label: "Tarif & Spesialisasi", icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <RolePortalShell
      portalTitle="Portal Pemandu Wisata"
      roleLabel="PEMANDU WISATA"
      navItems={navItems}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
    >
      {Number(rate) <= 0 && (
        <div className="mb-6 p-4 bg-amber-100 border border-amber-400 text-amber-900 text-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <strong>Profil Tarif Belum Diatur:</strong> Anda belum mengatur tarif jasa harian. Atur tarif di tab <strong>Tarif & Spesialisasi</strong> agar profil Anda tampil di katalog wisatawan.
          </div>
          <button
            onClick={() => setActiveNav("profil")}
            className="px-3.5 py-2 bg-[#1d3a28] text-white font-mono text-[10px] font-bold uppercase shrink-0 cursor-pointer"
          >
            Atur Tarif Sekarang
          </button>
        </div>
      )}

      {activeNav === "overview" && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-stone-300 p-5">
            <span className="font-mono text-[10px] text-stone-500 uppercase">Estimasi Pendapatan</span>
            <p className="text-2xl font-black text-[#1d3a28] font-mono mt-1">
              Rp {totalRevenue.toLocaleString("id-ID")}
            </p>
          </div>
          <div className="bg-white border border-stone-300 p-5">
            <span className="font-mono text-[10px] text-stone-500 uppercase">Permintaan Baru</span>
            <p className="text-3xl font-black text-[#c5922e] mt-1">{pendingCount}</p>
          </div>
          <div className="bg-white border border-stone-300 p-5">
            <span className="font-mono text-[10px] text-stone-500 uppercase">Tur Aktif</span>
            <p className="text-3xl font-black text-stone-900 mt-1">{activeTours.length}</p>
          </div>
          <div className="bg-white border border-stone-300 p-5">
            <span className="font-mono text-[10px] text-stone-500 uppercase">Tur Selesai</span>
            <p className="text-3xl font-black text-stone-900 mt-1">
              {Math.max(completedTours, completedFromReqs.length)}
            </p>
          </div>
        </div>
      )}

      {activeNav === "permintaan" && (
        <div className="bg-white border border-stone-300 p-6 space-y-4">
          <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28] border-b border-stone-200 pb-3 flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#c5922e]" /> Daftar Permintaan Dampingan Klien (Real-Time)
          </h3>

          {guideRequests.length === 0 ? (
            <p className="text-xs text-stone-500 font-mono py-2">Belum ada permintaan masuk dari klien.</p>
          ) : (
            guideRequests.map((req) => {
              const normalized = normalizeGuideRequestStatus(req.status);
              return (
                <div key={req.id} className="p-4 bg-[#f4f2eb] border border-stone-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-xs">
                  <div>
                    <p className="font-bold text-sm text-stone-900">Klien: {req.clientName}</p>
                    <p className="text-stone-600 font-mono">
                      Destinasi: {req.selectedDestination} • Jadwal: {req.tourDate} • Tarif: Rp {req.price.toLocaleString("id-ID")}
                    </p>
                    <span className="inline-block mt-1 px-2.5 py-0.5 bg-stone-200 text-stone-800 font-mono text-[10px] font-bold uppercase">
                      STATUS: {GUIDE_REQUEST_STATUS_LABEL[normalized]}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {normalized === GUIDE_REQUEST_STATUS.PENDING && (
                      <>
                        <button onClick={() => updateGuideStatus(req.id, GUIDE_REQUEST_STATUS.APPROVED)} className="px-3.5 py-2 bg-[#1d3a28] text-white font-bold text-xs uppercase flex items-center gap-1 cursor-pointer">
                          <Check className="w-3.5 h-3.5" /> Setujui
                        </button>
                        <button onClick={() => updateGuideStatus(req.id, GUIDE_REQUEST_STATUS.REJECTED)} className="px-3.5 py-2 bg-rose-600 text-white font-bold text-xs uppercase flex items-center gap-1 cursor-pointer">
                          <X className="w-3.5 h-3.5" /> Tolak
                        </button>
                      </>
                    )}
                    {normalized === GUIDE_REQUEST_STATUS.PAID && (
                      <>
                        <Link href={`/chat/${req.id}`} className="px-4 py-2 bg-[#1d3a28] text-white font-bold text-xs uppercase flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5" /> Buka Room Chat
                        </Link>
                        <button onClick={() => handleFinishTour(req.id)} className="px-3.5 py-2 bg-stone-900 text-white font-bold text-xs uppercase flex items-center gap-1 cursor-pointer">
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

      {activeNav === "profil" && (
        <div className="bg-white border border-stone-300 p-6 space-y-4 max-w-2xl">
          <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28] border-b border-stone-200 pb-3 flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#c5922e]" /> Kelola Profil, Tarif, & Spot Spesialisasi
          </h3>
          <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Tarif Harian (Rp)</label>
                <input type="number" min={50000} required value={rate} onChange={(e) => setRate(e.target.value)} className="w-full p-2.5 border border-stone-300" />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Status Ketersediaan</label>
                <select value={availability} onChange={(e) => setAvailability(e.target.value as "available" | "busy")} className="w-full p-2.5 border border-stone-300">
                  <option value="available">Tersedia</option>
                  <option value="busy">Sibuk</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-bold text-stone-700 mb-1">Bahasa yang Dikuasai</label>
              <input type="text" required value={languages} onChange={(e) => setLanguages(e.target.value)} placeholder="Contoh: Bahasa Indonesia, English" className="w-full p-2.5 border border-stone-300" />
            </div>
            <div>
              <label className="block font-bold text-stone-700 mb-1">Bio / Pengalaman Pemandu</label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ceritakan keahlian rute, sertifikasi, atau pengalaman Anda..." className="w-full p-2.5 border border-stone-300" rows={3} />
            </div>
            <div>
              <label className="block font-bold text-stone-700 mb-2">Spot Wisata yang Dikuasai</label>
              <div className="grid grid-cols-2 gap-2 bg-[#f4f2eb] p-3 border border-stone-300">
                {AVAILABLE_SPOTS.map((spot) => {
                  const checked = selectedSpots.includes(spot);
                  return (
                    <label key={spot} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedSpots((prev) =>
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
            <button type="submit" disabled={isSaving} className="w-full py-3 bg-[#1d3a28] hover:bg-[#152a1b] text-white font-bold uppercase tracking-wider mt-4 disabled:opacity-50 cursor-pointer">
              {isSaving ? "Menyimpan..." : "Simpan Profil Pemandu"}
            </button>
          </form>
        </div>
      )}

      <Toast message={toastMsg} type={toastType} isVisible={isToastVisible} onClose={() => setIsToastVisible(false)} />
    </RolePortalShell>
  );
}
