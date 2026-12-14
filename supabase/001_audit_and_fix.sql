-- ============================================================================
-- GAMTARA - MIGRASI SKEMA, PERBAIKAN RPC STOK, & RLS SUPABASE
-- Disusun berdasarkan struktur aktual tabel public di gamtara-production.
-- Aman dijalankan ulang (idempotent) di Supabase SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. LENGKAPI KOLOM TABEL YANG SUDAH ADA (TIDAK MENGHAPUS DATA)
-- ----------------------------------------------------------------------------

-- 1A. profiles (kode auth-context & profile memakai origin, address, gender, avatar_url)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS origin text DEFAULT '',
  ADD COLUMN IF NOT EXISTS address text DEFAULT '',
  ADD COLUMN IF NOT EXISTS gender text DEFAULT 'Laki-laki',
  ADD COLUMN IF NOT EXISTS avatar_url text;

ALTER TABLE public.profiles
  ALTER COLUMN status SET DEFAULT 'ACTIVE';

-- 1B. stores (tambahkan location untuk teks lokasi toko)
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS location text DEFAULT 'Ternate';

-- 1C. products (tambahkan category & pastikan buffer_days tidak NULL agar RPC tidak error)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS category text DEFAULT 'Camping';

ALTER TABLE public.products
  ALTER COLUMN buffer_days SET DEFAULT 0,
  ALTER COLUMN min_rent_days SET DEFAULT 1;

UPDATE public.products
SET buffer_days = 0
WHERE buffer_days IS NULL;

-- 1D. bookings (simpan metode pengiriman, ongkir, dan titik jemput)
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS delivery_type text DEFAULT 'pickup',
  ADD COLUMN IF NOT EXISTS shipping_fee numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS meeting_point text DEFAULT '';

ALTER TABLE public.bookings
  ALTER COLUMN status SET DEFAULT 'PENDING_PAYMENT';

-- 1E. availability_logs (tambahkan customer_id agar lock bisa ditautkan/dilepas per user)
ALTER TABLE public.availability_logs
  ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;


-- ----------------------------------------------------------------------------
-- 2. BUAT TABEL YANG BELUM ADA
-- ----------------------------------------------------------------------------

-- 2A. Profil Pemandu Wisata
CREATE TABLE IF NOT EXISTS public.guide_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  description text DEFAULT '',
  languages text DEFAULT 'Bahasa Indonesia',
  specialty_spots text[] DEFAULT ARRAY['Pantai Sulamadaha'],
  rate_per_day numeric NOT NULL DEFAULT 150000,
  availability_status text NOT NULL DEFAULT 'available',
  rating numeric(2,1) DEFAULT 4.9,
  completed_tours integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2B. Permintaan Pemandu Wisata (pengganti localStorage guideRequests)
CREATE TABLE IF NOT EXISTS public.guide_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code text UNIQUE NOT NULL,
  guide_id uuid NOT NULL REFERENCES public.guide_profiles(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  selected_destination text NOT NULL,
  tour_date date NOT NULL,
  price numeric NOT NULL,
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'PAID', 'COMPLETED')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2C. Pesan Chat (tabel yang dipanggil app/chat/[id]/page.tsx)
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_or_request_id text NOT NULL,
  sender_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_name text NOT NULL,
  text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_room
  ON public.chat_messages (order_or_request_id, created_at);

-- 2D. Pencairan Dana Mitra (untuk Dashboard Admin)
CREATE TABLE IF NOT EXISTS public.payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('vendor', 'guide')),
  amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'PAID')),
  created_at timestamptz NOT NULL DEFAULT now()
);


