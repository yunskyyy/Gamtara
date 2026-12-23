import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { ACCOUNT_STATUS, USER_ROLE, type UserRole } from "@/lib/constants/domain";

interface CreateUserBody {
  email?: string;
  password?: string;
  name?: string;
  nik?: string;
  phone?: string;
  origin?: string;
  address?: string;
  gender?: "Laki-laki" | "Perempuan";
  role?: UserRole;
  storeName?: string;
}

export async function POST(req: NextRequest) {
  const serverSupabase = await getSupabaseServerClient();
  if (!serverSupabase) {
    return NextResponse.json(
      { success: false, message: "Konfigurasi Supabase belum tersedia." },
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
      { success: false, message: "Hanya SuperAdmin yang berhak membuat akun langsung." },
      { status: 403 }
    );
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceRoleKey || !supabaseUrl) {
    return NextResponse.json(
      {
        success: false,
        message:
          "SUPABASE_SERVICE_ROLE_KEY belum diatur di .env.local. Tambahkan key service_role dari Supabase Dashboard → Settings → API untuk mengaktifkan tambah user langsung oleh SuperAdmin.",
      },
      { status: 501 }
    );
  }

  let body: CreateUserBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Format data tidak valid." },
      { status: 400 }
    );
  }

  const {
    email,
    password,
    name,
    nik = "",
    phone = "",
    origin = "Ternate",
    address = "",
    gender = "Laki-laki",
    role = USER_ROLE.CUSTOMER,
    storeName = "",
  } = body;

  if (!email || !password || !name || password.length < 6) {
    return NextResponse.json(
      { success: false, message: "Nama, email, dan kata sandi (min. 6 karakter) wajib diisi." },
      { status: 400 }
    );
  }

  const cleanNik = nik.replace(/\D/g, "");
  if (nik.trim() && !/^\d{16}$/.test(cleanNik)) {
    return NextResponse.json(
      { success: false, message: "Format NIK tidak valid. Jika diisi, NIK wajib tepat 16 digit angka." },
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

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: createdAuth, error: createAuthError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: name,
      nik: cleanNik,
      phone: cleanPhone,
      origin,
      address,
      gender,
      role,
    },
  });

  if (createAuthError || !createdAuth.user) {
    return NextResponse.json(
      {
        success: false,
        message: createAuthError?.message || "Gagal membuat akun auth.",
      },
      { status: 400 }
    );
  }

  const newUserId = createdAuth.user.id;

  const { error: profileError } = await adminClient.from("profiles").upsert(
    [
      {
        id: newUserId,
        nik: cleanNik || null,
        email,
        full_name: name,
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
    return NextResponse.json(
      { success: false, message: "Auth terbuat, tetapi gagal menyimpan profil: " + profileError.message },
      { status: 500 }
    );
  }

  if (role === USER_ROLE.VENDOR) {
    await adminClient.from("stores").insert([
      {
        owner_id: newUserId,
        store_name: storeName.trim(),
        location: origin || "Ternate",
        lat: 0.7893,
        lng: 127.3871,
      },
    ]);
  } else if (role === USER_ROLE.GUIDE) {
    await adminClient.from("guide_profiles").upsert(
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
  }

  return NextResponse.json({
    success: true,
    userId: newUserId,
    message: `Akun ${name} (${role}) berhasil dibuat dan langsung AKTIF.`,
  });
}
