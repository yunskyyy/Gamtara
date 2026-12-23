import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { GUIDE_REQUEST_STATUS, splitPlatformRevenue } from "@/lib/constants/domain";
import { isRequestExpired, toLocalIsoDate } from "@/lib/utils/schedule-utils";

interface GuideActionBody {
  action: "create" | "approve" | "reject" | "reschedule" | "cancel" | "pay" | "complete";
  requestId?: string;
  guideId?: string;
  destination?: string;
  tourDate?: string;
  questionnaire?: {
    participants?: string;
    pickupPoint?: string;
    notes?: string;
  };
  note?: string;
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
    return NextResponse.json({ success: false, message: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const body: GuideActionBody = await req.json();

  if (body.action === "create") {
    const { guideId, destination, tourDate, questionnaire = {} } = body;
    if (!guideId || !destination || !tourDate) {
      return NextResponse.json({ success: false, message: "Data permintaan belum lengkap." }, { status: 400 });
    }
    if (tourDate < toLocalIsoDate()) {
      return NextResponse.json({ success: false, message: "Tanggal tur tidak boleh di masa lalu." }, { status: 400 });
    }

    const { data: guide, error: guideErr } = await supabase
      .from("guide_profiles")
      .select("id, spot_rates, rate_per_day, blocked_dates")
      .eq("id", guideId)
      .single();

    if (guideErr || !guide) {
      return NextResponse.json({ success: false, message: "Pemandu tidak ditemukan." }, { status: 404 });
    }

    const blocked: string[] = Array.isArray(guide.blocked_dates) ? guide.blocked_dates : [];
    if (blocked.includes(tourDate)) {
      return NextResponse.json(
        { success: false, message: `Pemandu sedang tidak tersedia pada tanggal ${tourDate}. Pilih tanggal lain.` },
        { status: 409 }
      );
    }

    const spotRates = Array.isArray(guide.spot_rates)
      ? (guide.spot_rates as Array<{ spot: string; price: number }>)
      : [];
    const matchedSpot = spotRates.find((sr) => sr.spot === destination);
    const price = matchedSpot ? Number(matchedSpot.price) : Number(guide.rate_per_day || 0);

    if (price <= 0) {
      return NextResponse.json(
        { success: false, message: "Tarif pemandu untuk destinasi ini belum diatur." },
        { status: 400 }
      );
    }

    const { platformFee, netAmount } = splitPlatformRevenue(price);
    const requestCode = `REQ-${Date.now().toString().slice(-6)}`;

    const { error: insertErr } = await supabase.from("guide_requests").insert([
      {
        request_code: requestCode,
        guide_id: guideId,
        customer_id: user.id,
        selected_destination: destination,
        tour_date: tourDate,
        price,
        platform_fee: platformFee,
        net_amount: netAmount,
        questionnaire,
        status: GUIDE_REQUEST_STATUS.PENDING,
      },
    ]);

    if (insertErr) {
      return NextResponse.json({ success: false, message: insertErr.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, requestCode });
  }

  if (!body.requestId) {
    return NextResponse.json({ success: false, message: "ID permintaan diperlukan." }, { status: 400 });
  }

  const { data: reqRow, error: reqErr } = await supabase
    .from("guide_requests")
    .select("*, guide:guide_profiles!guide_id(id, profile_id, blocked_dates, completed_tours)")
    .eq("request_code", body.requestId)
    .single();

  if (reqErr || !reqRow) {
    return NextResponse.json({ success: false, message: "Permintaan tidak ditemukan." }, { status: 404 });
  }

  const isGuideOwner = reqRow.guide?.profile_id === user.id;
  const isCustomer = reqRow.customer_id === user.id;

  if (
    (body.action === "approve" || body.action === "pay" || body.action === "reschedule") &&
    isRequestExpired(reqRow.tour_date, reqRow.status)
  ) {
    await supabase
      .from("guide_requests")
      .update({
        status: GUIDE_REQUEST_STATUS.EXPIRED_FAILED,
        conflict_note: "Batas tanggal tur telah lewat tanpa penyelesaian.",
      })
      .eq("id", reqRow.id);
    return NextResponse.json(
      { success: false, message: "Permintaan melewati batas tanggal dan otomatis gagal." },
      { status: 400 }
    );
  }

  if (body.action === "approve") {
    if (!isGuideOwner) return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });

    await supabase
      .from("guide_requests")
      .update({ status: GUIDE_REQUEST_STATUS.APPROVED, conflict_note: "" })
      .eq("id", reqRow.id);

    // Deteksi bentrok dengan permintaan lain pada tanggal yang sama untuk pemandu ini
    const { data: sameDayOthers } = await supabase
      .from("guide_requests")
      .select("id")
      .eq("guide_id", reqRow.guide_id)
      .eq("tour_date", reqRow.tour_date)
      .eq("status", GUIDE_REQUEST_STATUS.PENDING)
      .neq("id", reqRow.id);

    if (sameDayOthers && sameDayOthers.length > 0) {
      for (const other of sameDayOthers) {
        await supabase
          .from("guide_requests")
          .update({
            status: GUIDE_REQUEST_STATUS.CONFLICT_RESCHEDULE,
            conflict_note: `Pemandu sudah menyetujui jadwal wisata lain pada tanggal ${reqRow.tour_date}. Silakan ubah ke tanggal lain atau batalkan permintaan ini.`,
          })
          .eq("id", other.id);
      }
    }

    return NextResponse.json({ success: true, message: "Permintaan disetujui!" });
  }

  if (body.action === "reject") {
    if (!isGuideOwner) return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    await supabase
      .from("guide_requests")
      .update({
        status: GUIDE_REQUEST_STATUS.REJECTED,
        conflict_note: body.note || "Ditolak oleh pemandu.",
      })
      .eq("id", reqRow.id);
    return NextResponse.json({ success: true, message: "Permintaan ditolak." });
  }

  if (body.action === "reschedule") {
    if (!isCustomer) return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    if (!body.tourDate || body.tourDate < toLocalIsoDate()) {
      return NextResponse.json({ success: false, message: "Tanggal baru tidak valid." }, { status: 400 });
    }
    const blocked: string[] = Array.isArray(reqRow.guide?.blocked_dates)
      ? reqRow.guide.blocked_dates
      : [];
    if (blocked.includes(body.tourDate)) {
      return NextResponse.json(
        { success: false, message: `Tanggal ${body.tourDate} diblokir pemandu. Pilih tanggal lain.` },
        { status: 409 }
      );
    }

    await supabase
      .from("guide_requests")
      .update({
        tour_date: body.tourDate,
        status: GUIDE_REQUEST_STATUS.PENDING,
        conflict_note: "",
      })
      .eq("id", reqRow.id);
    return NextResponse.json({ success: true, message: "Jadwal baru diajukan ke pemandu." });
  }

  if (body.action === "cancel") {
    if (!isCustomer) return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    await supabase
      .from("guide_requests")
      .update({ status: GUIDE_REQUEST_STATUS.CANCELLED })
      .eq("id", reqRow.id);
    return NextResponse.json({ success: true, message: "Permintaan dibatalkan." });
  }

  if (body.action === "pay") {
    if (!isCustomer) return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    if (reqRow.status !== GUIDE_REQUEST_STATUS.APPROVED) {
      return NextResponse.json({ success: false, message: "Belum disetujui pemandu." }, { status: 400 });
    }
    await supabase
      .from("guide_requests")
      .update({ status: GUIDE_REQUEST_STATUS.PAID })
      .eq("id", reqRow.id);
    return NextResponse.json({ success: true, message: "Pembayaran berhasil!" });
  }

  if (body.action === "complete") {
    if (!isGuideOwner) return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    await supabase
      .from("guide_requests")
      .update({ status: GUIDE_REQUEST_STATUS.COMPLETED })
      .eq("id", reqRow.id);

    const nextCompleted = Number(reqRow.guide?.completed_tours || 0) + 1;
    await supabase
      .from("guide_profiles")
      .update({ completed_tours: nextCompleted })
      .eq("id", reqRow.guide_id);

    // Buat entri payout otomatis untuk pemandu (90% net)
    const netAmount =
      Number(reqRow.net_amount || 0) || splitPlatformRevenue(Number(reqRow.price || 0)).netAmount;
    await supabase.from("payouts").insert([
      {
        partner_id: reqRow.guide.profile_id,
        role: "guide",
        guide_request_id: reqRow.id,
        amount: netAmount,
        status: "SCHEDULED",
      },
    ]);

    return NextResponse.json({ success: true, message: "Tur selesai & pencairan dana dijadwalkan!" });
  }

  return NextResponse.json({ success: false, message: "Aksi tidak dikenal." }, { status: 400 });
}