-- ----------------------------------------------------------------------------
-- 3. PERBAIKI FUNGSI RPC check_and_lock_stock + TAMBAH HELPER LOCK
-- ----------------------------------------------------------------------------
-- Perbaikan:
-- 1) COALESCE(v_buffer_days, 0) agar p_end_date + NULL tidak menyebabkan error NOT NULL end_date.
-- 2) Kunci baris produk (FOR UPDATE) agar dua penyewa bersamaan tidak double-booking unit terakhir.
-- 3) Simpan customer_id dan locked_at.
-- 4) SECURITY DEFINER agar tetap aman setelah RLS diaktifkan.
CREATE OR REPLACE FUNCTION public.check_and_lock_stock(
  p_product_id uuid,
  p_start_date date,
  p_end_date date,
  p_customer_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_total_units INT;
  v_locked_units INT;
  v_available_units INT;
  v_buffer_days INT;
  v_actual_end_date DATE;
  v_lock_id UUID;
BEGIN
  IF p_end_date < p_start_date THEN
    RETURN json_build_object('success', false, 'message', 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai');
  END IF;

  -- Serialisasi pengecekan stok per produk untuk mencegah race condition
  SELECT COALESCE(buffer_days, 0)
  INTO v_buffer_days
  FROM public.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'Produk tidak ditemukan');
  END IF;

  SELECT COUNT(id)
  INTO v_total_units
  FROM public.product_units
  WHERE product_id = p_product_id AND status = 'AVAILABLE';

  v_actual_end_date := p_end_date + v_buffer_days;

  SELECT COUNT(*)
  INTO v_locked_units
  FROM public.availability_logs
  WHERE product_id = p_product_id
    AND (start_date <= v_actual_end_date AND end_date >= p_start_date)
    AND (
      status = 'RENTED'
      OR (status = 'LOCKED' AND expires_at > NOW() AND (customer_id IS DISTINCT FROM p_customer_id))
    );

  v_available_units := v_total_units - v_locked_units;

  IF v_available_units > 0 THEN
    -- Hapus lock lama milik customer yang sama untuk produk & rentang ini sebelum buat baru
    DELETE FROM public.availability_logs
    WHERE product_id = p_product_id
      AND customer_id = p_customer_id
      AND status = 'LOCKED'
      AND booking_id IS NULL;

    INSERT INTO public.availability_logs (product_id, customer_id, start_date, end_date, status, locked_at, expires_at)
    VALUES (p_product_id, p_customer_id, p_start_date, v_actual_end_date, 'LOCKED', NOW(), NOW() + INTERVAL '15 minutes')
    RETURNING id INTO v_lock_id;

    RETURN json_build_object('success', true, 'message', 'Stock locked for 15 minutes', 'lock_id', v_lock_id);
  ELSE
    RETURN json_build_object('success', false, 'message', 'Stok produk tidak tersedia untuk tanggal tersebut');
  END IF;
END;
$function$;

-- Ubah status lock menjadi RENTED dan tautkan ke booking_id saat pembayaran berhasil
CREATE OR REPLACE FUNCTION public.confirm_booking_locks(
  p_booking_id uuid,
  p_customer_id uuid,
  p_product_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  UPDATE public.availability_logs
  SET status = 'RENTED',
      booking_id = p_booking_id,
      expires_at = NULL
  WHERE customer_id = p_customer_id
    AND product_id = ANY(p_product_ids)
    AND status = 'LOCKED'
    AND booking_id IS NULL;
END;
$function$;


-- ----------------------------------------------------------------------------
-- 4. FUNGSI HELPER ADMIN (MENCEGAH INFINITE RECURSION DI RLS)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;


-- ----------------------------------------------------------------------------
-- 5. AKTIFKAN ROW LEVEL SECURITY & PASANG POLICY DI SEMUA TABEL
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tool_availability_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guide_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guide_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
  FOR UPDATE USING (auth.uid() = id OR public.is_admin());

-- STORES & PRODUCTS (katalog publik bisa dibaca semua, ubah hanya pemilik/admin)
DROP POLICY IF EXISTS "stores_public_read" ON public.stores;
CREATE POLICY "stores_public_read" ON public.stores
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "stores_owner_insert" ON public.stores;
CREATE POLICY "stores_owner_insert" ON public.stores
  FOR INSERT WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "stores_owner_update" ON public.stores;
CREATE POLICY "stores_owner_update" ON public.stores
  FOR UPDATE USING (auth.uid() = owner_id OR public.is_admin());

DROP POLICY IF EXISTS "products_public_read" ON public.products;
CREATE POLICY "products_public_read" ON public.products
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "products_store_owner_write" ON public.products;
CREATE POLICY "products_store_owner_write" ON public.products
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = products.store_id AND s.owner_id = auth.uid()
    ) OR public.is_admin()
  );

-- PRODUCT_UNITS & PRODUCT_COMPONENTS
DROP POLICY IF EXISTS "product_units_public_read" ON public.product_units;
CREATE POLICY "product_units_public_read" ON public.product_units
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "product_units_owner_write" ON public.product_units;
CREATE POLICY "product_units_owner_write" ON public.product_units
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.products p
      JOIN public.stores s ON s.id = p.store_id
      WHERE p.id = product_units.product_id AND s.owner_id = auth.uid()
    ) OR public.is_admin()
  );

DROP POLICY IF EXISTS "product_components_public_read" ON public.product_components;
CREATE POLICY "product_components_public_read" ON public.product_components
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "product_components_owner_write" ON public.product_components;
CREATE POLICY "product_components_owner_write" ON public.product_components
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.products p
      JOIN public.stores s ON s.id = p.store_id
      WHERE p.id = product_components.product_id AND s.owner_id = auth.uid()
    ) OR public.is_admin()
  );

-- BOOKINGS & BOOKING_ITEMS
DROP POLICY IF EXISTS "bookings_participant_read" ON public.bookings;
CREATE POLICY "bookings_participant_read" ON public.bookings
  FOR SELECT USING (
    auth.uid() = customer_id
    OR EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = bookings.store_id AND s.owner_id = auth.uid()
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "bookings_customer_insert" ON public.bookings;
CREATE POLICY "bookings_customer_insert" ON public.bookings
  FOR INSERT WITH CHECK (auth.uid() = customer_id);

DROP POLICY IF EXISTS "bookings_owner_or_admin_update" ON public.bookings;
CREATE POLICY "bookings_owner_or_admin_update" ON public.bookings
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = bookings.store_id AND s.owner_id = auth.uid()
    ) OR public.is_admin()
  );

