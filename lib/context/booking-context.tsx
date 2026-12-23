"use client";

import * as React from "react";
import {
  BOOKING_STATUS,
  DISPUTE_STATUS,
  GUIDE_REQUEST_STATUS,
  USER_ROLE,
  splitPlatformRevenue,
  type BookingStatus,
  type DisputeStatus,
  type GuideRequestStatus,
  type PayoutStatus,
} from "@/lib/constants/domain";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/context/auth-context";
import { isRequestExpired } from "@/lib/utils/schedule-utils";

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

export interface BookingQuestionnaire {
  destination?: string;
  participants?: string;
  experience?: string;
  notes?: string;
  agreedKtp?: boolean;
}

export interface StoreOrderGroup {
  bookingId: string;
  orderId: string;
  storeId: string;
  ownerId?: string;
  ownerName: string;
  clientName: string;
  items: ToolOrderItem[];
  totalPrice: number;
  platformFee: number;
  netAmount: number;
  discountAmount: number;
  startDate: string;
  endDate: string;
  status: BookingStatus | string;
  deliveryType?: string;
  shippingFee?: number;
  meetingPoint?: string;
  agreedLocation?: string;
  conflictNote?: string;
  conflictDates?: string;
  suggestedStartDate?: string | null;
  suggestedEndDate?: string | null;
  questionnaire?: BookingQuestionnaire;
  photoBefore?: string;
  photoAfter?: string;
}

export interface GuideRequest {
  dbId: string;
  id: string;
  guideId: string;
  guideProfileId?: string;
  guideName: string;
  clientName: string;
  selectedDestination: string;
  tourDate: string;
  price: number;
  platformFee: number;
  netAmount: number;
  avatar: string;
  status: GuideRequestStatus | string;
  conflictNote?: string;
  questionnaire?: {
    participants?: string;
    pickupPoint?: string;
    notes?: string;
  };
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
  damageNotes: string;
  adminNotes: string;
  claimAmount: number;
  dueDate: string;
  resolvedAt?: string;
  status: DisputeStatus | string;
}

