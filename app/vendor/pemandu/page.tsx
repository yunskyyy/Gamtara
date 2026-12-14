"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/features/landing/navbar";
import { useBooking } from "@/lib/context/booking-context";
import { useAuth } from "@/lib/context/auth-context";
import { MessageSquare, Check, X, Compass, ShieldAlert, Settings, Clock, CheckCircle2 } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Toast, ToastType } from "@/components/ui/toast";
import {
  ACCOUNT_STATUS,
  GUIDE_REQUEST_STATUS,
  GUIDE_REQUEST_STATUS_LABEL,
  USER_ROLE,
  normalizeGuideRequestStatus,
} from "@/lib/constants/domain";

export default function PemanduDashboardPage() {
  const router = useRouter();
  const { user, isLoaded } = useAuth();
  const { guideRequests, updateGuideStatus, refreshBookings } = useBooking();
  const [activeTab, setActiveTab] = React.useState<"permintaan" | "profil">("permintaan");

  const [rate, setRate] = React.useState("150000");
  const [languages, setLanguages] = React.useState("Bahasa Indonesia");
  const [specialty, setSpecialty] = React.useState("Pantai Sulamadaha");
  const [availability, setAvailability] = React.useState<"available" | "busy">("available");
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
        setRate(String(data.rate_per_day || 150000));
        setLanguages(data.languages || "Bahasa Indonesia");
        setSpecialty(data.specialty_spots?.[0] || "Pantai Sulamadaha");
        setAvailability(data.availability_status === "busy" ? "busy" : "available");
      }
      refreshBookings();
    }
    if (isLoaded && user) loadGuideProfile();
  }, [isLoaded, user, refreshBookings]);

  if (isLoaded && (!user || user.role !== USER_ROLE.GUIDE)) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-32 px-4 text-center text-stone-900">
        <Navbar />
        <div className="max-w-md mx-auto bg-white p-8 rounded-none border border-stone-300 shadow-lg mt-12 space-y-4">
          <ShieldAlert className="w-12 h-12 text-rose-600 mx-auto" />
          <h2 className="text-2xl font-extrabold">Akses Ditolak</h2>
          <p className="text-xs text-stone-600">Halaman ini khusus untuk Mitra Pemandu Wisata.</p>
          <button onClick={() => router.push("/")} className="bg-[#1d3a28] text-white px-6 py-2.5 rounded-none font-bold text-xs uppercase tracking-wider cursor-pointer">Kembali ke Beranda</button>
        </div>
      </main>
    );
  }

  if (isLoaded && user && user.status !== ACCOUNT_STATUS.ACTIVE) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-32 px-4 text-center text-stone-900">
        <Navbar />
        <div className="max-w-md mx-auto bg-white p-8 rounded-none border border-stone-300 shadow-lg mt-12 space-y-4">
          <Clock className="w-12 h-12 text-[#c5922e] mx-auto" />
          <h2 className="text-2xl font-extrabold">
            {user.status === ACCOUNT_STATUS.PENDING_APPROVAL
              ? "Menunggu Verifikasi Admin"
              : "Akun Ditangguhkan"}
          </h2>
          <p className="text-xs text-stone-600">
            {user.status === ACCOUNT_STATUS.PENDING_APPROVAL
              ? "Pendaftaran Pemandu Wisata Anda sedang ditinjau oleh SuperAdmin GAMTARA."
              : "Akun pemandu Anda saat ini sedang ditangguhkan oleh SuperAdmin."}
          </p>
          <button onClick={() => router.push("/")} className="bg-[#1d3a28] text-white px-6 py-2.5 rounded-none font-bold text-xs uppercase tracking-wider cursor-pointer">Kembali ke Beranda</button>
        </div>
      </main>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !user?.id) {
      showToast("Koneksi Supabase belum diatur.", "error");
      return;
    }
    setIsSaving(true);

    const { error } = await supabase
      .from("guide_profiles")
      .upsert(
        [
          {
            profile_id: user.id,
            rate_per_day: Number(rate),
            languages,
            specialty_spots: [specialty],
            availability_status: availability,
          },
        ],
        { onConflict: "profile_id" }
      );

    if (error) {
      showToast("Gagal memperbarui profil: " + error.message, "error");
    } else {
      showToast("Profil Pemandu berhasil diperbarui!", "success");
    }
    setIsSaving(false);
  };

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-32 pb-32 px-4 sm:px-10 text-stone-900 font-sans">
      <Navbar />
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-stone-300 pb-6 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <span className="font-mono text-xs text-[#1d3a28] font-bold uppercase">// DASHBOARD OPERASIONAL PEMANDU WISATA</span>
            <h1 className="text-4xl font-extrabold tracking-tight mt-1">Portal Pemandu Wisata</h1>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setActiveTab("permintaan")} className={`px-4 py-2 font-mono text-xs font-bold uppercase rounded-none border cursor-pointer ${activeTab === "permintaan" ? "bg-[#1d3a28] text-white border-[#1d3a28]" : "bg-white text-stone-700 border-stone-300"}`}>Permintaan Masuk</button>
            <button onClick={() => setActiveTab("profil")} className={`px-4 py-2 font-mono text-xs font-bold uppercase rounded-none border cursor-pointer ${activeTab === "profil" ? "bg-[#1d3a28] text-white border-[#1d3a28]" : "bg-white text-stone-700 border-stone-300"}`}>Kelola Profil</button>
          </div>
        </div>

        {activeTab === "permintaan" && (
          <div className="bg-white border border-stone-300 rounded-none p-6 space-y-4">
            <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28] border-b border-stone-200 pb-3 flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#c5922e]" /> // DAFTAR PERMINTAAN DAMPINGAN KLIEN
            </h3>

            {guideRequests.length === 0 ? (
              <p className="text-xs text-stone-500 font-mono py-2">Belum ada permintaan masuk dari klien.</p>
            ) : (
              guideRequests.map((req) => {
                const normalized = normalizeGuideRequestStatus(req.status);
                return (
                  <div key={req.id} className="p-4 bg-[#f4f2eb] border border-stone-300 rounded-none flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-xs">
                    <div>
                      <p className="font-bold text-sm text-stone-900">Klien: {req.clientName}</p>
                      <p className="text-stone-600 font-mono">Destinasi: {req.selectedDestination} • Jadwal: {req.tourDate}</p>
                      <span className="inline-block mt-1 px-2.5 py-0.5 bg-stone-200 text-stone-800 font-mono text-[10px] font-bold uppercase">
                        STATUS: {GUIDE_REQUEST_STATUS_LABEL[normalized]}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {normalized === GUIDE_REQUEST_STATUS.PENDING && (
                        <>
                          <button onClick={() => updateGuideStatus(req.id, GUIDE_REQUEST_STATUS.APPROVED)} className="px-3.5 py-2 bg-[#1d3a28] text-white rounded-none font-bold text-xs uppercase flex items-center gap-1 cursor-pointer">
                            <Check className="w-3.5 h-3.5" /> Setujui
                          </button>
                          <button onClick={() => updateGuideStatus(req.id, GUIDE_REQUEST_STATUS.REJECTED)} className="px-3.5 py-2 bg-rose-600 text-white rounded-none font-bold text-xs uppercase flex items-center gap-1 cursor-pointer">
                            <X className="w-3.5 h-3.5" /> Tolak
                          </button>
                        </>
                      )}
                      {normalized === GUIDE_REQUEST_STATUS.PAID && (
                        <>
                          <Link href={`/chat/${req.id}`} className="px-4 py-2 bg-[#1d3a28] text-white rounded-none font-bold text-xs uppercase flex items-center gap-1.5">
                            <MessageSquare className="w-3.5 h-3.5" /> Buka Room Chat Klien
                          </Link>
                          <button onClick={() => updateGuideStatus(req.id, GUIDE_REQUEST_STATUS.COMPLETED)} className="px-3.5 py-2 bg-stone-900 text-white rounded-none font-bold text-xs uppercase flex items-center gap-1 cursor-pointer">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Selesaikan Tur
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === "profil" && (
          <div className="bg-white border border-stone-300 rounded-none p-6 space-y-4 max-w-xl">
            <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28] border-b border-stone-200 pb-3 flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#c5922e]" /> // KELOLA PROFIL PEMANDU
            </h3>
            <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
              <div><label className="block font-bold text-stone-700 mb-1">Tarif Harian (Rp)</label><input type="number" required value={rate} onChange={(e) => setRate(e.target.value)} className="w-full p-2.5 border border-stone-300 rounded-none" /></div>
              <div><label className="block font-bold text-stone-700 mb-1">Bahasa yang Dikuasai</label><input type="text" required value={languages} onChange={(e) => setLanguages(e.target.value)} placeholder="Contoh: Indonesia, English" className="w-full p-2.5 border border-stone-300 rounded-none" /></div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Spesialisasi Destinasi Utama</label>
                <select value={specialty} onChange={(e) => setSpecialty(e.target.value)} className="w-full p-2.5 border border-stone-300 rounded-none">
                  <option value="Pantai Sulamadaha">Pantai Sulamadaha</option>
                  <option value="Gunung Gamalama">Gunung Gamalama</option>
                  <option value="Pulau Maitara">Pulau Maitara</option>
                  <option value="Danau Tolire Unik">Danau Tolire Unik</option>
                  <option value="Benteng Tolukko">Benteng Tolukko</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Status Ketersediaan</label>
                <select value={availability} onChange={(e) => setAvailability(e.target.value as "available" | "busy")} className="w-full p-2.5 border border-stone-300 rounded-none">
                  <option value="available">Tersedia</option>
                  <option value="busy">Sibuk</option>
                </select>
              </div>
              <button type="submit" disabled={isSaving} className="w-full py-3 bg-[#1d3a28] hover:bg-[#152a1b] text-white font-bold uppercase tracking-wider rounded-none mt-4 disabled:opacity-50 cursor-pointer">
                {isSaving ? "Menyimpan..." : "Simpan Perubahan Profil"}
              </button>
            </form>
          </div>
        )}
      </div>
      <Toast message={toastMsg} type={toastType} isVisible={isToastVisible} onClose={() => setIsToastVisible(false)} />
    </main>
  );
}
