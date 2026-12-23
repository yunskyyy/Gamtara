import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { BOOKING_STATUS, splitPlatformRevenue } from "@/lib/constants/domain";
import {
  findScheduleConflict,
  isRequestExpired,
  toLocalIsoDate,
} from "@/lib/utils/schedule-utils";

interface BookingActionBody {
  action: "approve" | "reject" | "reschedule" | "cancel" | "pay";
  bookingId: string;
  agreedLocation?: string;
  note?: string;
  newStartDate?: string;
  newEndDate?: string;
}

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ success: false, message: "Supabase belum diatur." }, { status: 500 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const body: BookingActionBody = await req.json();
  const { action, bookingId, agreedLocation, note, newStartDate, newEndDate } = body;

  const { data: booking, error: fetchErr } = await supabase
    .from("bookings")
    .select(
      "*, stores(id, owner_id, store_name), booking_items(id, product_id, start_date, end_date, products(id, daily_price))"
    )
    .eq("id", bookingId)
    .single();

  if (fetchErr || !booking) {
    return NextResponse.json({ success: false, message: "Pesanan tidak ditemukan." }, { status: 404 });
  }

  const isStoreOwner = booking.stores?.owner_id === user.id;
  const isCustomer = booking.customer_id === user.id;
  const firstItem = booking.booking_items?.[0];
  const bStart = firstItem?.start_date;
  const bEnd = firstItem?.end_date;

  // Cek apakah permintaan sudah kadaluarsa
  if (
    (action === "approve" || action === "pay" || action === "reschedule") &&
    isRequestExpired(bEnd, booking.status)
  ) {
    await supabase
      .from("bookings")
      .update({
        status: BOOKING_STATUS.EXPIRED_FAILED,
        conflict_note: "Batas tanggal pengajuan telah lewat tanpa penyelesaian.",
      })
      .eq("id", bookingId);
    return NextResponse.json(
      {
        success: false,
        message: "Pengajuan ini sudah melewati batas tanggal sehingga otomatis gagal. Buat permintaan baru di tanggal lain.",
      },
      { status: 400 }
    );
  }

  if (action === "approve") {
    if (!isStoreOwner) {
      return NextResponse.json({ success: false, message: "Hanya pemilik toko yang dapat menyetujui." }, { status: 403 });
    }
    if (!bStart || !bEnd) {
      return NextResponse.json({ success: false, message: "Item tanggal sewa tidak ditemukan." }, { status: 400 });
    }

    const productIds: string[] = (booking.booking_items || []).map(
      (i: { product_id: string }) => i.product_id
    );

    // 1. Kunci stok untuk semua unit dalam pesanan ini
    for (const pid of productIds) {
      const { data: lockRes } = await supabase.rpc("check_and_lock_stock", {
        p_product_id: pid,
        p_start_date: bStart,
        p_end_date: bEnd,
        p_customer_id: booking.customer_id,
      });
      if (!lockRes || !lockRes.success) {
        return NextResponse.json(
          {
            success: false,
            message: lockRes?.message || "Stok alat sudah terpakai/terkunci di tanggal tersebut.",
          },
          { status: 409 }
        );
      }
    }

    // 2. Tandai pesanan ini APPROVED_UNPAID (siap dibayar customer)
    await supabase
      .from("bookings")
      .update({
        status: BOOKING_STATUS.APPROVED_UNPAID,
        agreed_location: agreedLocation || booking.meeting_point || "",
        conflict_note: "",
      })
      .eq("id", bookingId);

    // 3. Deteksi otomatis semua permintaan PENDING_APPROVAL lain di toko ini yang beririsan tanggal
    const { data: otherPendings } = await supabase
      .from("bookings")
      .select("id, booking_items(product_id, start_date, end_date)")
      .eq("store_id", booking.store_id)
      .eq("status", BOOKING_STATUS.PENDING_APPROVAL)
      .neq("id", bookingId);

    let conflictedCount = 0;
    if (otherPendings) {
      for (const other of otherPendings) {
        const otherItems = (other.booking_items || []) as Array<{
          product_id: string;
          start_date: string;
          end_date: string;
        }>;
        const sharesProduct = otherItems.some((oi) => productIds.includes(oi.product_id));
        if (!sharesProduct || otherItems.length === 0) continue;

        const oStart = otherItems[0].start_date;
        const oEnd = otherItems[0].end_date;
        const conflict = findScheduleConflict(bStart, bEnd, oStart, oEnd);

        if (conflict.hasConflict) {
          conflictedCount += 1;
          await supabase
            .from("bookings")
            .update({
              status: BOOKING_STATUS.CONFLICT_RESCHEDULE,
              conflict_note: conflict.note,
              conflict_dates: conflict.overlapDates.join(", "),
              suggested_start_date: conflict.suggestedStart,
              suggested_end_date: conflict.suggestedEnd,
            })
            .eq("id", other.id);
        }
      }
    }

    return NextResponse.json({
      success: true,
      message:
        conflictedCount > 0
          ? `Permintaan disetujui! ${conflictedCount} permintaan bentrok otomatis diberi tahu untuk ubah jadwal/batal.`
          : "Permintaan disetujui! Menunggu pembayaran dari penyewa.",
    });
  }

  if (action === "reject") {
    if (!isStoreOwner) {
      return NextResponse.json({ success: false, message: "Hanya pemilik toko yang dapat menolak." }, { status: 403 });
    }
    await supabase
      .from("bookings")
      .update({
        status: BOOKING_STATUS.REJECTED,
        conflict_note: note || "Ditolak oleh pemilik toko.",
      })
      .eq("id", bookingId);
    return NextResponse.json({ success: true, message: "Permintaan telah ditolak." });
  }

  if (action === "reschedule") {
    if (!isCustomer) {
      return NextResponse.json({ success: false, message: "Bukan pemilik pesanan." }, { status: 403 });
    }
    if (!newStartDate || !newEndDate || newStartDate < toLocalIsoDate() || newEndDate < newStartDate) {
      return NextResponse.json({ success: false, message: "Tanggal baru tidak valid." }, { status: 400 });
    }

    const start = new Date(`${newStartDate}T00:00:00`);
    const end = new Date(`${newEndDate}T00:00:00`);
    const totalDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    const dailySum = (booking.booking_items || []).reduce(
      (sum: number, bi: { products?: { daily_price?: number } | null }) =>
        sum + Number(bi.products?.daily_price || 0),
      0
    );
    const shipping = Number(booking.shipping_fee || 0);
    const newTotal = dailySum * totalDays + shipping;
    const { platformFee, netAmount } = splitPlatformRevenue(newTotal);

    await supabase
      .from("booking_items")
      .update({ start_date: newStartDate, end_date: newEndDate })
      .eq("booking_id", bookingId);

    await supabase
      .from("bookings")
      .update({
        status: BOOKING_STATUS.PENDING_APPROVAL,
        total_amount: newTotal,
        platform_fee: platformFee,
        net_amount: netAmount,
        discount_amount: 0,
        conflict_note: "",
        conflict_dates: "",
        suggested_start_date: null,
        suggested_end_date: null,
      })
      .eq("id", bookingId);

    return NextResponse.json({
      success: true,
      message: "Jadwal baru diajukan ke pemilik toko untuk persetujuan.",
    });
  }

  if (action === "cancel") {
    if (!isCustomer && !isStoreOwner) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }
    await supabase
      .from("bookings")
      .update({ status: BOOKING_STATUS.CANCELLED })
      .eq("id", bookingId);
    return NextResponse.json({ success: true, message: "Permintaan dibatalkan." });
  }

  if (action === "pay") {
    if (!isCustomer) {
      return NextResponse.json({ success: false, message: "Bukan pemilik pesanan." }, { status: 403 });
    }
    if (booking.status !== BOOKING_STATUS.APPROVED_UNPAID) {
      return NextResponse.json(
        { success: false, message: "Pesanan belum disetujui pemilik atau sudah diproses." },
        { status: 400 }
      );
    }

    const productIds: string[] = (booking.booking_items || []).map(
      (i: { product_id: string }) => i.product_id
    );

    await supabase
      .from("bookings")
      .update({ status: BOOKING_STATUS.PAID })
      .eq("id", bookingId);

    await supabase.rpc("confirm_booking_locks", {
      p_booking_id: bookingId,
      p_customer_id: user.id,
      p_product_ids: productIds,
    });

    return NextResponse.json({ success: true, message: "Pembayaran berhasil! E-Tiket dan Room Chat aktif." });
  }

  return NextResponse.json({ success: false, message: "Aksi tidak dikenal." }, { status: 400 });
}
