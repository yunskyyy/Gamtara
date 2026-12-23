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
  agreed_location?: string | null;
  customer?: { full_name?: string | null } | null;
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
          "id, qr_code_token, total_amount, status, delivery_type, meeting_point, agreed_location, customer:profiles!customer_id(full_name), stores(store_name, location), booking_items(id, start_date, end_date, products(name))"
        )
        .eq("qr_code_token", token)
        .single();

      if (data) {
        setBooking(data as unknown as TicketBookingDetail);
      }
      setIsLoading(false);
    }
    if (isLoaded) void loadTicket();
  }, [supabase, user, token, isLoaded]);

  if (!isLoaded || isLoading) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-28 pb-16 px-4 text-stone-900">
        <div className="print:hidden"><Navbar /></div>
        <div className="max-w-lg mx-auto text-center py-20 font-mono text-xs text-stone-500">
          Memuat E-Tiket reservasi...
        </div>
      </main>
    );
  }

  if (!user || !booking) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-28 pb-16 px-4 text-stone-900">
        <div className="print:hidden"><Navbar /></div>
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
  const locationLabel =
    booking.agreed_location ||
    booking.meeting_point ||
    `${booking.stores?.store_name || "Toko Mitra"} (${booking.stores?.location || "Ternate"})`;

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-24 pb-16 px-4 text-stone-900 print:bg-white print:pt-0 print:pb-0 print:px-0">
      <div className="print:hidden">
        <Navbar />
      </div>

      <div className="max-w-lg mx-auto space-y-4 print:max-w-full print:space-y-0">
        <div className="flex justify-between items-center print:hidden">
          <Link href="/profile" className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#1d3a28] uppercase hover:underline">
            <ArrowLeft className="w-4 h-4" /> Kembali
          </Link>
          <button
            onClick={() => window.print()}
            className="px-4 py-2 bg-[#1d3a28] text-white text-xs font-mono uppercase tracking-wider flex items-center gap-2 hover:bg-[#152a1b] cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Cetak Tiket
          </button>
        </div>

        {/* Kartu E-Tiket Inti (Muat 1 Halaman Cetak Tanpa Elemen Berlebih) */}
        <div className="bg-white border-2 border-stone-800 overflow-hidden shadow-md print:shadow-none print:border print:break-inside-avoid">
          <div className="bg-[#1d3a28] text-white px-5 py-4 flex justify-between items-center print:bg-stone-900">
            <div>
              <p className="font-mono text-[10px] text-[#c5922e] uppercase font-bold">E-TIKET GAMTARA</p>
              <h1 className="text-lg font-extrabold tracking-tight">{booking.qr_code_token}</h1>
            </div>
            <span className="px-2.5 py-1 bg-white/15 text-white text-[10px] font-mono uppercase font-bold">
              {getBookingStatusLabel(booking.status)}
            </span>
          </div>

          <div className="p-5 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row items-center gap-4 border-b border-stone-200 pb-4">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(booking.qr_code_token)}`}
                alt="QR Token"
                className="w-32 h-32 border border-stone-300 p-1 bg-white shrink-0"
              />
              <div className="space-y-1.5 text-center sm:text-left">
                <p><span className="text-stone-500 font-mono">Penyewa:</span> <strong>{booking.customer?.full_name || user.name}</strong></p>
                <p><span className="text-stone-500 font-mono">Toko:</span> <strong>{booking.stores?.store_name || "-"}</strong></p>
                <p><span className="text-stone-500 font-mono">Tanggal:</span> <strong>{dateRange}</strong></p>
                <p className="flex items-center justify-center sm:justify-start gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#1d3a28] shrink-0" />
                  <span>{locationLabel}</span>
                </p>
              </div>
            </div>

            <div>
              <span className="text-stone-500 block font-mono text-[10px] uppercase mb-1.5">Rincian Barang</span>
              <ul className="space-y-1 font-semibold text-stone-800">
                {(booking.booking_items || []).map((item) => (
                  <li key={item.id} className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1d3a28] shrink-0" />
                    <span>{item.products?.name || "Peralatan Sewa"}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-stone-300 pt-3 flex justify-between items-center font-mono">
              <span className="text-stone-600 uppercase text-[10px] font-bold">Total Pembayaran</span>
              <span className="font-extrabold text-base text-[#1d3a28]">
                Rp {Number(booking.total_amount).toLocaleString("id-ID")}
              </span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