DROP POLICY IF EXISTS "booking_items_participant_access" ON public.booking_items;
CREATE POLICY "booking_items_participant_access" ON public.booking_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      LEFT JOIN public.stores s ON s.id = b.store_id
      WHERE b.id = booking_items.booking_id
        AND (b.customer_id = auth.uid() OR s.owner_id = auth.uid() OR public.is_admin())
    )
  );

-- DISPUTES (berdasarkan booking_id)
DROP POLICY IF EXISTS "disputes_participant_read" ON public.disputes;
CREATE POLICY "disputes_participant_read" ON public.disputes
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      LEFT JOIN public.stores s ON s.id = b.store_id
      WHERE b.id = disputes.booking_id
        AND (b.customer_id = auth.uid() OR s.owner_id = auth.uid() OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "disputes_store_or_admin_write" ON public.disputes;
CREATE POLICY "disputes_store_or_admin_write" ON public.disputes
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      JOIN public.stores s ON s.id = b.store_id
      WHERE b.id = disputes.booking_id AND s.owner_id = auth.uid()
    ) OR public.is_admin()
  );

-- CHAT_ROOMS (berdasarkan booking_id)
DROP POLICY IF EXISTS "chat_rooms_participant" ON public.chat_rooms;
CREATE POLICY "chat_rooms_participant" ON public.chat_rooms
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      LEFT JOIN public.stores s ON s.id = b.store_id
      WHERE b.id = chat_rooms.booking_id
        AND (b.customer_id = auth.uid() OR s.owner_id = auth.uid() OR public.is_admin())
    )
  );

-- AVAILABILITY_LOGS (dibaca user login, dimutasi via RPC SECURITY DEFINER / admin)
DROP POLICY IF EXISTS "availability_logs_read" ON public.availability_logs;
CREATE POLICY "availability_logs_read" ON public.availability_logs
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "availability_logs_admin_write" ON public.availability_logs;
CREATE POLICY "availability_logs_admin_write" ON public.availability_logs
  FOR ALL USING (public.is_admin());

-- GUIDE_PROFILES & GUIDE_REQUESTS
DROP POLICY IF EXISTS "guide_profiles_public_read" ON public.guide_profiles;
CREATE POLICY "guide_profiles_public_read" ON public.guide_profiles
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "guide_profiles_owner_write" ON public.guide_profiles;
CREATE POLICY "guide_profiles_owner_write" ON public.guide_profiles
  FOR ALL USING (auth.uid() = profile_id OR public.is_admin());

DROP POLICY IF EXISTS "guide_requests_participant" ON public.guide_requests;
CREATE POLICY "guide_requests_participant" ON public.guide_requests
  FOR ALL USING (
    auth.uid() = customer_id
    OR EXISTS (
      SELECT 1 FROM public.guide_profiles gp
      WHERE gp.id = guide_requests.guide_id AND gp.profile_id = auth.uid()
    )
    OR public.is_admin()
  );

-- CHAT_MESSAGES (hanya pihak dalam booking atau guide_request terkait, atau admin)
DROP POLICY IF EXISTS "chat_messages_participant" ON public.chat_messages;
CREATE POLICY "chat_messages_participant" ON public.chat_messages
  FOR ALL USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.bookings b
      LEFT JOIN public.stores s ON s.id = b.store_id
      WHERE b.qr_code_token = chat_messages.order_or_request_id
        AND (b.customer_id = auth.uid() OR s.owner_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.guide_requests gr
      LEFT JOIN public.guide_profiles gp ON gp.id = gr.guide_id
      WHERE gr.request_code = chat_messages.order_or_request_id
        AND (gr.customer_id = auth.uid() OR gp.profile_id = auth.uid())
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.bookings b
      LEFT JOIN public.stores s ON s.id = b.store_id
      WHERE b.qr_code_token = chat_messages.order_or_request_id
        AND (b.customer_id = auth.uid() OR s.owner_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.guide_requests gr
      LEFT JOIN public.guide_profiles gp ON gp.id = gr.guide_id
      WHERE gr.request_code = chat_messages.order_or_request_id
        AND (gr.customer_id = auth.uid() OR gp.profile_id = auth.uid())
    )
  );

-- PAYOUTS
DROP POLICY IF EXISTS "payouts_owner_or_admin" ON public.payouts;
CREATE POLICY "payouts_owner_or_admin" ON public.payouts
  FOR SELECT USING (auth.uid() = partner_id OR public.is_admin());

DROP POLICY IF EXISTS "payouts_admin_write" ON public.payouts;
CREATE POLICY "payouts_admin_write" ON public.payouts
  FOR ALL USING (public.is_admin());

-- Aktifkan Realtime untuk chat_messages secara aman
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'chat_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
  END IF;
END $$;

-- Opsional (jalankan hanya jika Anda yakin tool_availability_logs tidak dipakai lagi):
-- DROP TABLE IF EXISTS public.tool_availability_logs;