export interface PayoutItem {
  id: string;
  partnerId: string;
  partnerName: string;
  role: string;
  amount: number;
  referenceNote: string;
  paidAt?: string;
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
    tourDate: string,
    questionnaire?: { participants?: string; pickupPoint?: string; notes?: string }
  ) => Promise<{ success: boolean; message?: string }>;
  runGuideAction: (payload: {
    action: "approve" | "reject" | "reschedule" | "cancel" | "pay" | "complete";
    requestId: string;
    tourDate?: string;
    note?: string;
  }) => Promise<{ success: boolean; message?: string }>;
  runBookingAction: (payload: {
    action: "approve" | "reject" | "reschedule" | "cancel" | "pay";
    bookingId: string;
    agreedLocation?: string;
    note?: string;
    newStartDate?: string;
    newEndDate?: string;
  }) => Promise<{ success: boolean; message?: string }>;
  runDisputeAction: (payload: {
    action: "approve_claim" | "reject_claim" | "pay_fine" | "confirm_paid" | "suspend_default";
    disputeId: string;
    adjustedFine?: number;
    adminNotes?: string;
  }) => Promise<{ success: boolean; message?: string }>;
  runPayoutAction: (payload: {
    action: "mark_paid" | "hold";
    payoutId: string;
    referenceNote?: string;
  }) => Promise<{ success: boolean; message?: string }>;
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
      // Abaikan JSON rusak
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

    if (user.role === USER_ROLE.CUSTOMER || user.role === USER_ROLE.ADMIN) {
      let query = supabase
        .from("bookings")
        .select(
          "*, stores(id, owner_id, store_name, lat, lng), customer:profiles!customer_id(full_name), booking_items(id, start_date, end_date, photo_before, photo_after, products(id, name, daily_price, img_url))"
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
            const startDate = firstItem?.start_date || "-";
            const endDate = firstItem?.end_date || "-";
            const rawStatus = b.status || BOOKING_STATUS.PENDING_APPROVAL;
            const effectiveStatus = isRequestExpired(endDate, rawStatus)
              ? BOOKING_STATUS.EXPIRED_FAILED
              : rawStatus;

            const gross = Number(b.total_amount || 0);
            const split = splitPlatformRevenue(gross);

            return {
              bookingId: b.id,
              orderId: b.qr_code_token || b.id,
              storeId: b.store_id || "",
              ownerId: b.stores?.owner_id || "",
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
              totalPrice: gross,
              platformFee: Number(b.platform_fee || split.platformFee),
              netAmount: Number(b.net_amount || split.netAmount),
              discountAmount: Number(b.discount_amount || 0),
              startDate,
              endDate,
              status: effectiveStatus,
              deliveryType: b.delivery_type,
              shippingFee: Number(b.shipping_fee || 0),
              meetingPoint: b.meeting_point,
              agreedLocation: b.agreed_location || "",
              conflictNote: b.conflict_note || "",
              conflictDates: b.conflict_dates || "",
              suggestedStartDate: b.suggested_start_date || null,
              suggestedEndDate: b.suggested_end_date || null,
              questionnaire: b.questionnaire || {},
              photoBefore: firstItem?.photo_before || undefined,
              photoAfter: firstItem?.photo_after || undefined,
            };
          })
        );
      }
    }

    const { data: reqRows } = await supabase
      .from("guide_requests")
      .select(
        "*, guide:guide_profiles!guide_id(id, profile_id, profile:profiles!profile_id(full_name, avatar_url, selfie_url)), customer:profiles!customer_id(full_name)"
      )
      .order("created_at", { ascending: false });

    if (reqRows) {
      setGuideRequests(
        reqRows.map((r: any) => {
          const gross = Number(r.price || 0);
          const split = splitPlatformRevenue(gross);
          const rawStatus = r.status || GUIDE_REQUEST_STATUS.PENDING;
          const effectiveStatus = isRequestExpired(r.tour_date, rawStatus)
            ? GUIDE_REQUEST_STATUS.EXPIRED_FAILED
            : rawStatus;

          return {
            dbId: r.id,
            id: r.request_code,
            guideId: r.guide_id,
            guideProfileId: r.guide?.profile_id || "",
            guideName: r.guide?.profile?.full_name || "Pemandu Wisata",
            clientName: r.customer?.full_name || "Wisatawan",
            selectedDestination: r.selected_destination,
            tourDate: r.tour_date,
            price: gross,
            platformFee: Number(r.platform_fee || split.platformFee),
            netAmount: Number(r.net_amount || split.netAmount),
            avatar:
              r.guide?.profile?.avatar_url ||
              r.guide?.profile?.selfie_url ||
              "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop",
            status: effectiveStatus,
            conflictNote: r.conflict_note || "",
            questionnaire: r.questionnaire || {},
          };
        })
      );
    }

    const { data: disputeRows } = await supabase
      .from("disputes")
      .select(
        "*, booking:bookings!booking_id(id, qr_code_token, customer:profiles!customer_id(full_name), store:stores!store_id(store_name), booking_items(photo_before, photo_after, products(name)))"
      )
      .order("due_date", { ascending: false });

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
            photoBefore: d.photo_before || items[0]?.photo_before || "",
            photoAfter: d.photo_after || items[0]?.photo_after || "",
            damageNotes: d.damage_notes || "",
            adminNotes: d.admin_notes || "",
            claimAmount: Number(d.total_fine || 0),
            dueDate: d.due_date,
            resolvedAt: d.resolved_at || "",
            status: d.status || DISPUTE_STATUS.INVESTIGATING,
          };
        })
      );
    }

    const { data: payoutRows } = await supabase
      .from("payouts")
      .select("*, partner:profiles!partner_id(full_name)")
      .order("created_at", { ascending: false });

    if (payoutRows) {
      setPayouts(
        payoutRows.map((p: any) => ({
          id: p.id,
          partnerId: p.partner_id,
          partnerName: p.partner?.full_name || "Mitra GAMTARA",
          role: p.role,
          amount: Number(p.amount || 0),
          referenceNote: p.reference_note || "",
          paidAt: p.paid_at || "",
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
      .on("postgres_changes", { event: "*", schema: "public", table: "payouts" }, () => {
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

  const createGuideRequest: BookingContextType["createGuideRequest"] = async (
    guide,
    destination,
    _clientName,
    tourDate,
    questionnaire
  ) => {
    try {
      const res = await fetch("/api/guides/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          guideId: guide.id,
          destination,
          tourDate,
          questionnaire,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, message: data.message || "Gagal mengirim permintaan pemandu." };
      }
      await refreshBookings();
      return { success: true };
    } catch {
      return { success: false, message: "Terjadi gangguan koneksi." };
    }
  };

  const runGuideAction: BookingContextType["runGuideAction"] = async (payload) => {
    try {
      const res = await fetch("/api/guides/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      await refreshBookings();
      return { success: Boolean(res.ok && data.success), message: data.message };
    } catch {
      return { success: false, message: "Gangguan jaringan." };
    }
  };

  const runBookingAction: BookingContextType["runBookingAction"] = async (payload) => {
    try {
      const res = await fetch("/api/bookings/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      await refreshBookings();
      return { success: Boolean(res.ok && data.success), message: data.message };
    } catch {
      return { success: false, message: "Gangguan jaringan." };
    }
  };

  const runDisputeAction: BookingContextType["runDisputeAction"] = async (payload) => {
    try {
      const res = await fetch("/api/disputes/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      await refreshBookings();
      return { success: Boolean(res.ok && data.success), message: data.message };
    } catch {
      return { success: false, message: "Gangguan jaringan." };
    }
  };

  const runPayoutAction: BookingContextType["runPayoutAction"] = async (payload) => {
    try {
      const res = await fetch("/api/payouts/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      await refreshBookings();
      return { success: Boolean(res.ok && data.success), message: data.message };
    } catch {
      return { success: false, message: "Gangguan jaringan." };
    }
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
        runGuideAction,
        runBookingAction,
        runDisputeAction,
        runPayoutAction,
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
