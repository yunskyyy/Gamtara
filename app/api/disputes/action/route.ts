import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  ACCOUNT_STATUS,
  BOOKING_STATUS,
  DISPUTE_STATUS,
  PAYOUT_STATUS,
  USER_ROLE,
  splitPlatformRevenue,
} from "@/lib/constants/domain";

interface DisputeActionBody {
  action: "approve_claim" | "reject_claim" | "pay_fine" | "confirm_paid" | "suspend_default";
  disputeId: string;
  adjustedFine?: number;
  adminNotes?: string;
}

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ success: false, message: "Supabase belum diatur." }, { status: 500 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });

  const { data: callerProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  const isAdmin = callerProfile?.role === USER_ROLE.ADMIN;

  const body: DisputeActionBody = await req.json();
  const { data: dispute, error: dErr } = await supabase
    .from("disputes")
    .select("*, booking:bookings!booking_id(id, customer_id, store_id, total_amount, net_amount, stores(owner_id))")
    .eq("id", body.disputeId)
    .single();

  if (dErr || !dispute) {
    return NextResponse.json({ success: false, message: "Data sengketa tidak ditemukan." }, { status: 404 });
  }

  const isCustomer = dispute.booking?.customer_id === user.id;

  if (body.action === "approve_claim") {
    if (!isAdmin) return NextResponse.json({ success: false, message: "Khusus SuperAdmin." }, { status: 403 });
    const finalFine =
      typeof body.adjustedFine === "number" && body.adjustedFine >= 0
        ? body.adjustedFine
        : Number(dispute.total_fine || 0);

    await supabase
      .from("disputes")
      .update({
        status: DISPUTE_STATUS.APPROVED,
        total_fine: finalFine,
        admin_notes: body.adminNotes || "Klaim disetujui Admin. Penyewa wajib melunasi tagihan ganti rugi.",
      })
      .eq("id", dispute.id);

    // Kunci akun penyewa agar tidak bisa sewa alat baru sebelum denda dilunasi
    if (dispute.booking?.customer_id) {
      await supabase
        .from("profiles")
        .update({ status: ACCOUNT_STATUS.SUSPENDED })
        .eq("id", dispute.booking.customer_id);
    }

    return NextResponse.json({
      success: true,
      message: "Klaim disetujui. Tagihan diterbitkan ke penyewa & akun penyewa dibekukan sementara sampai lunas.",
    });
  }

  if (body.action === "reject_claim") {
    if (!isAdmin) return NextResponse.json({ success: false, message: "Khusus SuperAdmin." }, { status: 403 });

    await supabase
      .from("disputes")
      .update({
        status: DISPUTE_STATUS.REJECTED,
        admin_notes: body.adminNotes || "Klaim ditolak setelah peninjauan bukti foto.",
        resolved_at: new Date().toISOString(),
      })
      .eq("id", dispute.id);

    if (dispute.booking?.id) {
      await supabase
        .from("bookings")
        .update({ status: BOOKING_STATUS.COMPLETED })
        .eq("id", dispute.booking.id);

      await supabase
        .from("availability_logs")
        .update({ status: "RETURNED" })
        .eq("booking_id", dispute.booking.id);

      if (dispute.booking.stores?.owner_id) {
        const netRental =
          Number(dispute.booking.net_amount || 0) ||
          splitPlatformRevenue(Number(dispute.booking.total_amount || 0)).netAmount;
        await supabase.from("payouts").insert([
          {
            partner_id: dispute.booking.stores.owner_id,
            role: USER_ROLE.VENDOR,
            booking_id: dispute.booking.id,
            amount: netRental,
            status: PAYOUT_STATUS.SCHEDULED,
          },
        ]);
      }
    }

    return NextResponse.json({ success: true, message: "Klaim ditolak dan transaksi ditutup." });
  }

  if (body.action === "pay_fine" || body.action === "confirm_paid") {
    if (body.action === "pay_fine" && !isCustomer) {
      return NextResponse.json({ success: false, message: "Bukan penyewa terkait." }, { status: 403 });
    }
    if (body.action === "confirm_paid" && !isAdmin) {
      return NextResponse.json({ success: false, message: "Khusus SuperAdmin." }, { status: 403 });
    }

    await supabase
      .from("disputes")
      .update({
        status: DISPUTE_STATUS.RESOLVED_PAID,
        resolved_at: new Date().toISOString(),
        admin_notes:
          body.adminNotes || dispute.admin_notes || "Tagihan ganti rugi telah dilunasi penyewa.",
      })
      .eq("id", dispute.id);

    if (dispute.booking?.customer_id) {
      await supabase
        .from("profiles")
        .update({ status: ACCOUNT_STATUS.ACTIVE })
        .eq("id", dispute.booking.customer_id);
    }

    if (dispute.booking?.id) {
      await supabase
        .from("bookings")
        .update({ status: BOOKING_STATUS.COMPLETED })
        .eq("id", dispute.booking.id);

      await supabase
        .from("availability_logs")
        .update({ status: "RETURNED" })
        .eq("booking_id", dispute.booking.id);

      if (dispute.booking.stores?.owner_id) {
        const netRental =
          Number(dispute.booking.net_amount || 0) ||
          splitPlatformRevenue(Number(dispute.booking.total_amount || 0)).netAmount;
        const totalPayout = netRental + Number(dispute.total_fine || 0);
        await supabase.from("payouts").insert([
          {
            partner_id: dispute.booking.stores.owner_id,
            role: USER_ROLE.VENDOR,
            booking_id: dispute.booking.id,
            amount: totalPayout,
            status: PAYOUT_STATUS.SCHEDULED,
          },
        ]);
      }
    }

    return NextResponse.json({
      success: true,
      message: "Ganti rugi lunas! Akun penyewa dipulihkan dan pencairan dana ke toko dijadwalkan.",
    });
  }

  if (body.action === "suspend_default") {
    if (!isAdmin) return NextResponse.json({ success: false, message: "Khusus SuperAdmin." }, { status: 403 });
    await supabase
      .from("disputes")
      .update({
        status: DISPUTE_STATUS.DEFAULTED,
        admin_notes: body.adminNotes || "Penyewa melewati jatuh tempo tanpa pelunasan. Akun ditangguhkan permanen.",
        resolved_at: new Date().toISOString(),
      })
      .eq("id", dispute.id);

    if (dispute.booking?.customer_id) {
      await supabase
        .from("profiles")
        .update({ status: ACCOUNT_STATUS.SUSPENDED })
        .eq("id", dispute.booking.customer_id);
    }
    return NextResponse.json({ success: true, message: "Status ditandai Gagal Bayar dan akun penyewa disuspend." });
  }

  return NextResponse.json({ success: false, message: "Aksi tidak valid." }, { status: 400 });
}
