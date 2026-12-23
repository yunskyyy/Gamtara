import {
  calculateDistanceKm,
  TERNATE_CENTER_LAT,
  TERNATE_CENTER_LNG,
} from "@/lib/utils/geo-utils";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ACCOUNT_STATUS } from "@/lib/constants/domain";
import { isRequestExpired } from "@/lib/utils/schedule-utils";
import type { SizeSchemaType } from "@/lib/constants/sizes";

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

interface BookingCalendarItemRow {
  start_date: string;
  end_date: string;
  bookings?: { status?: string | null } | null;
}

interface ProductDbRow {
  id: string;
  master_item_id?: string | null;
  name: string;
  specs?: string | null;
  category?: string | null;
  size_type?: string | null;
  size_detail?: string | null;
  is_active?: boolean | null;
  daily_price: number | string;
  img_url?: string | null;
  stores?: ProductStoreRow | null;
  product_units?: ProductUnitRow[] | null;
  booking_items?: BookingCalendarItemRow[] | null;
}

export interface SpotRateEntry {
  spot: string;
  price: number;
}

interface GuideProfileDbRow {
  id: string;
  profile_id: string;
  description?: string | null;
  languages?: string | null;
  experience_years?: number | null;
  certification?: string | null;
  specialty_spots?: string[] | null;
  spot_rates?: SpotRateEntry[] | null;
  blocked_dates?: string[] | null;
  rate_per_day?: number | string | null;
  availability_status?: string | null;
  rating?: number | string | null;
  completed_tours?: number | null;
  profile?: {
    id: string;
    full_name?: string | null;
    avatar_url?: string | null;
    selfie_url?: string | null;
    origin?: string | null;
    address?: string | null;
    gender?: string | null;
    status?: string | null;
  } | null;
}

export interface MasterItemRecord {
  id: string;
  name: string;
  default_category: string;
  size_schema: SizeSchemaType;
  is_active: boolean;
}

export interface ComboPackageRecord {
  id: string;
  storeId: string;
  storeName: string;
  storeLocation: string;
  lat: number;
  lng: number;
  name: string;
  description: string;
  discountPercent: number;
  img: string;
  items: Array<{
    id: string;
    name: string;
    price: number;
    img: string;
    sizeType?: string;
    sizeDetail?: string;
  }>;
  normalTotal: number;
  comboPrice: number;
}

const ACTIVE_CALENDAR_STATUSES = new Set([
  "PENDING_APPROVAL",
  "APPROVED_UNPAID",
  "PAID",
  "IN_USE",
  "OVERDUE",
]);

export async function fetchRealTools(userLat?: number, userLng?: number) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("products")
    .select(
      "*, stores(id, store_name, location, lat, lng, owner_id), product_units(id, status, rent_count), booking_items(start_date, end_date, bookings!booking_id(status))"
    )
    .neq("is_active", false);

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

    const activeSchedule = (t.booking_items ?? [])
      .filter((bi) => {
        const st = bi.bookings?.status || "";
        return ACTIVE_CALENDAR_STATUSES.has(st) && !isRequestExpired(bi.end_date, st);
      })
      .map((bi) => ({
        startDate: bi.start_date,
        endDate: bi.end_date,
        status: bi.bookings?.status || "PENDING_APPROVAL",
      }));

    const pendingRequestCount = activeSchedule.filter(
      (s) => s.status === "PENDING_APPROVAL"
    ).length;

    return {
      id: t.id,
      masterItemId: t.master_item_id || "",
      name: t.name,
      desc: t.specs || "",
      category: t.category || "Camping",
      sizeType: t.size_type || "",
      sizeDetail: t.size_detail || "",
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
      activeSchedule,
      pendingRequestCount,
    };
  });
}

