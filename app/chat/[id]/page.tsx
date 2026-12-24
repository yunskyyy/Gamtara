"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { Navbar } from "@/components/features/landing/navbar";
import { useAuth } from "@/lib/context/auth-context";
import {
  Send,
  ArrowLeft,
  ShieldCheck,
  ShieldX,
  User,
  Store,
  Lock,
  Camera,
  Image as ImageIcon,
  MapPin,
} from "lucide-react";
import {
  CHAT_MESSAGE_TYPE,
  GUIDE_REQUEST_STATUS,
  GUIDE_REQUEST_STATUS_LABEL,
  USER_ROLE,
  getBookingStatusLabel,
  isBookingChatLocked,
  normalizeGuideRequestStatus,
  type ChatMessageType,
} from "@/lib/constants/domain";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getCurrentPositionWithFallback } from "@/lib/utils/geo-utils";
import { useFeedback } from "@/lib/context/feedback-context";

interface ChatMessageRow {
  id: string;
  order_or_request_id: string;
  sender_id?: string | null;
  sender_name: string;
  text: string;
  message_type?: string | null;
  attachment_url?: string | null;
  created_at?: string;
}

interface BookingOrderDetail {
  id: string;
  customer_id: string;
  qr_code_token: string;
  total_amount: number | string;
  status: string;
  customer?: { full_name?: string | null } | null;
  stores?: { store_name?: string | null; owner_id?: string | null } | null;
}

interface GuideOrderDetail {
  id: string;
  request_code: string;
  customer_id: string;
  selected_destination: string;
  status: string;
  customer?: { full_name?: string | null } | null;
  guide?: {
    profile_id?: string | null;
    profile?: { full_name?: string | null } | null;
  } | null;
}

const QUICK_REPLIES = [
  "Halo, barang/jadwal sudah siap ya?",
  "Posisi saya sudah di titik jemput",
  "Bisa share lokasi pastinya?",
  "Terima kasih, aman semua!",
];

