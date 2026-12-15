-- ============================================================================
-- GAMTARA V2 - SKEMA KYC, MASTER BARANG, UKURAN, KOMBO, & REALTIME
-- Jalankan di Supabase SQL Editor (Role: postgres). Idempotent / aman diulang.
-- ============================================================================

-- 1. KYC Foto Diri & KTP pada profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS selfie_url text DEFAULT '',
  ADD COLUMN IF NOT EXISTS ktp_url text DEFAULT '';

-- 2. Pemandu tidak wajib punya patokan harga saat daftar (diatur di /vendor/pemandu)
ALTER TABLE public.guide_profiles
  ALTER COLUMN rate_per_day SET DEFAULT 0;

-- 3. Master Nama Barang Standar (Dropdown bagi Penyedia Alat)
CREATE TABLE IF NOT EXISTS public.master_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  default_category text NOT NULL DEFAULT 'Camping',
  size_schema text NOT NULL DEFAULT 'dimensions'
    CHECK (size_schema IN (
      'none',
      'fins_full_foot',
      'fins_open_heel',
      'fins_kids',
      'mask_traditional',
      'mask_full_face',
      'wetsuit',
      'dimensions'
    )),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.master_items (name, default_category, size_schema) VALUES
  ('Fins Snorkeling (Full Foot)', 'Bahari', 'fins_full_foot'),
  ('Fins Snorkeling (Open Heel)', 'Bahari', 'fins_open_heel'),
  ('Fins Anak (Kids)', 'Bahari', 'fins_kids'),
  ('Masker Snorkeling Tradisional', 'Bahari', 'mask_traditional'),
  ('Masker Snorkeling Full Face', 'Bahari', 'mask_full_face'),
  ('Baju Selam (Wetsuit / Rashguard)', 'Bahari', 'wetsuit'),
  ('Dry Bag Waterproof', 'Bahari', 'dimensions'),
  ('Pelampung / Life Jacket', 'Bahari', 'wetsuit'),
  ('Tenda Dome Camping', 'Camping', 'dimensions'),
  ('Matras Camping', 'Camping', 'dimensions'),
  ('Sleeping Bag', 'Camping', 'dimensions'),
  ('Kompor Portable', 'Camping', 'dimensions'),
  ('Tas Carrier / Gunung', 'Hiking', 'dimensions'),
  ('Trekking Pole', 'Hiking', 'dimensions'),
  ('Headlamp / Senter Gunung', 'Hiking', 'none'),
  ('Action Cam Underwater', 'Fotografi', 'none')
ON CONFLICT (name) DO NOTHING;

-- 4. Request Nama Barang Baru dari Penyedia ke SuperAdmin
CREATE TABLE IF NOT EXISTS public.item_name_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requested_name text NOT NULL,
  suggested_category text NOT NULL DEFAULT 'Camping',
  size_schema text NOT NULL DEFAULT 'dimensions',
  notes text DEFAULT '',
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Perbarui products: tautkan ke master_items, ukuran/dimensi, & status aktif
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS master_item_id uuid REFERENCES public.master_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS size_type text DEFAULT '',
  ADD COLUMN IF NOT EXISTS size_detail text DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- 6. Paket Kombo (gabungan beberapa barang berkaitan + potongan harga)
CREATE TABLE IF NOT EXISTS public.combo_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text DEFAULT '',
  discount_percent integer NOT NULL DEFAULT 10 CHECK (discount_percent >= 0 AND discount_percent <= 90),
  img_url text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.combo_package_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  combo_id uuid NOT NULL REFERENCES public.combo_packages(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  UNIQUE (combo_id, product_id)
);

-- 7. Catat diskon kombo di bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS combo_id uuid REFERENCES public.combo_packages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS discount_amount numeric DEFAULT 0;

-- 8. Chat lebih kaya (teks, foto, lokasi)
ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS message_type text NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS attachment_url text DEFAULT '';

-- 9. RLS untuk tabel-tabel baru
ALTER TABLE public.master_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_name_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combo_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combo_package_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "master_items_public_read" ON public.master_items;
CREATE POLICY "master_items_public_read" ON public.master_items
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "master_items_admin_write" ON public.master_items;
CREATE POLICY "master_items_admin_write" ON public.master_items
  FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "item_name_requests_vendor_or_admin" ON public.item_name_requests;
CREATE POLICY "item_name_requests_vendor_or_admin" ON public.item_name_requests
  FOR ALL USING (
    auth.uid() = requested_by OR public.is_admin()
  )
  WITH CHECK (
    auth.uid() = requested_by OR public.is_admin()
  );

DROP POLICY IF EXISTS "combo_packages_public_read" ON public.combo_packages;
CREATE POLICY "combo_packages_public_read" ON public.combo_packages
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "combo_packages_owner_write" ON public.combo_packages;
CREATE POLICY "combo_packages_owner_write" ON public.combo_packages
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = combo_packages.store_id AND s.owner_id = auth.uid()
    ) OR public.is_admin()
  );

DROP POLICY IF EXISTS "combo_package_items_public_read" ON public.combo_package_items;
CREATE POLICY "combo_package_items_public_read" ON public.combo_package_items
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "combo_package_items_owner_write" ON public.combo_package_items;
CREATE POLICY "combo_package_items_owner_write" ON public.combo_package_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.combo_packages cp
      JOIN public.stores s ON s.id = cp.store_id
      WHERE cp.id = combo_package_items.combo_id AND s.owner_id = auth.uid()
    ) OR public.is_admin()
  );

-- 10. Aktifkan Realtime di tabel operasional utama
DO $$
DECLARE
  tbl text;
  tbls text[] := ARRAY[
    'bookings',
    'guide_requests',
    'disputes',
    'item_name_requests',
    'combo_packages',
    'products',
    'profiles'
  ];
BEGIN
  FOREACH tbl IN ARRAY tbls LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;
