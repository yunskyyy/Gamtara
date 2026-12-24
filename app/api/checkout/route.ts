import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { BOOKING_STATUS, splitPlatformRevenue } from "@/lib/constants/domain";
import {
  calculateDistanceKm,
  TERNATE_CENTER_LAT,
  TERNATE_CENTER_LNG,
} from "@/lib/utils/geo-utils";
import { toLocalIsoDate } from "@/lib/utils/schedule-utils";

interface CheckoutRequestBody {
  storeId?: string;
  productIds?: string[];
  startDate?: string;
  endDate?: string;
  deliveryType?: "pickup" | "delivery";
  meetingPoint?: string;
  userLat?: number;
  userLng?: number;
  questionnaire?: {
    destination?: string;
    participants?: string;
    experience?: string;
    notes?: string;
    agreedKtp?: boolean;
  };
}

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, message: "Konfigurasi Supabase belum tersedia." },
      { status: 500 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { success: false, message: "Sesi login tidak valid. Silakan masuk kembali." },
      { status: 401 }
    );
  }

  // Cek apakah akun penyewa sedang suspended karena sengketa/pelanggaran
  const { data: profile } = await supabase
    .from("profiles")
    .select("status")
    .eq("id", user.id)
    .single();
  if (profile?.status === "SUSPENDED") {
    return NextResponse.json(
      {
        success: false,
        message: "Akun Anda sedang ditangguhkan (mis. ada tagihan sengketa yang belum diselesaikan).",
      },
      { status: 403 }
    );
  }

  let body: CheckoutRequestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  const {
    storeId,
    productIds,
    startDate,
    endDate,
    deliveryType = "pickup",
    meetingPoint = "",
    userLat,
    userLng,
    questionnaire = {},
  } = body;

  if (!storeId || !Array.isArray(productIds) || productIds.length === 0 || !startDate || !endDate) {
    return NextResponse.json(
      { success: false, message: "Data pesanan atau tanggal sewa belum lengkap." },
      { status: 400 }
    );
  }

  const today = toLocalIsoDate();
  if (startDate < today || endDate < startDate) {
    return NextResponse.json(
      { success: false, message: "Rentang tanggal sewa tidak valid atau sudah lewat." },
      { status: 400 }
    );
  }

  if (deliveryType === "delivery" && !meetingPoint.trim()) {
    return NextResponse.json(
      { success: false, message: "Pilih atau isi lokasi titik temu pengantaran." },
      { status: 400 }
    );
  }

  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const totalDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  const uniqueProductIds = Array.from(new Set(productIds));

  const [{ data: store, error: storeError }, { data: products, error: productsError }, { data: storeCombos }] =
    await Promise.all([
      supabase.from("stores").select("id, store_name, location, lat, lng").eq("id", storeId).single(),
      supabase
        .from("products")
        .select("id, daily_price, store_id")
        .eq("store_id", storeId)
        .in("id", uniqueProductIds),
      supabase
        .from("combo_packages")
        .select("id, discount_percent, combo_package_items(product_id)")
        .eq("store_id", storeId)
        .eq("is_active", true),
    ]);

  if (storeError || !store) {
    return NextResponse.json(
      { success: false, message: "Toko penyedia tidak ditemukan." },
      { status: 404 }
    );
  }

  if (productsError || !products || products.length !== uniqueProductIds.length) {
    return NextResponse.json(
      { success: false, message: "Sebagian produk tidak ditemukan pada toko ini." },
      { status: 400 }
    );
  }

  let shippingFee = 0;
  let finalMeetingPoint = `${store.store_name} (${store.location || "Ternate"})`;

  if (deliveryType === "delivery") {
    const distance = calculateDistanceKm(
      userLat ?? TERNATE_CENTER_LAT,
      userLng ?? TERNATE_CENTER_LNG,
      store.lat ?? TERNATE_CENTER_LAT,
      store.lng ?? TERNATE_CENTER_LNG
    );
    if (distance > 25) {
      return NextResponse.json(
        { success: false, message: "Jarak pengantaran melebihi batas maksimal 25 KM." },
        { status: 400 }
      );
    }
    shippingFee = 15000;
    finalMeetingPoint = meetingPoint.trim();
  }

  const dailySubtotal = products.reduce((sum, p) => sum + Number(p.daily_price), 0);
  const itemsSubtotal = dailySubtotal * totalDays;

  let appliedComboId: string | null = null;
  let discountAmount = 0;
  if (storeCombos && storeCombos.length > 0) {
    for (const c of storeCombos) {
      const comboPids: string[] = (c.combo_package_items || []).map(
        (ci: { product_id: string }) => ci.product_id
      );
      if (comboPids.length >= 2 && comboPids.every((pid) => uniqueProductIds.includes(pid))) {
        const comboProductsSum = products
          .filter((p) => comboPids.includes(p.id))
          .reduce((s, p) => s + Number(p.daily_price), 0);
        const candidateDiscount = Math.round(
          comboProductsSum * totalDays * (Number(c.discount_percent || 0) / 100)
        );
        if (candidateDiscount > discountAmount) {
          discountAmount = candidateDiscount;
          appliedComboId = c.id;
        }
      }
    }
  }

  const netRental = Math.max(0, itemsSubtotal - discountAmount);
  const totalAmount = netRental + shippingFee;
  const { platformFee, netAmount } = splitPlatformRevenue(totalAmount);
  const qrCodeToken = `TRX-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`;

  const rawParticipants = String(questionnaire.participants || "").trim();
  const normalizedQuestionnaire: Record<string, unknown> = {
    destination: questionnaire.destination || "",
    experience: questionnaire.experience || "",
    notes: questionnaire.notes || "",
    agreedKtp: Boolean(questionnaire.agreedKtp),
  };
  if (rawParticipants) {
    const participantNum = Number(rawParticipants.replace(/\D/g, "")) || 1;
    if (participantNum < 1 || participantNum > 100) {
      return NextResponse.json(
        { success: false, message: "Estimasi jumlah peserta harus antara 1 sampai 100 orang." },
        { status: 400 }
      );
    }
    normalizedQuestionnaire.participants = `${participantNum} Orang`;
  }
  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .insert([
      {
        customer_id: user.id,
        store_id: storeId,
        total_amount: totalAmount,
        platform_fee: platformFee,
        net_amount: netAmount,
        status: BOOKING_STATUS.PENDING_APPROVAL,
        qr_code_token: qrCodeToken,
        delivery_type: deliveryType,
        shipping_fee: shippingFee,
        meeting_point: finalMeetingPoint,
        agreed_location: deliveryType === "pickup" ? finalMeetingPoint : "",
        questionnaire: normalizedQuestionnaire,
        combo_id: appliedComboId,
        discount_amount: discountAmount,
      },
    ])
    .select("id")
    .single();

  if (bookingError || !booking) {
    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengirim pengajuan sewa: " + (bookingError?.message || "Unknown error"),
      },
      { status: 500 }
    );
  }

  const itemsPayload = uniqueProductIds.map((pid) => ({
    booking_id: booking.id,
    product_id: pid,
    start_date: startDate,
    end_date: endDate,
  }));

  const { error: itemsError } = await supabase.from("booking_items").insert(itemsPayload);
  if (itemsError) {
    await supabase.from("bookings").delete().eq("id", booking.id);
    return NextResponse.json(
      { success: false, message: "Gagal menyimpan item pengajuan: " + itemsError.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    bookingId: booking.id,
    qrCodeToken,
    totalAmount,
    discountAmount,
  });
}
