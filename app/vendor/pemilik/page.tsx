"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ClipboardList,
  Package,
  Layers,
  User,
  MessageSquare,
  Plus,
  Pencil,
  Trash2,
  Copy,
  Camera,
  Upload,
  ShieldAlert,
  Clock,
  X,
  Send,
  CheckCircle2,
  Check,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/lib/context/auth-context";
import { useFeedback } from "@/lib/context/feedback-context";
import { useTourism, type ToolItem } from "@/lib/context/tourism-context";
import { RolePortalShell, type PortalNavItem } from "@/components/layout/role-portal-shell";
import { AnalyticsChart } from "@/components/ui/analytics-chart";
import { ImageCropModal } from "@/components/ui/image-crop-modal";
import { aggregateByPeriod } from "@/lib/utils/analytics-utils";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  addNewTool,
  deleteTool,
  submitItemNameRequest,
  updateTool,
} from "@/services/tourism-service";
import {
  ACCOUNT_STATUS,
  BOOKING_STATUS,
  TOOL_CATEGORIES,
  USER_ROLE,
  getBookingStatusLabel,
  splitPlatformRevenue,
} from "@/lib/constants/domain";
import {
  SIZE_PRESETS,
  SIZE_SCHEMA_LABELS,
  type SizeSchemaType,
} from "@/lib/constants/sizes";
import {
  findScheduleConflict,
  getDaysOverdue,
  isRequestExpired,
} from "@/lib/utils/schedule-utils";
import {
  VendorCheckinModal,
  type CheckinOrderData,
} from "@/components/features/vendor/checkin-modal";
import {
  VendorCheckoutInspectionModal,
  type CheckoutOrderData,
} from "@/components/features/vendor/checkout-inspection-modal";

interface VendorBookingRow {
  id: string;
  qr_code_token: string;
  total_amount: number | string;
  discount_amount?: number | string | null;
  shipping_fee?: number | string | null;
  platform_fee?: number | string | null;
  net_amount?: number | string | null;
  status: string;
  delivery_type?: string | null;
  meeting_point?: string | null;
  agreed_location?: string | null;
  questionnaire?: {
    destination?: string;
    participants?: string;
    experience?: string;
    notes?: string;
  } | null;
  customer?: { full_name?: string | null } | null;
  booking_items?: Array<{
    id: string;
    product_id: string;
    start_date: string;
    end_date: string;
    photo_before?: string | null;
    products?: { id: string; name: string; daily_price?: number | string } | null;
  }> | null;
}

