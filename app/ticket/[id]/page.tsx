"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Navbar } from "@/components/features/landing/navbar";
import { CheckCircle2, MapPin, Printer, ArrowLeft, ShieldX } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getBookingStatusLabel } from "@/lib/constants/domain";
import { useAuth } from "@/lib/context/auth-context";

interface TicketBookingDetail {
  id: string;
  qr_code_token: string;
  total_amount: number | string;
  status: string;
  delivery_type?: string | null;
  meeting_point?: string | null;
  stores?: { store_name?: string | null; location?: string | null } | null;
  booking_items?: Array<{
    id: string;
    start_date: string;
    end_date: string;
    products?: { name?: string | null } | null;
  }> | null;
}

export default function TicketPage() {
  const params = useParams();
  const token = params.id as string;
  const { user, isLoaded } = useAuth();
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  const [booking, setBooking] = React.useState<TicketBookingDetail | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    async function loadTicket() {
      if (!supabase || !user || !token) {
        setIsLoading(false);
        return;
      }
      const { data } = await supabase
        .from("bookings")
        .select(
          "id, qr_code_token, total_amount, status, delivery_type, meeting_point, stores(store_name, location), booking_items(id, start_date, end_date, products(name))"
        )
        .eq("qr_code_token", token)
        .single();

      if (data) {
        setBooking(data as unknown as TicketBookingDetail);
      }
      setIsLoading(false);
    }
    if (isLoaded) loadTicket();
  }, [supabase, user, token, isLoaded]);

  if (!isLoaded || isLoading) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-32 pb-32 px-4 sm:px-10 text-stone-900">
        <Navbar />
        <div className="max-w-3xl mx-auto text-center py-20 font-mono text-xs text-stone-500">
          Memuat E-Tiket reservasi...
        </div>
      </main>
    );
  }

  if (!user || !booking) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-32 pb-32 px-4 sm:px-10 text-stone-900">
        <Navbar />
        <div className="max-w-md mx-auto bg-white p-8 border border-stone-300 text-center space-y-4 mt-12">
          <ShieldX className="w-10 h-10 text-rose-600 mx-auto" />
          <h2 className="text-lg font-bold">Tiket Tidak Ditemukan</h2>
          <p className="text-xs text-stone-600">Pastikan Anda masuk dengan akun yang memiliki reservasi ini.</p>
          <Link href="/profile" className="inline-block bg-[#1d3a28] text-white px-6 py-2.5 font-mono text-xs uppercase font-bold">
            Kembali ke Profil
          </Link>
        </div>
      </main>
    );
  }

  const firstItem = booking.booking_items?.[0];
  const dateRange = firstItem ? `${firstItem.start_date} s/d ${firstItem.end_date}` : "-";
  const pickupLabel =
    booking.delivery_type === "delivery"
      ? booking.meeting_point || "Alamat Pengantaran Klien"
      : `${booking.stores?.store_name || "Toko Mitra"} (${booking.stores?.location || "Ternate"})`;

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-32 pb-32 px-4 sm:px-10 text-stone-900">
      <Navbar />
      <div className="max-w-3xl mx-auto space-y-8">
        <Link href="/profile" className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#1d3a28] uppercase hover:underline">
          <ArrowLeft className="w-4 h-4" /> Kembali ke Profil
        </Link>

        <div className="bg-white border border-stone-300 rounded-xl overflow-hidden shadow-xl">
          <div className="bg-[#1d3a28] text-white p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono uppercase font-bold mb-2 inline-block">
                STATUS: {getBookingStatusLabel(booking.status).toUpperCase()}
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight">E-TIKET RESERVASI EKSPEDISI</h1>
              <p className="text-stone-300 font-mono text-xs">ID TRANSAKSI: {booking.qr_code_token}</p>
            </div>
            <button onClick={() => window.print()} className="px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-mono uppercase tracking-wider flex items-center gap-2 hover:bg-stone-800 cursor-pointer">
              <Printer className="w-4 h-4" /> Cetak Tiket
            </button>
          </div>

          <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-5 text-center p-6 bg-[#f4f2eb] rounded-xl border border-stone-300 shadow-inner">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(booking.qr_code_token)}`}
                alt="Scannable QR Token"
                className="w-44 h-44 mx-auto mb-3"
              />
              <span className="font-mono text-[10px] font-bold text-stone-600 block uppercase tracking-widest">// TOKEN OTORISASI MITRA</span>
              <span className="font-mono text-xs font-extrabold text-[#1d3a28]">TOKEN: {booking.qr_code_token}</span>
            </div>

            <div className="md:col-span-7 space-y-4 font-sans text-xs">
              <div className="border-b border-stone-200 pb-3">
                <span className="text-stone-500 block font-mono text-[10px]">TANGGAL PELAKSANAAN</span>
                <span className="font-bold text-sm text-stone-900">{dateRange}</span>
              </div>
              <div className="border-b border-stone-200 pb-3">
                <span className="text-stone-500 block font-mono text-[10px]">TITIK JEMPUT / LOKASI SERAH TERIMA</span>
                <span className="font-bold text-sm text-stone-900 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#1d3a28]" /> {pickupLabel}
                </span>
              </div>
              <div className="border-b border-stone-200 pb-3">
                <span className="text-stone-500 block font-mono text-[10px] mb-1">RINCIAN PERALATAN</span>
                <ul className="space-y-1 font-semibold text-stone-800">
                  {(booking.booking_items || []).map((item) => (
                    <li key={item.id} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1d3a28]" />
                      {item.products?.name || "Peralatan Sewa"} ({booking.stores?.store_name || "Toko Mitra"})
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <span className="text-stone-500 block font-mono text-[10px]">TOTAL PEMBAYARAN</span>
                <span className="font-extrabold text-base text-[#1d3a28] font-mono">
                  Rp {Number(booking.total_amount).toLocaleString("id-ID")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
