-- ============================================================================
-- 3D Room Menu - Supabase PostgreSQL Schema, RPC & Safe Migration (Idempotent)
-- ============================================================================
-- Petunjuk:
-- 1. Buka Supabase Dashboard -> SQL Editor -> New Query.
-- 2. Copy-paste seluruh isi file ini dan klik "Run".
-- 3. Aman dijalankan ulang berkali-kali (tidak menghapus data yang sudah ada).
-- 4. PIN Admin bawaan awal adalah: 123456 (segera ganti di Pengaturan Admin!).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ----------------------------------------------------------------------------
-- 1. TABEL UTAMA (Tanpa karakter '_' sesuai standar PRD)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  presetmodel text NOT NULL DEFAULT 'drink_tray',
  accentcolor text NOT NULL DEFAULT '#D97706',
  sortorder integer NOT NULL DEFAULT 1,
  isactive boolean NOT NULL DEFAULT true,
  createdat timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  categoryid uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  price integer NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  presetmodel text NOT NULL DEFAULT 'juice_glass',
  liquidcolor text NOT NULL DEFAULT '#F59E0B',
  accentcolor text NOT NULL DEFAULT '#10B981',
  customglburl text,
  isavailable boolean NOT NULL DEFAULT true,
  sortorder integer NOT NULL DEFAULT 1,
  createdat timestamptz NOT NULL DEFAULT now(),
  updatedat timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.appsettings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  placename text NOT NULL DEFAULT 'Kopi & Rasa Bistro',
  welcometext text NOT NULL DEFAULT 'Sentuh objek di atas meja untuk memilih kategori menu',
  adminpinhash text NOT NULL,
  updatedat timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.adminsessions (
  token text PRIMARY KEY,
  expiresat timestamptz NOT NULL,
  createdat timestamptz NOT NULL DEFAULT now()
);

-- Safe column guards untuk migrasi di masa depan
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS subtitle text NOT NULL DEFAULT '';
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS presetmodel text NOT NULL DEFAULT 'drink_tray';
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS accentcolor text NOT NULL DEFAULT '#D97706';
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS sortorder integer NOT NULL DEFAULT 1;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS isactive boolean NOT NULL DEFAULT true;

ALTER TABLE public.menus ADD COLUMN IF NOT EXISTS customglburl text;
ALTER TABLE public.menus ADD COLUMN IF NOT EXISTS liquidcolor text NOT NULL DEFAULT '#F59E0B';
ALTER TABLE public.menus ADD COLUMN IF NOT EXISTS accentcolor text NOT NULL DEFAULT '#10B981';
ALTER TABLE public.menus ADD COLUMN IF NOT EXISTS isavailable boolean NOT NULL DEFAULT true;
ALTER TABLE public.menus ADD COLUMN IF NOT EXISTS sortorder integer NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_menus_category_sort ON public.menus (categoryid, sortorder, createdat);
CREATE INDEX IF NOT EXISTS idx_categories_sort ON public.categories (sortorder, createdat);

-- ----------------------------------------------------------------------------
-- 2. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appsettings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adminsessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active categories" ON public.categories;
CREATE POLICY "Public read active categories"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (isactive = true);

DROP POLICY IF EXISTS "Public read menus" ON public.menus;
CREATE POLICY "Public read menus"
  ON public.menus
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- appsettings & adminsessions tidak diberi policy SELECT langsung ke anon
-- agar adminpinhash dan token sesi tidak pernah bisa diintip dari browser.