export async function fetchRealGuides() {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("guide_profiles")
    .select(
      "*, profile:profiles!profile_id(id, full_name, avatar_url, selfie_url, origin, address, gender, status)"
    );

  if (error || !data) return [];

  return (data as GuideProfileDbRow[])
    .filter((g) => g.profile?.status === ACCOUNT_STATUS.ACTIVE)
    .map((g) => {
      const spotRates: SpotRateEntry[] = Array.isArray(g.spot_rates)
        ? g.spot_rates.filter((sr) => sr && sr.spot && Number(sr.price) > 0)
        : [];
      const fallbackRate = Number(g.rate_per_day ?? 0);
      const minPrice =
        spotRates.length > 0
          ? Math.min(...spotRates.map((sr) => Number(sr.price)))
          : fallbackRate;
      const derivedSpots =
        spotRates.length > 0
          ? spotRates.map((sr) => sr.spot)
          : Array.isArray(g.specialty_spots) && g.specialty_spots.length > 0
          ? g.specialty_spots
          : [];

      return {
        id: g.id,
        profileId: g.profile_id,
        name: g.profile?.full_name || "Pemandu Lokal",
        desc: g.description || "Pemandu wisata lokal Ternate.",
        lang: g.languages || "Bahasa Indonesia",
        experienceYears: Number(g.experience_years || 0),
        certification: g.certification || "",
        origin: g.profile?.origin || "Ternate",
        address: g.profile?.address || "Ternate",
        gender: (g.profile?.gender === "Perempuan" ? "Perempuan" : "Laki-laki") as
          | "Laki-laki"
          | "Perempuan",
        specialtySpots: derivedSpots,
        spotRates,
        blockedDates: Array.isArray(g.blocked_dates) ? g.blocked_dates : [],
        status: (g.availability_status === "busy" ? "busy" : "available") as
          | "available"
          | "busy",
        price: minPrice,
        rating: Number(g.rating) || 4.9,
        completedTours: g.completed_tours ?? 0,
        avatar:
          g.profile?.avatar_url ||
          g.profile?.selfie_url ||
          "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop",
      };
    });
}

export async function fetchMasterItems(): Promise<MasterItemRecord[]> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("master_items")
    .select("*")
    .eq("is_active", true)
    .order("name", { ascending: true });
  if (error || !data) return [];
  return data as MasterItemRecord[];
}

interface ComboDbProduct {
  id: string;
  name: string;
  daily_price: number | string;
  img_url?: string | null;
  size_type?: string | null;
  size_detail?: string | null;
  is_active?: boolean | null;
}

interface ComboDbRow {
  id: string;
  store_id: string;
  name: string;
  description?: string | null;
  discount_percent?: number | null;
  img_url?: string | null;
  stores?: {
    id: string;
    store_name?: string | null;
    location?: string | null;
    lat?: number | null;
    lng?: number | null;
  } | null;
  combo_package_items?: Array<{
    id: string;
    product_id: string;
    products?: ComboDbProduct | null;
  }> | null;
}

export async function fetchComboPackages(): Promise<ComboPackageRecord[]> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("combo_packages")
    .select(
      "*, stores(id, store_name, location, lat, lng), combo_package_items(id, product_id, products(id, name, daily_price, img_url, size_type, size_detail, is_active))"
    )
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  return (data as ComboDbRow[]).map((c) => {
    const validItems = (c.combo_package_items || [])
      .map((ci) => ci.products)
      .filter((p): p is ComboDbProduct => Boolean(p && p.is_active !== false));

    const normalTotal = validItems.reduce(
      (sum, p) => sum + Number(p.daily_price || 0),
      0
    );
    const discountPct = Number(c.discount_percent || 0);
    const comboPrice = Math.round(normalTotal * (1 - discountPct / 100));

    return {
      id: c.id,
      storeId: c.store_id,
      storeName: c.stores?.store_name || "Toko Mitra",
      storeLocation: c.stores?.location || "Ternate",
      lat: c.stores?.lat ?? TERNATE_CENTER_LAT,
      lng: c.stores?.lng ?? TERNATE_CENTER_LNG,
      name: c.name,
      description: c.description || "",
      discountPercent: discountPct,
      img:
        c.img_url ||
        validItems[0]?.img_url ||
        "https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?w=800&auto=format&fit=crop",
      items: validItems.map((p) => ({
        id: p.id,
        name: p.name,
        price: Number(p.daily_price || 0),
        img: p.img_url || "",
        sizeType: p.size_type || "",
        sizeDetail: p.size_detail || "",
      })),
      normalTotal,
      comboPrice,
    };
  });
}

