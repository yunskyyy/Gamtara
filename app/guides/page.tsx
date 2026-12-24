"use client";

import * as React from "react";
import Link from "next/link";
import { Navbar } from "@/components/features/landing/navbar";
import { FloatingCartBar } from "@/components/ui/floating-cart-bar";
import { useBooking } from "@/lib/context/booking-context";
import { useAuth } from "@/lib/context/auth-context";
import { useTourism, type GuideItem } from "@/lib/context/tourism-context";
import { MediaPreviewModal, type PreviewData } from "@/components/ui/media-preview-modal";
import { AuthPromptModal } from "@/components/ui/auth-prompt-modal";
import { AuthModal } from "@/components/features/auth/auth-modal";
import { useFeedback } from "@/lib/context/feedback-context";
import { USER_ROLE } from "@/lib/constants/domain";
import { toLocalIsoDate } from "@/lib/utils/schedule-utils";
import {
  CheckCircle2,
  Clock,
  MapPin,
  Send,
  Eye,
  ListOrdered,
  Calendar,
  Award,
} from "lucide-react";

const specialtySpots = [
  "Semua Tempat",
  "Pantai Sulamadaha",
  "Gunung Gamalama",
  "Pulau Maitara & Tidore",
  "Danau Tolire Unik",
  "Benteng Tolukko",
  "Batu Angus",
  "Danau Ngade",
];

