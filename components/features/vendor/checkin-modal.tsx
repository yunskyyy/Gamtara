"use client";
import * as React from "react";
import { Camera, Upload, CheckSquare, Square } from "lucide-react";
import { BOOKING_STATUS } from "@/lib/constants/domain";
import { useFeedback } from "@/lib/context/feedback-context";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface CheckinOrderData {
  bookingId: string;
  orderId: string;
  clientName: string;
  items: Array<{ id?: string; bookingItemId?: string; name: string }>;
}

export function VendorCheckinModal({
  isOpen,
  onClose,
  order,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  order: CheckinOrderData | null;
  onSuccess?: () => void;
}) {
  const { notify } = useFeedback();
  const [isKtpChecked, setIsKtpChecked] = React.useState(false);
  const [isTimeChecked, setIsTimeChecked] = React.useState(false);
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const cameraInputRef = React.useRef<HTMLInputElement | null>(null);

  if (!isOpen || !order) return null;

  const handleSelectPhoto = (file?: File) => {
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleConfirm = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setIsSubmitting(true);

    try {
      let photoUrl = "";
      if (photoFile) {
        const ext = photoFile.name.split(".").pop() || "jpg";
        const filePath = `inspections/before-${order.bookingId}-${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("gamtara-storage")
          .upload(filePath, photoFile);
        if (uploadError) {
          notify("Gagal mengunggah foto kondisi awal: " + uploadError.message, "error");
          setIsSubmitting(false);
          return;
        }
        const { data: pub } = supabase.storage.from("gamtara-storage").getPublicUrl(filePath);
        photoUrl = pub.publicUrl;
      }

      if (photoUrl) {
        await supabase
          .from("booking_items")
          .update({ photo_before: photoUrl })
          .eq("booking_id", order.bookingId);
      }

      const { error: updateErr } = await supabase
        .from("bookings")
        .update({ status: BOOKING_STATUS.IN_USE })
        .eq("id", order.bookingId);

      if (updateErr) {
        notify("Gagal memperbarui status pesanan: " + updateErr.message, "error");
        setIsSubmitting(false);
        return;
      }

      notify("Barang diserahkan! Status pesanan berubah menjadi Sedang Digunakan.", "success");
      setIsKtpChecked(false);
      setIsTimeChecked(false);
      setPhotoFile(null);
      setPhotoPreview("");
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
          <span className="font-mono text-xs font-bold uppercase tracking-widest">MODAL SERAH TERIMA BARANG (CHECK-IN)</span>
          <button onClick={onClose} className="font-mono text-xs font-bold hover:text-rose-400 cursor-pointer">[X]</button>
        </div>
        <div className="p-5 sm:p-6 space-y-6">
          <div className="font-mono text-xs border-b border-stone-300 pb-4">
            <p><strong>ID Pesanan:</strong> {order.orderId}</p>
            <p><strong>Penyewa:</strong> {order.clientName}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="font-mono text-[10px] font-bold uppercase block mb-2">1. VERIFIKASI TIKET PENYEWA</label>
                <div className="h-24 bg-stone-800 border border-stone-600 rounded-sm flex items-center justify-center text-emerald-400 font-mono text-xs">
                  <Camera className="w-5 h-5 mr-2" /> [ TOKEN: {order.orderId} ]
                </div>
              </div>
              <div>
                <label className="font-mono text-[10px] font-bold uppercase block mb-2">2. DAFTAR ALAT DISERAHKAN</label>
                <select className="w-full p-2.5 border border-stone-800 bg-white rounded-sm font-mono text-xs font-bold">
                  {order.items.map((item, idx) => (
                    <option key={idx}>{item.name} (Siap Serah)</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <label className="font-mono text-[10px] font-bold uppercase block mb-2">3. DOKUMENTASI KONDISI AWAL (BUKTI SENGKETA)</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleSelectPhoto(e.target.files?.[0])}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handleSelectPhoto(e.target.files?.[0])}
                  className="hidden"
                />
                {photoPreview && (
                  <img src={photoPreview} alt="Kondisi Awal" className="w-full h-24 object-cover border border-stone-400 mb-2" />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 py-2.5 border border-stone-800 bg-white rounded-sm flex items-center justify-center gap-1.5 text-stone-700 hover:bg-stone-100 cursor-pointer font-mono text-[10px] font-bold uppercase"
                  >
                    <Upload className="w-3.5 h-3.5" /> File
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex-1 py-2.5 bg-[#1d3a28] text-white rounded-sm flex items-center justify-center gap-1.5 hover:bg-[#152a1b] cursor-pointer font-mono text-[10px] font-bold uppercase"
                  >
                    <Camera className="w-3.5 h-3.5" /> Kamera HP
                  </button>
                </div>
              </div>
              <div>
                <label className="font-mono text-[10px] font-bold uppercase block mb-2">4. CHECKLIST KETENTUAN</label>
                <div className="space-y-2 text-xs font-bold">
                  <button type="button" onClick={() => setIsKtpChecked(!isKtpChecked)} className="flex items-start gap-2 text-left cursor-pointer">
                    {isKtpChecked ? <CheckSquare className="w-4 h-4 text-[#1d3a28]" /> : <Square className="w-4 h-4 text-stone-400" />}
                    KTP Fisik Asli Penyewa Telah Diterima & Diverifikasi
                  </button>
                  <button type="button" onClick={() => setIsTimeChecked(!isTimeChecked)} className="flex items-start gap-2 text-left cursor-pointer">
                    {isTimeChecked ? <CheckSquare className="w-4 h-4 text-[#1d3a28]" /> : <Square className="w-4 h-4 text-stone-400" />}
                    Penyewa Menyetujui Pengembalian Maks. Pukul 20.00 WIT
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="p-4 border-t border-stone-800 bg-stone-200 flex justify-between">
          <button onClick={onClose} className="px-6 py-2.5 border border-stone-800 font-mono text-xs font-bold uppercase tracking-widest rounded-sm hover:bg-stone-300 cursor-pointer">Batal</button>
          <button
            onClick={handleConfirm}
            disabled={!isKtpChecked || !isTimeChecked || isSubmitting}
            className="px-6 py-2.5 bg-[#1d3a28] text-white font-mono text-xs font-bold uppercase tracking-widest rounded-sm disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? "Memproses..." : "Confirm & Serahkan"}
          </button>
        </div>
      </div>
    </div>
  );
}
