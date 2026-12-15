"use client";

import * as React from "react";
import {
  BOOKING_STATUS,
  DISPUTE_STATUS,
  GUIDE_REQUEST_STATUS,
  USER_ROLE,
  type BookingStatus,
  type DisputeStatus,
  type GuideRequestStatus,
  type PayoutStatus,
} from "@/lib/constants/domain";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/context/auth-context";

export interface ToolOrderItem {
  id: string;
  name: string;
  price: number;
  ownerName: string;
  img: string;
  vendorId: string;
  lat: number;
  lng: number;
}

export interface StoreOrderGroup {
  bookingId: string;
  orderId: string;
  storeId: string;
  ownerName: string;
  clientName: string;
  items: ToolOrderItem[];
  totalPrice: number;
  startDate: string;
  endDate: string;
  status: BookingStatus | string;
  deliveryType?: string;
  shippingFee?: number;
  meetingPoint?: string;
  photoBefore?: string;
  photoAfter?: string;
}

export interface GuideRequest {
  dbId: string;
  id: string;
  guideId: string;
  guideName: string;
  clientName: string;
  selectedDestination: string;
  tourDate: string;
  price: number;
  avatar: string;
  status: GuideRequestStatus | string;
}

export interface DisputeItem {
  id: string;
  bookingId: string;
  orderId: string;
  itemName: string;
  ownerName: string;
  clientName: string;
  photoBefore: string;
  photoAfter: string;
  claimAmount: number;
  dueDate: string;
  status: DisputeStatus | string;
}

export interface PayoutItem {
  id: string;
  partnerName: string;
  role: string;
  amount: number;
  status: PayoutStatus | string;
}

export interface BookingContextType {
  selectedTools: ToolOrderItem[];
  storeOrders: StoreOrderGroup[];
  guideRequests: GuideRequest[];
  disputes: DisputeItem[];
  payouts: PayoutItem[];
  toggleTool: (tool: ToolOrderItem) => void;
  removeToolsByIds: (ids: string[]) => void;
  createGuideRequest: (
    guide: { id: string; name: string; price: number; avatar: string },
    destination: string,
    clientName: string,
    tourDate: string
  ) => Promise<boolean>;
  updateGuideStatus: (requestId: string, status: GuideRequestStatus) => Promise<void>;
  payGuideRequest: (requestId: string) => Promise<void>;
  cancelGuideRequest: (requestId: string) => Promise<void>;
  resolveDispute: (disputeId: string, action: DisputeStatus) => Promise<void>;
  refreshBookings: () => Promise<void>;
  clearBooking: () => void;
  totalPrice: number;
}

const BookingContext = React.createContext<BookingContextType | undefined>(undefined);

const CART_STORAGE_KEY = "gamtara_cart";