export default function GuidesCatalogPage() {
  const { user } = useAuth();
  const { guideRequests, createGuideRequest } = useBooking();
  const { guides, isLoading } = useTourism();
  const { notify } = useFeedback();
  const [selectedSpot, setSelectedSpot] = React.useState("Semua Tempat");
  const [previewData, setPreviewData] = React.useState<PreviewData | null>(null);
  const [requestTargetGuide, setRequestTargetGuide] = React.useState<GuideItem | null>(null);

  const [chosenSpot, setChosenSpot] = React.useState<string>("");
  const [chosenDate, setChosenDate] = React.useState<string>(toLocalIsoDate());
  const [participants, setParticipants] = React.useState("2");
  const [pickupPoint, setPickupPoint] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [isPromptOpen, setIsPromptOpen] = React.useState(false);
  const [isAuthOpen, setIsAuthOpen] = React.useState(false);

  const filtered = guides.filter(
    (g) =>
      g.price > 0 &&
      (selectedSpot === "Semua Tempat" || g.specialtySpots.includes(selectedSpot))
  );

  const handleOpenRequest = (guide: GuideItem) => {
    if (!user) {
      setIsPromptOpen(true);
      return;
    }
    if (user.role !== USER_ROLE.CUSTOMER) {
      notify("Hanya akun Wisatawan yang dapat memesan pemandu wisata.", "info");
      return;
    }
    setRequestTargetGuide(guide);
    setChosenSpot(guide.specialtySpots[0] || "Pantai Sulamadaha");
    setChosenDate(toLocalIsoDate());
  };

  const getSpotPrice = (guide: GuideItem, spot: string) => {
    const matched = guide.spotRates?.find((sr) => sr.spot === spot);
    return matched ? Number(matched.price) : guide.price;
  };

  const handleConfirmRequest = async () => {
    if (!requestTargetGuide || !chosenSpot || !chosenDate) return;
    if (requestTargetGuide.blockedDates?.includes(chosenDate)) {
      notify(`Tanggal ${chosenDate} sedang diblokir oleh pemandu. Pilih tanggal lain.`, "error");
      return;
    }
    const countNum = Math.max(1, Number(participants.replace(/\D/g, "")) || 1);
    setIsSubmitting(true);
    const priceForSpot = getSpotPrice(requestTargetGuide, chosenSpot);
    const res = await createGuideRequest(
      {
        id: requestTargetGuide.id,
        name: requestTargetGuide.name,
        price: priceForSpot,
        avatar: requestTargetGuide.avatar,
      },
      chosenSpot,
      user?.name || "Wisatawan",
      chosenDate,
      { participants: `${countNum} Orang`, pickupPoint, notes }
    );
    setIsSubmitting(false);

    if (!res.success) {
      notify(res.message || "Gagal mengirim pengajuan.", "error");
      return;
    }
    notify("Permintaan pemandu terkirim! Silakan pantau persetujuan & pembayaran di halaman Permintaan & Tiket.", "success");
    setRequestTargetGuide(null);
    setNotes("");
  };

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-24 sm:pt-32 pb-32 px-4 sm:px-8 lg:px-10 text-stone-900 font-sans overflow-x-hidden">
      <Navbar />
      <FloatingCartBar />

      <div className="max-w-6xl mx-auto">
        <div className="border-b border-stone-300 pb-6 mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <span className="font-mono text-xs text-[#1d3a28] font-bold uppercase">{"// KATALOG PEMANDU WISATA"}</span>
            <h1 className="text-[clamp(1.75rem,3.5vw,2.5rem)] font-extrabold tracking-tight mt-1">Dampingi Perjalananmu di Ternate</h1>
          </div>
          {user?.role === USER_ROLE.CUSTOMER && (
            <Link
              href="/profile"
              className="px-4 py-2.5 bg-transparent border border-stone-800 text-stone-900 hover:bg-stone-200 font-mono text-xs uppercase font-bold tracking-wider flex items-center gap-2 transition-colors rounded-none shrink-0"
            >
              <ListOrdered className="w-4 h-4 text-[#c5922e]" />
              <span>Cek Status Permintaan ({guideRequests.length})</span>
            </Link>
          )}
        </div>

        <div className="flex flex-wrap gap-2 pb-6 text-xs font-semibold">
          {specialtySpots.map((spot) => (
            <button
              key={spot}
              onClick={() => setSelectedSpot(spot)}
              className={`px-3.5 py-2 rounded-none uppercase tracking-wider transition-colors cursor-pointer border ${
                selectedSpot === spot
                  ? "bg-[#1d3a28] text-white border-[#1d3a28]"
                  : "bg-white text-stone-700 border-stone-300 hover:bg-stone-100"
              }`}
            >
              {spot}
            </button>
          ))}
        </div>

        {isLoading ? (
          <p className="text-center py-10 font-mono text-stone-500">Memuat data dari Supabase...</p>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 bg-white border border-stone-300 p-6">
            <p className="font-mono text-xs text-stone-600">
              Belum ada pemandu aktif dengan tarif spot terdaftar untuk destinasi ini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((guide) => {
              const isAvailable = guide.status === "Tersedia" || guide.status === "available";
              const displayPrice =
                selectedSpot !== "Semua Tempat"
                  ? getSpotPrice(guide, selectedSpot)
                  : guide.price;

              return (
                <div
                  key={guide.id}
                  className="bg-white border border-stone-300 rounded-none p-5 shadow-sm hover:shadow-md transition-shadow text-center group flex flex-col justify-between"
                >
                  <div>
                    <div
                      onClick={() =>
                        setPreviewData({
                          type: "guide",
                          id: guide.id,
                          name: guide.name,
                          price: displayPrice,
                          img: guide.avatar,
                          categoryOrLang: guide.lang,
                          rating: guide.rating,
                          desc: guide.desc,
                        })
                      }
                      className="relative w-24 h-24 rounded-sm overflow-hidden mx-auto mb-3 border border-stone-200 bg-stone-100 shadow-inner cursor-pointer"
                    >
                      <img src={guide.avatar} alt={guide.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                        <Eye className="w-5 h-5" />
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-center gap-1 mb-2">
                      {(guide.spotRates && guide.spotRates.length > 0
                        ? guide.spotRates
                        : guide.specialtySpots.map((s) => ({ spot: s, price: guide.price }))
                      ).map((sr, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 bg-[#c5922e]/15 text-stone-800 border border-[#c5922e]/30 text-[10px] font-bold"
                        >
                          <MapPin className="w-2.5 h-2.5 inline mr-0.5 text-[#c5922e]" />
                          {sr.spot}: Rp {Number(sr.price).toLocaleString("id-ID")}
                        </span>
                      ))}
                    </div>

                    <h3
                      onClick={() =>
                        setPreviewData({
                          type: "guide",
                          id: guide.id,
                          name: guide.name,
                          price: displayPrice,
                          img: guide.avatar,
                          categoryOrLang: guide.lang,
                          rating: guide.rating,
                          desc: guide.desc,
                        })
                      }
                      className="font-bold text-stone-900 text-lg mb-0.5 cursor-pointer hover:text-[#1d3a28]"
                    >
                      {guide.name}
                    </h3>
                    <p className="text-stone-500 text-xs mb-1 font-medium">{guide.lang}</p>
                    {(Boolean(guide.experienceYears) || Boolean(guide.certification)) && (
                      <p className="text-[11px] text-stone-600 mb-2 flex items-center justify-center gap-1">
                        <Award className="w-3.5 h-3.5 text-[#1d3a28]" />
                        {guide.experienceYears ? `${guide.experienceYears} thn pengalaman` : ""}
                        {guide.certification ? ` • ${guide.certification}` : ""}
                      </p>
                    )}
                    <p className="text-[#1d3a28] font-bold text-sm mb-3">
                      Mulai Rp {displayPrice.toLocaleString("id-ID")}{" "}
                      <span className="text-stone-500 font-normal">/ spot</span>
                    </p>
                  </div>

                  <div>
                    <div className="pt-3 border-t border-stone-200 flex items-center justify-between text-xs text-stone-600 mb-4 font-sans">
                      <span>{guide.completedTours}x Mendampingi</span>
                      {isAvailable ? (
                        <span className="text-[#1d3a28] font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Aktif
                        </span>
                      ) : (
                        <span className="text-rose-500 font-bold flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> Sibuk
                        </span>
                      )}
                    </div>

                    <button
                      disabled={!isAvailable}
                      onClick={() => handleOpenRequest(guide)}
                      className={`w-full py-2.5 rounded-none text-xs uppercase tracking-wider font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 border ${
                        !isAvailable
                          ? "bg-stone-100 text-stone-400 border-stone-200 cursor-not-allowed"
                          : "bg-[#1d3a28] text-white border-[#1d3a28] hover:bg-[#152a1b]"
                      }`}
                    >
                      {!isAvailable ? "TIDAK TERSEDIA" : <><Send className="w-3.5 h-3.5" /> AJUKAN PENDAMPINGAN</>}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Kuesioner & Permintaan Pemandu (Sebelum Bayar) */}
      {requestTargetGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="bg-[#f4f2eb] p-6 sm:p-8 max-w-md w-full border border-stone-300 shadow-2xl space-y-4 rounded-none max-h-[90vh] overflow-y-auto">
            <div>
              <h3 className="font-extrabold text-xl text-stone-900 mb-1">Kuesioner Permintaan Pemandu</h3>
              <p className="text-xs text-stone-600">
                Pemandu <strong>{requestTargetGuide.name}</strong> akan meninjau pengajuan ini terlebih dahulu sebelum Anda melakukan pembayaran.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Pilih Destinasi (1 Spot = 1 Tarif)</label>
                <select
                  value={chosenSpot}
                  onChange={(e) => setChosenSpot(e.target.value)}
                  className="w-full p-2.5 bg-white border border-stone-300 font-bold text-stone-800"
                >
                  {requestTargetGuide.specialtySpots.map((spot) => (
                    <option key={spot} value={spot}>
                      {spot} — Rp {getSpotPrice(requestTargetGuide, spot).toLocaleString("id-ID")}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> Tanggal Pelaksanaan
                </label>
                <input
                  type="date"
                  min={toLocalIsoDate()}
                  value={chosenDate}
                  onChange={(e) => setChosenDate(e.target.value)}
                  className="w-full p-2.5 bg-white border border-stone-300 font-bold text-stone-800"
                />
                {requestTargetGuide.blockedDates && requestTargetGuide.blockedDates.length > 0 && (
                  <p className="text-[10px] text-rose-700 font-mono mt-1">
                    Tanggal libur pemandu: {requestTargetGuide.blockedDates.join(", ")}
                  </p>
                )}
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Jumlah Peserta Tur (Kuota Rombongan)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={participants}
                  onChange={(e) => setParticipants(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  placeholder="2"
                  className="w-full min-h-[42px] p-2.5 bg-white border border-stone-300 font-mono"
                />
                <p className="text-[10px] text-stone-500 mt-1">
                  Tarif dihitung per spot wisata (kuota peserta membantu pemandu menyiapkan rute & logistik).
                </p>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Titik Kumpul yang Diinginkan</label>
                <input
                  type="text"
                  placeholder="Contoh: Pelabuhan Bastiong / Hotel..."
                  value={pickupPoint}
                  onChange={(e) => setPickupPoint(e.target.value)}
                  className="w-full p-2.5 bg-white border border-stone-300"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Catatan Perjalanan</label>
                <textarea
                  rows={2}
                  placeholder="Misal: ingin snorkeling santai, butuh dokumentasi..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-2.5 bg-white border border-stone-300"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setRequestTargetGuide(null)}
                className="flex-1 min-h-[44px] py-3 bg-transparent border border-stone-800 text-stone-900 font-bold text-xs uppercase tracking-widest cursor-pointer hover:bg-stone-200"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmRequest}
                disabled={isSubmitting}
                className="flex-1 min-h-[44px] py-3 bg-[#1d3a28] text-white font-bold text-xs uppercase tracking-widest cursor-pointer hover:bg-[#152a1b] disabled:opacity-50"
              >
                {isSubmitting ? "Mengirim..." : "Kirim Pengajuan"}
              </button>
            </div>
          </div>
        </div>
      )}

      <MediaPreviewModal data={previewData} onClose={() => setPreviewData(null)} />
      <AuthPromptModal isOpen={isPromptOpen} onClose={() => setIsPromptOpen(false)} onOpenAuth={() => setIsAuthOpen(true)} actionText="meminta pemandu wisata" />
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </main>
  );
}
