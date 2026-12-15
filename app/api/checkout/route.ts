import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { BOOKING_STATUS } from "@/lib/constants/domain";
import {
  calculateDistanceKm,
  TERNATE_CENTER_LAT,
  TERNATE_CENTER_LNG,
} from "@/lib/utils/geo-utils";

interface CheckoutRequestBody {
  storeId?: string;
  productIds?: string[];
  startDate?: string;
  endDate?: string;
  deliveryType?: "pickup" | "delivery";
  meetingPoint?: string;
  userLat?: number;
  userLng?: number;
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
  } = body;

  if (!storeId || !Array.isArray(productIds) || productIds.length === 0 || !startDate || !endDate) {
    return NextResponse.json(
      { success: false, message: "Data pesanan atau tanggal sewa belum lengkap." },
      { status: 400 }
    );
  }

  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return NextResponse.json(
      { success: false, message: "Rentang tanggal sewa tidak valid." },
      { status: 400 }
    );
  }

  const diffDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const totalDays = diffDays + 1;
  const uniqueProductIds = Array.from(new Set(productIds));

  const [{ data: store, error: storeError }, { data: products, error: productsError }, { data: storeCombos }] =
    await Promise.all([
      supabase.from("stores").select("id, lat, lng").eq("id", storeId).single(),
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
  }

  const dailySubtotal = products.reduce((sum, p) => sum + Number(p.daily_price), 0);
  const itemsSubtotal = dailySubtotal * totalDays;

  // Cek apakah keranjang memenuhi syarat paket kombo terbaik di toko ini
  let appliedComboId: string | null = null;
  let discountAmount = 0;
  if (storeCombos && storeCombos.length > 0) {
    for (const c of storeCombos) {
      const comboPids: string[] = (c.combo_package_items || []).map((ci: { product_id: string }) => ci.product_id);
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

  const totalAmount = Math.max(0, itemsSubtotal - discountAmount) + shippingFee;
  const qrCodeToken = `TRX-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`;

  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .insert([
      {
        customer_id: user.id,
        store_id: storeId,
        total_amount: totalAmount,
        status: BOOKING_STATUS.PAID,
        qr_code_token: qrCodeToken,
        delivery_type: deliveryType,
        shipping_fee: shippingFee,
        meeting_point: meetingPoint,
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
        message: "Gagal membuat pesanan: " + (bookingError?.message || "Unknown error"),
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
      { success: false, message: "Gagal menyimpan item pesanan: " + itemsError.message },
      { status: 500 }
    );
  }

  const { error: lockConfirmError } = await supabase.rpc("confirm_booking_locks", {
    p_booking_id: booking.id,
    p_customer_id: user.id,
    p_product_ids: uniqueProductIds,
  });

  if (lockConfirmError) {
    console.error("Gagal konfirmasi lock stok:", lockConfirmError);
  }

  return NextResponse.json({
    success: true,
    bookingId: booking.id,
    qrCodeToken,
    totalAmount,
    discountAmount,
  });
}