export default function PemilikDashboardPage() {
  const router = useRouter();
  const { user, isLoaded } = useAuth();
  const { notify, confirmDialog } = useFeedback();
  const { tools, masterItems, combos, refreshData } = useTourism();
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  const [activeNav, setActiveNav] = React.useState("overview");
  const [chartGranularity, setChartGranularity] = React.useState<"month" | "week">("month");
  const [katalogCategoryFilter, setKatalogCategoryFilter] = React.useState<string>("Semua");
  const [storeId, setStoreId] = React.useState<string>("");
  const [vendorName, setVendorName] = React.useState<string>("");
  const [storeLocation, setStoreLocation] = React.useState<string>("Ternate");
  const [realOrders, setRealOrders] = React.useState<VendorBookingRow[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = React.useState(true);
  const [agreedLocInputs, setAgreedLocInputs] = React.useState<Record<string, string>>({});
  const [isActingId, setIsActingId] = React.useState<string | null>(null);

  const [checkinOrder, setCheckinOrder] = React.useState<CheckinOrderData | null>(null);
  const [checkoutOrder, setCheckoutOrder] = React.useState<CheckoutOrderData | null>(null);

  // Add / Edit Tool Modal State (Step 1: Kategori -> Step 2: Nama Barang -> Step 3: Ukuran Sesuai Barang)
  const [isToolModalOpen, setIsToolModalOpen] = React.useState(false);
  const [editingTool, setEditingTool] = React.useState<ToolItem | null>(null);
  const [selectedCategory, setSelectedCategory] = React.useState("Bahari");
  const [selectedMasterId, setSelectedMasterId] = React.useState("");
  const [newPrice, setNewPrice] = React.useState("50000");
  const [newDesc, setNewDesc] = React.useState("");
  const [sizeType, setSizeType] = React.useState("");
  const [customSchema, setCustomSchema] = React.useState<SizeSchemaType | null>(null);
  const [dimP, setDimP] = React.useState("");
  const [dimL, setDimL] = React.useState("");
  const [dimT, setDimT] = React.useState("");
  const [capValue, setCapValue] = React.useState("");
  const [croppedImageFile, setCroppedImageFile] = React.useState<File | null>(null);
  const [croppedImagePreview, setCroppedImagePreview] = React.useState("");
  const [rawCropFile, setRawCropFile] = React.useState<File | null>(null);
  const [isSavingTool, setIsSavingTool] = React.useState(false);

  // Request New Master Item Modal State
  const [isRequestItemOpen, setIsRequestItemOpen] = React.useState(false);
  const [reqItemName, setReqItemName] = React.useState("");
  const [reqItemCat, setReqItemCat] = React.useState("Camping");
  const [reqSizeSchema, setReqSizeSchema] = React.useState<SizeSchemaType>("dimensions");
  const [reqNotes, setReqNotes] = React.useState("");
  const [isSendingReq, setIsSendingReq] = React.useState(false);

  // Combo Package Modal State
  const [isComboModalOpen, setIsComboModalOpen] = React.useState(false);
  const [comboName, setComboName] = React.useState("");
  const [comboDesc, setComboDesc] = React.useState("");
  const [comboDiscount, setComboDiscount] = React.useState("15");
  const [comboProductIds, setComboProductIds] = React.useState<string[]>([]);
  const [isSavingCombo, setIsSavingCombo] = React.useState(false);

  const fetchVendorDataAndOrders = React.useCallback(async () => {
    if (!user?.id || !supabase) {
      setIsLoadingOrders(false);
      return;
    }

    const { data: store } = await supabase
      .from("stores")
      .select("id, store_name, location")
      .eq("owner_id", user.id)
      .single();

    if (store) {
      setStoreId(store.id);
      setVendorName(store.store_name);
      setStoreLocation(store.location || "Ternate");
      const { data: bookings } = await supabase
        .from("bookings")
        .select(
          "*, customer:profiles!customer_id(full_name), booking_items(id, product_id, start_date, end_date, photo_before, products(id, name, daily_price))"
        )
        .eq("store_id", store.id)
        .order("created_at", { ascending: false });

      if (bookings) setRealOrders(bookings as unknown as VendorBookingRow[]);
    }
    setIsLoadingOrders(false);
  }, [user, supabase]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (isLoaded && user?.role === USER_ROLE.VENDOR && user.status === ACCOUNT_STATUS.ACTIVE) {
        void fetchVendorDataAndOrders();
      } else if (isLoaded) {
        setIsLoadingOrders(false);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [isLoaded, user, fetchVendorDataAndOrders]);

  React.useEffect(() => {
    if (!supabase || !storeId) return;
    const channel = supabase
      .channel(`store_orders_${storeId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings", filter: `store_id=eq.${storeId}` },
        () => {
          void fetchVendorDataAndOrders();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, storeId, fetchVendorDataAndOrders]);

  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-[#f4f2eb] flex items-center justify-center font-mono text-xs text-stone-500">
        Memuat Portal Penyedia Alat...
      </div>
    );
  }

  if (!user || user.role !== USER_ROLE.VENDOR) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-24 px-4 text-center text-stone-900">
        <div className="max-w-md mx-auto bg-white p-8 border border-stone-300 shadow-lg space-y-4">
          <ShieldAlert className="w-12 h-12 text-rose-600 mx-auto" />
          <h2 className="text-2xl font-extrabold">Akses Ditolak</h2>
          <p className="text-xs text-stone-600">Halaman ini khusus untuk Mitra Penyedia Alat.</p>
          <button onClick={() => router.push("/")} className="bg-[#1d3a28] text-white px-6 py-2.5 font-bold text-xs uppercase tracking-wider cursor-pointer">
            Kembali ke Beranda
          </button>
        </div>
      </main>
    );
  }

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-24 px-4 text-center text-stone-900">
        <div className="max-w-md mx-auto bg-white p-8 border border-stone-300 shadow-lg space-y-4">
          <Clock className="w-12 h-12 text-[#c5922e] mx-auto" />
          <h2 className="text-2xl font-extrabold">
            {user.status === ACCOUNT_STATUS.PENDING_APPROVAL
              ? "Menunggu Verifikasi SuperAdmin"
              : "Akun Ditangguhkan"}
          </h2>
          <p className="text-xs text-stone-600">
            {user.status === ACCOUNT_STATUS.PENDING_APPROVAL
              ? "Data toko dan dokumen KTP Anda sedang diperiksa oleh SuperAdmin GAMTARA."
              : "Akun mitra Anda saat ini sedang ditangguhkan oleh SuperAdmin."}
          </p>
          <button onClick={() => router.push("/")} className="bg-[#1d3a28] text-white px-6 py-2.5 font-bold text-xs uppercase tracking-wider cursor-pointer">
            Kembali ke Beranda
          </button>
        </div>
      </main>
    );
  }

  const myTools = tools.filter((t) =>
    storeId ? t.vendorId === storeId : t.ownerName === vendorName
  );
  const myCombos = combos.filter((c) => c.storeId === storeId);

  const pendingApprovals = realOrders.filter((o) => {
    const end = o.booking_items?.[0]?.end_date;
    return o.status === BOOKING_STATUS.PENDING_APPROVAL && !isRequestExpired(end, o.status);
  });

  const activeOrderCount = realOrders.filter(
    (o) =>
      o.status === BOOKING_STATUS.APPROVED_UNPAID ||
      o.status === BOOKING_STATUS.PAID ||
      o.status === BOOKING_STATUS.IN_USE ||
      o.status === BOOKING_STATUS.OVERDUE
  ).length;

  // Keuangan Toko: Kotor, Fee 10%, Bersih (90%) + Rincian Per Barang
  const paidOrders = realOrders.filter((o) =>
    [
      BOOKING_STATUS.PAID,
      BOOKING_STATUS.IN_USE,
      BOOKING_STATUS.COMPLETED,
      BOOKING_STATUS.OVERDUE,
    ].includes(o.status as never)
  );
  const totalGross = paidOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const totalFee = paidOrders.reduce(
    (s, o) => s + (Number(o.platform_fee || 0) || splitPlatformRevenue(Number(o.total_amount || 0)).platformFee),
    0
  );
  const totalNet = paidOrders.reduce(
    (s, o) => s + (Number(o.net_amount || 0) || splitPlatformRevenue(Number(o.total_amount || 0)).netAmount),
    0
  );

  // Hitung pendapatan bersih per unit barang (proporsional terhadap diskon kombo)
  const perToolStats = myTools.map((tool) => {
    let gross = 0;
    let rentCount = 0;
    for (const ord of paidOrders) {
      const items = ord.booking_items || [];
      const hasThis = items.some((i) => i.product_id === tool.id);
      if (!hasThis) continue;
      rentCount += 1;
      const first = items[0];
      const days =
        first && first.start_date && first.end_date
          ? Math.max(
              1,
              Math.ceil(
                (new Date(`${first.end_date}T00:00:00`).getTime() -
                  new Date(`${first.start_date}T00:00:00`).getTime()) /
                  (1000 * 60 * 60 * 24)
              ) + 1
            )
          : 1;
      const rawItemGross = tool.price * days;
      const orderItemsSum = items.reduce(
        (s, bi) => s + Number(bi.products?.daily_price || tool.price) * days,
        0
      );
      const orderDiscount = Number(ord.discount_amount || 0);
      const itemDiscountShare =
        orderItemsSum > 0 ? Math.round((rawItemGross / orderItemsSum) * orderDiscount) : 0;
      gross += Math.max(0, rawItemGross - itemDiscountShare);
    }
    const split = splitPlatformRevenue(gross);
    return { tool, rentCount, ...split };
  });

  // Statistik Chart: Tren per Bulan/Minggu + Breakdown Per Barang
  const storeTimeChart = aggregateByPeriod(
    paidOrders.map((o) => ({
      dateStr: o.booking_items?.[0]?.start_date,
      gross: Number(o.total_amount || 0),
      net: Number(o.net_amount || 0) || splitPlatformRevenue(Number(o.total_amount || 0)).netAmount,
    })),
    chartGranularity
  );

  const storeToolChart = perToolStats
    .filter((p) => p.gross > 0 || p.rentCount > 0)
    .map((p) => ({
      key: p.tool.id,
      label: p.tool.sizeType ? `${p.tool.name} (${p.tool.sizeType})` : p.tool.name,
      gross: p.gross,
      net: p.netAmount,
      count: p.rentCount,
    }));

  // Dropdown Nama Barang terfilter per Kategori!
  const itemsInCategory = masterItems.filter((m) => m.default_category === selectedCategory);
  const selectedMaster =
    itemsInCategory.find((m) => m.id === selectedMasterId) || itemsInCategory[0] || null;
  const activeSchema: SizeSchemaType = customSchema ?? selectedMaster?.size_schema ?? "none";
  const presetOptions =
    activeSchema !== "none" && activeSchema !== "dimensions" && activeSchema !== "capacity"
      ? SIZE_PRESETS[activeSchema]
      : null;

  const openAddToolModal = (prefill?: ToolItem) => {
    setEditingTool(null);
    const cat = prefill?.category || "Bahari";
    setSelectedCategory(cat);
    const catItems = masterItems.filter((m) => m.default_category === cat);
    const matched = prefill
      ? masterItems.find((m) => m.id === prefill.masterItemId || m.name === prefill.name)
      : catItems[0];
    setSelectedMasterId(matched?.id || catItems[0]?.id || "");
    setCustomSchema(null);
    setNewPrice(prefill ? String(prefill.price) : "50000");
    setNewDesc(prefill?.desc || "");
    setSizeType(prefill?.sizeType || "");
    const dimMatch = prefill?.sizeDetail?.match(/(\d+)\s*[×xX]\s*(\d+)\s*[×xX]\s*(\d+)/);
    setDimP(dimMatch ? dimMatch[1] : "");
    setDimL(dimMatch ? dimMatch[2] : "");
    setDimT(dimMatch ? dimMatch[3] : "");
    setCapValue(dimMatch ? "" : prefill?.sizeDetail || "");
    setCroppedImageFile(null);
    setCroppedImagePreview("");
    setIsToolModalOpen(true);
  };

  const openEditToolModal = (tool: ToolItem) => {
    setEditingTool(tool);
    const cat = tool.category || "Camping";
    setSelectedCategory(cat);
    const matched = masterItems.find(
      (m) => m.id === tool.masterItemId || m.name === tool.name
    );
    setSelectedMasterId(matched?.id || "");
    setCustomSchema(null);
    setNewPrice(String(tool.price));
    setNewDesc(tool.desc);
    setSizeType(tool.sizeType || "");
    const dimMatch = tool.sizeDetail?.match(/(\d+)\s*[×xX]\s*(\d+)\s*[×xX]\s*(\d+)/);
    setDimP(dimMatch ? dimMatch[1] : "");
    setDimL(dimMatch ? dimMatch[2] : "");
    setDimT(dimMatch ? dimMatch[3] : "");
    setCapValue(dimMatch ? "" : tool.sizeDetail || "");
    setCroppedImageFile(null);
    setCroppedImagePreview(tool.img);
    setIsToolModalOpen(true);
  };

  const handleSaveTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId || !selectedMaster) {
      notify("Pilih nama barang standar terlebih dahulu.", "error");
      return;
    }
    if (!editingTool && !croppedImageFile) {
      notify("Wajib memilih/memotret dan menyesuaikan ukuran foto alat terlebih dahulu.", "error");
      return;
    }

    let computedSizeType = "";
    let computedSizeDetail = "";
    if (activeSchema === "none") {
      computedSizeType = "";
      computedSizeDetail = "";
    } else if (presetOptions) {
      const chosen = sizeType || presetOptions[0]?.code || "";
      computedSizeType = chosen;
      computedSizeDetail = presetOptions.find((p) => p.code === chosen)?.detail || "";
    } else if (activeSchema === "dimensions") {
      computedSizeType = "Dimensi";
      computedSizeDetail =
        dimP && dimL && dimT ? `${dimP} × ${dimL} × ${dimT} cm` : capValue || "";
    } else if (activeSchema === "capacity") {
      computedSizeType = "Kapasitas";
      computedSizeDetail = capValue;
    }

    setIsSavingTool(true);
    const payload = {
      masterItemId: selectedMaster.id,
      name: selectedMaster.name,
      category: selectedMaster.default_category,
      desc: newDesc,
      price: Number(newPrice),
      sizeType: computedSizeType,
      sizeDetail: computedSizeDetail,
    };

    const res = editingTool
      ? await updateTool(editingTool.id, payload, croppedImageFile)
      : await addNewTool(storeId, payload, croppedImageFile!);

    setIsSavingTool(false);
    if (!res.success) {
      notify(res.message, "error");
      return;
    }

    notify(res.message, "success");
    setIsToolModalOpen(false);
    await refreshData();
  };

  const handleDeleteTool = async (tool: ToolItem) => {
    const confirmed = await confirmDialog({
      title: "Hapus Unit Barang",
      message: `Hapus unit "${tool.name}"${tool.sizeType ? ` (${tool.sizeType})` : ""} dari katalog toko Anda? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: "Ya, Hapus Unit",
      cancelLabel: "Batal",
      destructive: true,
    });
    if (!confirmed) return;

    const res = await deleteTool(tool.id);
    if (!res.success) {
      notify(res.message, "error");
      return;
    }
    notify(`Unit "${tool.name}" berhasil dihapus dari katalog.`, "success");
    await refreshData();
  };

  const handleBookingDecision = async (
    order: VendorBookingRow,
    action: "approve" | "reject"
  ) => {
    setIsActingId(order.id);
    try {
      const res = await fetch("/api/bookings/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          bookingId: order.id,
          agreedLocation: agreedLocInputs[order.id] ?? order.meeting_point ?? "",
        }),
      });
      const data = await res.json();
      notify(data.message || "Status pesanan diperbarui.", res.ok ? "success" : "error");
      await fetchVendorDataAndOrders();
    } catch {
      notify("Gagal menghubungi server untuk memproses pesanan.", "error");
    } finally {
      setIsActingId(null);
    }
  };

  const handleSendItemRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId || !user) return;
    setIsSendingReq(true);
    const res = await submitItemNameRequest({
      storeId,
      requestedBy: user.id,
      requestedName: reqItemName,
      suggestedCategory: reqItemCat,
      sizeSchema: reqSizeSchema,
      notes: reqNotes,
    });
    setIsSendingReq(false);
    notify(res.message, res.success ? "success" : "error");
    if (res.success) {
      setIsRequestItemOpen(false);
      setReqItemName("");
      setReqNotes("");
    }
  };

  const handleCreateCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !storeId || comboProductIds.length < 2) {
      notify("Pilih minimal 2 unit barang yang berkaitan untuk membuat Paket Kombo.", "error");
      return;
    }
    setIsSavingCombo(true);
    const { data: createdCombo, error: comboErr } = await supabase
      .from("combo_packages")
      .insert([
        {
          store_id: storeId,
          name: comboName.trim(),
          description: comboDesc.trim(),
          discount_percent: Number(comboDiscount) || 10,
          is_active: true,
        },
      ])
      .select("id")
      .single();

    if (comboErr || !createdCombo) {
      notify("Gagal membuat paket kombo: " + (comboErr?.message || "Unknown"), "error");
      setIsSavingCombo(false);
      return;
    }

    await supabase.from("combo_package_items").insert(
      comboProductIds.map((pid) => ({
        combo_id: createdCombo.id,
        product_id: pid,
      }))
    );

    setIsSavingCombo(false);
    setIsComboModalOpen(false);
    setComboName("");
    setComboDesc("");
    setComboProductIds([]);
    notify("Paket kombo hemat berhasil diterbitkan!", "success");
    await refreshData();
  };

  const handleDeleteCombo = async (comboId: string, comboTitle: string) => {
    if (!supabase) return;
    const confirmed = await confirmDialog({
      title: "Hapus Paket Kombo",
      message: `Hapus paket kombo "${comboTitle}"? Paket tidak lagi muncul untuk penyewa.`,
      confirmLabel: "Ya, Hapus Paket",
      cancelLabel: "Batal",
      destructive: true,
    });
    if (!confirmed) return;

    const { error } = await supabase
      .from("combo_packages")
      .update({ is_active: false })
      .eq("id", comboId);
    if (error) {
      notify("Gagal menghapus paket kombo: " + error.message, "error");
      return;
    }
    notify("Paket kombo berhasil dihapus.", "success");
    await refreshData();
  };

  const activeToolCategories = Array.from(
    new Set(myTools.map((t) => t.category || "Lainnya"))
  );
  const effectiveCategoryFilter =
    katalogCategoryFilter === "Semua" || activeToolCategories.includes(katalogCategoryFilter)
      ? katalogCategoryFilter
      : "Semua";
  const filteredKatalogTools =
    effectiveCategoryFilter === "Semua"
      ? myTools
      : myTools.filter((t) => (t.category || "Lainnya") === effectiveCategoryFilter);

  const groupedKatalogTools = new Map<string, ToolItem[]>();
  for (const t of filteredKatalogTools) {
    const catKey = t.category || "Lainnya";
    const list = groupedKatalogTools.get(catKey) || [];
    list.push(t);
    groupedKatalogTools.set(catKey, list);
  }

  const navItems: PortalNavItem[] = [
    { id: "overview", label: "Statistik & Keuangan", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "pesanan", label: "Permintaan & Pesanan", icon: <ClipboardList className="w-4 h-4" />, badge: pendingApprovals.length + activeOrderCount },
    { id: "katalog", label: "Unit Barang", icon: <Package className="w-4 h-4" />, badge: myTools.length },
    { id: "combos", label: "Paket Kombo Hemat", icon: <Layers className="w-4 h-4" />, badge: myCombos.length },
    { id: "profil", label: "Profil Toko", icon: <User className="w-4 h-4" /> },
  ];

  return (
    <RolePortalShell
      portalTitle={vendorName || "Portal Penyedia Alat"}
      roleLabel="PENYEDIA ALAT"
      navItems={navItems}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      headerRight={
        activeNav !== "katalog" ? (
          <button
            type="button"
            onClick={() => openAddToolModal()}
            className="px-4 min-h-[42px] rounded-lg bg-[#1d3a28] hover:bg-[#152a1b] text-white text-[clamp(0.75rem,1vw,0.82rem)] font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Tambah Unit
          </button>
        ) : undefined
      }
    >
      {activeNav === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Pendapatan Kotor Toko</span>
              <p className="text-xl sm:text-2xl font-black text-stone-900 font-mono mt-1">
                Rp {totalGross.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Potongan Platform (10%)</span>
              <p className="text-xl sm:text-2xl font-black text-rose-700 font-mono mt-1">
                -Rp {totalFee.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="bg-white border-2 border-[#1d3a28] p-5">
              <span className="font-mono text-[10px] text-[#1d3a28] font-bold uppercase">Pendapatan Bersih Toko</span>
              <p className="text-xl sm:text-2xl font-black text-[#1d3a28] font-mono mt-1">
                Rp {totalNet.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Antrean Persetujuan</span>
              <p className="text-3xl font-black text-[#c5922e] mt-1">{pendingApprovals.length}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-stone-300 p-3">
            <span className="font-mono text-[11px] font-bold uppercase text-stone-700">
              {"// Visualisasi Tren Pendapatan & Performa Alat"}
            </span>
            <div className="flex border border-stone-300">
              <button
                type="button"
                onClick={() => setChartGranularity("month")}
                className={`px-3 min-h-[40px] font-mono text-[11px] font-bold uppercase cursor-pointer ${
                  chartGranularity === "month"
                    ? "bg-[#1d3a28] text-white"
                    : "bg-[#f4f2eb] text-stone-700"
                }`}
              >
                Per Bulan
              </button>
              <button
                type="button"
                onClick={() => setChartGranularity("week")}
                className={`px-3 min-h-[40px] font-mono text-[11px] font-bold uppercase cursor-pointer ${
                  chartGranularity === "week"
                    ? "bg-[#1d3a28] text-white"
                    : "bg-[#f4f2eb] text-stone-700"
                }`}
              >
                Per Minggu
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <AnalyticsChart
              title={`Tren Pendapatan Toko (${chartGranularity === "month" ? "Per Bulan" : "Per Minggu"})`}
              subtitle="Akumulasi sewa terbayar/berjalan sebelum & sesudah fee 10%"
              data={storeTimeChart}
              variant="line"
            />
            <AnalyticsChart
              title="Statistik Pendapatan Per Barang"
              subtitle="Kontribusi omzet kotor & bersih tiap unit barang di toko Anda"
              data={storeToolChart}
              variant="bar"
              emptyMessage="Belum ada barang yang tercatat menghasilkan transaksi."
            />
          </div>

          <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4">
            <h3 className="font-mono text-xs font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
              Rincian Pendapatan Bersih Per Barang
            </h3>
            {perToolStats.length === 0 ? (
              <p className="text-xs text-stone-500 font-mono">Belum ada barang terdaftar.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {perToolStats.map(({ tool, rentCount, gross, platformFee, netAmount }) => (
                  <div key={tool.id} className="p-3 bg-[#f4f2eb] border border-stone-200 flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                    <div>
                      <p className="font-bold text-stone-900">
                        {tool.name} {tool.sizeType ? `(${tool.sizeType})` : ""}
                      </p>
                      <p className="font-mono text-[11px] text-stone-600">{rentCount} transaksi sewa</p>
                    </div>
                    <div className="font-mono flex flex-wrap gap-3 text-[11px]">
                      <span>Kotor: Rp {gross.toLocaleString("id-ID")}</span>
                      <span className="text-rose-700">Fee 10%: Rp {platformFee.toLocaleString("id-ID")}</span>
                      <strong className="text-[#1d3a28]">Bersih: Rp {netAmount.toLocaleString("id-ID")}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeNav === "pesanan" && (
        <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4">
          <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28] border-b border-stone-200 pb-2 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#c5922e]" /> Pengajuan Masuk, Deteksi Bentrok, & Serah Terima
          </h3>
          {isLoadingOrders ? (
            <p className="text-xs text-stone-500 font-mono py-2">Memuat data pesanan...</p>
          ) : realOrders.length === 0 ? (
            <p className="text-xs text-stone-500 font-mono py-2">Belum ada pengajuan atau pesanan masuk.</p>
          ) : (
            realOrders.map((ord) => {
              const firstItem = ord.booking_items?.[0];
              const oStart = firstItem?.start_date || "-";
              const oEnd = firstItem?.end_date || "-";
              const expired = isRequestExpired(oEnd, ord.status);
              const effectiveStatus = expired ? BOOKING_STATUS.EXPIRED_FAILED : ord.status;
              const overdueDays =
                effectiveStatus === BOOKING_STATUS.IN_USE || effectiveStatus === BOOKING_STATUS.OVERDUE
                  ? getDaysOverdue(oEnd)
                  : 0;

              const itemNames = (ord.booking_items || [])
                .map((bi) => bi.products?.name)
                .filter(Boolean)
                .join(", ");

              // Cek apakah ada jadwal bentrok dengan pesanan lain yang sudah disetujui/lunas
              const conflictingOther =
                effectiveStatus === BOOKING_STATUS.PENDING_APPROVAL
                  ? realOrders.find((other) => {
                      if (other.id === ord.id) return false;
                      if (
                        ![
                          BOOKING_STATUS.APPROVED_UNPAID,
                          BOOKING_STATUS.PAID,
                          BOOKING_STATUS.IN_USE,
                        ].includes(other.status as never)
                      )
                        return false;
                      const otherItem = other.booking_items?.[0];
                      if (!otherItem) return false;
                      const shares = (ord.booking_items || []).some((bi) =>
                        (other.booking_items || []).some((obi) => obi.product_id === bi.product_id)
                      );
                      if (!shares) return false;
                      return findScheduleConflict(otherItem.start_date, otherItem.end_date, oStart, oEnd).hasConflict;
                    })
                  : null;

              return (
                <div key={ord.id} className="p-4 bg-[#f4f2eb] border border-stone-300 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-stone-300 pb-2">
                    <div>
                      <p className="font-bold text-sm text-stone-900">
                        Penyewa: {ord.customer?.full_name || "Wisatawan"} ({ord.qr_code_token})
                      </p>
                      <p className="text-stone-600 font-mono">
                        Jadwal: {oStart} s/d {oEnd} • Alat: {itemNames}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {overdueDays > 0 && (
                        <span className="px-2 py-0.5 bg-rose-600 text-white font-mono text-[10px] font-bold uppercase">
                          LEWAT BATAS {overdueDays} HARI
                        </span>
                      )}
                      <span className="px-2.5 py-1 bg-white border border-stone-300 font-bold text-[#1d3a28] uppercase text-[10px]">
                        {getBookingStatusLabel(effectiveStatus)}
                      </span>
                    </div>
                  </div>

                  {/* Kuesioner & Lokasi */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-3 border border-stone-200">
                    <div>
                      <p className="font-mono text-[10px] font-bold text-stone-500 uppercase">Kuesioner Peminjam</p>
                      <p>Tujuan: <strong>{ord.questionnaire?.destination || "-"}</strong></p>
                      <p>
                        {ord.questionnaire?.participants ? (
                          <>
                            Peserta: {ord.questionnaire.participants} •{" "}
                          </>
                        ) : null}
                        Pengalaman: {ord.questionnaire?.experience || "-"}
                      </p>
                      {ord.questionnaire?.notes && <p className="text-stone-600">Catatan: {ord.questionnaire.notes}</p>}
                    </div>
                    <div>
                      <p className="font-mono text-[10px] font-bold text-stone-500 uppercase">
                        Pengambilan: {ord.delivery_type === "delivery" ? "Diantar / Titik Temu" : "Ambil di Toko"}
                      </p>
                      <p>Lokasi diajukan: <strong>{ord.agreed_location || ord.meeting_point || "-"}</strong></p>
                      {effectiveStatus === BOOKING_STATUS.PENDING_APPROVAL && ord.delivery_type === "delivery" && (
                        <input
                          type="text"
                          placeholder="Konfirmasi / ubah titik temu yang disetujui..."
                          value={agreedLocInputs[ord.id] ?? ord.meeting_point ?? ""}
                          onChange={(e) =>
                            setAgreedLocInputs((prev) => ({ ...prev, [ord.id]: e.target.value }))
                          }
                          className="mt-1.5 w-full p-1.5 bg-[#f4f2eb] border border-stone-300 text-[11px]"
                        />
                      )}
                    </div>
                  </div>

                  {conflictingOther && (
                    <div className="p-2.5 bg-rose-50 border border-rose-300 text-rose-800 flex items-center gap-2 font-semibold">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        Jadwal ini bentrok dengan pesanan {conflictingOther.qr_code_token} yang sudah disetujui/aktif.
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="font-mono font-bold text-[#1d3a28]">
                      Total: Rp {Number(ord.total_amount).toLocaleString("id-ID")} (Bersih 90%: Rp {splitPlatformRevenue(Number(ord.total_amount)).netAmount.toLocaleString("id-ID")})
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {effectiveStatus === BOOKING_STATUS.PENDING_APPROVAL && (
                        <>
                          <button
                            disabled={isActingId === ord.id}
                            onClick={() => void handleBookingDecision(ord, "approve")}
                            className="px-3.5 py-2 bg-[#1d3a28] text-white font-mono text-[11px] font-bold uppercase flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" /> Setujui Peminjaman
                          </button>
                          <button
                            disabled={isActingId === ord.id}
                            onClick={() => void handleBookingDecision(ord, "reject")}
                            className="px-3.5 py-2 bg-rose-600 text-white font-mono text-[11px] font-bold uppercase flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" /> Tolak
                          </button>
                        </>
                      )}

                      {(effectiveStatus === BOOKING_STATUS.PAID ||
                        effectiveStatus === BOOKING_STATUS.IN_USE ||
                        effectiveStatus === BOOKING_STATUS.OVERDUE) && (
                        <Link
                          href={`/chat/${ord.qr_code_token}`}
                          className="px-3.5 py-2 bg-white border border-stone-800 text-stone-900 text-xs font-bold uppercase font-mono flex items-center gap-1"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> Chat
                        </Link>
                      )}

                      {effectiveStatus === BOOKING_STATUS.PAID && (
                        <button
                          onClick={() =>
                            setCheckinOrder({
                              bookingId: ord.id,
                              orderId: ord.qr_code_token,
                              clientName: ord.customer?.full_name || "Wisatawan",
                              items: (ord.booking_items || []).map((bi) => ({
                                bookingItemId: bi.id,
                                name: bi.products?.name || "Alat Sewa",
                              })),
                            })
                          }
                          className="px-4 py-2 bg-[#c5922e] text-stone-900 text-xs font-bold uppercase font-mono cursor-pointer"
                        >
                          Check-In (Serah)
                        </button>
                      )}

                      {(effectiveStatus === BOOKING_STATUS.IN_USE ||
                        effectiveStatus === BOOKING_STATUS.OVERDUE) && (
                        <button
                          onClick={() =>
                            setCheckoutOrder({
                              bookingId: ord.id,
                              orderId: ord.qr_code_token,
                              photoBefore: firstItem?.photo_before || "",
                              totalAmount: Number(ord.total_amount || 0),
                              netAmount: Number(ord.net_amount || 0),
                              ownerId: user.id,
                            })
                          }
                          className="px-4 py-2 bg-stone-900 text-white text-xs font-bold uppercase font-mono cursor-pointer"
                        >
                          Check-Out (Kembali)
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {activeNav === "katalog" && (
        <div className="bg-white border border-stone-300 rounded-lg p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-stone-200 pb-4">
            <div className="min-w-0">
              <h3 className="text-[clamp(0.95rem,1.4vw,1.1rem)] font-bold text-[#1d3a28]">
                Daftar Unit Barang Toko ({myTools.length})
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                1 unit = 1 stok dengan foto kondisi asli yang seragam (800×800px).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setIsRequestItemOpen(true)}
                className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 bg-white hover:bg-stone-100 border border-stone-300 hover:border-stone-400 text-stone-800 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer"
              >
                Ajukan Nama Barang Baru
              </button>
              <button
                type="button"
                onClick={() => openAddToolModal()}
                className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 bg-[#1d3a28] hover:bg-[#152a1b] text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Tambah Unit
              </button>
            </div>
          </div>

          {activeToolCategories.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setKatalogCategoryFilter("Semua")}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                  effectiveCategoryFilter === "Semua"
                    ? "bg-[#1d3a28] text-white border-[#1d3a28]"
                    : "bg-[#f4f2eb] text-stone-700 border-stone-300 hover:bg-stone-200"
                }`}
              >
                Semua ({myTools.length})
              </button>
              {activeToolCategories.map((cat) => {
                const count = myTools.filter((t) => (t.category || "Lainnya") === cat).length;
                const isSelected = effectiveCategoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setKatalogCategoryFilter(cat)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? "bg-[#1d3a28] text-white border-[#1d3a28]"
                        : "bg-[#f4f2eb] text-stone-700 border-stone-300 hover:bg-stone-200"
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {filteredKatalogTools.length === 0 ? (
            <p className="text-xs text-stone-500 font-mono py-4">Belum ada unit barang terdaftar.</p>
          ) : (
            <div className="space-y-6">
              {Array.from(groupedKatalogTools.entries()).map(([categoryName, categoryTools]) => (
                <section key={categoryName} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                    <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-stone-700">
                      Kategori {categoryName}
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-md bg-[#f4f2eb] border border-stone-300 font-mono text-[11px] font-semibold text-stone-700">
                      {categoryTools.length} Unit
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                    {categoryTools.map((t) => (
                      <article
                        key={t.id}
                        className="flex flex-col h-full p-4 border border-stone-300 bg-[#f4f2eb] rounded-lg transition-shadow duration-150 hover:shadow-sm min-w-0"
                      >
                        <div className="flex flex-col sm:flex-row gap-4 flex-1 min-w-0">
                          <img
                            src={t.img}
                            alt={t.name}
                            className="w-full sm:w-24 h-44 sm:h-24 object-cover rounded-lg border border-stone-300 shrink-0 bg-white"
                          />
                          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                            <div className="flex justify-between items-start gap-2">
                              <p className="font-semibold text-sm sm:text-base text-stone-900 leading-snug break-words">
                                {t.name}
                              </p>
                              <span className="px-2 py-0.5 bg-white border border-stone-300 rounded-md font-mono text-[10px] font-medium text-stone-700 shrink-0">
                                {t.category}
                              </span>
                            </div>
                            <p className="font-mono text-[#1d3a28] font-semibold text-xs sm:text-sm">
                              Rp {t.price.toLocaleString("id-ID")} <span className="text-[11px] font-normal text-stone-600">/ hari</span>
                            </p>
                            {(t.sizeType || t.sizeDetail) && (
                              <p className="text-[11px] font-mono text-stone-700 bg-white px-2.5 py-1.5 border border-stone-200 rounded-md leading-snug break-words">
                                <span className="text-stone-500">Ukuran:</span>{" "}
                                <strong className="text-stone-900">{t.sizeType || "-"}</strong>
                                {t.sizeDetail ? ` — ${t.sizeDetail}` : ""}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-auto pt-3 mt-3 border-t border-stone-300/75 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openAddToolModal(t)}
                            className="min-h-[40px] px-3.5 py-2 bg-[#1d3a28] hover:bg-[#152a1b] text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" /> Tambah Unit Serupa
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditToolModal(t)}
                            className="min-h-[40px] px-3.5 py-2 bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 hover:border-stone-400 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteTool(t)}
                            className="min-h-[40px] px-3 py-2 ml-auto text-stone-500 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Hapus
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {activeNav === "combos" && (
        <div className="bg-white border border-stone-300 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-stone-200 pb-4">
            <div>
              <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28]">
                Paket Kombo Hemat ({myCombos.length})
              </h3>
              <p className="text-[11px] text-stone-500">
                Gabungkan beberapa barang berkaitan dengan potongan harga otomatis.
              </p>
            </div>
            <button
              onClick={() => setIsComboModalOpen(true)}
              className="px-4 py-2 bg-[#1d3a28] text-white font-mono text-xs font-bold uppercase flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Buat Paket Kombo
            </button>
          </div>

          {myCombos.length === 0 ? (
            <p className="text-xs font-mono text-stone-500 py-4">Belum ada paket kombo di toko Anda.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myCombos.map((c) => (
                <div key={c.id} className="p-4 bg-[#f4f2eb] border border-stone-300 space-y-2 text-xs">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="px-2 py-0.5 bg-[#c5922e] text-stone-950 font-mono text-[10px] font-extrabold uppercase">
                        DISKON {c.discountPercent}%
                      </span>
                      <h4 className="font-bold text-base text-stone-900 mt-1">{c.name}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCombo(c.id, c.name)}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-stone-500 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                      aria-label={`Hapus paket ${c.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-stone-600">{c.description}</p>
                  <ul className="space-y-1 bg-white p-2.5 border border-stone-200 font-mono text-[11px]">
                    {c.items.map((it) => (
                      <li key={it.id} className="flex justify-between">
                        <span>• {it.name} {it.sizeType ? `(${it.sizeType})` : ""}</span>
                        <span>Rp {it.price.toLocaleString("id-ID")}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex justify-between items-center pt-1 font-mono">
                    <span className="line-through text-stone-500">Rp {c.normalTotal.toLocaleString("id-ID")}</span>
                    <span className="font-extrabold text-sm text-[#1d3a28]">
                      Rp {c.comboPrice.toLocaleString("id-ID")} / hari
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeNav === "profil" && (
        <div className="bg-white border border-stone-300 p-6 max-w-xl space-y-4 text-xs">
          <h3 className="font-mono font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
            Identitas Toko & Pemilik
          </h3>
          <div className="flex items-center gap-4">
            <img src={user.avatar || "/default-avatar.jpeg"} alt={user.name} className="w-16 h-16 object-cover border border-stone-300" />
            <div>
              <p className="font-bold text-base">{vendorName}</p>
              <p className="text-stone-600 font-mono">Pemilik: {user.name} • Lokasi: {storeLocation}</p>
              <p className="text-stone-600 font-mono">{user.email} • {user.phone}</p>
            </div>
          </div>
          <p className="text-stone-500">
            Catatan: Profil toko berada langsung di portal khusus Penyedia ini agar terpisah penuh dari tampilan Wisatawan.
          </p>
        </div>
      )}

      {/* Modal Tambah / Edit Unit Barang: Kategori -> Nama Barang -> Ukuran Khusus Barang */}
      {isToolModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-[#f4f2eb] border border-stone-800 p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-stone-300 pb-3">
              <h3 className="font-extrabold text-sm font-mono uppercase">
                {editingTool ? "Edit Unit Barang" : "Tambah Unit Barang (Stok: 1)"}
              </h3>
              <button onClick={() => setIsToolModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <form onSubmit={handleSaveTool} className="space-y-3 text-xs">
              {/* Step 1: Pilih Kategori dulu */}
              <div>
                <label className="block font-bold mb-1">1. Pilih Kategori Barang</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {TOOL_CATEGORIES.filter((c) => c !== "Semua").map((cat) => (
                    <button
                      type="button"
                      key={cat}
                      onClick={() => {
                        setSelectedCategory(cat);
                        const firstInCat = masterItems.find((m) => m.default_category === cat);
                        setSelectedMasterId(firstInCat?.id || "");
                        setCustomSchema(null);
                        setSizeType("");
                        setDimP("");
                        setDimL("");
                        setDimT("");
                        setCapValue("");
                      }}
                      className={`py-2 px-2 border font-mono text-[11px] font-bold uppercase cursor-pointer ${
                        selectedCategory === cat
                          ? "bg-[#1d3a28] text-white border-[#1d3a28]"
                          : "bg-white text-stone-700 border-stone-300"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Nama Barang khusus di kategori terpilih */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="font-bold">2. Pilih Nama Barang ({selectedCategory})</label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsToolModalOpen(false);
                      setIsRequestItemOpen(true);
                    }}
                    className="text-[11px] font-bold text-[#1d3a28] hover:underline cursor-pointer"
                  >
                    + Tidak ada di daftar? Ajukan Nama Baru
                  </button>
                </div>
                <select
                  required
                  value={selectedMaster?.id || ""}
                  onChange={(e) => {
                    setSelectedMasterId(e.target.value);
                    setCustomSchema(null);
                    setSizeType("");
                    setDimP("");
                    setDimL("");
                    setDimT("");
                    setCapValue("");
                  }}
                  className="w-full p-2.5 bg-white border border-stone-300 font-bold"
                >
                  {itemsInCategory.length === 0 ? (
                    <option value="">Belum ada nama barang di kategori ini</option>
                  ) : (
                    itemsInCategory.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Step 3: Muncul HANYA ukuran yang sesuai barang yang dipilih (bisa disesuaikan bila perlu) */}
              {selectedMaster && (
                <div className="p-3 bg-white border border-stone-300 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="font-bold text-[#1d3a28] font-mono text-[11px] uppercase">
                      3. Ukuran {selectedMaster.name}
                    </label>
                    <select
                      value={activeSchema}
                      onChange={(e) => {
                        setCustomSchema(e.target.value as SizeSchemaType);
                        setSizeType("");
                      }}
                      className="p-1 bg-[#f4f2eb] border border-stone-300 text-[10px] font-mono"
                    >
                      {(Object.keys(SIZE_SCHEMA_LABELS) as SizeSchemaType[]).map((k) => (
                        <option key={k} value={k}>
                          {SIZE_SCHEMA_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  {activeSchema === "none" ? (
                    <p className="text-[11px] text-stone-500 font-mono">
                      Barang ini tidak memerlukan ukuran khusus.
                    </p>
                  ) : presetOptions ? (
                    <select
                      required
                      value={sizeType || presetOptions[0]?.code || ""}
                      onChange={(e) => setSizeType(e.target.value)}
                      className="w-full p-2 bg-[#f4f2eb] border border-stone-300 font-semibold"
                    >
                      {presetOptions.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : activeSchema === "dimensions" ? (
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <span className="block text-[10px] text-stone-500 mb-0.5">Panjang (cm)</span>
                        <input type="text" inputMode="numeric" pattern="[0-9]*" min={1} required value={dimP} onChange={(e) => setDimP(e.target.value.replace(/\D/g, ""))} placeholder="200" className="w-full p-2 min-h-[42px] bg-[#f4f2eb] border border-stone-300 font-mono" />
                      </div>
                      <div>
                        <span className="block text-[10px] text-stone-500 mb-0.5">Lebar (cm)</span>
                        <input type="text" inputMode="numeric" pattern="[0-9]*" min={1} required value={dimL} onChange={(e) => setDimL(e.target.value.replace(/\D/g, ""))} placeholder="200" className="w-full p-2 min-h-[42px] bg-[#f4f2eb] border border-stone-300 font-mono" />
                      </div>
                      <div>
                        <span className="block text-[10px] text-stone-500 mb-0.5">Tinggi (cm)</span>
                        <input type="text" inputMode="numeric" pattern="[0-9]*" min={1} required value={dimT} onChange={(e) => setDimT(e.target.value.replace(/\D/g, ""))} placeholder="135" className="w-full p-2 min-h-[42px] bg-[#f4f2eb] border border-stone-300 font-mono" />
                      </div>
                    </div>
                  ) : (
                    <input
                      type="text"
                      required
                      placeholder="Contoh: 60 Liter / Kapasitas 4 Orang"
                      value={capValue}
                      onChange={(e) => setCapValue(e.target.value)}
                      className="w-full p-2 bg-[#f4f2eb] border border-stone-300"
                    />
                  )}
                </div>
              )}

              <div>
                <label className="block font-bold mb-1">Harga Sewa / Hari (Rp)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value.replace(/\D/g, ""))}
                  className="w-full p-2.5 min-h-[42px] bg-white border border-stone-300 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Spesifikasi & Kondisi Unit Ini</label>
                <textarea
                  required
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Jelaskan kondisi fisik, kelengkapan, dan catatan unit ini..."
                  className="w-full p-2.5 bg-white border border-stone-300"
                  rows={2}
                />
              </div>

              <div className="p-3 bg-white border border-stone-300 space-y-2">
                <label className="block font-bold">
                  Foto Asli Unit (Wajib Crop Ukuran Standar 800×800px)
                </label>
                {croppedImagePreview && (
                  <img
                    src={croppedImagePreview}
                    alt="Preview Unit"
                    className="w-32 h-32 object-cover border border-stone-400"
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  <label className="flex-1 py-2.5 px-3 bg-[#f4f2eb] border border-stone-400 text-center font-mono text-[11px] font-bold uppercase cursor-pointer hover:bg-stone-200 flex items-center justify-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" /> Pilih Galeri
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setRawCropFile(f);
                      }}
                    />
                  </label>
                  <label className="flex-1 py-2.5 px-3 bg-[#1d3a28] text-white text-center font-mono text-[11px] font-bold uppercase cursor-pointer hover:bg-[#152a1b] flex items-center justify-center gap-1.5">
                    <Camera className="w-3.5 h-3.5" /> Foto Kamera HP
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setRawCropFile(f);
                      }}
                    />
                  </label>
                </div>
                {croppedImageFile && (
                  <p className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Foto standar 800×800px siap disimpan!
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSavingTool}
                className="w-full py-3 bg-[#1d3a28] text-white font-bold uppercase font-mono cursor-pointer disabled:opacity-50"
              >
                {isSavingTool
                  ? "Menyimpan..."
                  : editingTool
                  ? "Simpan Perubahan Barang"
                  : "Simpan Unit Barang"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ajukan Nama Barang Baru ke SuperAdmin */}
      {isRequestItemOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#f4f2eb] border border-stone-800 p-6 space-y-4 text-xs">
            <div className="flex justify-between items-center border-b border-stone-300 pb-3">
              <h3 className="font-extrabold text-sm font-mono uppercase">Ajukan Nama Barang Baru</h3>
              <button onClick={() => setIsRequestItemOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSendItemRequest} className="space-y-3">
              <div>
                <label className="block font-bold mb-1">Nama Barang yang Diajukan</label>
                <input type="text" required value={reqItemName} onChange={(e) => setReqItemName(e.target.value)} placeholder="Mis. Kayak Tandem Inflatable" className="w-full p-2.5 bg-white border border-stone-300" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Kategori</label>
                  <select value={reqItemCat} onChange={(e) => setReqItemCat(e.target.value)} className="w-full p-2 bg-white border border-stone-300">
                    <option value="Camping">Camping</option>
                    <option value="Bahari">Bahari</option>
                    <option value="Fotografi">Fotografi</option>
                    <option value="Hiking">Hiking</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Tipe Ukuran</label>
                  <select value={reqSizeSchema} onChange={(e) => setReqSizeSchema(e.target.value as SizeSchemaType)} className="w-full p-2 bg-white border border-stone-300">
                    {(Object.keys(SIZE_SCHEMA_LABELS) as SizeSchemaType[]).map((k) => (
                      <option key={k} value={k}>{SIZE_SCHEMA_LABELS[k]}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Catatan untuk SuperAdmin</label>
                <textarea value={reqNotes} onChange={(e) => setReqNotes(e.target.value)} className="w-full p-2 bg-white border border-stone-300" rows={2} />
              </div>
              <button type="submit" disabled={isSendingReq} className="w-full py-3 bg-[#1d3a28] text-white font-mono font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
                <Send className="w-3.5 h-3.5" /> {isSendingReq ? "Mengirim..." : "Kirim ke SuperAdmin"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Buat Paket Kombo Hemat */}
      {isComboModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#f4f2eb] border border-stone-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex justify-between items-center border-b border-stone-300 pb-3">
              <h3 className="font-extrabold text-sm font-mono uppercase">Buat Paket Kombo Hemat</h3>
              <button onClick={() => setIsComboModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateCombo} className="space-y-3">
              <div><label className="block font-bold mb-1">Nama Paket Kombo</label><input type="text" required value={comboName} onChange={(e) => setComboName(e.target.value)} placeholder="Contoh: Paket Snorkeling Lengkap Sulamadaha" className="w-full p-2 bg-white border border-stone-300" /></div>
              <div><label className="block font-bold mb-1">Deskripsi Paket</label><textarea value={comboDesc} onChange={(e) => setComboDesc(e.target.value)} className="w-full p-2 bg-white border border-stone-300" rows={2} /></div>
              <div><label className="block font-bold mb-1">Potongan Harga / Diskon (%)</label><input type="text" inputMode="numeric" pattern="[0-9]*" required value={comboDiscount} onChange={(e) => setComboDiscount(e.target.value.replace(/\D/g, "").slice(0, 2))} className="w-full p-2 min-h-[42px] bg-white border border-stone-300 font-mono" /></div>
              <div>
                <label className="block font-bold mb-1">Pilih Barang yang Digabung (Min. 2)</label>
                <div className="max-h-44 overflow-y-auto bg-white border border-stone-300 p-2 space-y-1.5">
                  {myTools.map((t) => {
                    const checked = comboProductIds.includes(t.id);
                    return (
                      <label key={t.id} className="flex items-center gap-2 cursor-pointer p-1 hover:bg-stone-100">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setComboProductIds((prev) =>
                              checked ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                            )
                          }
                          className="accent-[#1d3a28]"
                        />
                        <span className="flex-1 font-semibold">{t.name} {t.sizeType ? `(${t.sizeType})` : ""}</span>
                        <span className="font-mono text-[#1d3a28]">Rp {t.price.toLocaleString("id-ID")}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <button type="submit" disabled={isSavingCombo} className="w-full py-3 min-h-[44px] bg-[#1d3a28] text-white font-mono text-[clamp(0.7rem,1.1vw,0.8rem)] font-bold uppercase cursor-pointer disabled:opacity-50">
                {isSavingCombo ? "Menyimpan..." : "Terbitkan Paket Kombo"}
              </button>
            </form>
          </div>
        </div>
      )}

      <ImageCropModal
        file={rawCropFile}
        title="Edit & Standarkan Foto Barang"
        targetWidth={800}
        targetHeight={800}
        onCancel={() => setRawCropFile(null)}
        onConfirm={(croppedFile, previewUrl) => {
          setCroppedImageFile(croppedFile);
          setCroppedImagePreview(previewUrl);
          setRawCropFile(null);
        }}
      />

      <VendorCheckinModal
        isOpen={!!checkinOrder}
        onClose={() => setCheckinOrder(null)}
        order={checkinOrder}
        onSuccess={fetchVendorDataAndOrders}
      />
      <VendorCheckoutInspectionModal
        isOpen={!!checkoutOrder}
        onClose={() => setCheckoutOrder(null)}
        order={checkoutOrder}
        onSuccess={fetchVendorDataAndOrders}
      />
    </RolePortalShell>
  );
}
