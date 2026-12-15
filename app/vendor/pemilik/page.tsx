"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ClipboardList,
  Package,
  Layers,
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
} from "lucide-react";
import { useAuth } from "@/lib/context/auth-context";
import { useTourism, type ToolItem } from "@/lib/context/tourism-context";
import { RolePortalShell, type PortalNavItem } from "@/components/layout/role-portal-shell";
import { ImageCropModal } from "@/components/ui/image-crop-modal";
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
  USER_ROLE,
  getBookingStatusLabel,
} from "@/lib/constants/domain";
import {
  SIZE_PRESETS,
  SIZE_SCHEMA_LABELS,
  type SizeSchemaType,
} from "@/lib/constants/sizes";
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
  status: string;
  customer?: { full_name?: string | null } | null;
  booking_items?: Array<{
    id: string;
    start_date: string;
    end_date: string;
    products?: { id: string; name: string } | null;
  }> | null;
}

export default function PemilikDashboardPage() {
  const router = useRouter();
  const { user, isLoaded } = useAuth();
  const { tools, masterItems, combos, refreshData } = useTourism();
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  const [activeNav, setActiveNav] = React.useState("overview");
  const [storeId, setStoreId] = React.useState<string>("");
  const [vendorName, setVendorName] = React.useState<string>("");
  const [realOrders, setRealOrders] = React.useState<VendorBookingRow[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = React.useState(true);

  const [checkinOrder, setCheckinOrder] = React.useState<CheckinOrderData | null>(null);
  const [checkoutOrder, setCheckoutOrder] = React.useState<CheckoutOrderData | null>(null);

  // Add / Edit Tool Modal State
  const [isToolModalOpen, setIsToolModalOpen] = React.useState(false);
  const [editingTool, setEditingTool] = React.useState<ToolItem | null>(null);
  const [selectedMasterId, setSelectedMasterId] = React.useState("");
  const [newPrice, setNewPrice] = React.useState("50000");
  const [newDesc, setNewDesc] = React.useState("");
  const [sizeType, setSizeType] = React.useState("");
  const [sizeDetail, setSizeDetail] = React.useState("");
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
      .select("id, store_name")
      .eq("owner_id", user.id)
      .single();

    if (store) {
      setStoreId(store.id);
      setVendorName(store.store_name);
      const { data: bookings } = await supabase
        .from("bookings")
        .select(
          "id, qr_code_token, total_amount, status, customer:profiles!customer_id(full_name), booking_items(id, start_date, end_date, products(id, name))"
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

  // Real-time update pesanan masuk untuk toko ini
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

  const activeOrderCount = realOrders.filter(
    (o) => o.status === BOOKING_STATUS.PAID || o.status === BOOKING_STATUS.IN_USE || o.status === BOOKING_STATUS.OVERDUE
  ).length;
  const totalRevenue = realOrders
    .filter((o) => o.status !== BOOKING_STATUS.CANCELLED_FORCE_MAJEURE)
    .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const totalRents = myTools.reduce((sum, t) => sum + (t.rentCount || 0), 0);

  const selectedMaster =
    masterItems.find((m) => m.id === selectedMasterId) || masterItems[0] || null;
  const activeSchema: SizeSchemaType = selectedMaster?.size_schema || "dimensions";
  const presetOptions =
    activeSchema !== "none" && activeSchema !== "dimensions"
      ? SIZE_PRESETS[activeSchema]
      : null;

  const openAddToolModal = (prefill?: ToolItem) => {
    setEditingTool(null);
    if (prefill) {
      const matched = masterItems.find(
        (m) => m.id === prefill.masterItemId || m.name === prefill.name
      );
      setSelectedMasterId(matched?.id || masterItems[0]?.id || "");
      setNewPrice(String(prefill.price));
      setNewDesc(prefill.desc);
      setSizeType(prefill.sizeType || "");
      setSizeDetail(prefill.sizeDetail || "");
    } else {
      setSelectedMasterId(masterItems[0]?.id || "");
      setNewPrice("50000");
      setNewDesc("");
      setSizeType("");
      setSizeDetail("");
    }
    setCroppedImageFile(null);
    setCroppedImagePreview("");
    setIsToolModalOpen(true);
  };

  const openEditToolModal = (tool: ToolItem) => {
    setEditingTool(tool);
    const matched = masterItems.find(
      (m) => m.id === tool.masterItemId || m.name === tool.name
    );
    setSelectedMasterId(matched?.id || masterItems[0]?.id || "");
    setNewPrice(String(tool.price));
    setNewDesc(tool.desc);
    setSizeType(tool.sizeType || "");
    setSizeDetail(tool.sizeDetail || "");
    setCroppedImageFile(null);
    setCroppedImagePreview(tool.img);
    setIsToolModalOpen(true);
  };

  const handleSaveTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId || !selectedMaster) {
      alert("Pilih nama barang standar terlebih dahulu.");
      return;
    }
    if (!editingTool && !croppedImageFile) {
      alert("Wajib memilih/memotret dan menyesuaikan ukuran foto alat terlebih dahulu.");
      return;
    }

    setIsSavingTool(true);
    const payload = {
      masterItemId: selectedMaster.id,
      name: selectedMaster.name,
      category: selectedMaster.default_category,
      desc: newDesc,
      price: Number(newPrice),
      sizeType:
        activeSchema === "none"
          ? "Standar"
          : presetOptions
          ? sizeType || presetOptions[0]?.code || ""
          : "Dimensi",
      sizeDetail:
        activeSchema === "none"
          ? "Ukuran Standar"
          : presetOptions
          ? presetOptions.find((p) => p.code === (sizeType || presetOptions[0]?.code))
              ?.detail || sizeDetail
          : sizeDetail,
    };

    const res = editingTool
      ? await updateTool(editingTool.id, payload, croppedImageFile)
      : await addNewTool(storeId, payload, croppedImageFile!);

    setIsSavingTool(false);
    if (!res.success) {
      alert(res.message);
      return;
    }

    alert(res.message);
    setIsToolModalOpen(false);
    await refreshData();
  };

  const handleDeleteTool = async (tool: ToolItem) => {
    if (!confirm(`Hapus unit "${tool.name}" dari katalog toko?`)) return;
    const res = await deleteTool(tool.id);
    if (!res.success) {
      alert(res.message);
      return;
    }
    await refreshData();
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
    alert(res.message);
    if (res.success) {
      setIsRequestItemOpen(false);
      setReqItemName("");
      setReqNotes("");
    }
  };

  const handleCreateCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !storeId || comboProductIds.length < 2) {
      alert("Pilih minimal 2 unit barang yang berkaitan untuk membuat Paket Kombo.");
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
      alert("Gagal membuat paket kombo: " + (comboErr?.message || "Unknown"));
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
    await refreshData();
  };

  const handleDeleteCombo = async (comboId: string) => {
    if (!supabase || !confirm("Hapus paket kombo ini?")) return;
    await supabase.from("combo_packages").update({ is_active: false }).eq("id", comboId);
    await refreshData();
  };

  const navItems: PortalNavItem[] = [
    { id: "overview", label: "Statistik Toko", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "pesanan", label: "Pesanan Masuk", icon: <ClipboardList className="w-4 h-4" />, badge: activeOrderCount },
    { id: "katalog", label: "Unit Barang (CRUD)", icon: <Package className="w-4 h-4" />, badge: myTools.length },
    { id: "combos", label: "Paket Kombo Hemat", icon: <Layers className="w-4 h-4" />, badge: myCombos.length },
  ];

  return (
    <RolePortalShell
      portalTitle={vendorName || "Portal Penyedia Alat"}
      roleLabel="PENYEDIA ALAT"
      navItems={navItems}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      headerRight={
        <button
          type="button"
          onClick={() => openAddToolModal()}
          className="px-4 py-2 bg-[#1d3a28] hover:bg-[#152a1b] text-white font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah Unit Barang
        </button>
      }
    >
      {activeNav === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Total Pendapatan</span>
              <p className="text-2xl font-black text-[#1d3a28] font-mono mt-1">
                Rp {totalRevenue.toLocaleString("id-ID")}
              </p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Pesanan Aktif</span>
              <p className="text-3xl font-black text-[#c5922e] mt-1">{activeOrderCount}</p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Unit Alat Terdaftar</span>
              <p className="text-3xl font-black text-stone-900 mt-1">{myTools.length}</p>
            </div>
            <div className="bg-white border border-stone-300 p-5">
              <span className="font-mono text-[10px] text-stone-500 uppercase">Total Disewa</span>
              <p className="text-3xl font-black text-stone-900 mt-1">{totalRents}x</p>
            </div>
          </div>

          <div className="bg-white border border-stone-300 p-6 space-y-3 text-xs">
            <h3 className="font-mono font-bold uppercase text-[#1d3a28] border-b border-stone-200 pb-2">
              Aturan Unit & Foto Toko
            </h3>
            <p className="text-stone-600 leading-relaxed">
              Setiap unit barang memiliki <strong>stok 1</strong> dengan <strong>foto asli unik</strong> yang telah disesuaikan ke ukuran standar (800×800px). Jika Anda memiliki beberapa barang sejenis dengan kondisi/foto berbeda, gunakan tombol <strong>Tambah Unit Serupa</strong> agar penyewa bisa melihat foto kondisi masing-masing unit secara transparan.
            </p>
          </div>
        </div>
      )}

      {activeNav === "pesanan" && (
        <div className="bg-white border border-stone-300 p-6 space-y-4">
          <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28] border-b border-stone-200 pb-2 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#c5922e]" /> Manajemen Pesanan & Serah Terima (Real-Time)
          </h3>
          {isLoadingOrders ? (
            <p className="text-xs text-stone-500 font-mono py-2">Memuat data pesanan...</p>
          ) : realOrders.length === 0 ? (
            <p className="text-xs text-stone-500 font-mono py-2">Belum ada pesanan masuk dari penyewa.</p>
          ) : (
            realOrders.map((ord) => {
              const firstItem = ord.booking_items?.[0];
              const itemNames = (ord.booking_items || [])
                .map((bi) => bi.products?.name)
                .filter(Boolean)
                .join(", ");
              return (
                <div key={ord.id} className="p-4 bg-[#f4f2eb] border border-stone-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-xs">
                  <div>
                    <p className="font-bold text-sm text-stone-900">Penyewa: {ord.customer?.full_name || "Wisatawan"}</p>
                    <p className="text-stone-600 font-mono">
                      Token: {ord.qr_code_token} • Jadwal: {firstItem ? `${firstItem.start_date} s/d ${firstItem.end_date}` : "-"}
                    </p>
                    {itemNames && <p className="text-stone-700 mt-0.5"><strong>Alat:</strong> {itemNames}</p>}
                    <span className="font-bold text-[#1d3a28] mt-1 inline-block uppercase">
                      Status: {getBookingStatusLabel(ord.status)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/chat/${ord.qr_code_token}`} className="px-3.5 py-2 bg-white border border-stone-800 text-stone-900 text-xs font-bold uppercase font-mono flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5" /> Chat
                    </Link>
                    {ord.status === BOOKING_STATUS.PAID && (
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
                    {(ord.status === BOOKING_STATUS.IN_USE || ord.status === BOOKING_STATUS.OVERDUE) && (
                      <button
                        onClick={() =>
                          setCheckoutOrder({
                            bookingId: ord.id,
                            orderId: ord.qr_code_token,
                          })
                        }
                        className="px-4 py-2 bg-stone-900 text-white text-xs font-bold uppercase font-mono cursor-pointer"
                      >
                        Check-Out (Kembali)
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {activeNav === "katalog" && (
        <div className="bg-white border border-stone-300 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-stone-200 pb-4">
            <div>
              <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28]">
                Daftar Unit Barang Toko ({myTools.length})
              </h3>
              <p className="text-[11px] text-stone-500">1 unit = 1 foto unik. Anda bisa edit, hapus, atau tambah unit serupa dengan foto terbaru.</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setIsRequestItemOpen(true)}
                className="px-3.5 py-2 bg-white border border-stone-800 text-stone-900 font-mono text-xs font-bold uppercase cursor-pointer"
              >
                Ajukan Nama Barang Baru
              </button>
              <button
                onClick={() => openAddToolModal()}
                className="px-4 py-2 bg-[#1d3a28] text-white font-mono text-xs font-bold uppercase flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Unit
              </button>
            </div>
          </div>

          {myTools.length === 0 ? (
            <p className="text-xs text-stone-500 font-mono py-4">Belum ada unit barang terdaftar.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myTools.map((t) => (
                <div key={t.id} className="flex flex-col sm:flex-row gap-4 p-4 border border-stone-300 bg-[#f4f2eb]">
                  <img src={t.img} alt={t.name} className="w-24 h-24 object-cover border border-stone-300 shrink-0 bg-white" />
                  <div className="flex-1 text-xs space-y-1.5">
                    <div className="flex justify-between items-start gap-2">
                      <p className="font-bold text-sm text-stone-900">{t.name}</p>
                      <span className="px-2 py-0.5 bg-white border border-stone-300 font-mono text-[10px]">
                        {t.category}
                      </span>
                    </div>
                    <p className="font-mono text-[#1d3a28] font-bold">
                      Rp {t.price.toLocaleString("id-ID")} / hari
                    </p>
                    {(t.sizeType || t.sizeDetail) && (
                      <p className="font-mono text-[11px] text-stone-700 bg-white px-2 py-1 border border-stone-200 inline-block">
                        Ukuran: <strong>{t.sizeType}</strong> {t.sizeDetail ? `(${t.sizeDetail})` : ""}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      <button
                        onClick={() => openEditToolModal(t)}
                        className="px-2.5 py-1.5 bg-white border border-stone-400 hover:bg-stone-100 font-mono text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                      <button
                        onClick={() => openAddToolModal(t)}
                        className="px-2.5 py-1.5 bg-[#1d3a28] text-white font-mono text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                        title="Tambah unit lain dengan foto terbaru"
                      >
                        <Copy className="w-3 h-3" /> Tambah Unit Serupa
                      </button>
                      <button
                        onClick={() => handleDeleteTool(t)}
                        className="px-2.5 py-1.5 bg-rose-600 text-white font-mono text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeNav === "combos" && (
        <div className="bg-white border border-stone-300 p-6 space-y-4">
          <div className="flex justify-between items-center border-b border-stone-200 pb-4">
            <div>
              <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28]">
                Paket Kombo Hemat ({myCombos.length})
              </h3>
              <p className="text-[11px] text-stone-500">
                Gabungkan beberapa barang berkaitan (mis. Masker + Fins + Pelampung) dengan potongan harga otomatis.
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
                    <button onClick={() => handleDeleteCombo(c.id)} className="p-1.5 bg-rose-600 text-white cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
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

      {/* Modal Tambah / Edit Unit Barang */}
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
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="font-bold">Nama Barang (Dropdown Standar)</label>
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
                    setSizeType("");
                    setSizeDetail("");
                  }}
                  className="w-full p-2.5 bg-white border border-stone-300 font-bold"
                >
                  {masterItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.default_category})
                    </option>
                  ))}
                </select>
              </div>

              {activeSchema !== "none" && (
                <div className="p-3 bg-white border border-stone-300 space-y-2">
                  <label className="block font-bold text-[#1d3a28] font-mono text-[11px] uppercase">
                    Ukuran / Dimensi ({SIZE_SCHEMA_LABELS[activeSchema]})
                  </label>
                  {presetOptions ? (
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
                  ) : (
                    <input
                      type="text"
                      required
                      placeholder="Contoh: 200 x 200 x 135 cm (4 Orang) atau 60 Liter"
                      value={sizeDetail}
                      onChange={(e) => setSizeDetail(e.target.value)}
                      className="w-full p-2 bg-[#f4f2eb] border border-stone-300"
                    />
                  )}
                </div>
              )}

              <div>
                <label className="block font-bold mb-1">Harga Sewa / Hari (Rp)</label>
                <input
                  type="number"
                  min={1000}
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full p-2.5 bg-white border border-stone-300"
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
                <div className="flex gap-2">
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
              <div className="grid grid-cols-2 gap-2">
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
              <div><label className="block font-bold mb-1">Potongan Harga / Diskon (%)</label><input type="number" min={5} max={70} required value={comboDiscount} onChange={(e) => setComboDiscount(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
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
              <button type="submit" disabled={isSavingCombo} className="w-full py-3 bg-[#1d3a28] text-white font-mono font-bold uppercase cursor-pointer disabled:opacity-50">
                {isSavingCombo ? "Menyimpan..." : "Terbitkan Paket Kombo"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Crop Wajib untuk Foto Barang */}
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
