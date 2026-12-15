/**
 * GAMTARA SIZE & DIMENSION PRESETS
 * Standar ukuran peralatan bahari & outdoor agar konsisten antara Vendor & Wisatawan.
 */

export type SizeSchemaType =
  | "none"
  | "fins_full_foot"
  | "fins_open_heel"
  | "fins_kids"
  | "mask_traditional"
  | "mask_full_face"
  | "wetsuit"
  | "dimensions";

export interface SizeOption {
  code: string;
  label: string;
  detail: string;
}

export const SIZE_SCHEMA_LABELS: Record<SizeSchemaType, string> = {
  none: "Tidak Ada Ukuran Khusus",
  fins_full_foot: "Fins Full Foot (Tumit Tertutup - EU)",
  fins_open_heel: "Fins Open Heel (Tali Adjustable)",
  fins_kids: "Fins Anak (Kids)",
  mask_traditional: "Masker Snorkeling Tradisional",
  mask_full_face: "Masker Snorkeling Full Face",
  wetsuit: "Baju Selam / Wetsuit / Pelampung",
  dimensions: "Dimensi / Kapasitas (P x L x T / Liter)",
};

export const SIZE_PRESETS: Record<Exclude<SizeSchemaType, "none" | "dimensions">, SizeOption[]> = {
  fins_full_foot: [
    { code: "XS", label: "XS (EU 35–36)", detail: "Full Foot • Nomor Sepatu EU 35–36" },
    { code: "S", label: "S (EU 37–38)", detail: "Full Foot • Nomor Sepatu EU 37–38" },
    { code: "M", label: "M (EU 39–40)", detail: "Full Foot • Nomor Sepatu EU 39–40" },
    { code: "L", label: "L (EU 41–42)", detail: "Full Foot • Nomor Sepatu EU 41–42" },
    { code: "XL", label: "XL (EU 43–44)", detail: "Full Foot • Nomor Sepatu EU 43–44" },
    { code: "XXL", label: "XXL (EU 45–46)", detail: "Full Foot • Nomor Sepatu EU 45–46" },
  ],
  fins_open_heel: [
    { code: "S/M", label: "S/M (EU 37–40)", detail: "Open Heel • Adjustable EU 37–40" },
    { code: "M/L", label: "M/L (EU 40–43)", detail: "Open Heel • Adjustable EU 40–43" },
    { code: "L/XL", label: "L/XL (EU 43–46)", detail: "Open Heel • Adjustable EU 43–46" },
  ],
  fins_kids: [
    { code: "Kids 27-30", label: "Kids (EU 27–30)", detail: "Ukuran Anak • EU 27–30" },
    { code: "Kids 31-33", label: "Kids (EU 31–33)", detail: "Ukuran Anak • EU 31–33" },
    { code: "Kids 34-36", label: "Kids (EU 34–36)", detail: "Ukuran Anak • EU 34–36" },
  ],
  mask_traditional: [
    {
      code: "All Size / Adult",
      label: "All Size / Adult (Dewasa)",
      detail: "Masker Tradisional • Remaja–Dewasa (Silikon Fleksibel)",
    },
    {
      code: "Small / Narrow Fit",
      label: "Small / Narrow Fit (Asian Fit)",
      detail: "Masker Tradisional • Wajah Dewasa Kecil / Tirus",
    },
    {
      code: "Junior / Kids",
      label: "Junior / Kids (4–12 Thn)",
      detail: "Masker Tradisional • Anak usia 4–12 tahun",
    },
  ],
  mask_full_face: [
    {
      code: "XS (< 10 cm)",
      label: "XS (< 10 cm - Anak)",
      detail: "Full Face • Pangkal hidung ke dagu < 10 cm",
    },
    {
      code: "S/M (10-12 cm)",
      label: "S/M (10–12 cm)",
      detail: "Full Face • Pangkal hidung ke dagu 10–12 cm (Remaja/Wanita)",
    },
    {
      code: "L/XL (> 12 cm)",
      label: "L/XL (> 12 cm)",
      detail: "Full Face • Pangkal hidung ke dagu > 12 cm (Dewasa/Wajah Lebar)",
    },
  ],
  wetsuit: [
    {
      code: "XS",
      label: "XS (TB 155–163 cm • BB 45–52 kg • LD 80–85 cm)",
      detail: "TB 155–163 cm | BB 45–52 kg | LD 80–85 cm",
    },
    {
      code: "S",
      label: "S (TB 160–168 cm • BB 50–60 kg • LD 85–90 cm)",
      detail: "TB 160–168 cm | BB 50–60 kg | LD 85–90 cm",
    },
    {
      code: "M",
      label: "M (TB 165–173 cm • BB 58–68 kg • LD 90–96 cm)",
      detail: "TB 165–173 cm | BB 58–68 kg | LD 90–96 cm",
    },
    {
      code: "L",
      label: "L (TB 170–178 cm • BB 66–76 kg • LD 96–102 cm)",
      detail: "TB 170–178 cm | BB 66–76 kg | LD 96–102 cm",
    },
    {
      code: "XL",
      label: "XL (TB 175–183 cm • BB 74–85 kg • LD 102–108 cm)",
      detail: "TB 175–183 cm | BB 74–85 kg | LD 102–108 cm",
    },
    {
      code: "XXL",
      label: "XXL (TB 180–190 cm • BB 84–96 kg • LD 108–116 cm)",
      detail: "TB 180–190 cm | BB 84–96 kg | LD 108–116 cm",
    },
  ],
};
