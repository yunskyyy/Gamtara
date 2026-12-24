"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/features/landing/navbar";
import { useAuth } from "@/lib/context/auth-context";
import { useBooking } from "@/lib/context/booking-context";
import { useFeedback } from "@/lib/context/feedback-context";
import {
  User,
  Phone,
  MapPin,
  Mail,
  Upload,
  Ticket,
  MessageSquare,
  Store,
  Compass,
  QrCode,
  X,
  LogOut,
  Shield,
  AlertTriangle,
  Clock,
  Calendar,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getRoleLabel } from "@/lib/utils/role-mapper";
import {
  BOOKING_STATUS,
  DISPUTE_STATUS,
  DISPUTE_STATUS_LABEL,
  GUIDE_REQUEST_STATUS,
  GUIDE_REQUEST_STATUS_LABEL,
  USER_ROLE,
  getBookingStatusLabel,
  normalizeGuideRequestStatus,
} from "@/lib/constants/domain";
import { getDaysOverdue, toLocalIsoDate } from "@/lib/utils/schedule-utils";

export default function ProfilePage() {
  const router = useRouter();
  const { user, isLoaded, updateAvatar, logout } = useAuth();
  const { notify } = useFeedback();
  const {
    storeOrders,
    guideRequests,
    disputes,
    runBookingAction,
    runGuideAction,
    runDisputeAction,
    refreshBookings,
  } = useBooking();

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [payingBookingId, setPayingBookingId] = React.useState<string | null>(null);
  const [payingGuideReqId, setPayingGuideReqId] = React.useState<string | null>(null);
  const [payingDisputeId, setPayingDisputeId] = React.useState<string | null>(null);

  const [rescheduleBookingId, setRescheduleBookingId] = React.useState<string | null>(null);
  const [newStartDate, setNewStartDate] = React.useState("");
  const [newEndDate, setNewEndDate] = React.useState("");

  const [rescheduleGuideId, setRescheduleGuideId] = React.useState<string | null>(null);
  const [newGuideDate, setNewGuideDate] = React.useState("");

  const [isUploading, setIsUploading] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);

  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  // Redirect mitra/admin ke portal khusus masing-masing agar tidak bercampur
  React.useEffect(() => {
    if (!isLoaded || !user) return;
    if (user.role === USER_ROLE.ADMIN) router.replace("/admin/dashboard");
    else if (user.role === USER_ROLE.VENDOR) router.replace("/vendor/pemilik");
    else if (user.role === USER_ROLE.GUIDE) router.replace("/vendor/pemandu");
    else void refreshBookings();
  }, [isLoaded, user, router, refreshBookings]);

  if (!isLoaded) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-32 px-4 text-center text-stone-900">
        <Navbar />
        <p className="font-mono text-xs text-stone-500 mt-12">Memuat profil...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-32 px-4 text-center text-stone-900">
        <Navbar />
        <div className="max-w-md mx-auto bg-white p-8 border border-stone-300 rounded-sm mt-12 space-y-4">
          <Shield className="w-12 h-12 text-[#1d3a28] mx-auto" />
          <h2 className="text-xl font-bold">Silakan Masuk Terlebih Dahulu</h2>
          <button
            onClick={() => router.push("/")}
            className="bg-[#1d3a28] text-white px-6 py-2.5 rounded-sm font-mono text-xs uppercase font-bold cursor-pointer"
          >
            Kembali
          </button>
        </div>
      </main>
    );
  }

  if (user.role !== USER_ROLE.CUSTOMER) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-32 px-4 text-center text-stone-900">
        <p className="font-mono text-xs text-stone-500">Mengarahkan ke portal khusus Anda...</p>
      </main>
    );
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !supabase) return;
    setIsUploading(true);
    const fileExt = file.name.split(".").pop();
    const filePath = `avatars/${user.id}-${Date.now()}.${fileExt}`;
    const { error: uploadError } = await supabase.storage.from("gamtara-storage").upload(filePath, file);
    if (uploadError) {
      notify("Gagal mengunggah foto: " + uploadError.message, "error");
      setIsUploading(false);
      return;
    }
    const {
      data: { publicUrl },
    } = supabase.storage.from("gamtara-storage").getPublicUrl(filePath);
    await updateAvatar(publicUrl);
    setIsUploading(false);
  };

  const handleConfirmLogout = async () => {
    await logout();
    setIsLogoutModalOpen(false);
    router.push("/");
  };

  const myDisputes = disputes.filter((d) => d.clientName === user.name);
  const unpaidDisputes = myDisputes.filter(
    (d) => d.status === DISPUTE_STATUS.APPROVED || d.status === "DISETUJUI"
  );

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-24 sm:pt-32 pb-32 px-4 sm:px-8 lg:px-10 text-stone-900 font-sans overflow-x-hidden">
      <Navbar />
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="border-b border-stone-300 pb-6 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <span className="font-mono text-xs text-[#1d3a28] font-bold uppercase">{"// AKUN WISATAWAN"}</span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-1">Profil & Permintaan Saya</h1>
          </div>
          <button
            onClick={() => setIsLogoutModalOpen(true)}
            className="px-5 py-2.5 bg-rose-100 text-rose-700 hover:bg-rose-200 rounded-sm text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer border border-rose-200"
          >
            <LogOut className="w-4 h-4" /> Keluar
          </button>
        </div>

        {unpaidDisputes.length > 0 && (
          <div className="bg-rose-100 border-2 border-rose-400 p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-7 h-7 text-rose-600 shrink-0" />
              <div>
                <h3 className="font-extrabold text-rose-900 text-lg">
                  Tagihan Sengketa / Ganti Rugi Kerusakan Alat
                </h3>
                <p className="text-xs text-rose-800">
                  SuperAdmin telah meninjau bukti foto sebelum & sesudah pemakaian dan menyetujui klaim berikut. Akun Anda dibekukan sementara untuk penyewaan baru sampai tagihan diselesaikan.
                </p>
              </div>
            </div>
            <div className="space-y-3">
              {unpaidDisputes.map((d) => (
                <div key={d.id} className="bg-white p-4 border border-rose-200 text-xs space-y-3">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                    <div>
                      <p className="font-bold text-sm">{d.orderId} — {d.itemName} ({d.ownerName})</p>
                      <p className="text-stone-600">{d.damageNotes || d.adminNotes}</p>
                      <p className="font-mono font-bold text-rose-700 mt-1">
                        Tagihan Final: Rp {d.claimAmount.toLocaleString("id-ID")} • Status: {DISPUTE_STATUS_LABEL[d.status] || d.status}
                      </p>
                    </div>
                    <button
                      onClick={() => setPayingDisputeId(d.id)}
                      className="px-4 py-2.5 bg-rose-700 hover:bg-rose-800 text-white font-mono text-xs font-bold uppercase cursor-pointer shrink-0"
                    >
                      Bayar Ganti Rugi
                    </button>
                  </div>
                  {(d.photoBefore || d.photoAfter) && (
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-stone-200">
                      <div>
                        <span className="font-mono text-[10px] text-stone-500 uppercase block mb-1">Foto Sebelum</span>
                        {d.photoBefore ? <img src={d.photoBefore} alt="Sebelum" className="h-28 w-full object-cover border" /> : <span className="text-stone-400">Tidak ada</span>}
                      </div>
                      <div>
                        <span className="font-mono text-[10px] text-stone-500 uppercase block mb-1">Foto Sesudah</span>
                        {d.photoAfter ? <img src={d.photoAfter} alt="Sesudah" className="h-28 w-full object-cover border" /> : <span className="text-stone-400">Tidak ada</span>}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 bg-white border border-stone-300 rounded-sm p-6 text-center space-y-4 h-fit">
            <div className="relative w-28 h-28 mx-auto rounded-full overflow-hidden bg-stone-100 border border-stone-300 group">
              <img src={user.avatar || "/default-avatar.jpeg"} alt={user.name} className="w-full h-full object-cover" />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[10px] font-mono cursor-pointer disabled:cursor-wait"
              >
                <Upload className="w-4 h-4 mb-1" />
                <span>{isUploading ? "Mengunggah..." : "Ganti Foto"}</span>
              </button>
            </div>
            <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*" className="hidden" />

            <div>
              <h2 className="text-lg font-extrabold text-stone-900">{user.name}</h2>
              <span className="inline-block px-2.5 py-0.5 bg-[#1d3a28] text-white text-[10px] font-mono font-bold uppercase mt-1">
                PERAN: {getRoleLabel(user.role, "public").toUpperCase()}
              </span>
            </div>

            <div className="pt-4 border-t border-stone-200 text-left text-xs space-y-2 font-sans">
              <p className="text-stone-700 flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-[#1d3a28]" /> {user.email}</p>
              <p className="text-stone-700 flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-[#1d3a28]" /> {user.phone || "-"}</p>
              <p className="text-stone-700 flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-[#1d3a28]" /> Asal: {user.origin || "-"}</p>
              <p className="text-stone-700 flex items-center gap-2"><User className="w-3.5 h-3.5 text-[#1d3a28]" /> Gender: {user.gender}</p>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-6">
            {/* Pengajuan & Pesanan Alat */}
            <div className="bg-white border border-stone-300 rounded-sm p-5 sm:p-6 space-y-4">
              <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-3 flex items-center gap-2">
                <Store className="w-4 h-4 text-[#1d3a28]" /> Permintaan & Pesanan Alat Sewa ({storeOrders.length})
              </h3>

              {storeOrders.length === 0 ? (
                <p className="text-xs text-stone-500 font-mono">Belum ada pengajuan sewa alat.</p>
              ) : (
                <div className="space-y-4">
                  {storeOrders.map((ord) => {
                    const overdueDays =
                      ord.status === BOOKING_STATUS.IN_USE || ord.status === BOOKING_STATUS.OVERDUE
                        ? getDaysOverdue(ord.endDate)
                        : 0;
                    const isConflict = ord.status === BOOKING_STATUS.CONFLICT_RESCHEDULE;
                    const isApprovedUnpaid = ord.status === BOOKING_STATUS.APPROVED_UNPAID;
                    const isPending = ord.status === BOOKING_STATUS.PENDING_APPROVAL;
                    const isPaidOrInUse =
                      ord.status === BOOKING_STATUS.PAID ||
                      ord.status === BOOKING_STATUS.IN_USE ||
                      ord.status === BOOKING_STATUS.OVERDUE;
                    const isExpiredOrFailed =
                      ord.status === BOOKING_STATUS.EXPIRED_FAILED ||
                      ord.status === BOOKING_STATUS.REJECTED ||
                      ord.status === BOOKING_STATUS.CANCELLED;

                    return (
                      <div
                        key={ord.orderId}
                        className={`p-4 border rounded-sm space-y-2.5 text-xs ${
                          isConflict
                            ? "bg-amber-50 border-amber-400"
                            : isExpiredOrFailed
                            ? "bg-stone-100 border-stone-300 opacity-80"
                            : "bg-[#f4f2eb] border-stone-300"
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-stone-300 pb-2">
                          <span className="font-mono font-bold text-[#1d3a28]">
                            {ord.orderId} — {ord.ownerName}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {overdueDays > 0 && (
                              <span className="px-2 py-0.5 bg-rose-600 text-white text-[10px] font-bold uppercase flex items-center gap-1">
                                <Clock className="w-3 h-3" /> LEWAT BATAS {overdueDays} HARI
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                                isConflict
                                  ? "bg-amber-200 text-amber-900"
                                  : isApprovedUnpaid || isPaidOrInUse
                                  ? "bg-emerald-100 text-emerald-800"
                                  : isExpiredOrFailed
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-stone-200 text-stone-800"
                              }`}
                            >
                              {getBookingStatusLabel(ord.status)}
                            </span>
                          </div>
                        </div>

                        <p className="text-stone-700">
                          <strong>Item:</strong> {ord.items.map((i) => i.name).join(", ")}
                        </p>
                        <p className="text-stone-700 font-mono">
                          <strong>Jadwal:</strong> {ord.startDate} s/d {ord.endDate} •{" "}
                          <strong>Lokasi:</strong> {ord.agreedLocation || ord.meetingPoint || "-"}
                        </p>

                        {ord.conflictNote && (
                          <div className="p-3 bg-white border border-amber-300 text-amber-900 space-y-1">
                            <p className="font-bold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Informasi Jadwal:
                            </p>
                            <p>{ord.conflictNote}</p>
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pt-1 gap-3">
                          <span className="font-bold text-[#1d3a28] font-mono text-sm">
                            Total: Rp {ord.totalPrice.toLocaleString("id-ID")}
                          </span>

                          <div className="flex flex-wrap gap-2">
                            {isConflict && (
                              <>
                                <button
                                  onClick={() => {
                                    setRescheduleBookingId(ord.bookingId);
                                    setNewStartDate(ord.suggestedStartDate || toLocalIsoDate());
                                    setNewEndDate(ord.suggestedEndDate || ord.suggestedStartDate || toLocalIsoDate());
                                  }}
                                  className="px-3 py-1.5 bg-[#1d3a28] text-white font-mono text-[11px] font-bold uppercase cursor-pointer flex items-center gap-1"
                                >
                                  <Calendar className="w-3.5 h-3.5" /> Ubah Jadwal
                                </button>
                                <button
                                  onClick={() =>
                                    void runBookingAction({
                                      action: "cancel",
                                      bookingId: ord.bookingId,
                                    })
                                  }
                                  className="px-3 py-1.5 bg-rose-600 text-white font-mono text-[11px] font-bold uppercase cursor-pointer"
                                >
                                  Batalkan
                                </button>
                              </>
                            )}

                            {isPending && (
                              <button
                                onClick={() =>
                                  void runBookingAction({
                                    action: "cancel",
                                    bookingId: ord.bookingId,
                                  })
                                }
                                className="px-3 py-1.5 bg-white border border-rose-600 text-rose-600 font-mono text-[11px] font-bold uppercase cursor-pointer"
                              >
                                Batalkan Pengajuan
                              </button>
                            )}

                            {isApprovedUnpaid && (
                              <button
                                onClick={() => setPayingBookingId(ord.bookingId)}
                                className="px-4 py-2 bg-[#1d3a28] text-white text-[11px] font-bold uppercase font-mono flex items-center gap-1.5 cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5 text-[#c5922e]" /> Bayar QRIS Sekarang
                              </button>
                            )}

                            {isPaidOrInUse && (
                              <>
                                <Link
                                  href={`/chat/${ord.orderId}`}
                                  className="px-3 py-1.5 bg-white border border-stone-800 text-stone-900 text-[11px] font-bold uppercase rounded-sm flex items-center gap-1"
                                >
                                  <MessageSquare className="w-3 h-3" /> Chat Toko
                                </Link>
                                <Link
                                  href={`/ticket/${ord.orderId}`}
                                  className="px-3 py-1.5 bg-[#1d3a28] text-white text-[11px] font-bold uppercase rounded-sm flex items-center gap-1"
                                >
                                  <Ticket className="w-3 h-3" /> Tiket QR
                                </Link>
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

            {/* Permintaan Pemandu Wisata */}
            <div className="bg-white border border-stone-300 rounded-sm p-5 sm:p-6 space-y-4">
              <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-3 flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#1d3a28]" /> Permintaan Pemandu Wisata ({guideRequests.length})
              </h3>
              {guideRequests.length === 0 ? (
                <p className="text-xs text-stone-500 font-mono py-2">Belum ada permintaan pemandu dikirim.</p>
              ) : (
                guideRequests.map((req) => {
                  const normalized = normalizeGuideRequestStatus(req.status);
                  const overdueDays =
                    normalized === GUIDE_REQUEST_STATUS.PAID ? getDaysOverdue(req.tourDate) : 0;
                  return (
                    <div
                      key={req.id}
                      className={`p-4 border rounded-sm space-y-2 text-xs ${
                        normalized === GUIDE_REQUEST_STATUS.CONFLICT_RESCHEDULE
                          ? "bg-amber-50 border-amber-400"
                          : "bg-[#f4f2eb] border-stone-300"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                        <div>
                          <p className="font-bold text-sm text-stone-900">
                            {req.guideName} ({req.selectedDestination})
                          </p>
                          <p className="text-stone-600 font-mono">
                            Jadwal: {req.tourDate} • Tarif: Rp {req.price.toLocaleString("id-ID")}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {overdueDays > 0 && (
                            <span className="px-2 py-0.5 bg-rose-600 text-white font-mono text-[10px] font-bold uppercase">
                              LEWAT BATAS {overdueDays} HARI
                            </span>
                          )}
                          <span className="px-2 py-0.5 bg-amber-100 text-amber-800 font-mono text-[10px] font-bold uppercase">
                            {GUIDE_REQUEST_STATUS_LABEL[normalized]}
                          </span>
                        </div>
                      </div>

                      {req.conflictNote && (
                        <p className="p-2.5 bg-white border border-amber-300 text-amber-900">
                          {req.conflictNote}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        {normalized === GUIDE_REQUEST_STATUS.CONFLICT_RESCHEDULE && (
                          <>
                            <button
                              onClick={() => {
                                setRescheduleGuideId(req.id);
                                setNewGuideDate(toLocalIsoDate());
                              }}
                              className="px-3 py-1.5 bg-[#1d3a28] text-white font-mono text-[11px] font-bold uppercase cursor-pointer"
                            >
                              Ubah Tanggal Tur
                            </button>
                            <button
                              onClick={() =>
                                void runGuideAction({ action: "cancel", requestId: req.id })
                              }
                              className="px-3 py-1.5 bg-rose-600 text-white font-mono text-[11px] font-bold uppercase cursor-pointer"
                            >
                              Batalkan
                            </button>
                          </>
                        )}
                        {normalized === GUIDE_REQUEST_STATUS.PENDING && (
                          <button
                            onClick={() =>
                              void runGuideAction({ action: "cancel", requestId: req.id })
                            }
                            className="px-3 py-1.5 bg-white border border-rose-600 text-rose-600 font-mono text-[11px] font-bold uppercase cursor-pointer"
                          >
                            Batalkan
                          </button>
                        )}
                        {normalized === GUIDE_REQUEST_STATUS.APPROVED && (
                          <button
                            onClick={() => setPayingGuideReqId(req.id)}
                            className="px-4 py-2 bg-[#1d3a28] text-white text-xs font-bold uppercase font-mono rounded-sm flex items-center gap-1.5 cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5 text-[#c5922e]" /> Bayar QRIS Sekarang
                          </button>
                        )}
                        {(normalized === GUIDE_REQUEST_STATUS.PAID ||
                          normalized === GUIDE_REQUEST_STATUS.COMPLETED) && (
                          <Link
                            href={`/chat/${req.id}`}
                            className="px-4 py-2 bg-[#1d3a28] hover:bg-[#152a1b] text-white text-xs font-bold uppercase rounded-sm flex items-center gap-1.5"
                          >
                            <MessageSquare className="w-3.5 h-3.5" /> Buka Room Chat
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Modal Reschedule Booking */}
        {rescheduleBookingId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
            <div className="bg-[#f4f2eb] p-6 max-w-sm w-full border border-stone-800 space-y-4 text-xs">
              <div className="flex justify-between items-center border-b border-stone-300 pb-2">
                <h3 className="font-mono font-bold uppercase">Ubah Jadwal Sewa Alat</h3>
                <button onClick={() => setRescheduleBookingId(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div>
                <label className="block font-bold mb-1">Tanggal Mulai Baru</label>
                <input type="date" min={toLocalIsoDate()} value={newStartDate} onChange={(e) => {
                  setNewStartDate(e.target.value);
                  if (newEndDate < e.target.value) setNewEndDate(e.target.value);
                }} className="w-full p-2 bg-white border border-stone-300" />
              </div>
              <div>
                <label className="block font-bold mb-1">Tanggal Selesai Baru</label>
                <input type="date" min={newStartDate} value={newEndDate} onChange={(e) => setNewEndDate(e.target.value)} className="w-full p-2 bg-white border border-stone-300" />
              </div>
              <button
                disabled={isSubmitting}
                onClick={async () => {
                  setIsSubmitting(true);
                  const res = await runBookingAction({
                    action: "reschedule",
                    bookingId: rescheduleBookingId,
                    newStartDate,
                    newEndDate,
                  });
                  setIsSubmitting(false);
                  notify(res.message || "Jadwal baru diajukan.", res.success ? "success" : "error");
                  if (res.success) setRescheduleBookingId(null);
                }}
                className="w-full py-2.5 bg-[#1d3a28] text-white font-mono font-bold uppercase cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? "Mengajukan..." : "Ajukan Jadwal Baru"}
              </button>
            </div>
          </div>
        )}

        {/* Modal Reschedule Guide */}
        {rescheduleGuideId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
            <div className="bg-[#f4f2eb] p-6 max-w-sm w-full border border-stone-800 space-y-4 text-xs">
              <div className="flex justify-between items-center border-b border-stone-300 pb-2">
                <h3 className="font-mono font-bold uppercase">Ubah Tanggal Tur Pemandu</h3>
                <button onClick={() => setRescheduleGuideId(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div>
                <label className="block font-bold mb-1">Tanggal Baru</label>
                <input type="date" min={toLocalIsoDate()} value={newGuideDate} onChange={(e) => setNewGuideDate(e.target.value)} className="w-full p-2 bg-white border border-stone-300" />
              </div>
              <button
                disabled={isSubmitting}
                onClick={async () => {
                  setIsSubmitting(true);
                  const res = await runGuideAction({
                    action: "reschedule",
                    requestId: rescheduleGuideId,
                    tourDate: newGuideDate,
                  });
                  setIsSubmitting(false);
                  notify(res.message || "Tanggal baru diajukan.", res.success ? "success" : "error");
                  if (res.success) setRescheduleGuideId(null);
                }}
                className="w-full py-2.5 bg-[#1d3a28] text-white font-mono font-bold uppercase cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? "Mengajukan..." : "Ajukan Tanggal Baru"}
              </button>
            </div>
          </div>
        )}

        {/* Modal Bayar QRIS Sewa Alat */}
        {payingBookingId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
            <div className="bg-[#f4f2eb] p-8 rounded-sm max-w-sm w-full text-center border border-stone-300 shadow-2xl space-y-6">
              <div className="flex justify-between items-center border-b border-stone-300 pb-2">
                <h3 className="font-extrabold text-sm uppercase font-mono">BAYAR SEWA ALAT</h3>
                <button onClick={() => setPayingBookingId(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="bg-white p-4 border border-stone-300 rounded-sm inline-block">
                <img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=GAMTARA-BOOKING-PAYMENT" alt="QRIS Code" className="w-44 h-44 mx-auto" />
              </div>
              <button
                disabled={isSubmitting}
                onClick={async () => {
                  setIsSubmitting(true);
                  const res = await runBookingAction({ action: "pay", bookingId: payingBookingId });
                  setIsSubmitting(false);
                  notify(res.message || "Pembayaran berhasil diproses.", res.success ? "success" : "error");
                  if (res.success) setPayingBookingId(null);
                }}
                className="w-full py-3 bg-[#1d3a28] hover:bg-[#152a1b] text-white rounded-sm font-mono text-xs uppercase font-bold tracking-wider cursor-pointer shadow-md disabled:opacity-50"
              >
                {isSubmitting ? "Memproses..." : "Simulasi Bayar Sekarang"}
              </button>
            </div>
          </div>
        )}

        {/* Modal Bayar QRIS Pemandu */}
        {payingGuideReqId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
            <div className="bg-[#f4f2eb] p-8 rounded-sm max-w-sm w-full text-center border border-stone-300 shadow-2xl space-y-6">
              <div className="flex justify-between items-center border-b border-stone-300 pb-2">
                <h3 className="font-extrabold text-sm uppercase font-mono">BAYAR JASA PEMANDU</h3>
                <button onClick={() => setPayingGuideReqId(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="bg-white p-4 border border-stone-300 rounded-sm inline-block">
                <img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=GAMTARA-GUIDE-PAYMENT" alt="QRIS Code" className="w-44 h-44 mx-auto" />
              </div>
              <button
                disabled={isSubmitting}
                onClick={async () => {
                  setIsSubmitting(true);
                  const res = await runGuideAction({ action: "pay", requestId: payingGuideReqId });
                  setIsSubmitting(false);
                  notify(res.message || "Pembayaran pemandu berhasil diproses.", res.success ? "success" : "error");
                  if (res.success) setPayingGuideReqId(null);
                }}
                className="w-full py-3 bg-[#1d3a28] hover:bg-[#152a1b] text-white rounded-sm font-mono text-xs uppercase font-bold tracking-wider cursor-pointer shadow-md disabled:opacity-50"
              >
                {isSubmitting ? "Memproses..." : "Simulasi Bayar Sekarang"}
              </button>
            </div>
          </div>
        )}

        {/* Modal Bayar Tagihan Ganti Rugi Sengketa */}
        {payingDisputeId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
            <div className="bg-[#f4f2eb] p-8 rounded-sm max-w-sm w-full text-center border border-stone-300 shadow-2xl space-y-6">
              <div className="flex justify-between items-center border-b border-stone-300 pb-2">
                <h3 className="font-extrabold text-sm uppercase font-mono text-rose-700">BAYAR TAGIHAN GANTI RUGI</h3>
                <button onClick={() => setPayingDisputeId(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="bg-white p-4 border border-stone-300 rounded-sm inline-block">
                <img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=GAMTARA-DISPUTE-PAYMENT" alt="QRIS Code" className="w-44 h-44 mx-auto" />
              </div>
              <button
                disabled={isSubmitting}
                onClick={async () => {
                  setIsSubmitting(true);
                  const res = await runDisputeAction({ action: "pay_fine", disputeId: payingDisputeId });
                  setIsSubmitting(false);
                  notify(res.message || "Tagihan denda berhasil dilunasi.", res.success ? "success" : "error");
                  if (res.success) setPayingDisputeId(null);
                }}
                className="w-full py-3 bg-rose-700 hover:bg-rose-800 text-white rounded-sm font-mono text-xs uppercase font-bold tracking-wider cursor-pointer shadow-md disabled:opacity-50"
              >
                {isSubmitting ? "Memproses..." : "Lunasi Tagihan Sengketa"}
              </button>
            </div>
          </div>
        )}

        {isLogoutModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
            <div className="bg-[#f4f2eb] p-8 rounded-sm max-w-sm w-full text-center border border-stone-300 shadow-2xl space-y-6">
              <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-2 border border-rose-200">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="font-extrabold text-lg text-stone-900">Konfirmasi Keluar</h3>
              <p className="text-xs text-stone-600">Apakah Anda yakin ingin keluar dari akun GAMTARA?</p>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setIsLogoutModalOpen(false)} className="flex-1 py-3 bg-white border border-stone-300 text-stone-800 font-bold rounded-sm text-xs uppercase cursor-pointer hover:bg-stone-100">
                  Batal
                </button>
                <button onClick={handleConfirmLogout} className="flex-1 py-3 bg-rose-600 text-white font-bold rounded-sm text-xs uppercase cursor-pointer hover:bg-rose-700">
                  Ya, Keluar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
