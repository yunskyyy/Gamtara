-- ============================================================================
-- GAMTARA V3 - REQUEST APPROVAL WORKFLOW, CONFLICT DETECTION, KEUANGAN & DISPUTE
-- Jalankan di Supabase SQL Editor (Role: postgres). Aman dijalankan ulang.
-- ============================================================================

-- 1. Perluas master_items size_schema agar mendukung 'capacity'
ALTER TABLE public.master_items
  DROP CONSTRAINT IF EXISTS master_items_size_schema_check;

ALTER TABLE public.master_items
  ADD CONSTRAINT master_items_size_schema_check
  CHECK (size_schema IN (
    'none',
    'fins_full_foot',
    'fins_open_heel',
    'fins_kids',
    'mask_traditional',
    'mask_full_face',
    'wetsuit',
    'dimensions',
    'capacity'
  ));

-- 2. Tambahan kolom kuesioner, lokasi bersama, deteksi bentrok, & komisi pada bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS questionnaire jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS agreed_location text DEFAULT '',
  ADD COLUMN IF NOT EXISTS conflict_note text DEFAULT '',
  ADD COLUMN IF NOT EXISTS conflict_dates text DEFAULT '',
  ADD COLUMN IF NOT EXISTS suggested_start_date date,
  ADD COLUMN IF NOT EXISTS suggested_end_date date,
  ADD COLUMN IF NOT EXISTS platform_fee numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_amount numeric DEFAULT 0;

-- 3. Pemandu: pisahkan profil (pengalaman, sertifikasi, spot) dari tarif per spot & kalender tanggal
ALTER TABLE public.guide_profiles
  ADD COLUMN IF NOT EXISTS experience_years integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS certification text DEFAULT '',
  ADD COLUMN IF NOT EXISTS spot_rates jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS blocked_dates text[] DEFAULT ARRAY[]::text[];

-- 4. Permintaan Pemandu: kuesioner, deteksi bentrok, dan komisi
ALTER TABLE public.guide_requests
  ADD COLUMN IF NOT EXISTS questionnaire jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS conflict_note text DEFAULT '',
  ADD COLUMN IF NOT EXISTS suggested_date date,
  ADD COLUMN IF NOT EXISTS platform_fee numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_amount numeric DEFAULT 0;

ALTER TABLE public.guide_requests
  DROP CONSTRAINT IF EXISTS guide_requests_status_check;

ALTER TABLE public.guide_requests
  ADD CONSTRAINT guide_requests_status_check
  CHECK (status IN (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'CONFLICT_RESCHEDULE',
    'EXPIRED_FAILED',
    'CANCELLED',
    'PAID',
    'COMPLETED'
  ));

-- 5. Sengketa lebih berbobot: foto bukti, catatan kerusakan, keputusan admin, waktu selesai
ALTER TABLE public.disputes
  ADD COLUMN IF NOT EXISTS damage_notes text DEFAULT '',
  ADD COLUMN IF NOT EXISTS admin_notes text DEFAULT '',
  ADD COLUMN IF NOT EXISTS photo_before text DEFAULT '',
  ADD COLUMN IF NOT EXISTS photo_after text DEFAULT '',
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz;

-- 6. Payouts: tautkan ke transaksi/guide request, bukti referensi transfer, status HOLD
ALTER TABLE public.payouts
  ADD COLUMN IF NOT EXISTS booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS guide_request_id uuid REFERENCES public.guide_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reference_note text DEFAULT '',
  ADD COLUMN IF NOT EXISTS paid_at timestamptz;

ALTER TABLE public.payouts
  DROP CONSTRAINT IF EXISTS payouts_status_check;

ALTER TABLE public.payouts
  ADD CONSTRAINT payouts_status_check
  CHECK (status IN ('SCHEDULED', 'PAID', 'HOLD'));

-- 7. Kebijakan RLS tambahan: Customer boleh update booking miliknya (reschedule/batal/bayar)
DROP POLICY IF EXISTS "bookings_customer_update_own" ON public.bookings;
CREATE POLICY "bookings_customer_update_own" ON public.bookings
  FOR UPDATE USING (auth.uid() = customer_id)
  WITH CHECK (auth.uid() = customer_id);

-- Customer boleh membaca jadwal ter-request secara agregat/anonim lewat view publik aman
-- (Atau membaca status/tanggal booking_items tanpa data pribadi)
DROP POLICY IF EXISTS "booking_items_public_calendar_read" ON public.booking_items;
CREATE POLICY "booking_items_public_calendar_read" ON public.booking_items
  FOR SELECT USING (true);

-- Customer boleh membayar denda pada dispute miliknya
DROP POLICY IF EXISTS "disputes_customer_pay" ON public.disputes;
CREATE POLICY "disputes_customer_pay" ON public.disputes
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = disputes.booking_id AND b.customer_id = auth.uid()
    )
  );
