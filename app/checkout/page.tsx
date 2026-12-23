"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/features/landing/navbar";
import { useBooking } from "@/lib/context/booking-context";
import { useAuth } from "@/lib/context/auth-context";
import { useTourism } from "@/lib/context/tourism-context";
import {
  Calendar,
  MapPin,
  Truck,
  Store,
  AlertTriangle,
  Send,
  Navigation,
  ClipboardCheck,
  ExternalLink,
} from "lucide-react";
import {
  calculateDistanceKm,
  TERNATE_CENTER_LAT,
  TERNATE_CENTER_LNG,
} from "@/lib/utils/geo-utils";
import { SHARED_MEETING_POINTS } from "@/lib/constants/domain";
import { toLocalIsoDate } from "@/lib/utils/schedule-utils";

export default function CheckoutPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { selectedTools, removeToolsByIds, refreshBookings } = useBooking();
  const { combos, tools } = useTourism();

  const today = toLocalIsoDate();
  const [startDate, setStartDate] = React.useState(today);
  const [endDate, setEndDate] = React.useState(today);

  const [deliveryOptions, setDeliveryOptions] = React.useState<
    Record<string, "pickup" | "delivery">
  >({});
  const [meetingPoints, setMeetingPoints] = React.useState<Record<string, string>>({});

  // Kuesioner peminjaman (wajib diisi sebelum ajukan ke pemilik)
  const [destination, setDestination] = React.useState("");
  const [participants, setParticipants] = React.useState("2");
  const [experience, setExperience] = React.useState("Berpengalaman");
  const [notes, setNotes] = React.useState("");
  const [agreedKtp, setAgreedKtp] = React.useState(false);

  const [submittingVendor, setSubmittingVendor] = React.useState<string | null>(null);
  const [userGeo, setUserGeo] = React.useState({
    lat: TERNATE_CENTER_LAT,
    lng: TERNATE_CENTER_LNG,
  });

  React.useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) =>
        setUserGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      );
    }
  }, []);

  const totalDays = React.useMemo(() => {
    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T00:00:00`);
    if (end < start) return 1;
    const diffDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays + 1;
  }, [startDate, endDate]);

  const groupedOrders = React.useMemo(() => {
    return selectedTools.reduce((acc, item) => {
      acc[item.ownerName] = acc[item.ownerName] || [];
      acc[item.ownerName].push(item);
      return acc;
    }, {} as Record<string, typeof selectedTools>);
  }, [selectedTools]);

  const handleUseMyGps = (vendorName: string) => {
    if (!navigator.geolocation) {
      alert("Browser tidak mendukung GPS.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coordsText = `GPS Saya (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)})`;
        setUserGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setMeetingPoints((prev) => ({ ...prev, [vendorName]: coordsText }));
      },
      () => alert("Izin lokasi ditolak. Pilih titik kumpul bersama dari daftar.")
    );
  };

  const handleSubmitRequest = async (vendorName: string, items: typeof selectedTools) => {
    if (!user) {
      alert("Silakan masuk terlebih dahulu.");
      return;
    }
    if (!destination.trim()) {
      alert("Isi tujuan pemakaian alat terlebih dahulu pada kuesioner.");
      return;
    }
    if (!agreedKtp) {
      alert("Centang persetujuan membawa KTP asli sebagai jaminan serah terima.");
      return;
    }

    const deliveryType = deliveryOptions[vendorName] || "pickup";
    const chosenMeetingPoint = meetingPoints[vendorName] || "";
    if (deliveryType === "delivery" && !chosenMeetingPoint.trim()) {
      alert("Pilih lokasi titik temu bersama atau gunakan GPS Anda untuk opsi diantar.");
      return;
    }

    const parsedParticipants = Math.max(1, Number(participants.replace(/\D/g, "")) || 1);

    setSubmittingVendor(vendorName);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: items[0].vendorId,
          productIds: items.map((i) => i.id),
          startDate,
          endDate,
          deliveryType,
          meetingPoint: chosenMeetingPoint,
          userLat: userGeo.lat,
          userLng: userGeo.lng,
          questionnaire: {
            destination: destination.trim(),
            participants: `${parsedParticipants} Orang`,
            experience,
            notes,
            agreedKtp,
          },
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        alert(result.message || "Gagal mengirim pengajuan sewa.");
        setSubmittingVendor(null);
        return;
      }

      const remainingVendors = Object.keys(groupedOrders).filter((v) => v !== vendorName);
      removeToolsByIds(items.map((i) => i.id));
      await refreshBookings();
      setSubmittingVendor(null);

      alert("Pengajuan sewa terkirim ke pemilik! Anda dapat membayar setelah pemilik menyetujui.");
      if (remainingVendors.length === 0) {
        router.push("/profile");
      }
    } catch {
      alert("Terjadi gangguan jaringan saat mengirim pengajuan.");
      setSubmittingVendor(null);
    }
  };

  if (selectedTools.length === 0) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-28 px-4 text-center text-stone-900">
        <Navbar />
        <div className="max-w-md mx-auto bg-white p-8 border border-stone-300 mt-12 space-y-4">
          <p className="font-mono text-xs text-stone-500">{"// KERANJANG ALAT KOSONG"}</p>
          <h2 className="text-xl font-bold">Belum Ada Alat Dipilih</h2>
          <button
            onClick={() => router.push("/tools")}
            className="bg-[#1d3a28] text-white px-6 py-2.5 font-mono text-xs uppercase font-bold cursor-pointer"
          >
            Pilih Peralatan
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-24 sm:pt-32 pb-32 px-4 sm:px-8 lg:px-10 text-stone-900 font-sans overflow-x-hidden">
      <Navbar />
      <div className="max-w-5xl mx-auto">
        <div className="border-b border-stone-300 pb-6 mb-8">
          <span className="font-mono text-xs text-[#1d3a28] font-bold uppercase">
            {"// PENGAJUAN SEWA & KUESIONER PEMINJAM"}
          </span>
          <h1 className="text-[clamp(1.75rem,3.5vw,2.5rem)] font-extrabold tracking-tight mt-1">
            Ajukan Jadwal Pinjam Alat
          </h1>
          <p className="text-xs text-stone-600 mt-1">
            Pengajuan akan diperiksa pemilik terlebih dahulu untuk mencegah bentrok jadwal. Pembayaran dilakukan setelah pemilik menyetujui.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white p-5 sm:p-6 border border-stone-300 space-y-4 shadow-sm">
              <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#1d3a28]" /> 1. Tanggal Sewa Pelaksanaan
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div>
                  <label className="block text-stone-500 mb-1">Mulai Sewa</label>
                  <input
                    type="date"
                    min={today}
                    value={startDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setStartDate(nextStart);
                      if (endDate < nextStart) setEndDate(nextStart);
                    }}
                    className="w-full p-2.5 bg-[#f4f2eb] border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block text-stone-500 mb-1">Selesai Sewa</label>
                  <input
                    type="date"
                    min={startDate}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full p-2.5 bg-[#f4f2eb] border border-stone-300"
                  />
                </div>
              </div>
              <p className="text-xs font-bold text-[#1d3a28] bg-emerald-50 p-2.5 border border-emerald-200">
                Total Durasi Sewa: {totalDays} Hari
              </p>
            </div>

            <div className="bg-white p-5 sm:p-6 border border-stone-300 space-y-4 shadow-sm text-xs">
              <h3 className="font-bold font-mono uppercase tracking-wider text-stone-800 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#1d3a28]" /> 2. Kuesioner Peminjaman (Wajib)
              </h3>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Tujuan / Lokasi Wisata</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Pantai Sulamadaha / Pendakian Gamalama"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full p-2.5 bg-[#f4f2eb] border border-stone-300"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Estimasi Peserta Rombongan (Orang)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    min={1}
                    max={100}
                    required
                    value={participants}
                    onChange={(e) => setParticipants(e.target.value.replace(/\D/g, "").slice(0, 3))}
                    placeholder="2"
                    className="w-full min-h-[42px] p-2.5 bg-[#f4f2eb] border border-stone-300 font-mono"
                  />
                  <p className="text-[10px] text-stone-500 mt-1">
                    Hanya info kelayakan untuk pemilik toko; tidak mengurangi atau mengalikan stok unit alat.
                  </p>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Pengalaman Pakai Alat</label>
                  <select
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    className="w-full min-h-[42px] p-2.5 bg-[#f4f2eb] border border-stone-300"
                  >
                    <option value="Pemula (Perlu Panduan Singkat)">Pemula (Perlu Panduan)</option>
                    <option value="Pernah Pakai">Pernah Pakai</option>
                    <option value="Berpengalaman">Berpengalaman</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Catatan Tambahan</label>
                <textarea
                  rows={2}
                  placeholder="Rencana jam ambil atau kebutuhan khusus..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-2.5 bg-[#f4f2eb] border border-stone-300"
                />
              </div>
              <label className="flex items-start gap-2 font-semibold text-stone-800 cursor-pointer bg-[#f4f2eb] p-3 border border-stone-200">
                <input
                  type="checkbox"
                  checked={agreedKtp}
                  onChange={(e) => setAgreedKtp(e.target.checked)}
                  className="mt-0.5 accent-[#1d3a28]"
                />
                <span>
                  Saya bersedia membawa KTP fisik asli sebagai jaminan saat serah terima dan menjaga alat sesuai ketentuan toko.
                </span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            {Object.entries(groupedOrders).map(([vendorName, items]) => {
              const deliveryType = deliveryOptions[vendorName] || "pickup";
              const itemsTotal = items.reduce((sum, i) => sum + i.price, 0) * totalDays;
              const productIdsInStore = items.map((i) => i.id);
              let comboDiscount = 0;
              let matchedComboName = "";
              for (const c of combos.filter((cb) => cb.storeId === items[0].vendorId)) {
                if (c.items.length >= 2 && c.items.every((ci) => productIdsInStore.includes(ci.id))) {
                  const candidate = Math.round(
                    c.items.reduce((s, ci) => s + ci.price, 0) *
                      totalDays *
                      (c.discountPercent / 100)
                  );
                  if (candidate > comboDiscount) {
                    comboDiscount = candidate;
                    matchedComboName = `${c.name} (-${c.discountPercent}%)`;
                  }
                }
              }
              const shippingFee = deliveryType === "delivery" ? 15000 : 0;
              const grandTotal = Math.max(0, itemsTotal - comboDiscount) + shippingFee;

              const vendorLat = items[0].lat || TERNATE_CENTER_LAT;
              const vendorLng = items[0].lng || TERNATE_CENTER_LNG;
              const distance = calculateDistanceKm(userGeo.lat, userGeo.lng, vendorLat, vendorLng);
              const isDeliveryBlocked = distance > 25;
              const storeMapsUrl = `https://www.google.com/maps?q=${vendorLat},${vendorLng}`;
              const matchedStoreTool = tools.find((t) => t.vendorId === items[0].vendorId);
              const storeLocLabel = matchedStoreTool?.loc || "Ternate";

              return (
                <div key={vendorName} className="bg-white border border-stone-300 p-5 sm:p-6 shadow-sm space-y-5">
                  <div className="flex justify-between items-center border-b border-stone-200 pb-3">
                    <h3 className="font-bold text-lg flex items-center gap-2 text-[#1d3a28]">
                      <Store className="w-5 h-5" /> {vendorName}
                    </h3>
                    <span className="font-mono text-[11px] text-stone-500">{distance} KM dari Anda</span>
                  </div>

                  <div>
                    <h4 className="text-xs font-mono font-bold text-stone-500 mb-2 uppercase">Daftar Barang:</h4>
                    <ul className="space-y-1.5">
                      {items.map((item) => (
                        <li key={item.id} className="flex justify-between text-xs sm:text-sm font-bold text-stone-800 gap-2">
                          <span>{item.name}</span>
                          <span className="font-mono shrink-0">
                            Rp {item.price.toLocaleString("id-ID")} <span className="text-[10px] font-normal text-stone-500">/hari</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-3 text-xs">
                    <h4 className="font-mono font-bold text-stone-500 uppercase">3. Opsi Pengambilan & Lokasi:</h4>
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer font-semibold">
                        <input
                          type="radio"
                          name={`delivery-${vendorName}`}
                          checked={deliveryType === "pickup"}
                          onChange={() =>
                            setDeliveryOptions((prev) => ({ ...prev, [vendorName]: "pickup" }))
                          }
                        />
                        <Store className="w-4 h-4 text-[#1d3a28]" /> Ambil Langsung di Toko Pemilik
                      </label>

                      {deliveryType === "pickup" && (
                        <div className="ml-6 p-3 bg-[#f4f2eb] border border-stone-300 space-y-2">
                          <p className="text-[11px] text-stone-700">
                            <strong>Alamat Toko:</strong> {vendorName} ({storeLocLabel})
                          </p>
                          <a
                            href={storeMapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-stone-800 text-stone-900 font-mono text-[10px] font-bold uppercase hover:bg-stone-100"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[#1d3a28]" /> Buka Lokasi Toko di Maps <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}

                      <label className={`flex items-center gap-2 font-semibold ${isDeliveryBlocked ? "text-stone-400 cursor-not-allowed" : "cursor-pointer"}`}>
                        <input
                          type="radio"
                          name={`delivery-${vendorName}`}
                          disabled={isDeliveryBlocked}
                          checked={deliveryType === "delivery"}
                          onChange={() =>
                            setDeliveryOptions((prev) => ({ ...prev, [vendorName]: "delivery" }))
                          }
                        />
                        <Truck className="w-4 h-4" /> Diantar / Titik Temu Bersama (+Rp 15.000)
                      </label>

                      {isDeliveryBlocked && (
                        <p className="text-[10px] text-rose-600 font-bold flex items-center gap-1 ml-6">
                          <AlertTriangle className="w-3 h-3" /> Jarak melebihi batas maksimal pengantaran (25 KM).
                        </p>
                      )}

                      {deliveryType === "delivery" && !isDeliveryBlocked && (
                        <div className="ml-6 p-3 bg-[#f4f2eb] border border-stone-300 space-y-2">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleUseMyGps(vendorName)}
                              className="px-2.5 py-1.5 bg-[#1d3a28] text-white font-mono text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                            >
                              <Navigation className="w-3 h-3" /> Pakai Lokasi GPS Saya
                            </button>
                            <select
                              value=""
                              onChange={(e) => {
                                if (e.target.value) {
                                  setMeetingPoints((prev) => ({
                                    ...prev,
                                    [vendorName]: e.target.value,
                                  }));
                                }
                              }}
                              className="flex-1 min-w-[180px] p-1.5 bg-white border border-stone-300 text-[11px]"
                            >
                              <option value="">Pilih Titik Temu Bersama...</option>
                              {SHARED_MEETING_POINTS.map((pt) => (
                                <option key={pt} value={pt}>
                                  {pt}
                                </option>
                              ))}
                            </select>
                          </div>
                          <input
                            type="text"
                            placeholder="Atau ketik titik temu yang diajukan ke pemilik..."
                            value={meetingPoints[vendorName] || ""}
                            onChange={(e) =>
                              setMeetingPoints((prev) => ({
                                ...prev,
                                [vendorName]: e.target.value,
                              }))
                            }
                            className="w-full p-2 bg-white border border-stone-300 text-xs"
                          />
                          <p className="text-[10px] text-stone-500">
                            Lokasi titik temu ini akan dikonfirmasi oleh pemilik toko saat menyetujui pesanan.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="bg-[#f9f8f3] p-4 sm:p-5 border border-stone-200 space-y-4">
                    <div className="space-y-1.5 text-xs sm:text-sm font-mono">
                      <div className="flex justify-between text-stone-600">
                        <span>Subtotal ({totalDays} Hari):</span>
                        <span>Rp {itemsTotal.toLocaleString("id-ID")}</span>
                      </div>
                      {comboDiscount > 0 && (
                        <div className="flex justify-between text-emerald-700 font-bold">
                          <span>Diskon Kombo ({matchedComboName}):</span>
                          <span>-Rp {comboDiscount.toLocaleString("id-ID")}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-stone-600">
                        <span>Ongkos Kirim:</span>
                        <span>Rp {shippingFee.toLocaleString("id-ID")}</span>
                      </div>
                      <div className="flex justify-between font-extrabold text-base sm:text-lg text-[#1d3a28] pt-2 border-t border-stone-300">
                        <span>Estimasi Total:</span>
                        <span>Rp {grandTotal.toLocaleString("id-ID")}</span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleSubmitRequest(vendorName, items)}
                      disabled={submittingVendor === vendorName}
                      className="w-full min-h-[44px] py-3 bg-[#1d3a28] hover:bg-[#152a1b] text-white font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-md disabled:opacity-50 text-[clamp(0.7rem,1.1vw,0.8rem)]"
                    >
                      <Send className="w-4 h-4 text-[#c5922e]" />
                      {submittingVendor === vendorName
                        ? "Mengirim Pengajuan..."
                        : "Ajukan Permintaan Sewa (Bayar Setelah Disetujui)"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}