export interface AddToolPayload {
  masterItemId?: string;
  name: string;
  desc: string;
  price: number;
  category: string;
  sizeType?: string;
  sizeDetail?: string;
}

export async function addNewTool(
  storeId: string,
  toolData: AddToolPayload,
  imageFile: File
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { success: false, message: "Koneksi Supabase belum diatur." };

  const fileName = `products/${Date.now()}-std.jpg`;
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
        master_item_id: toolData.masterItemId || null,
        sku,
        name: toolData.name,
        specs: toolData.desc,
        category: toolData.category || "Camping",
        size_type: toolData.sizeType || "",
        size_detail: toolData.sizeDetail || "",
        daily_price: Number(toolData.price),
        buffer_days: 0,
        img_url: publicUrl,
        is_active: true,
      },
    ])
    .select("id")
    .single();

  if (insertError || !insertedProduct) {
    return { success: false, message: insertError?.message || "Gagal menambah produk." };
  }

  const { error: unitsError } = await supabase.from("product_units").insert([
    {
      product_id: insertedProduct.id,
      unit_code: `${sku}-U1`,
      status: "AVAILABLE",
      rent_count: 0,
    },
  ]);

  if (unitsError) {
    return {
      success: false,
      message: "Produk dibuat, tetapi gagal menambah unit stok: " + unitsError.message,
    };
  }

  return { success: true, message: "Unit barang berhasil ditambahkan!" };
}

export async function updateTool(
  productId: string,
  toolData: AddToolPayload,
  newImageFile?: File | null
) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { success: false, message: "Koneksi Supabase belum diatur." };

  const updateFields: Record<string, unknown> = {
    master_item_id: toolData.masterItemId || null,
    name: toolData.name,
    specs: toolData.desc,
    category: toolData.category,
    size_type: toolData.sizeType || "",
    size_detail: toolData.sizeDetail || "",
    daily_price: Number(toolData.price),
  };

  if (newImageFile) {
    const fileName = `products/${Date.now()}-std.jpg`;
    const { error: uploadError } = await supabase.storage
      .from("gamtara-storage")
      .upload(fileName, newImageFile);
    if (uploadError) return { success: false, message: uploadError.message };
    updateFields.img_url = supabase.storage
      .from("gamtara-storage")
      .getPublicUrl(fileName).data.publicUrl;
  }

  const { error } = await supabase
    .from("products")
    .update(updateFields)
    .eq("id", productId);

  if (error) return { success: false, message: error.message };
  return { success: true, message: "Barang berhasil diperbarui!" };
}

export async function deleteTool(productId: string) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { success: false, message: "Koneksi Supabase belum diatur." };

  const { error } = await supabase
    .from("products")
    .update({ is_active: false })
    .eq("id", productId);

  if (error) return { success: false, message: error.message };

  await supabase
    .from("product_units")
    .update({ status: "INACTIVE" })
    .eq("product_id", productId);

  return { success: true, message: "Barang berhasil dihapus dari katalog." };
}

export async function submitItemNameRequest(payload: {
  storeId: string;
  requestedBy: string;
  requestedName: string;
  suggestedCategory: string;
  sizeSchema: SizeSchemaType;
  notes?: string;
}) {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { success: false, message: "Koneksi Supabase belum diatur." };

  const { error } = await supabase.from("item_name_requests").insert([
    {
      store_id: payload.storeId,
      requested_by: payload.requestedBy,
      requested_name: payload.requestedName.trim(),
      suggested_category: payload.suggestedCategory,
      size_schema: payload.sizeSchema,
      notes: payload.notes || "",
      status: "PENDING",
    },
  ]);

  if (error) return { success: false, message: error.message };
  return { success: true, message: "Permintaan nama barang baru terkirim ke SuperAdmin!" };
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