export function BookingProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  const [selectedTools, setSelectedTools] = React.useState<ToolOrderItem[]>([]);
  const [cartLoaded, setCartLoaded] = React.useState(false);

  const [storeOrders, setStoreOrders] = React.useState<StoreOrderGroup[]>([]);
  const [guideRequests, setGuideRequests] = React.useState<GuideRequest[]>([]);
  const [disputes, setDisputes] = React.useState<DisputeItem[]>([]);
  const [payouts, setPayouts] = React.useState<PayoutItem[]>([]);

  React.useEffect(() => {
    try {
      const savedCart = localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        setSelectedTools(JSON.parse(savedCart));
      }
    } catch {
      // Abaikan jika JSON lokal rusak
    } finally {
      setCartLoaded(true);
    }
  }, []);

  React.useEffect(() => {
    if (cartLoaded) {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(selectedTools));
    }
  }, [selectedTools, cartLoaded]);

  const refreshBookings = React.useCallback(async () => {
    if (!supabase || !user) {
      setStoreOrders([]);
      setGuideRequests([]);
      setDisputes([]);
      setPayouts([]);
      return;
    }

    // 1. Ambil bookings untuk customer / admin
    if (user.role === USER_ROLE.CUSTOMER || user.role === USER_ROLE.ADMIN) {
      let query = supabase
        .from("bookings")
        .select(
          "*, stores(id, store_name, lat, lng), customer:profiles!customer_id(full_name), booking_items(id, start_date, end_date, photo_before, photo_after, products(id, name, daily_price, img_url))"
        )
        .order("created_at", { ascending: false });

      if (user.role === USER_ROLE.CUSTOMER) {
        query = query.eq("customer_id", user.id);
      }

      const { data: bookingRows } = await query;
      if (bookingRows) {
        setStoreOrders(
          bookingRows.map((b: any) => {
            const firstItem = b.booking_items?.[0];
            return {
              bookingId: b.id,
              orderId: b.qr_code_token || b.id,
              storeId: b.store_id || "",
              ownerName: b.stores?.store_name || "Toko Mitra",
              clientName: b.customer?.full_name || user.name,
              items: (b.booking_items || []).map((bi: any) => ({
                id: bi.products?.id || bi.id,
                name: bi.products?.name || "Peralatan Sewa",
                price: Number(bi.products?.daily_price || 0),
                ownerName: b.stores?.store_name || "Toko Mitra",
                img: bi.products?.img_url || "",
                vendorId: b.store_id || "",
                lat: b.stores?.lat || 0,
                lng: b.stores?.lng || 0,
              })),
              totalPrice: Number(b.total_amount || 0),
              startDate: firstItem?.start_date || "-",
              endDate: firstItem?.end_date || "-",
              status: b.status || BOOKING_STATUS.PAID,
              deliveryType: b.delivery_type,
              shippingFee: Number(b.shipping_fee || 0),
              meetingPoint: b.meeting_point,
              photoBefore: firstItem?.photo_before || undefined,
              photoAfter: firstItem?.photo_after || undefined,
            };
          })
        );
      }
    }

    // 2. Ambil permintaan pemandu (RLS memfilter sesuai user login)
    const { data: reqRows } = await supabase
      .from("guide_requests")
      .select(
        "*, guide:guide_profiles!guide_id(id, profile_id, profile:profiles!profile_id(full_name, avatar_url)), customer:profiles!customer_id(full_name)"
      )
      .order("created_at", { ascending: false });

    if (reqRows) {
      setGuideRequests(
        reqRows.map((r: any) => ({
          dbId: r.id,
          id: r.request_code,
          guideId: r.guide_id,
          guideName: r.guide?.profile?.full_name || "Pemandu Wisata",
          clientName: r.customer?.full_name || "Wisatawan",
          selectedDestination: r.selected_destination,
          tourDate: r.tour_date,
          price: Number(r.price || 0),
          avatar:
            r.guide?.profile?.avatar_url ||
            "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop",
          status: r.status || GUIDE_REQUEST_STATUS.PENDING,
        }))
      );
    }

    // 3. Ambil disputes
    const { data: disputeRows } = await supabase
      .from("disputes")
      .select(
        "*, booking:bookings!booking_id(id, qr_code_token, customer:profiles!customer_id(full_name), store:stores!store_id(store_name), booking_items(photo_before, photo_after, products(name)))"
      );

    if (disputeRows) {
      setDisputes(
        disputeRows.map((d: any) => {
          const items = d.booking?.booking_items || [];
          return {
            id: d.id,
            bookingId: d.booking_id,
            orderId: d.booking?.qr_code_token || d.booking_id,
            itemName:
              items
                .map((i: any) => i.products?.name)
                .filter(Boolean)
                .join(", ") || "Peralatan Sewa",
            ownerName: d.booking?.store?.store_name || "Toko Mitra",
            clientName: d.booking?.customer?.full_name || "Wisatawan",
            photoBefore: items[0]?.photo_before || "",
            photoAfter: items[0]?.photo_after || "",
            claimAmount: Number(d.total_fine || 0),
            dueDate: d.due_date,
            status: d.status || DISPUTE_STATUS.INVESTIGATING,
          };
        })
      );
    }

    // 4. Ambil payouts (untuk admin / partner)
    const { data: payoutRows } = await supabase
      .from("payouts")
      .select("*, partner:profiles!partner_id(full_name)")
      .order("created_at", { ascending: false });

    if (payoutRows) {
      setPayouts(
        payoutRows.map((p: any) => ({
          id: p.id,
          partnerName: p.partner?.full_name || "Mitra GAMTARA",
          role: p.role,
          amount: Number(p.amount || 0),
          status: p.status,
        }))
      );
    }
  }, [supabase, user]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void refreshBookings();
    }, 0);

    if (!supabase || !user) return () => clearTimeout(timer);

    const channel = supabase
      .channel(`bookings_live_${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => {
        void refreshBookings();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "guide_requests" }, () => {
        void refreshBookings();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "disputes" }, () => {
        void refreshBookings();
      })
      .subscribe();

    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [refreshBookings, supabase, user]);

  const toggleTool = (tool: ToolOrderItem) =>
    setSelectedTools((prev) =>
      prev.some((t) => t.id === tool.id)
        ? prev.filter((t) => t.id !== tool.id)
        : [...prev, tool]
    );

  const removeToolsByIds = (ids: string[]) =>
    setSelectedTools((prev) => prev.filter((t) => !ids.includes(t.id)));

  const clearBooking = () => setSelectedTools([]);

  const createGuideRequest = async (
    guide: { id: string; name: string; price: number; avatar: string },
    destination: string,
    _clientName: string,
    tourDate: string
  ) => {
    if (!supabase || !user) return false;
    const requestCode = `REQ-${Date.now().toString().slice(-6)}`;
    const { error } = await supabase.from("guide_requests").insert([
      {
        request_code: requestCode,
        guide_id: guide.id,
        customer_id: user.id,
        selected_destination: destination,
        tour_date: tourDate,
        price: guide.price,
        status: GUIDE_REQUEST_STATUS.PENDING,
      },
    ]);
    if (error) {
      alert("Gagal mengirim permintaan pemandu: " + error.message);
      return false;
    }
    await refreshBookings();
    return true;
  };

  const updateGuideStatus = async (requestId: string, status: GuideRequestStatus) => {
    if (!supabase) return;
    await supabase
      .from("guide_requests")
      .update({ status })
      .eq("request_code", requestId);
    await refreshBookings();
  };

  const payGuideRequest = async (requestId: string) => {
    await updateGuideStatus(requestId, GUIDE_REQUEST_STATUS.PAID);
  };

  const cancelGuideRequest = async (requestId: string) => {
    if (!supabase) return;
    await supabase.from("guide_requests").delete().eq("request_code", requestId);
    await refreshBookings();
  };

  const resolveDispute = async (disputeId: string, action: DisputeStatus) => {
    if (!supabase) return;
    const dispute = disputes.find((d) => d.id === disputeId);
    await supabase.from("disputes").update({ status: action }).eq("id", disputeId);
    if (dispute?.bookingId) {
      await supabase
        .from("bookings")
        .update({ status: BOOKING_STATUS.COMPLETED })
        .eq("id", dispute.bookingId);
    }
    await refreshBookings();
  };

  const totalPrice = React.useMemo(
    () => selectedTools.reduce((acc, item) => acc + item.price, 0),
    [selectedTools]
  );

  return (
    <BookingContext.Provider
      value={{
        selectedTools,
        storeOrders,
        guideRequests,
        disputes,
        payouts,
        toggleTool,
        removeToolsByIds,
        createGuideRequest,
        updateGuideStatus,
        payGuideRequest,
        cancelGuideRequest,
        resolveDispute,
        refreshBookings,
        clearBooking,
        totalPrice,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
}

export function useBooking() {
  const context = React.useContext(BookingContext);
  if (!context) throw new Error("useBooking must be used within BookingProvider");
  return context;
}