-- ----------------------------------------------------------------------------
-- 3. GENERATOR KODE SEKUENSIAL OTOMATIS (Anti-Tabrakan dengan Advisory Lock)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.generatenextcode(p_prefix text, p_target text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_ym text;
  v_pattern text;
  v_max_num integer := 0;
BEGIN
  v_ym := to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYYMM');
  v_pattern := p_prefix || '-' || v_ym || '-';

  PERFORM pg_advisory_xact_lock(hashtext('seq_' || p_target || '_' || v_ym));

  IF p_target = 'categories' THEN
    SELECT COALESCE(MAX((substring(code FROM '([0-9]+)$'))::integer), 0)
    INTO v_max_num
    FROM public.categories
    WHERE code LIKE v_pattern || '%';
  ELSIF p_target = 'menus' THEN
    SELECT COALESCE(MAX((substring(code FROM '([0-9]+)$'))::integer), 0)
    INTO v_max_num
    FROM public.menus
    WHERE code LIKE v_pattern || '%';
  END IF;

  RETURN v_pattern || lpad((v_max_num + 1)::text, 3, '0');
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. HELPER VALIDASI TOKEN ADMIN
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.isvalidtoken(p_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_exists boolean;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RETURN false;
  END IF;

  DELETE FROM public.adminsessions WHERE expiresat <= now();

  SELECT EXISTS (
    SELECT 1
    FROM public.adminsessions
    WHERE token = trim(p_token)
      AND expiresat > now()
  ) INTO v_exists;

  RETURN v_exists;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. RPC PUBLIK (Pelanggan)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.getpublicsettings()
RETURNS TABLE (
  placename text,
  welcometext text,
  updatedat timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT s.placename, s.welcometext, s.updatedat
  FROM public.appsettings s
  WHERE s.id = 1
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.getmenuspaginated(
  p_categoryid uuid DEFAULT NULL,
  p_search text DEFAULT '',
  p_onlyavailable boolean DEFAULT false,
  p_limit integer DEFAULT 8,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_search text := trim(COALESCE(p_search, ''));
  v_limit integer := GREATEST(1, LEAST(COALESCE(p_limit, 8), 50));
  v_offset integer := GREATEST(0, COALESCE(p_offset, 0));
  v_total integer := 0;
  v_items jsonb := '[]'::jsonb;
BEGIN
  SELECT COUNT(*)
  INTO v_total
  FROM public.menus m
  JOIN public.categories c ON c.id = m.categoryid
  WHERE (p_categoryid IS NULL OR m.categoryid = p_categoryid)
    AND (NOT p_onlyavailable OR (m.isavailable = true AND c.isactive = true))
    AND (
      v_search = ''
      OR m.name ILIKE '%' || v_search || '%'
      OR m.code ILIKE '%' || v_search || '%'
      OR m.description ILIKE '%' || v_search || '%'
    );

  SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb)
  INTO v_items
  FROM (
    SELECT jsonb_build_object(
      'id', m.id,
      'code', m.code,
      'categoryid', m.categoryid,
      'categoryname', c.name,
      'name', m.name,
      'price', m.price,
      'description', m.description,
      'presetmodel', m.presetmodel,
      'liquidcolor', m.liquidcolor,
      'accentcolor', m.accentcolor,
      'customglburl', m.customglburl,
      'isavailable', m.isavailable,
      'sortorder', m.sortorder,
      'createdat', m.createdat,
      'updatedat', m.updatedat
    ) AS row_data
    FROM public.menus m
    JOIN public.categories c ON c.id = m.categoryid
    WHERE (p_categoryid IS NULL OR m.categoryid = p_categoryid)
      AND (NOT p_onlyavailable OR (m.isavailable = true AND c.isactive = true))
      AND (
        v_search = ''
        OR m.name ILIKE '%' || v_search || '%'
        OR m.code ILIKE '%' || v_search || '%'
        OR m.description ILIKE '%' || v_search || '%'
      )
    ORDER BY m.sortorder ASC, m.createdat ASC
    LIMIT v_limit
    OFFSET v_offset
  ) sub;

  RETURN jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. RPC ADMIN (Terproteksi PIN & Token Sesi)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.verifyadminpin(p_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash text;
  v_token text;
  v_expires timestamptz;
  v_pin text := trim(COALESCE(p_pin, ''));
BEGIN
  IF length(v_pin) < 6 THEN
    RETURN jsonb_build_object('success', false, 'message', 'PIN minimal 6 karakter.');
  END IF;

  SELECT adminpinhash INTO v_hash FROM public.appsettings WHERE id = 1;

  IF v_hash IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Pengaturan Admin belum diinisialisasi.');
  END IF;

  IF extensions.crypt(v_pin, v_hash) <> v_hash THEN
    RETURN jsonb_build_object('success', false, 'message', 'Kode PIN salah. Silakan coba lagi.');
  END IF;

  DELETE FROM public.adminsessions WHERE expiresat <= now();

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  v_expires := now() + interval '12 hours';

  INSERT INTO public.adminsessions (token, expiresat)
  VALUES (v_token, v_expires);

  RETURN jsonb_build_object(
    'success', true,
    'token', v_token,
    'expiresat', v_expires
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.validateadmintoken(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  RETURN jsonb_build_object('valid', public.isvalidtoken(p_token));
END;
$$;

CREATE OR REPLACE FUNCTION public.adminlogout(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  DELETE FROM public.adminsessions WHERE token = trim(COALESCE(p_token, ''));
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admingetalldata(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_categories jsonb := '[]'::jsonb;
  v_settings jsonb := '{}'::jsonb;
BEGIN
  IF NOT public.isvalidtoken(p_token) THEN
    RAISE EXCEPTION 'Sesi Admin tidak valid atau sudah berakhir.';
  END IF;

  SELECT COALESCE(jsonb_agg(c_row), '[]'::jsonb)
  INTO v_categories
  FROM (
    SELECT jsonb_build_object(
      'id', c.id,
      'code', c.code,
      'name', c.name,
      'subtitle', c.subtitle,
      'presetmodel', c.presetmodel,
      'accentcolor', c.accentcolor,
      'sortorder', c.sortorder,
      'isactive', c.isactive,
      'createdat', c.createdat,
      'menucount', (SELECT COUNT(*) FROM public.menus m WHERE m.categoryid = c.id)
    ) AS c_row
    FROM public.categories c
    ORDER BY c.sortorder ASC, c.createdat ASC
  ) sub;

  SELECT jsonb_build_object(
    'placename', s.placename,
    'welcometext', s.welcometext,
    'updatedat', s.updatedat
  )
  INTO v_settings
  FROM public.appsettings s
  WHERE s.id = 1;

  RETURN jsonb_build_object(
    'categories', v_categories,
    'settings', v_settings,
    'nextcatcode', public.generatenextcode('CAT', 'categories'),
    'nextmnucode', public.generatenextcode('MNU', 'menus')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.adminupsertcategory(
  p_token text,
  p_id uuid DEFAULT NULL,
  p_name text DEFAULT '',
  p_subtitle text DEFAULT '',
  p_presetmodel text DEFAULT 'drink_tray',
  p_accentcolor text DEFAULT '#D97706',
  p_sortorder integer DEFAULT 1,
  p_isactive boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_name text := trim(COALESCE(p_name, ''));
  v_code text;
  v_result public.categories;
BEGIN
  IF NOT public.isvalidtoken(p_token) THEN
    RAISE EXCEPTION 'Sesi Admin tidak valid atau sudah berakhir.';
  END IF;

  IF v_name = '' THEN
    RAISE EXCEPTION 'Nama kategori tidak boleh kosong.';
  END IF;

  IF p_id IS NULL THEN
    v_code := public.generatenextcode('CAT', 'categories');
    INSERT INTO public.categories (
      code, name, subtitle, presetmodel, accentcolor, sortorder, isactive
    ) VALUES (
      v_code,
      v_name,
      trim(COALESCE(p_subtitle, '')),
      COALESCE(NULLIF(trim(p_presetmodel), ''), 'drink_tray'),
      COALESCE(NULLIF(trim(p_accentcolor), ''), '#D97706'),
      COALESCE(p_sortorder, 1),
      COALESCE(p_isactive, true)
    )
    RETURNING * INTO v_result;
  ELSE
    UPDATE public.categories
    SET
      name = v_name,
      subtitle = trim(COALESCE(p_subtitle, '')),
      presetmodel = COALESCE(NULLIF(trim(p_presetmodel), ''), presetmodel),
      accentcolor = COALESCE(NULLIF(trim(p_accentcolor), ''), accentcolor),
      sortorder = COALESCE(p_sortorder, sortorder),
      isactive = COALESCE(p_isactive, isactive)
    WHERE id = p_id
    RETURNING * INTO v_result;

    IF v_result.id IS NULL THEN
      RAISE EXCEPTION 'Kategori tidak ditemukan.';
    END IF;
  END IF;

  RETURN to_jsonb(v_result);
END;
$$;

CREATE OR REPLACE FUNCTION public.admindeletecategory(p_token text, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.isvalidtoken(p_token) THEN
    RAISE EXCEPTION 'Sesi Admin tidak valid atau sudah berakhir.';
  END IF;

  DELETE FROM public.categories WHERE id = p_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.adminupsertmenu(
  p_token text,
  p_id uuid DEFAULT NULL,
  p_categoryid uuid DEFAULT NULL,
  p_name text DEFAULT '',
  p_price integer DEFAULT 0,
  p_description text DEFAULT '',
  p_presetmodel text DEFAULT 'juice_glass',
  p_liquidcolor text DEFAULT '#F59E0B',
  p_accentcolor text DEFAULT '#10B981',
  p_customglburl text DEFAULT NULL,
  p_isavailable boolean DEFAULT true,
  p_sortorder integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_name text := trim(COALESCE(p_name, ''));
  v_code text;
  v_glb text := NULLIF(trim(COALESCE(p_customglburl, '')), '');
  v_result public.menus;
BEGIN
  IF NOT public.isvalidtoken(p_token) THEN
    RAISE EXCEPTION 'Sesi Admin tidak valid atau sudah berakhir.';
  END IF;

  IF v_name = '' THEN
    RAISE EXCEPTION 'Nama menu tidak boleh kosong.';
  END IF;

  IF p_categoryid IS NULL THEN
    RAISE EXCEPTION 'Kategori menu wajib dipilih.';
  END IF;

  IF COALESCE(p_price, 0) < 0 THEN
    RAISE EXCEPTION 'Harga tidak boleh negatif.';
  END IF;

  IF p_id IS NULL THEN
    v_code := public.generatenextcode('MNU', 'menus');
    INSERT INTO public.menus (
      code, categoryid, name, price, description, presetmodel,
      liquidcolor, accentcolor, customglburl, isavailable, sortorder
    ) VALUES (
      v_code,
      p_categoryid,
      v_name,
      COALESCE(p_price, 0),
      trim(COALESCE(p_description, '')),
      COALESCE(NULLIF(trim(p_presetmodel), ''), 'juice_glass'),
      COALESCE(NULLIF(trim(p_liquidcolor), ''), '#F59E0B'),
      COALESCE(NULLIF(trim(p_accentcolor), ''), '#10B981'),
      v_glb,
      COALESCE(p_isavailable, true),
      COALESCE(p_sortorder, 1)
    )
    RETURNING * INTO v_result;
  ELSE
    UPDATE public.menus
    SET
      categoryid = p_categoryid,
      name = v_name,
      price = COALESCE(p_price, price),
      description = trim(COALESCE(p_description, '')),
      presetmodel = COALESCE(NULLIF(trim(p_presetmodel), ''), presetmodel),
      liquidcolor = COALESCE(NULLIF(trim(p_liquidcolor), ''), liquidcolor),
      accentcolor = COALESCE(NULLIF(trim(p_accentcolor), ''), accentcolor),
      customglburl = v_glb,
      isavailable = COALESCE(p_isavailable, isavailable),
      sortorder = COALESCE(p_sortorder, sortorder),
      updatedat = now()
    WHERE id = p_id
    RETURNING * INTO v_result;

    IF v_result.id IS NULL THEN
      RAISE EXCEPTION 'Menu tidak ditemukan.';
    END IF;
  END IF;

  RETURN to_jsonb(v_result);
END;
$$;

CREATE OR REPLACE FUNCTION public.admindeletemenu(p_token text, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.isvalidtoken(p_token) THEN
    RAISE EXCEPTION 'Sesi Admin tidak valid atau sudah berakhir.';
  END IF;

  DELETE FROM public.menus WHERE id = p_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.adminupdatesettings(
  p_token text,
  p_placename text,
  p_welcometext text,
  p_newpin text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_place text := trim(COALESCE(p_placename, ''));
  v_welcome text := trim(COALESCE(p_welcometext, ''));
  v_pin text := trim(COALESCE(p_newpin, ''));
BEGIN
  IF NOT public.isvalidtoken(p_token) THEN
    RAISE EXCEPTION 'Sesi Admin tidak valid atau sudah berakhir.';
  END IF;

  IF v_place = '' THEN
    RAISE EXCEPTION 'Nama tempat usaha tidak boleh kosong.';
  END IF;

  IF v_pin <> '' THEN
    IF length(v_pin) < 6 THEN
      RAISE EXCEPTION 'PIN Admin baru minimal 6 karakter.';
    END IF;

    UPDATE public.appsettings
    SET
      placename = v_place,
      welcometext = v_welcome,
      adminpinhash = extensions.crypt(v_pin, extensions.gen_salt('bf')),
      updatedat = now()
    WHERE id = 1;
  ELSE
    UPDATE public.appsettings
    SET
      placename = v_place,
      welcometext = v_welcome,
      updatedat = now()
    WHERE id = 1;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'placename', v_place,
    'welcometext', v_welcome
  );
END;
$$;

-- Hak eksekusi RPC untuk klien publik (anon & authenticated)
GRANT EXECUTE ON FUNCTION public.getpublicsettings() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.getmenuspaginated(uuid, text, boolean, integer, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verifyadminpin(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validateadmintoken(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adminlogout(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admingetalldata(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adminupsertcategory(text, uuid, text, text, text, text, integer, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admindeletecategory(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adminupsertmenu(text, uuid, uuid, text, integer, text, text, text, text, text, boolean, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admindeletemenu(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adminupdatesettings(text, text, text, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. SUPABASE STORAGE BUCKET OPSIONAL UNTUK MODEL 3D (.glb / .gltf)
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public)
VALUES ('menumodels', 'menumodels', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read menumodels" ON storage.objects;
CREATE POLICY "Public read menumodels"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'menumodels');

DROP POLICY IF EXISTS "Upload glb to menumodels" ON storage.objects;
CREATE POLICY "Upload glb to menumodels"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    bucket_id = 'menumodels'
    AND (lower(name) LIKE '%.glb' OR lower(name) LIKE '%.gltf')
  );

-- ----------------------------------------------------------------------------
-- 8. DATA AWAL BERSYARAT (Hanya diisi jika tabel masih kosong)
-- ----------------------------------------------------------------------------

INSERT INTO public.appsettings (id, placename, welcometext, adminpinhash)
SELECT
  1,
  'Kopi & Rasa Bistro',
  'Sentuh objek di atas meja untuk memilih kategori menu',
  extensions.crypt('123456', extensions.gen_salt('bf'))
WHERE NOT EXISTS (SELECT 1 FROM public.appsettings WHERE id = 1);

DO $$
DECLARE
  v_ym text := to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYYMM');
  v_cat_minuman uuid;
  v_cat_kopi uuid;
  v_cat_makanan uuid;
  v_cat_dessert uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.categories) THEN
    INSERT INTO public.categories (code, name, subtitle, presetmodel, accentcolor, sortorder, isactive)
    VALUES ('CAT-' || v_ym || '-001', 'Minuman Segar', 'Jus buah alami & es segar', 'drink_tray', '#F59E0B', 1, true)
    RETURNING id INTO v_cat_minuman;

    INSERT INTO public.categories (code, name, subtitle, presetmodel, accentcolor, sortorder, isactive)
    VALUES ('CAT-' || v_ym || '-002', 'Kopi & Hangat', 'Racikan espresso & susu hangat', 'coffee_set', '#78350F', 2, true)
    RETURNING id INTO v_cat_kopi;

    INSERT INTO public.categories (code, name, subtitle, presetmodel, accentcolor, sortorder, isactive)
    VALUES ('CAT-' || v_ym || '-003', 'Makanan Utama', 'Hidangan hangat siap santap', 'food_platter', '#DC2626', 3, true)
    RETURNING id INTO v_cat_makanan;

    INSERT INTO public.categories (code, name, subtitle, presetmodel, accentcolor, sortorder, isactive)
    VALUES ('CAT-' || v_ym || '-004', 'Kue & Dessert', 'Pencuci mulut manis pilihan', 'dessert_stand', '#EC4899', 4, true)
    RETURNING id INTO v_cat_dessert;

    IF NOT EXISTS (SELECT 1 FROM public.menus) THEN
      INSERT INTO public.menus (code, categoryid, name, price, description, presetmodel, liquidcolor, accentcolor, isavailable, sortorder)
      VALUES
        ('MNU-' || v_ym || '-001', v_cat_minuman, 'Jus Mangga Harum', 22000, 'Jus mangga matang pilihan yang diblender lembut bersama es batu kristal dan irisan jeruk segar.', 'juice_glass', '#F59E0B', '#10B981', true, 1),
        ('MNU-' || v_ym || '-002', v_cat_minuman, 'Jus Stroberi Berry', 24000, 'Perpaduan stroberi manis asam segar dengan madu hutan murni dan daun mint.', 'juice_glass', '#E11D48', '#22C55E', true, 2),
        ('MNU-' || v_ym || '-003', v_cat_minuman, 'Matcha Milk Boba', 28000, 'Teh hijau matcha Jepang creamy berpadu susu segar dan mutiara boba kenyal hangat.', 'boba_cup', '#65A30D', '#1E293B', true, 3),
        ('MNU-' || v_ym || '-004', v_cat_minuman, 'Jus Alpukat Cokelat', 26000, 'Alpukat mentega kental lembut dengan sentuhan saus cokelat hitam di dinding gelas.', 'juice_glass', '#84CC16', '#451A03', true, 4),
        ('MNU-' || v_ym || '-005', v_cat_kopi, 'Es Kopi Susu Aren', 23000, 'Double shot espresso arabika dengan susu creamy dan sirup gula aren organik.', 'iced_coffee', '#92400E', '#FDE68A', true, 1),
        ('MNU-' || v_ym || '-006', v_cat_kopi, 'Cappuccino Klasik', 25000, 'Espresso pekat dengan microfoam susu lembut di dalam cangkir keramik hangat.', 'hot_coffee', '#6B4226', '#FFFBEB', true, 2),
        ('MNU-' || v_ym || '-007', v_cat_makanan, 'Ayam Panggang Bistro', 45000, 'Dada ayam panggang bumbu rempah disajikan dengan kentang lembut dan saus lada hitam.', 'plate_meal', '#B45309', '#16A34A', true, 1),
        ('MNU-' || v_ym || '-008', v_cat_makanan, 'Ramen Kuah Kaldu', 42000, 'Mi kenyal dalam kuah kaldu gurih hangat dengan telur rebus setengah matang dan daun bawang.', 'bowl_dish', '#D97706', '#15803D', true, 2),
        ('MNU-' || v_ym || '-009', v_cat_dessert, 'Kue Cokelat Lapis', 32000, 'Potongan kue spons cokelat lembut berlapis ganache cokelat dan buah beri segar.', 'cake_slice', '#451A03', '#E11D48', true, 1);
    END IF;
  END IF;
END $$;
