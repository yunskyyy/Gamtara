import { calculateDistanceKm, TERNATE_CENTER_LAT, TERNATE_CENTER_LNG } from "@/lib/utils/geo-utils";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ACCOUNT_STATUS } from "@/lib/constants/domain";

interface ProductUnitRow {
  id: string;
  status?: string | null;
  rent_count?: number | null;
}

interface ProductStoreRow {
  id: string;
  store_name?: string | null;
  location?: string | null;
  lat?: number | null;
  lng?: number | null;
  owner_id?: string | null;
}

interface ProductDbRow {
  id: string;
  name: string;
  specs?: string | null;
  category?: string | null;
  daily_price: number | string;
  img_url?: string | null;
  stores?: ProductStoreRow | null;
  product_units?: ProductUnitRow[] | null;
}

interface GuideProfileDbRow {
  id: string;
  profile_id: string;
  description?: string | null;
  languages?: string | null;
  specialty_spots?: string[] | null;
  rate_per_day?: number | string | null;
  availability_status?: string | null;
  rating?: number | string | null;
  completed_tours?: number | null;
  profile?: {
    id: string;
    full_name?: string | null;
    avatar_url?: string | null;
    origin?: string | null;
    address?: string | null;
    gender?: string | null;
    status?: string | null;
  } | null;
}

export async function fetchRealTools(userLat?: number, userLng?: number) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("products")
    .select("*, stores(id, store_name, location, lat, lng, owner_id), product_units(id, status, rent_count)");

  if (error || !data) return [];

  const uLat = userLat ?? TERNATE_CENTER_LAT;
  const uLng = userLng ?? TERNATE_CENTER_LNG;

  return (data as ProductDbRow[]).map((t) => {
    const vLat = t.stores?.lat ?? TERNATE_CENTER_LAT;
    const vLng = t.stores?.lng ?? TERNATE_CENTER_LNG;
    const dist = calculateDistanceKm(uLat, uLng, vLat, vLng);
    const units = t.product_units ?? [];
    const availableCount = units.filter((u) => u.status === "AVAILABLE").length;
    const totalRentCount = units.reduce((sum, u) => sum + (u.rent_count ?? 0), 0);
    const storeLocation = t.stores?.location || "Ternate";

    return {
      id: t.id,
      name: t.name,
      desc: t.specs || "",
      category: t.category || "Camping",
      price: Number(t.daily_price),
      stock: availableCount,
      vendorId: t.stores?.id || "v-default",
      ownerName: t.stores?.store_name || "Mitra",
      vendorName: t.stores?.store_name || "Mitra",
      loc: storeLocation,
      location: storeLocation,
      dist: `${dist} KM`,
      rating: "4.9",
      rentCount: totalRentCount,
      lat: vLat,
      lng: vLng,
      img:
        t.img_url ||
        "https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?w=800&auto=format&fit=crop",
      profileId: t.stores?.owner_id ?? undefined,
    };
  });
}

export async function fetchRealGuides() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("guide_profiles")
    .select(
      "*, profile:profiles!profile_id(id, full_name, avatar_url, origin, address, gender, status)"
    );

  if (error || !data) return [];

  return (data as GuideProfileDbRow[])
    .filter((g) => g.profile?.status === ACCOUNT_STATUS.ACTIVE)
    .map((g) => ({
      id: g.id,
      profileId: g.profile_id,
      name: g.profile?.full_name || "Pemandu Lokal",
      desc: g.description || "Pemandu wisata lokal Ternate.",
      lang: g.languages || "Bahasa Indonesia",
      origin: g.profile?.origin || "Ternate",
      address: g.profile?.address || "Ternate",
      gender: (g.profile?.gender === "Perempuan" ? "Perempuan" : "Laki-laki") as
        | "Laki-laki"
        | "Perempuan",
      specialtySpots:
        Array.isArray(g.specialty_spots) && g.specialty_spots.length > 0
          ? g.specialty_spots
          : ["Pantai Sulamadaha"],
      status: (g.availability_status === "busy" ? "busy" : "available") as
        | "available"
        | "busy",
      price: Number(g.rate_per_day) || 150000,
      rating: Number(g.rating) || 4.9,
      completedTours: g.completed_tours ?? 0,
      avatar:
        g.profile?.avatar_url ||
        "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop",
    }));
}

export interface AddToolPayload {
  name: string;
  desc: string;
  price: number;
  category: string;
  stock: number;
}

export async function addNewTool(
  storeId: string,
  toolData: AddToolPayload,
  imageFile: File
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { success: false, message: "Koneksi Supabase belum diatur." };

  const fileExt = imageFile.name.split(".").pop() || "jpg";
  const fileName = `products/${Date.now()}.${fileExt}`;
  const { error: uploadError } = await supabase.storage
    .from("gamtara-storage")
    .upload(fileName, imageFile);
  if (uploadError) return { success: false, message: uploadError.message };

  const {
    data: { publicUrl },
  } = supabase.storage.from("gamtara-storage").getPublicUrl(fileName);

  const sku = `SKU-${Date.now()}`;
  const { data: insertedProduct, error: insertError } = await supabase
    .from("products")
    .insert([
      {
        store_id: storeId,
        sku,
        name: toolData.name,
        specs: toolData.desc,
        category: toolData.category || "Camping",
        daily_price: Number(toolData.price),
        buffer_days: 0,
        img_url: publicUrl,
      },
    ])
    .select("id")
    .single();

  if (insertError || !insertedProduct) {
    return { success: false, message: insertError?.message || "Gagal menambah produk." };
  }

  const unitCount = Math.max(1, Number(toolData.stock) || 1);
  const unitsToInsert = Array.from({ length: unitCount }, (_, idx) => ({
    product_id: insertedProduct.id,
    unit_code: `${sku}-U${idx + 1}`,
    status: "AVAILABLE",
    rent_count: 0,
  }));

  const { error: unitsError } = await supabase.from("product_units").insert(unitsToInsert);
  if (unitsError) {
    return {
      success: false,
      message: "Produk dibuat, tetapi gagal menambah unit stok: " + unitsError.message,
    };
  }

  return { success: true, message: "Alat dan unit stok berhasil ditambahkan!" };
}

export async function getVendorIdByProfile(profileId: string) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("stores")
    .select("id")
    .eq("owner_id", profileId)
    .single();
  return data?.id || null;
}

export async function lockToolStock(
  toolId: string,
  startDate: string,
  endDate: string,
  customerId: string
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { success: false, message: "Koneksi Supabase belum diatur." };
  const { data, error } = await supabase.rpc("check_and_lock_stock", {
    p_product_id: toolId,
    p_start_date: startDate,
    p_end_date: endDate,
    p_customer_id: customerId,
  });
  if (error) return { success: false, message: error.message };
  return data;
}