export default function ChatRoomPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const { user, isLoaded } = useAuth();

  const [inputText, setInputText] = React.useState("");
  const [messages, setMessages] = React.useState<ChatMessageRow[]>([]);
  const [orderDetails, setOrderDetails] = React.useState<BookingOrderDetail | null>(null);
  const [guideDetails, setGuideDetails] = React.useState<GuideOrderDetail | null>(null);
  const [isLoadingRoom, setIsLoadingRoom] = React.useState(true);
  const [isSending, setIsSending] = React.useState(false);
  const [isLocating, setIsLocating] = React.useState(false);
  const [sendError, setSendError] = React.useState<string | null>(null);
  const { notify } = useFeedback();
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  React.useEffect(() => {
    if (!id || !supabase || !user) return;
    let isMounted = true;

    const fetchMessagesAndOrder = async () => {
      const [{ data: msgData }, orderRes, guideRes] = await Promise.all([
        supabase
          .from("chat_messages")
          .select("*")
          .eq("order_or_request_id", id)
          .order("created_at", { ascending: true }),
        id.startsWith("TRX-")
          ? supabase
              .from("bookings")
              .select(
                "id, customer_id, qr_code_token, total_amount, status, customer:profiles!customer_id(full_name), stores(store_name, owner_id)"
              )
              .eq("qr_code_token", id)
              .single()
          : Promise.resolve({ data: null }),
        id.startsWith("REQ-")
          ? supabase
              .from("guide_requests")
              .select(
                "id, request_code, customer_id, selected_destination, status, customer:profiles!customer_id(full_name), guide:guide_profiles!guide_id(profile_id, profile:profiles!profile_id(full_name))"
              )
              .eq("request_code", id)
              .single()
          : Promise.resolve({ data: null }),
      ]);

      if (!isMounted) return;
      if (msgData) setMessages(msgData as ChatMessageRow[]);
      if (orderRes.data) setOrderDetails(orderRes.data as unknown as BookingOrderDetail);
      if (guideRes.data) setGuideDetails(guideRes.data as unknown as GuideOrderDetail);
      setIsLoadingRoom(false);
    };

    void fetchMessagesAndOrder();

    const channel = supabase
      .channel(`room_${id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `order_or_request_id=eq.${id}`,
        },
        (payload) => {
          const newMsg = payload.new as ChatMessageRow;
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [id, supabase, user]);

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (!isLoaded || (user && isLoadingRoom)) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-28 pb-16 px-4 sm:px-10 text-stone-900 font-sans">
        <Navbar />
        <div className="max-w-3xl mx-auto text-center py-20 font-mono text-xs text-stone-500">
          Memuat ruang obrolan...
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-28 pb-16 px-4 sm:px-10 text-stone-900 font-sans">
        <Navbar />
        <div className="max-w-md mx-auto bg-white p-8 border border-stone-300 text-center space-y-4 mt-12">
          <ShieldX className="w-10 h-10 text-rose-600 mx-auto" />
          <h2 className="text-lg font-bold">Silakan Masuk Terlebih Dahulu</h2>
          <button onClick={() => router.push("/")} className="bg-[#1d3a28] text-white px-6 py-2.5 font-mono text-xs uppercase font-bold cursor-pointer">
            Kembali ke Beranda
          </button>
        </div>
      </main>
    );
  }

  const isGuideChat = !!guideDetails;
  const isAuthorized =
    user.role === USER_ROLE.ADMIN ||
    (orderDetails &&
      (orderDetails.customer_id === user.id ||
        orderDetails.stores?.owner_id === user.id)) ||
    (guideDetails &&
      (guideDetails.customer_id === user.id ||
        guideDetails.guide?.profile_id === user.id));

  if (!isAuthorized) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-28 pb-16 px-4 sm:px-10 text-stone-900 font-sans">
        <Navbar />
        <div className="max-w-md mx-auto bg-white p-8 border border-stone-300 text-center space-y-4 mt-12">
          <ShieldX className="w-10 h-10 text-rose-600 mx-auto" />
          <h2 className="text-lg font-bold">Akses Room Chat Ditolak</h2>
          <p className="text-xs text-stone-600">Anda tidak terdaftar sebagai pihak dalam transaksi ini, atau transaksi tidak ditemukan.</p>
          <button onClick={() => router.back()} className="bg-[#1d3a28] text-white px-6 py-2.5 font-mono text-xs uppercase font-bold cursor-pointer">
            Kembali
          </button>
        </div>
      </main>
    );
  }

  let targetName = "Mitra GAMTARA";
  let subtitle = "";
  let statusBadge = "Aktif";
  let isChatLocked = false;

  if (guideDetails) {
    targetName =
      user.role === USER_ROLE.GUIDE
        ? guideDetails.customer?.full_name || "Wisatawan"
        : guideDetails.guide?.profile?.full_name || "Pemandu Wisata";
    subtitle = `Destinasi: ${guideDetails.selected_destination}`;
    const normalizedGuideStatus = normalizeGuideRequestStatus(guideDetails.status);
    if (
      normalizedGuideStatus === GUIDE_REQUEST_STATUS.COMPLETED ||
      normalizedGuideStatus === GUIDE_REQUEST_STATUS.REJECTED
    ) {
      isChatLocked = true;
      statusBadge = "Selesai (Arsip)";
    } else {
      statusBadge = GUIDE_REQUEST_STATUS_LABEL[normalizedGuideStatus];
    }
  } else if (orderDetails) {
    targetName =
      user.role === USER_ROLE.VENDOR
        ? orderDetails.customer?.full_name || "Wisatawan"
        : orderDetails.stores?.store_name || "Toko Alat Outdoor";
    subtitle = `Total Transaksi: Rp ${Number(orderDetails.total_amount).toLocaleString("id-ID")}`;
    isChatLocked = isBookingChatLocked(orderDetails.status);
    statusBadge = isChatLocked
      ? "Selesai (Arsip)"
      : getBookingStatusLabel(orderDetails.status);
  }

  const sendMessagePayload = async (
    textToSend: string,
    messageType: ChatMessageType = CHAT_MESSAGE_TYPE.TEXT,
    attachmentUrl = ""
  ) => {
    if (!supabase || isChatLocked || isSending) return;
    setIsSending(true);
    setSendError(null);

    const { data: insertedMsg, error } = await supabase
      .from("chat_messages")
      .insert([
        {
          order_or_request_id: id,
          sender_id: user.id,
          sender_name: user.name,
          text: textToSend,
          message_type: messageType,
          attachment_url: attachmentUrl,
        },
      ])
      .select("*")
      .single();

    setIsSending(false);
    if (error) {
      setSendError("Pesan gagal terkirim: " + error.message);
      return false;
    }

    if (insertedMsg) {
      const msgRow = insertedMsg as ChatMessageRow;
      setMessages((prev) => (prev.some((m) => m.id === msgRow.id) ? prev : [...prev, msgRow]));
    }
    return true;
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    const text = inputText.trim();
    const ok = await sendMessagePayload(text, CHAT_MESSAGE_TYPE.TEXT);
    if (ok) setInputText("");
  };

  const handleSendImage = async (file?: File) => {
    if (!file || !supabase || isChatLocked) return;
    setIsSending(true);
    const ext = file.name.split(".").pop() || "jpg";
    const filePath = `chat/${id}-${Date.now()}.${ext}`;
    const { error: uploadErr } = await supabase.storage
      .from("gamtara-storage")
      .upload(filePath, file);
    if (uploadErr) {
      setSendError("Gagal mengunggah foto: " + uploadErr.message);
      setIsSending(false);
      return;
    }
    const url = supabase.storage.from("gamtara-storage").getPublicUrl(filePath).data.publicUrl;
    setIsSending(false);
    await sendMessagePayload("Mengirim foto koordinasi", CHAT_MESSAGE_TYPE.IMAGE, url);
  };

  const handleShareLocation = async () => {
    if (isChatLocked || isLocating) return;
    setSendError(null);
    setIsLocating(true);
    const geo = await getCurrentPositionWithFallback();
    setIsLocating(false);

    if (!geo.ok) {
      setSendError(geo.message);
      notify(geo.message, "error");
      return;
    }

    const mapsUrl = `https://www.google.com/maps?q=${geo.lat},${geo.lng}`;
    await sendMessagePayload("Lokasi saya saat ini", CHAT_MESSAGE_TYPE.LOCATION, mapsUrl);
  };

  const formatTime = (isoString?: string) => {
    if (!isoString) return "";
    const d = new Date(isoString);
    return Number.isNaN(d.getTime())
      ? ""
      : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-24 pb-12 px-4 sm:px-10 text-stone-900 font-sans">
      <Navbar />
      <div className="max-w-3xl mx-auto space-y-4">
        <button onClick={() => router.back()} className="inline-flex items-center gap-2 text-xs font-mono font-bold text-stone-600 hover:text-[#1d3a28] uppercase cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Kembali
        </button>

        <div className="bg-white border border-stone-300 rounded-lg overflow-hidden shadow-md flex flex-col h-[640px]">
          <div className="bg-[#1d3a28] text-white p-4 flex justify-between items-center border-b border-stone-800">
            <div>
              <span className="font-mono text-[10px] text-[#c5922e] uppercase font-bold tracking-widest block mb-0.5">
                {"// OBROLAN LANGSUNG REAL-TIME"}
              </span>
              <h2 className="text-base font-extrabold flex items-center gap-2">
                {isGuideChat ? <User className="w-4 h-4 text-emerald-300" /> : <Store className="w-4 h-4 text-emerald-300" />}
                {targetName}
              </h2>
              <p className="text-[11px] text-stone-300 mt-0.5">{subtitle}</p>
            </div>
            {isChatLocked ? (
              <span className="px-2.5 py-1 rounded-full bg-stone-800 border border-stone-600 text-stone-200 font-mono text-[10px] uppercase font-bold flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" /> {statusBadge}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-emerald-900/60 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] uppercase font-bold flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> {statusBadge}
              </span>
            )}
          </div>

          <div className="flex-1 p-5 overflow-y-auto space-y-3 bg-[#f9f8f3] text-xs">
            {messages.length === 0 && (
              <div className="text-center py-12 text-stone-500 space-y-1">
                <p className="font-bold text-stone-700">Belum ada pesan di obrolan ini</p>
                <p className="text-[11px]">Mulai sapa {targetName} untuk koordinasi titik temu atau kondisi barang.</p>
              </div>
            )}

            {messages.map((msg) => {
              const isMine = msg.sender_id
                ? msg.sender_id === user.id
                : msg.sender_name === user.name;
              return (
                <div
                  key={msg.id}
                  className={`p-3.5 rounded-xl max-w-[80%] space-y-1.5 shadow-sm ${
                    isMine
                      ? "ml-auto bg-[#1d3a28] text-white rounded-br-none"
                      : "bg-white border border-stone-200 text-stone-900 rounded-bl-none"
                  }`}
                >
                  <div className="flex justify-between items-center gap-4 text-[10px] opacity-75 font-mono">
                    <span className="font-bold">{msg.sender_name}</span>
                    <span>{formatTime(msg.created_at)}</span>
                  </div>
                  {msg.message_type === CHAT_MESSAGE_TYPE.IMAGE && msg.attachment_url && (
                    <a href={msg.attachment_url} target="_blank" rel="noreferrer" className="block">
                      <img
                        src={msg.attachment_url}
                        alt="Lampiran Foto"
                        className="max-h-56 rounded-lg object-cover border border-white/20"
                      />
                    </a>
                  )}
                  {msg.message_type === CHAT_MESSAGE_TYPE.LOCATION && msg.attachment_url ? (
                    <a
                      href={msg.attachment_url}
                      target="_blank"
                      rel="noreferrer"
                      className={`inline-flex items-center gap-1.5 underline font-bold ${
                        isMine ? "text-emerald-200" : "text-[#1d3a28]"
                      }`}
                    >
                      <MapPin className="w-3.5 h-3.5" /> Buka Lokasi di Google Maps
                    </a>
                  ) : (
                    <p className="text-xs leading-relaxed">{msg.text}</p>
                  )}
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {!isChatLocked && (
            <div className="px-3 py-2 bg-stone-50 border-t border-stone-200 flex gap-1.5 overflow-x-auto">
              {QUICK_REPLIES.map((qr) => (
                <button
                  key={qr}
                  type="button"
                  onClick={() => void sendMessagePayload(qr, CHAT_MESSAGE_TYPE.TEXT)}
                  className="px-3 py-1 bg-white border border-stone-300 hover:bg-[#1d3a28] hover:text-white rounded-full text-[11px] shrink-0 transition-colors cursor-pointer"
                >
                  {qr}
                </button>
              ))}
            </div>
          )}

          {sendError && (
            <div className="px-4 py-2 bg-rose-50 border-t border-rose-200 text-rose-700 text-[11px] font-mono">
              {sendError}
            </div>
          )}

          <form onSubmit={handleSend} className="p-3 bg-white border-t border-stone-300 flex items-center gap-2">
            {!isChatLocked && (
              <>
                <label className="p-2.5 bg-[#f4f2eb] border border-stone-300 hover:bg-stone-200 rounded-md cursor-pointer" title="Kirim Foto Galeri">
                  <ImageIcon className="w-4 h-4 text-stone-700" />
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleSendImage(e.target.files?.[0])} />
                </label>
                <label className="p-2.5 bg-[#f4f2eb] border border-stone-300 hover:bg-stone-200 rounded-md cursor-pointer" title="Ambil Foto Kamera">
                  <Camera className="w-4 h-4 text-stone-700" />
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void handleSendImage(e.target.files?.[0])} />
                </label>
                <button
                  type="button"
                  disabled={isLocating}
                  onClick={() => void handleShareLocation()}
                  className="p-2.5 bg-[#f4f2eb] border border-stone-300 hover:bg-stone-200 rounded-md cursor-pointer disabled:opacity-50"
                  title={isLocating ? "Mendeteksi GPS..." : "Bagikan Lokasi GPS"}
                >
                  <MapPin className={`w-4 h-4 text-[#1d3a28] ${isLocating ? "animate-pulse" : ""}`} />
                </button>
              </>
            )}

            <input
              type="text"
              disabled={isChatLocked || isSending}
              placeholder={isChatLocked ? "Transaksi selesai. Riwayat chat tersimpan." : "Tulis pesan santai atau koordinasi..."}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="flex-1 px-4 py-2.5 bg-[#f4f2eb] border border-stone-300 text-xs focus:outline-none focus:border-[#1d3a28] rounded-md disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isChatLocked || isSending}
              className="px-4 py-2.5 bg-[#1d3a28] hover:bg-[#152a1b] text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer rounded-md disabled:opacity-50"
            >
              <span>Kirim</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
