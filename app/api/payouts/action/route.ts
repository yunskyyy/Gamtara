import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { PAYOUT_STATUS, USER_ROLE } from "@/lib/constants/domain";

interface PayoutActionBody {
  action: "mark_paid" | "hold";
  payoutId: string;
  referenceNote?: string;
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

  if (callerProfile?.role !== USER_ROLE.ADMIN) {
    return NextResponse.json({ success: false, message: "Khusus SuperAdmin." }, { status: 403 });
  }

  const body: PayoutActionBody = await req.json();
  if (!body.payoutId) {
    return NextResponse.json({ success: false, message: "payoutId wajib diisi." }, { status: 400 });
  }

  if (body.action === "mark_paid") {
    const { error } = await supabase
      .from("payouts")
      .update({
        status: PAYOUT_STATUS.PAID,
        paid_at: new Date().toISOString(),
        reference_note: body.referenceNote || "Transfer selesai oleh SuperAdmin",
      })
      .eq("id", body.payoutId);

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true, message: "Pencairan dana ditandai SUDAH DITRANSFER." });
  }

  if (body.action === "hold") {
    const { error } = await supabase
      .from("payouts")
      .update({
        status: PAYOUT_STATUS.HOLD,
        reference_note: body.referenceNote || "Ditahan sementara oleh SuperAdmin",
      })
      .eq("id", body.payoutId);

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true, message: "Pencairan dana ditahan (HOLD)." });
  }

  return NextResponse.json({ success: false, message: "Aksi tidak valid." }, { status: 400 });
}
