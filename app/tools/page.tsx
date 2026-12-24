"use client";

import * as React from "react";
import { Navbar } from "@/components/features/landing/navbar";
import { FloatingCartBar } from "@/components/ui/floating-cart-bar";
import { useBooking } from "@/lib/context/booking-context";
import { useAuth } from "@/lib/context/auth-context";
import { useFeedback } from "@/lib/context/feedback-context";
import { useTourism, type ToolItem } from "@/lib/context/tourism-context";
import { MediaPreviewModal, type PreviewData } from "@/components/ui/media-preview-modal";
import { AuthPromptModal } from "@/components/ui/auth-prompt-modal";
import { AuthModal } from "@/components/features/auth/auth-modal";
import { TOOL_CATEGORIES, USER_ROLE } from "@/lib/constants/domain";
import type { ComboPackageRecord } from "@/services/tourism-service";
import {
  Search,
  CheckCircle2,
  Check,
  MapPin,
  Eye,
  Store,
  Layers,
  Ruler,
  CalendarClock,
} from "lucide-react";

export default function ToolsCatalogPage() {
  const { user } = useAuth();
  const { notify } = useFeedback();
  const { selectedTools, toggleTool } = useBooking();
  const { tools, combos, isLoading } = useTourism();
  const [selectedCategory, setSelectedCategory] = React.useState("Semua");
  const [selectedOwner, setSelectedOwner] = React.useState("Semua Toko");
  const [search, setSearch] = React.useState("");
  const [previewData, setPreviewData] = React.useState<PreviewData | null>(null);
  const [isPromptOpen, setIsPromptOpen] = React.useState(false);
  const [isAuthOpen, setIsAuthOpen] = React.useState(false);

  const ownerList = ["Semua Toko", ...Array.from(new Set(tools.map((t) => t.ownerName)))];

  const filtered = tools.filter((t) => {
    const matchCat = selectedCategory === "Semua" || t.category === selectedCategory;
    const matchOwner = selectedOwner === "Semua Toko" || t.ownerName === selectedOwner;
    const matchSearch =
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      (t.sizeType || "").toLowerCase().includes(search.toLowerCase());
    return matchCat && matchOwner && matchSearch;
  });

  const handleSelectTool = (tool: ToolItem) => {
    if (!user) {
      setIsPromptOpen(true);
      return;
    }
    if (user.role !== USER_ROLE.CUSTOMER) {
      notify("Hanya akun Wisatawan yang dapat menyewa peralatan.", "info");
      return;
    }
    if (tool.stock <= 0) {
      notify("Stok alat ini sedang kosong.", "error");
      return;
    }
    toggleTool({
      id: tool.id,
      name: tool.name,
      price: tool.price,
      ownerName: tool.ownerName,
      img: tool.img,
      vendorId: tool.vendorId,
      lat: tool.lat,
      lng: tool.lng,
    });
  };

  const handleSelectCombo = (combo: ComboPackageRecord) => {
    if (!user) {
      setIsPromptOpen(true);
      return;
    }
    if (user.role !== USER_ROLE.CUSTOMER) {
      notify("Hanya akun Wisatawan yang dapat menyewa paket kombo.", "info");
      return;
    }
    combo.items.forEach((item) => {
      const already = selectedTools.some((t) => t.id === item.id);
      if (!already) {
        toggleTool({
          id: item.id,
          name: item.name,
          price: item.price,
          ownerName: combo.storeName,
          img: item.img || combo.img,
          vendorId: combo.storeId,
          lat: combo.lat,
          lng: combo.lng,
        });
      }
    });
  };

  return (
    <main className="min-h-screen bg-[#f4f2eb] pt-24 sm:pt-32 pb-32 px-4 sm:px-8 lg:px-10 text-stone-900 overflow-x-hidden">
      <Navbar />
      <FloatingCartBar />

      <div className="max-w-6xl mx-auto">
        <div className="border-b border-stone-300 pb-6 mb-8">
          <span className="font-mono text-xs text-[#1d3a28] font-bold uppercase">{"// KATALOG UTAMA"}</span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-1">Sewa Alat Wisata Ternate</h1>
        </div>

        {combos.length > 0 && (
          <div className="mb-10 space-y-4">
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#1d3a28] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#c5922e]" /> Paket Kombo Hemat (Potongan Harga Otomatis)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {combos.map((combo) => {
                const allInCart =
                  combo.items.length > 0 &&
                  combo.items.every((it) => selectedTools.some((st) => st.id === it.id));
                return (
                  <div key={combo.id} className="bg-white border-2 border-[#1d3a28] p-4 sm:p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
                        <div>
                          <span className="px-2 py-0.5 bg-[#c5922e] text-stone-950 font-mono text-[10px] font-extrabold uppercase">
                            HEMAT {combo.discountPercent}%
                          </span>
                          <h3 className="font-extrabold text-base sm:text-lg text-stone-900 mt-1">{combo.name}</h3>
                          <p className="text-xs text-[#c5922e] font-bold">{combo.storeName} ({combo.storeLocation})</p>
                        </div>
                        <div className="sm:text-right font-mono">
                          <span className="text-[11px] line-through text-stone-400 block">
                            Rp {combo.normalTotal.toLocaleString("id-ID")}
                          </span>
                          <span className="text-base font-black text-[#1d3a28]">
                            Rp {combo.comboPrice.toLocaleString("id-ID")}/hari
                          </span>
                        </div>
                      </div>
                      {combo.description && (
                        <p className="text-xs text-stone-600 mt-2">{combo.description}</p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {combo.items.map((it) => (
                          <span key={it.id} className="px-2 py-1 bg-[#f4f2eb] border border-stone-300 font-mono text-[10px]">
                            {it.name} {it.sizeType ? `(${it.sizeType})` : ""}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      onClick={() => handleSelectCombo(combo)}
                      className={`w-full py-2.5 font-mono text-xs font-bold uppercase cursor-pointer flex items-center justify-center gap-2 ${
                        allInCart
                          ? "bg-emerald-700 text-white"
                          : "bg-[#1d3a28] hover:bg-[#152a1b] text-white"
                      }`}
                    >
                      {allInCart ? (
                        <>
                          <Check className="w-4 h-4" /> PAKET KOMBO DIPILIH
                        </>
                      ) : (
                        "PILIH PAKET KOMBO"
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-4 mb-8">
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-stretch sm:items-center">
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              {TOOL_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 rounded-none uppercase tracking-wider transition-colors cursor-pointer border ${
                    selectedCategory === cat
                      ? "bg-[#1d3a28] text-white border-[#1d3a28]"
                      : "bg-white text-stone-700 border-stone-300"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-stone-400" />
              <input
                type="text"
                placeholder="Cari alat atau ukuran..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 pr-4 py-2 bg-white border border-stone-300 rounded-none text-xs w-full sm:w-64 focus:outline-none focus:border-[#1d3a28]"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-bold text-stone-600 shrink-0 flex items-center gap-1">
              <Store className="w-3.5 h-3.5 text-[#1d3a28]" /> Toko Pemilik:
            </span>
            {ownerList.map((owner) => (
              <button
                key={owner}
                onClick={() => setSelectedOwner(owner)}
                className={`px-3 py-1 rounded-none text-[11px] font-medium transition-colors cursor-pointer border ${
                  selectedOwner === owner
                    ? "bg-stone-800 text-white border-stone-800"
                    : "bg-white text-stone-600 border-stone-200"
                }`}
              >
                {owner}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <p className="text-center py-10 font-mono text-stone-500">Memuat data dari Supabase...</p>
        ) : filtered.length === 0 ? (
          <p className="text-center py-10 font-mono text-stone-500">Belum ada alat tersedia pada filter ini.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((tool) => {
              const isSelected = selectedTools.some((t) => t.id === tool.id);
              const sizeText = tool.sizeType
                ? `${tool.sizeType}${tool.sizeDetail ? ` • ${tool.sizeDetail}` : ""}`
                : tool.sizeDetail || "";
              const scheduleList = tool.activeSchedule || [];
              const reqCount = scheduleList.length;

              return (
                <div
                  key={tool.id}
                  className="bg-white border border-stone-300 rounded-none p-5 shadow-sm hover:shadow-md transition-shadow text-center group flex flex-col justify-between"
                >
                  <div>
                    <div
                      onClick={() =>
                        setPreviewData({
                          type: "tool",
                          id: tool.id,
                          name: tool.name,
                          price: tool.price,
                          img: tool.img,
                          ownerName: tool.ownerName,
                          vendorId: tool.vendorId,
                          lat: tool.lat,
                          lng: tool.lng,
                          stock: tool.stock,
                          categoryOrLang: tool.category,
                          rating: tool.rating,
                          desc: `${tool.desc}${sizeText ? `\nUkuran: ${sizeText}` : ""}`,
                        })
                      }
                      className="relative w-32 h-32 rounded-none overflow-hidden mx-auto mb-3 border border-stone-200 bg-stone-100 shadow-inner cursor-pointer"
                    >
                      <img src={tool.img} alt={tool.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                        <Eye className="w-5 h-5" />
                      </div>
                    </div>
                    <h3
                      onClick={() =>
                        setPreviewData({
                          type: "tool",
                          id: tool.id,
                          name: tool.name,
                          price: tool.price,
                          img: tool.img,
                          ownerName: tool.ownerName,
                          vendorId: tool.vendorId,
                          lat: tool.lat,
                          lng: tool.lng,
                          stock: tool.stock,
                          categoryOrLang: tool.category,
                          rating: tool.rating,
                          desc: `${tool.desc}${sizeText ? `\nUkuran: ${sizeText}` : ""}`,
                        })
                      }
                      className="font-bold text-stone-900 text-lg mb-0.5 cursor-pointer hover:text-[#1d3a28]"
                    >
                      {tool.name}
                    </h3>
                    <p className="text-[#c5922e] text-xs font-bold mb-1 flex items-center justify-center gap-1">
                      <MapPin className="w-3.5 h-3.5" /> {tool.ownerName} ({tool.dist})
                    </p>
                    {sizeText && (
                      <p className="text-[11px] font-mono bg-[#f4f2eb] border border-stone-200 px-2 py-1 mb-2 inline-flex items-center gap-1 text-stone-700">
                        <Ruler className="w-3 h-3 text-[#1d3a28]" /> {sizeText}
                      </p>
                    )}
                    <p className="text-[#1d3a28] font-bold text-sm mb-3">
                      Rp {tool.price.toLocaleString("id-ID")}{" "}
                      <span className="text-stone-500 font-normal">/ hari</span>
                    </p>

                    {/* Transparansi Jadwal & Jumlah Pengajuan (Tanpa Nama Peminjam) */}
                    <div className="mb-4 text-left bg-[#f9f8f3] border border-stone-200 p-2.5 text-[11px] font-mono space-y-1">
                      <p className="font-bold text-stone-700 flex items-center gap-1">
                        <CalendarClock className="w-3.5 h-3.5 text-[#1d3a28]" />
                        {reqCount === 0
                          ? "Jadwal Kosong (Belum ada pengajuan)"
                          : `${reqCount} Pengajuan / Jadwal Aktif:`}
                      </p>
                      {scheduleList.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {scheduleList.map((s, idx) => {
                            const isPending = s.status === "PENDING_APPROVAL";
                            return (
                              <span
                                key={`${s.startDate}-${s.endDate}-${idx}`}
                                className={`px-1.5 py-0.5 border text-[10px] ${
                                  isPending
                                    ? "bg-amber-50 border-amber-300 text-amber-800"
                                    : "bg-rose-50 border-rose-300 text-rose-800"
                                }`}
                              >
                                {s.startDate === s.endDate
                                  ? s.startDate
                                  : `${s.startDate}–${s.endDate}`}{" "}
                                ({isPending ? "Antre" : "Terpesan"})
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="pt-3 border-t border-stone-200 flex items-center justify-between text-xs text-stone-600 mb-4 font-sans">
                      <span>{tool.rentCount}x Disewa</span>
                      <span className={`font-bold flex items-center gap-1 ${tool.stock > 0 ? "text-[#1d3a28]" : "text-rose-600"}`}>
                        <CheckCircle2 className="w-3.5 h-3.5" />{" "}
                        {tool.stock > 0 ? `Tersedia (${tool.stock} Unit)` : "Tidak Aktif"}
                      </span>
                    </div>
                    <button
                      onClick={() => handleSelectTool(tool)}
                      disabled={tool.stock <= 0}
                      className={`w-full py-2.5 rounded-none text-xs uppercase tracking-wider font-bold transition-colors flex items-center justify-center gap-2 ${
                        tool.stock <= 0
                          ? "bg-stone-200 text-stone-500 cursor-not-allowed"
                          : isSelected
                          ? "bg-[#1d3a28] text-white cursor-pointer"
                          : "bg-stone-900 text-white hover:bg-[#1d3a28] cursor-pointer"
                      }`}
                    >
                      {tool.stock <= 0 ? "TIDAK TERSEDIA" : isSelected ? <><Check className="w-4 h-4" /> TERPILIH</> : "PILIH ALAT"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <MediaPreviewModal data={previewData} onClose={() => setPreviewData(null)} />
      <AuthPromptModal isOpen={isPromptOpen} onClose={() => setIsPromptOpen(false)} onOpenAuth={() => setIsAuthOpen(true)} actionText="menyewa peralatan outdoor" />
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </main>
  );
}
