"use client";
import * as React from "react";
import { Upload } from "lucide-react";
import {
  BOOKING_STATUS,
  DISPUTE_STATUS,
  PAYOUT_STATUS,
  USER_ROLE,
  splitPlatformRevenue,
} from "@/lib/constants/domain";
import { useFeedback } from "@/lib/context/feedback-context";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface CheckoutOrderData {
  bookingId: string;
  orderId: string;
  photoBefore?: string;
  totalAmount?: number;
  netAmount?: number;
  ownerId?: string;
}

export function VendorCheckoutInspectionModal({
  isOpen,
  onClose,
  order,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  order: CheckoutOrderData | null;
  onSuccess?: () => void;
}) {
  const { notify } = useFeedback();
  const [fines, setFines] = React.useState({ pasak: false, frame: false });
  const [customFine, setCustomFine] = React.useState("0");
  const [damageNotes, setDamageNotes] = React.useState("");
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  if (!isOpen || !order) return null;

  const totalDenda =
    (fines.pasak ? 20000 : 0) +
    (fines.frame ? 35000 : 0) +
    Math.max(0, Number(customFine) || 0);

  const handleFinish = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setIsSubmitting(true);

    try {
      let photoUrl = "";
      if (photoFile) {
        const ext = photoFile.name.split(".").pop() || "jpg";
        const filePath = `inspections/after-${order.bookingId}-${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("gamtara-storage")
          .upload(filePath, photoFile);
        if (uploadError) {
          notify("Gagal mengunggah foto kondisi akhir: " + uploadError.message, "error");
          setIsSubmitting(false);
          return;
        }
        const { data: pub } = supabase.storage.from("gamtara-storage").getPublicUrl(filePath);
        photoUrl = pub.publicUrl;
      }

      if (photoUrl) {
        await supabase
          .from("booking_items")
          .update({ photo_after: photoUrl })
          .eq("booking_id", order.bookingId);
      }

      if (totalDenda > 0) {
        // Ambil photo_before dari booking_items bila belum dikirim
        let photoBeforeUrl = order.photoBefore || "";
        if (!photoBeforeUrl) {
          const { data: biData } = await supabase
            .from("booking_items")
            .select("photo_before")
            .eq("booking_id", order.bookingId)
            .limit(1)
            .single();
          photoBeforeUrl = biData?.photo_before || "";
        }

        const dueDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
        const notesParts: string[] = [];
        if (fines.pasak) notesParts.push("Komponen kecil hilang (Rp 20.000)");
        if (fines.frame) notesParts.push("Kerusakan/sobek (Rp 35.000)");
        if (damageNotes.trim()) notesParts.push(damageNotes.trim());

        const { error: dispErr } = await supabase.from("disputes").insert([
          {
            booking_id: order.bookingId,
            total_fine: totalDenda,
            due_date: dueDate,
            status: DISPUTE_STATUS.INVESTIGATING,
            photo_before: photoBeforeUrl,
            photo_after: photoUrl,
            damage_notes: notesParts.join(" • ") || "Klaim kerusakan barang",
          },
        ]);
        if (dispErr) {
          notify("Gagal mencatat klaim denda: " + dispErr.message, "error");
          setIsSubmitting(false);
          return;
        }
      }

      const nextStatus =
        totalDenda > 0 ? BOOKING_STATUS.DISPUTE_UNPAID : BOOKING_STATUS.COMPLETED;

      const { error: bookingErr } = await supabase
        .from("bookings")
        .update({ status: nextStatus })
        .eq("id", order.bookingId);

      if (bookingErr) {
        notify("Gagal memperbarui status pesanan: " + bookingErr.message, "error");
        setIsSubmitting(false);
        return;
      }

      if (totalDenda === 0) {
        await supabase
          .from("availability_logs")
          .update({ status: "RETURNED" })
          .eq("booking_id", order.bookingId);

        if (order.ownerId) {
          const netPayout =
            Number(order.netAmount || 0) ||
            splitPlatformRevenue(Number(order.totalAmount || 0)).netAmount;
          if (netPayout > 0) {
            await supabase.from("payouts").insert([
              {
                partner_id: order.ownerId,
                role: USER_ROLE.VENDOR,
                booking_id: order.bookingId,
                amount: netPayout,
                status: PAYOUT_STATUS.SCHEDULED,
              },
            ]);
          }
        }
      }

      notify(
        totalDenda > 0
          ? "Tagihan Denda & Bukti Foto Diterbitkan ke SuperAdmin!"
          : "Barang Aman. Transaksi Selesai & Pencairan Dana Dijadwalkan!",
        totalDenda > 0 ? "info" : "success"
      );
      setFines({ pasak: false, frame: false });
      setCustomFine("0");
      setDamageNotes("");
      setPhotoFile(null);
      onSuccess?.();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/90 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-[#f4f2eb] border border-stone-800 rounded-sm shadow-2xl font-sans text-stone-900 max-h-[92vh] overflow-y-auto">
        <div className="bg-[#1d3a28] text-white p-4 border-b border-stone-800 flex justify-between items-center">
          <span className="font-mono text-xs font-bold uppercase tracking-widest">FORM PENGEMBALIAN & INSPEKSI BARANG</span>
          <button onClick={onClose} className="font-mono text-xs font-bold hover:text-rose-400 cursor-pointer">[X]</button>
        </div>
        <div className="p-5 sm:p-6 space-y-5">
          <div className="font-mono text-xs border-b border-stone-300 pb-3">
            <p><strong>ID Pesanan:</strong> {order.orderId}</p>
            <p className="text-emerald-700 mt-1"><strong>Inspeksi:</strong> Dokumentasikan kondisi saat kembali untuk perlindungan sengketa</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="font-mono text-[10px] font-bold uppercase block mb-2">DOKUMENTASI KONDISI AKHIR</label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-32 border border-dashed border-stone-800 bg-white rounded-sm flex flex-col items-center justify-center text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer px-2 text-center"
              >
                <Upload className="w-6 h-6 mb-2" />
                <span className="font-mono text-[9px] uppercase">
                  {photoFile ? photoFile.name : "Upload Foto Saat Dikembalikan"}
                </span>
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="font-mono text-[10px] font-bold uppercase block mb-2">CHECKLIST KELENGKAPAN & KERUSAKAN</label>
                <div className="space-y-2 text-xs font-mono bg-white border border-stone-300 p-3 rounded-sm">
                  <label className="flex items-center gap-2"><input type="checkbox" disabled checked className="accent-[#1d3a28]" /> Kondisi Utama (Dicek)</label>
                  <label className="flex items-center gap-2 text-rose-700 font-bold cursor-pointer">
                    <input type="checkbox" checked={fines.pasak} onChange={(e) => setFines({ ...fines, pasak: e.target.checked })} className="accent-rose-600 cursor-pointer" />
                    Komponen Kecil Hilang ➔ Rp 20.000
                  </label>
                  <label className="flex items-center gap-2 text-rose-700 font-bold cursor-pointer">
                    <input type="checkbox" checked={fines.frame} onChange={(e) => setFines({ ...fines, frame: e.target.checked })} className="accent-rose-600 cursor-pointer" />
                    Kerusakan / Sobek ➔ Rp 35.000
                  </label>
                  <div className="pt-1 border-t border-stone-200">
                    <label className="block text-[10px] text-stone-600 mb-1">Denda Tambahan Lainnya (Rp):</label>
                    <input type="number" min={0} value={customFine} onChange={(e) => setCustomFine(e.target.value)} className="w-full p-1.5 border border-stone-300 bg-[#f4f2eb]" />
                  </div>
                </div>
              </div>
              {totalDenda > 0 && (
                <div>
                  <label className="font-mono text-[10px] font-bold uppercase block mb-1">Catatan Bukti Kerusakan:</label>
                  <textarea rows={2} value={damageNotes} onChange={(e) => setDamageNotes(e.target.value)} placeholder="Jelaskan bagian yang rusak/hilang..." className="w-full p-2 bg-white border border-stone-300 text-xs" />
                </div>
              )}
              <div className="p-3 bg-rose-100 border border-rose-300 rounded-sm flex justify-between items-center">
                <span className="font-mono text-[10px] font-bold uppercase text-rose-800">TOTAL DENDA KERUSAKAN:</span>
                <span className="font-black text-base text-rose-700 font-mono">Rp {totalDenda.toLocaleString("id-ID")}</span>
              </div>
            </div>
          </div>
        </div>
        <div className="p-4 border-t border-stone-800 bg-stone-200 flex justify-between items-center">
          <button onClick={onClose} className="px-6 py-2.5 border border-stone-800 font-mono text-xs font-bold uppercase tracking-widest rounded-sm hover:bg-stone-300 cursor-pointer">Batal</button>
          <button
            onClick={handleFinish}
            disabled={isSubmitting}
            className={`px-6 py-3 text-white font-mono text-xs font-bold uppercase tracking-widest rounded-sm cursor-pointer disabled:opacity-50 ${totalDenda > 0 ? "bg-rose-700 hover:bg-rose-800" : "bg-[#1d3a28] hover:bg-[#152a1b]"}`}
          >
            {isSubmitting ? "Menyimpan..." : totalDenda > 0 ? "Terbitkan Tagihan Denda" : "Proses Keluar (Selesai)"}
          </button>
        </div>
      </div>
    </div>
  );
}
