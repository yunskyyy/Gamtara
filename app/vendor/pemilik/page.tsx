"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/features/landing/navbar";
import { useAuth } from "@/lib/context/auth-context";
import { useTourism } from "@/lib/context/tourism-context";
import { MessageSquare, Plus, ShieldAlert, Clock, X } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { addNewTool } from "@/services/tourism-service";
import {
  ACCOUNT_STATUS,
  BOOKING_STATUS,
  TOOL_CATEGORIES,
  USER_ROLE,
  getBookingStatusLabel,
} from "@/lib/constants/domain";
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
  const { tools, refreshData } = useTourism();

  const [activeTab, setActiveTab] = React.useState<"pesanan" | "katalog">("pesanan");
  const [storeId, setStoreId] = React.useState<string>("");
  const [vendorName, setVendorName] = React.useState<string>("");
  const [realOrders, setRealOrders] = React.useState<VendorBookingRow[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = React.useState(true);

  const [checkinOrder, setCheckinOrder] = React.useState<CheckinOrderData | null>(null);
  const [checkoutOrder, setCheckoutOrder] = React.useState<CheckoutOrderData | null>(null);

  // Form Tambah Alat
  const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newCategory, setNewCategory] = React.useState("Camping");
  const [newPrice, setNewPrice] = React.useState("50000");
  const [newStock, setNewStock] = React.useState("2");
  const [newDesc, setNewDesc] = React.useState("");
  const [newImage, setNewImage] = React.useState<File | null>(null);
  const [isSavingTool, setIsSavingTool] = React.useState(false);

  const fetchVendorDataAndOrders = React.useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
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
  }, [user]);

  React.useEffect(() => {
    if (isLoaded && user?.role === USER_ROLE.VENDOR && user.status === ACCOUNT_STATUS.ACTIVE) {
      fetchVendorDataAndOrders();
    } else if (isLoaded) {
      setIsLoadingOrders(false);
    }
  }, [isLoaded, user, fetchVendorDataAndOrders]);

  if (isLoaded && (!user || user.role !== USER_ROLE.VENDOR)) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-32 px-4 text-center text-stone-900">
        <Navbar />
        <div className="max-w-md mx-auto bg-white p-8 rounded-none border border-stone-300 shadow-lg mt-12 space-y-4">
          <ShieldAlert className="w-12 h-12 text-rose-600 mx-auto" />
          <h2 className="text-2xl font-extrabold">Akses Ditolak</h2>
          <p className="text-xs text-stone-600">Halaman ini khusus untuk Mitra Penyedia Alat.</p>
          <button onClick={() => router.push("/")} className="bg-[#1d3a28] text-white px-6 py-2.5 rounded-none font-bold text-xs uppercase tracking-wider cursor-pointer">Kembali ke Beranda</button>
        </div>
      </main>
    );
  }

  if (isLoaded && user && user.status !== ACCOUNT_STATUS.ACTIVE) {
    return (
      <main className="min-h-screen bg-[#f4f2eb] pt-32 px-4 text-center text-stone-900">
        <Navbar />
        <div className="max-w-md mx-auto bg-white p-8 rounded-none border border-stone-300 shadow-lg mt-12 space-y-4">
          <Clock className="w-12 h-12 text-[#c5922e] mx-auto" />
          <h2 className="text-2xl font-extrabold">
            {user.status === ACCOUNT_STATUS.PENDING_APPROVAL
              ? "Menunggu Verifikasi Admin"
              : "Akun Ditangguhkan"}
          </h2>
          <p className="text-xs text-stone-600">
            {user.status === ACCOUNT_STATUS.PENDING_APPROVAL
              ? "Pendaftaran toko Anda sedang ditinjau oleh SuperAdmin GAMTARA. Silakan cek kembali setelah disetujui."
              : "Akun mitra Anda saat ini sedang ditangguhkan oleh SuperAdmin."}
          </p>
          <button onClick={() => router.push("/")} className="bg-[#1d3a28] text-white px-6 py-2.5 rounded-none font-bold text-xs uppercase tracking-wider cursor-pointer">Kembali ke Beranda</button>
        </div>
      </main>
    );
  }

  const myTools = tools.filter((t) =>
    storeId ? t.vendorId === storeId : t.ownerName === vendorName
  );

  const handleAddTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId || !newImage) {
      alert("Pastikan foto alat sudah dipilih.");
      return;
    }
    setIsSavingTool(true);
    const res = await addNewTool(
      storeId,
      {
        name: newName,
        desc: newDesc,
        price: Number(newPrice),
        category: newCategory,
        stock: Number(newStock),
      },
      newImage
    );
    setIsSavingTool(false);
    if (!res.success) {
      alert(res.message);
      return;
    }
    alert(res.message);
    setIsAddModalOpen(false);
    setNewName("");
    setNewDesc("");
    setNewImage(null);
    await refreshData();
  };

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-32 pb-32 px-4 sm:px-10 text-stone-900 font-sans">
      <Navbar />
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-stone-300 pb-6 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
          <div>
            <span className="font-mono text-xs text-[#1d3a28] font-bold uppercase">// DASHBOARD OPERASIONAL TOKO ALAT</span>
            <h1 className="text-4xl font-extrabold tracking-tight mt-1">Portal {vendorName || "Pemilik Barang"}</h1>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setActiveTab("pesanan")} className={`px-4 py-2 font-mono text-xs font-bold uppercase rounded-none border cursor-pointer ${activeTab === "pesanan" ? "bg-[#1d3a28] text-white border-[#1d3a28]" : "bg-white text-stone-700 border-stone-300"}`}>Pesanan Masuk</button>
            <button onClick={() => setActiveTab("katalog")} className={`px-4 py-2 font-mono text-xs font-bold uppercase rounded-none border cursor-pointer ${activeTab === "katalog" ? "bg-[#1d3a28] text-white border-[#1d3a28]" : "bg-white text-stone-700 border-stone-300"}`}>Kelola Katalog Alat</button>
          </div>
        </div>

        {activeTab === "pesanan" && (
          <div className="bg-white border border-stone-300 rounded-none p-6 space-y-4">
            <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28] border-b border-stone-200 pb-2 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#c5922e]" /> // MANAJEMEN PESANAN & SERAH TERIMA
            </h3>
            {isLoadingOrders ? (
              <p className="text-xs text-stone-500 font-mono py-2">Memuat data pesanan dari database...</p>
            ) : realOrders.length === 0 ? (
              <p className="text-xs text-stone-500 font-mono py-2">Belum ada pesanan aktif masuk dari penyewa.</p>
            ) : (
              realOrders.map((ord) => {
                const firstItem = ord.booking_items?.[0];
                const itemNames = (ord.booking_items || [])
                  .map((bi) => bi.products?.name)
                  .filter(Boolean)
                  .join(", ");
                return (
                  <div key={ord.id} className="p-4 bg-[#f4f2eb] border border-stone-300 rounded-none flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-xs">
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
                      <Link href={`/chat/${ord.qr_code_token}`} className="px-3.5 py-2 bg-white border border-stone-800 text-stone-900 text-xs font-bold uppercase font-mono rounded-none flex items-center gap-1">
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
                          className="px-4 py-2 bg-[#c5922e] text-stone-900 text-xs font-bold uppercase font-mono rounded-none cursor-pointer"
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
                          className="px-4 py-2 bg-stone-900 text-white text-xs font-bold uppercase font-mono rounded-none cursor-pointer"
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

        {activeTab === "katalog" && (
          <div className="bg-white border border-stone-300 rounded-none p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-stone-200 pb-4">
              <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-[#1d3a28]">// DAFTAR ALAT SEWA SAYA</h3>
              <button onClick={() => setIsAddModalOpen(true)} className="px-4 py-2 bg-[#1d3a28] text-white font-mono text-xs font-bold uppercase rounded-none flex items-center gap-1 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Tambah Alat Baru
              </button>
            </div>
            {myTools.length === 0 ? (
              <p className="text-xs text-stone-500 font-mono py-4">Belum ada alat terdaftar di toko Anda.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {myTools.map((t) => (
                  <div key={t.id} className="flex gap-4 p-3 border border-stone-200 bg-[#f4f2eb] rounded-none items-center">
                    <img src={t.img} alt={t.name} className="w-16 h-16 rounded-none object-cover border border-stone-300" />
                    <div className="flex-1 text-xs">
                      <p className="font-bold text-sm text-stone-900">{t.name}</p>
                      <p className="text-stone-600 font-mono">Kategori: {t.category} | Stok: {t.stock} | Rp {t.price.toLocaleString("id-ID")}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
            <div className="w-full max-w-md bg-[#f4f2eb] border border-stone-300 p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-stone-300 pb-3">
                <h3 className="font-extrabold text-sm font-mono uppercase">Tambah Alat Baru</h3>
                <button onClick={() => setIsAddModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <form onSubmit={handleAddTool} className="space-y-3 text-xs">
                <div><label className="block font-bold mb-1">Nama Alat</label><input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold mb-1">Kategori</label>
                    <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="w-full p-2 bg-white border border-stone-300">
                      {TOOL_CATEGORIES.filter((c) => c !== "Semua").map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <div><label className="block font-bold mb-1">Jumlah Unit Stok</label><input type="number" min={1} required value={newStock} onChange={(e) => setNewStock(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
                </div>
                <div><label className="block font-bold mb-1">Harga Sewa / Hari (Rp)</label><input type="number" min={1000} required value={newPrice} onChange={(e) => setNewPrice(e.target.value)} className="w-full p-2 bg-white border border-stone-300" /></div>
                <div><label className="block font-bold mb-1">Spesifikasi</label><textarea required value={newDesc} onChange={(e) => setNewDesc(e.target.value)} className="w-full p-2 bg-white border border-stone-300" rows={2} /></div>
                <div><label className="block font-bold mb-1">Foto Alat</label><input type="file" accept="image/*" required onChange={(e) => setNewImage(e.target.files?.[0] || null)} className="w-full p-2 bg-white border border-stone-300" /></div>
                <button type="submit" disabled={isSavingTool} className="w-full py-3 bg-[#1d3a28] text-white font-bold uppercase font-mono cursor-pointer disabled:opacity-50">
                  {isSavingTool ? "Menyimpan..." : "Simpan Alat & Unit Stok"}
                </button>
              </form>
            </div>
          </div>
        )}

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
      </div>
    </main>
  );
}
