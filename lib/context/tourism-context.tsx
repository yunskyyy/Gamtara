"use client";

import * as React from "react";
import {
  fetchComboPackages,
  fetchMasterItems,
  fetchRealGuides,
  fetchRealTools,
  type ComboPackageRecord,
  type MasterItemRecord,
  type SpotRateEntry,
} from "@/services/tourism-service";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface ToolCalendarEntry {
  startDate: string;
  endDate: string;
  status: string;
}

export interface ToolItem {
  id: string;
  masterItemId?: string;
  name: string;
  desc: string;
  category: string;
  sizeType?: string;
  sizeDetail?: string;
  price: number;
  stock: number;
  vendorId: string;
  ownerName: string;
  vendorName: string;
  loc: string;
  location: string;
  dist: string;
  rating: string;
  rentCount: number;
  lat: number;
  lng: number;
  img: string;
  profileId?: string;
  activeSchedule?: ToolCalendarEntry[];
  pendingRequestCount?: number;
}

export interface GuideItem {
  id: string;
  name: string;
  desc: string;
  lang: string;
  experienceYears?: number;
  certification?: string;
  origin: string;
  address: string;
  gender: "Laki-laki" | "Perempuan";
  specialtySpot?: string;
  specialtySpots: string[];
  spotRates?: SpotRateEntry[];
  blockedDates?: string[];
  status: "available" | "busy" | "Tersedia" | "Sibuk";
  price: number;
  rating: number;
  completedTours: number;
  avatar: string;
  profileId?: string;
}

export interface DestinationData {
  id: string;
  title: string;
  tag: string;
  desc: string;
  img: string;
  suggestedTools: ToolItem[];
  guides: GuideItem[];
}

const STATIC_DESTINATIONS: DestinationData[] = [
  {
    id: "sulamadaha",
    title: "Pantai Sulamadaha",
    tag: "Bahari & Kaca Alami",
    desc: "Laut tenang sejernih kaca.",
    img: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1600&auto=format&fit=crop",
    suggestedTools: [],
    guides: [],
  },
  {
    id: "tolire",
    title: "Danau Tolire Unik",
    tag: "Wisata Legenda Vulkanik",
    desc: "Danau raksasa hijau di bawah Kaki Gamalama.",
    img: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1600&auto=format&fit=crop",
    suggestedTools: [],
    guides: [],
  },
  {
    id: "maitara",
    title: "Pulau Maitara & Tidore",
    tag: "Ikonik Uang Seribu",
    desc: "Pemandangan legendaris pecahan uang seribu rupiah.",
    img: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=1600&auto=format&fit=crop",
    suggestedTools: [],
    guides: [],
  },
];

interface TourismContextType {
  tools: ToolItem[];
  guides: GuideItem[];
  masterItems: MasterItemRecord[];
  combos: ComboPackageRecord[];
  destinations: DestinationData[];
  isLoading: boolean;
  refreshData: () => Promise<void>;
}

const TourismContext = React.createContext<TourismContextType | undefined>(undefined);

export function TourismProvider({ children }: { children: React.ReactNode }) {
  const [tools, setTools] = React.useState<ToolItem[]>([]);
  const [guides, setGuides] = React.useState<GuideItem[]>([]);
  const [masterItems, setMasterItems] = React.useState<MasterItemRecord[]>([]);
  const [combos, setCombos] = React.useState<ComboPackageRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const coordsRef = React.useRef<{ lat?: number; lng?: number }>({});
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  const loadData = React.useCallback(async () => {
    try {
      const [toolsData, guidesData, masterData, comboData] = await Promise.all([
        fetchRealTools(coordsRef.current.lat, coordsRef.current.lng),
        fetchRealGuides(),
        fetchMasterItems(),
        fetchComboPackages(),
      ]);
      setTools(toolsData as ToolItem[]);
      setGuides(guidesData as GuideItem[]);
      setMasterItems(masterData);
      setCombos(comboData);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          coordsRef.current = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          void loadData();
        },
        () => {
          // Fallback ke pusat Ternate
        }
      );
    }

    void loadData();

    if (!supabase) return;
    const channel = supabase
      .channel("tourism_live_sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => {
        void loadData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "booking_items" }, () => {
        void loadData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => {
        void loadData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "combo_packages" }, () => {
        void loadData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "guide_profiles" }, () => {
        void loadData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "master_items" }, () => {
        void loadData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData, supabase]);

  const destinations = React.useMemo(() => {
    return STATIC_DESTINATIONS.map((dest) => ({
      ...dest,
      suggestedTools: tools.slice(0, 2),
      guides: guides
        .filter((g) => g.price > 0 && g.specialtySpots.includes(dest.title))
        .slice(0, 2),
    }));
  }, [tools, guides]);

  return (
    <TourismContext.Provider
      value={{
        tools,
        guides,
        masterItems,
        combos,
        destinations,
        isLoading,
        refreshData: loadData,
      }}
    >
      {children}
    </TourismContext.Provider>
  );
}

export function useTourism() {
  const context = React.useContext(TourismContext);
  if (!context) throw new Error("useTourism must be used within TourismProvider");
  return context;
}
