import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { ACCOUNT_STATUS, USER_ROLE, type UserRole } from "@/lib/constants/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface InviteUserBody {
  email?: string;
  name?: string;
  nik?: string;
  phone?: string;
  origin?: string;
  address?: string;
  gender?: "Laki-laki" | "Perempuan";
  role?: UserRole;
  storeName?: string;
}

function normalizeEnvValue(val?: string): string {
  if (!val) return "";
  return val.trim().replace(/^["']|["']$/g, "");
}

function resolveAppOrigin(req: NextRequest): string {
  const configuredAppUrl = normalizeEnvValue(process.env.NEXT_PUBLIC_APP_URL);
  if (configuredAppUrl) return configuredAppUrl.replace(/\/$/, "");
  const headerOrigin = req.headers.get("origin");
  if (headerOrigin) return headerOrigin.replace(/\/$/, "");
  return req.nextUrl.origin.replace(/\/$/, "");
}

export async function POST(req: NextRequest) {
  const serverSupabase = await getSupabaseServerClient();
  if (!serverSupabase) {
    return NextResponse.json(
      {
        success: false,
        message: "Konfigurasi NEXT_PUBLIC_SUPABASE_URL atau ANON KEY belum tersedia di server.",
      },
      { status: 500 }
    );
  }

  const {
    data: { user: caller },
    error: callerErr,
  } = await serverSupabase.auth.getUser();

  if (callerErr || !caller) {
    return NextResponse.json(
      { success: false, message: "Sesi login tidak valid." },
      { status: 401 }
    );
  }

  const { data: callerProfile } = await serverSupabase
    .from("profiles")
    .select("role")
    .eq("id", caller.id)
    .single();

  if (callerProfile?.role !== USER_ROLE.ADMIN) {
    return NextResponse.json(
      { success: false, message: "Hanya SuperAdmin yang berhak mengundang dan mengaktifkan akun." },
      { status: 403 }
    );
  }

  // Baca env strictly di runtime handler (tanpa top-level caching saat build)
  const supabaseUrl = normalizeEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceRoleKey = normalizeEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);

  const hasSupabaseUrl = Boolean(supabaseUrl);
  const hasServiceRoleKey = Boolean(serviceRoleKey);
  const serviceRoleKeyPrefix = hasServiceRoleKey ? serviceRoleKey.slice(0, 4) : "none";

  console.info("[api/admin/users] runtime env diagnostics:", {
    hasSupabaseUrl,
    hasServiceRoleKey,
    serviceRoleKeyPrefix,
    vercelEnv: process.env.VERCEL_ENV || "local",
  });

  if (!hasSupabaseUrl) {
    return NextResponse.json(
      {
        success: false,
        code: "ENV_MISSING_SUPABASE_URL",
        message:
          "Variabel env NEXT_PUBLIC_SUPABASE_URL kosong pada runtime server. Periksa Environment Variables proyek lalu redeploy.",
      },
      { status: 500 }
    );
  }

  if (!hasServiceRoleKey) {
    return NextResponse.json(
      {
        success: false,
        code: "ENV_MISSING_SERVICE_ROLE_KEY",
        message:
          "Variabel env SUPABASE_SERVICE_ROLE_KEY kosong atau belum aktif di runtime server. Pastikan sudah diset pada environment aktif (Production/Preview) di Vercel lalu redeploy tanpa Build Cache.",
      },
      { status: 500 }
    );
  }

  let body: InviteUserBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Format JSON permintaan tidak valid." },
      { status: 400 }
    );
  }

  const {
    email,
    name,
    nik = "",
    phone = "",
    origin = "Ternate",
    address = "",
    gender = "Laki-laki",
    role = USER_ROLE.CUSTOMER,
    storeName = "",
  } = body;

  const cleanEmail = (email || "").trim().toLowerCase();
  const cleanName = (name || "").trim();

  if (!cleanEmail || !cleanName) {
    return NextResponse.json(
      { success: false, message: "Nama lengkap dan email wajib diisi." },
      { status: 400 }
    );
  }

  const cleanNik = nik.replace(/\D/g, "");
  if (nik.trim() && !/^\d{16}$/.test(cleanNik)) {
    return NextResponse.json(
      {
        success: false,
        message: "Format NIK tidak valid. Jika diisi, NIK wajib tepat 16 digit angka.",
      },
      { status: 400 }
    );
  }
  const cleanPhone = phone.replace(/[^\d+]/g, "").slice(0, 15);

  if (role === USER_ROLE.VENDOR && !storeName.trim()) {
    return NextResponse.json(
      { success: false, message: "Nama Toko wajib diisi untuk Penyedia Alat." },
      { status: 400 }
    );
  }

  try {
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const appOrigin = resolveAppOrigin(req);
    const redirectTo = `${appOrigin}/set-password`;

    const { data: invitedData, error: inviteError } =
      await adminClient.auth.admin.inviteUserByEmail(cleanEmail, {
        redirectTo,
        data: {
          full_name: cleanName,
          nik: cleanNik,
          phone: cleanPhone,
          origin,
          address,
          gender,
          role,
          store_name: role === USER_ROLE.VENDOR ? storeName.trim() : "",
          invited_by_admin: true,
        },
      });

    if (inviteError || !invitedData?.user) {
      console.error("[api/admin/users] Supabase inviteUserByEmail error:", {
        message: inviteError?.message,
        status: inviteError?.status,
        code: inviteError?.code,
      });
      return NextResponse.json(
        {
          success: false,
          code: inviteError?.code || "SUPABASE_INVITE_ERROR",
          message: `Supabase Auth gagal mengirim undangan: ${
            inviteError?.message || "User tidak terbentuk"
          }`,
        },
        { status: inviteError?.status || 400 }
      );
    }

    const newUserId = invitedData.user.id;

    const { error: profileError } = await adminClient.from("profiles").upsert(
      [
        {
          id: newUserId,
          nik: cleanNik || null,
          email: cleanEmail,
          full_name: cleanName,
          phone: cleanPhone,
          origin,
          address,
          gender,
          role,
          status: ACCOUNT_STATUS.ACTIVE,
        },
      ],
      { onConflict: "id" }
    );

    if (profileError) {
      console.error("[api/admin/users] Supabase profiles upsert error:", profileError);
      return NextResponse.json(
        {
          success: false,
          code: profileError.code || "SUPABASE_PROFILE_ERROR",
          message: `Undangan auth terkirim, namun gagal menyimpan profil: ${profileError.message}`,
        },
        { status: 500 }
      );
    }

    if (role === USER_ROLE.VENDOR) {
      const { error: storeError } = await adminClient.from("stores").insert([
        {
          owner_id: newUserId,
          store_name: storeName.trim(),
          location: origin || "Ternate",
          lat: 0.7893,
          lng: 127.3871,
        },
      ]);
      if (storeError) {
        console.error("[api/admin/users] Supabase stores insert error:", storeError);
        return NextResponse.json(
          {
            success: false,
            code: storeError.code || "SUPABASE_STORE_ERROR",
            message: `Profil terbuat, namun gagal membuat data toko: ${storeError.message}`,
          },
          { status: 500 }
        );
      }
    } else if (role === USER_ROLE.GUIDE) {
      const { error: guideError } = await adminClient.from("guide_profiles").upsert(
        [
          {
            profile_id: newUserId,
            languages: "Bahasa Indonesia",
            specialty_spots: ["Pantai Sulamadaha"],
            rate_per_day: 0,
            availability_status: "available",
          },
        ],
        { onConflict: "profile_id" }
      );
      if (guideError) {
        console.error("[api/admin/users] Supabase guide_profiles upsert error:", guideError);
        return NextResponse.json(
          {
            success: false,
            code: guideError.code || "SUPABASE_GUIDE_ERROR",
            message: `Profil terbuat, namun gagal membuat profil pemandu: ${guideError.message}`,
          },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      userId: newUserId,
      message: `Undangan aktif berhasil dikirim ke ${cleanEmail}. User (${role}) langsung berstatus AKTIF dan dapat mengatur kata sandi via tautan email.`,
    });
  } catch (err) {
    console.error("[api/admin/users] Unexpected error:", err);
    return NextResponse.json(
      {
        success: false,
        code: "SUPABASE_UNEXPECTED_ERROR",
        message:
          err instanceof Error
            ? `Kesalahan server Supabase Admin: ${err.message}`
            : "Terjadi kesalahan tidak terduga saat memproses undangan user.",
      },
      { status: 500 }
    );
  }
}
