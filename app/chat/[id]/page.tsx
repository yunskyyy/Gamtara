"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { Navbar } from "@/components/features/landing/navbar";
import { useAuth } from "@/lib/context/auth-context";
import { Send, ArrowLeft, ShieldCheck, ShieldX, User, Store, Lock } from "lucide-react";
import {
  GUIDE_REQUEST_STATUS,
  GUIDE_REQUEST_STATUS_LABEL,
  USER_ROLE,
  getBookingStatusLabel,
  isBookingChatLocked,
  normalizeGuideRequestStatus,
} from "@/lib/constants/domain";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface ChatMessageRow {
  id: string;
  order_or_request_id: string;
  sender_id?: string | null;
  sender_name: string;
  text: string;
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
  const [sendError, setSendError] = React.useState<string | null>(null);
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

    fetchMessagesAndOrder();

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
  let statusBadge = "Menunggu Data Transaksi";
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
      statusBadge = "Chat Terkunci";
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
      ? "Chat Terkunci"
      : getBookingStatusLabel(orderDetails.status);
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isChatLocked || !supabase) return;
    setSendError(null);
    const textToSend = inputText.trim();
    const { data: insertedMsg, error } = await supabase
      .from("chat_messages")
      .insert([
        {
          order_or_request_id: id,
          sender_id: user.id,
          sender_name: user.name,
          text: textToSend,
        },
      ])
      .select("*")
      .single();

    if (error) {
      setSendError("Pesan gagal terkirim: " + error.message);
      return;
    }

    if (insertedMsg) {
      const msgRow = insertedMsg as ChatMessageRow;
      setMessages((prev) => (prev.some((m) => m.id === msgRow.id) ? prev : [...prev, msgRow]));
    }
    setInputText("");
  };

  const formatTime = (isoString?: string) => {
    if (!isoString) return "";
    const d = new Date(isoString);
    return Number.isNaN(d.getTime())
      ? ""
      : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-28 pb-16 px-4 sm:px-10 text-stone-900 font-sans">
      <Navbar />
      <div className="max-w-3xl mx-auto space-y-4">
        <button onClick={() => router.back()} className="inline-flex items-center gap-2 text-xs font-mono font-bold text-stone-600 hover:text-[#1d3a28] uppercase cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Kembali
        </button>

        <div className="bg-white border border-stone-300 rounded-sm overflow-hidden shadow-sm flex flex-col h-[580px]">
          <div className="bg-[#1d3a28] text-white p-4 flex justify-between items-center border-b border-stone-800">
            <div>
              <span className="font-mono text-[10px] text-[#c5922e] uppercase font-bold tracking-widest block mb-1">// ROOM CHAT TERVERIFIKASI</span>
              <h2 className="text-base font-extrabold flex items-center gap-2">
                {isGuideChat ? <User className="w-4 h-4 text-emerald-300" /> : <Store className="w-4 h-4 text-emerald-300" />} Kontak: {targetName}
              </h2>
              <p className="text-[10px] text-stone-300 font-mono mt-1">{subtitle}</p>
            </div>
            {isChatLocked ? (
              <span className="px-2.5 py-1 bg-rose-900/60 border border-rose-500/40 text-rose-300 font-mono text-[10px] uppercase font-bold flex items-center gap-1"><Lock className="w-3.5 h-3.5" /> {statusBadge}</span>
            ) : (
              <span className="px-2.5 py-1 bg-emerald-900/60 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] uppercase font-bold flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> {statusBadge}</span>
            )}
          </div>

          <div className="flex-1 p-6 overflow-y-auto space-y-3 bg-[#f9f8f3] text-xs">
            {messages.map((msg) => {
              const isMine = msg.sender_id
                ? msg.sender_id === user.id
                : msg.sender_name === user.name;
              return (
                <div key={msg.id} className={`p-3.5 rounded-sm max-w-[80%] space-y-1 ${isMine ? "ml-auto bg-[#1d3a28] text-white" : "bg-white border border-stone-300 text-stone-900"}`}>
                  <div className="flex justify-between items-center gap-4 text-[10px] opacity-75 font-mono"><span className="font-bold">{msg.sender_name}</span><span>{formatTime(msg.created_at)}</span></div>
                  <p className="text-xs leading-relaxed">{msg.text}</p>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {sendError && (
            <div className="px-4 py-2 bg-rose-50 border-t border-rose-200 text-rose-700 text-[11px] font-mono">
              {sendError}
            </div>
          )}

          <form onSubmit={handleSend} className="p-3 bg-white border-t border-stone-300 flex gap-2">
            <input type="text" disabled={isChatLocked} placeholder={isChatLocked ? "Transaksi selesai. Chat dikunci." : "Ketik pesan koordinasi..."} value={inputText} onChange={(e) => setInputText(e.target.value)} className="flex-1 px-4 py-2.5 bg-[#f4f2eb] border border-stone-300 text-xs focus:outline-none focus:border-[#1d3a28] rounded-sm disabled:opacity-50" />
            <button type="submit" disabled={isChatLocked} className="px-5 py-2.5 bg-[#1d3a28] hover:bg-[#152a1b] text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer rounded-sm disabled:opacity-50">
              <span>Kirim</span><Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
