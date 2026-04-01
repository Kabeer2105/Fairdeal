-- ============================================================
-- FairDeal RO — Complete Supabase Schema
-- Run this entire script in: Supabase Dashboard → SQL Editor → New Query
-- ============================================================

-- ─── Extensions ──────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── 1. profiles ─────────────────────────────────────────────────────────────
CREATE TABLE profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT,
  role        TEXT NOT NULL DEFAULT 'technician' CHECK (role IN ('admin', 'technician')),
  phone       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- ─── 2. is_admin() — needs profiles to exist first ───────────────────────────
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin');
$$;

-- ─── 3. profiles RLS — needs is_admin() to exist first ───────────────────────
CREATE POLICY "Users read own profile"    ON profiles FOR SELECT USING (id = auth.uid() OR is_admin());
CREATE POLICY "Users update own profile"  ON profiles FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "Admin updates any profile" ON profiles FOR UPDATE USING (is_admin());

-- ─── 4. Auto-create profile on new auth user ─────────────────────────────────
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'role', 'technician')
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ─── 5. technicians ──────────────────────────────────────────────────────────
CREATE TABLE technicians (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id  UUID UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  phone       TEXT,
  email       TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE technicians ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin full access technicians" ON technicians FOR ALL USING (is_admin());
CREATE POLICY "Technician reads own record"   ON technicians FOR SELECT USING (profile_id = auth.uid());

-- ─── 6. customers (no technician policy yet — services doesn't exist yet) ────
CREATE TABLE customers (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name              TEXT NOT NULL,
  phone             TEXT NOT NULL,
  area              TEXT NOT NULL CHECK (area IN (
                      'Kariakoo','Upanga','Town','Kisutu','Ilala',
                      'Kinondoni','Temeke','Mikocheni','Msasani','Oysterbay'
                    )),
  address           TEXT,
  nida_number       TEXT,
  passport_number   TEXT,
  nida_card_url     TEXT,
  passport_copy_url TEXT,
  installation_date DATE,
  ro_model          TEXT,
  monthly_rent      INTEGER DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  next_service_date DATE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);

ALTER TABLE customers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin full access customers" ON customers FOR ALL USING (is_admin());
-- Note: technician policy for customers is added AFTER services table is created (see below)

-- ─── 7. payments ─────────────────────────────────────────────────────────────
CREATE TABLE payments (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id     UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  amount          INTEGER NOT NULL DEFAULT 0,
  payment_method  TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash', 'Mobile Money')),
  payment_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  month_year      TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'Unpaid' CHECK (status IN ('Paid', 'Unpaid')),
  recorded_by     UUID REFERENCES profiles(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (customer_id, month_year)
);

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin full access payments" ON payments FOR ALL USING (is_admin());

-- ─── 8. services ─────────────────────────────────────────────────────────────
CREATE TABLE services (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id    UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  technician_id  UUID REFERENCES technicians(id) ON DELETE SET NULL,
  service_type   TEXT NOT NULL CHECK (service_type IN (
                   'Filter Replacement','Full RO Service','Maintenance',
                   'Repair','Installation','AMC Service'
                 )),
  tasks          TEXT[] NOT NULL DEFAULT '{}',
  scheduled_date DATE NOT NULL DEFAULT CURRENT_DATE,
  completed_date DATE,
  status         TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed')),
  notes          TEXT,
  created_by     UUID REFERENCES profiles(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE services ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin full access services"      ON services FOR ALL USING (is_admin());
CREATE POLICY "Technician reads own services"   ON services FOR SELECT
  USING (EXISTS (SELECT 1 FROM technicians WHERE id = services.technician_id AND profile_id = auth.uid()));
CREATE POLICY "Technician updates own services" ON services FOR UPDATE
  USING (EXISTS (SELECT 1 FROM technicians WHERE id = services.technician_id AND profile_id = auth.uid()));

-- ─── 9. customers technician policy — NOW safe (services exists) ─────────────
CREATE POLICY "Technician reads assigned customers" ON customers FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM services s
      JOIN technicians t ON t.id = s.technician_id
      WHERE s.customer_id = customers.id AND t.profile_id = auth.uid()
    )
  );

-- ─── 10. Trigger: service Completed → next_service_date +3 months ────────────
CREATE OR REPLACE FUNCTION update_next_service_date()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.status = 'Completed' AND OLD.status != 'Completed' THEN
    UPDATE customers
    SET next_service_date = COALESCE(NEW.completed_date, CURRENT_DATE) + INTERVAL '3 months',
        updated_at = now()
    WHERE id = NEW.customer_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_service_completed
  AFTER UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION update_next_service_date();

-- ─── 11. complaints ──────────────────────────────────────────────────────────
CREATE TABLE complaints (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id    UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  technician_id  UUID REFERENCES technicians(id) ON DELETE SET NULL,
  type           TEXT NOT NULL CHECK (type IN (
                   'Low Water Pressure','Leakage','Machine Not Working','Bad Taste','Other'
                 )),
  description    TEXT,
  status         TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Resolved')),
  resolved_at    TIMESTAMPTZ,
  created_by     UUID REFERENCES profiles(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE complaints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin full access complaints"           ON complaints FOR ALL USING (is_admin());
CREATE POLICY "Technician reads assigned complaints"   ON complaints FOR SELECT
  USING (EXISTS (SELECT 1 FROM technicians WHERE id = complaints.technician_id AND profile_id = auth.uid()));
CREATE POLICY "Technician updates assigned complaints" ON complaints FOR UPDATE
  USING (EXISTS (SELECT 1 FROM technicians WHERE id = complaints.technician_id AND profile_id = auth.uid()));

-- ─── 12. inventory ───────────────────────────────────────────────────────────
CREATE TABLE inventory (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          TEXT NOT NULL UNIQUE,
  quantity      INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  minimum_stock INTEGER NOT NULL DEFAULT 5 CHECK (minimum_stock >= 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin full access inventory" ON inventory FOR ALL USING (is_admin());
CREATE POLICY "Technician reads inventory"  ON inventory FOR SELECT USING (auth.role() = 'authenticated');

-- ─── 13. quick_notes ─────────────────────────────────────────────────────────
CREATE TABLE quick_notes (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id  UUID UNIQUE NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content     TEXT NOT NULL DEFAULT '' CHECK (char_length(content) <= 1000),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE quick_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own note" ON quick_notes FOR ALL USING (profile_id = auth.uid());

-- ─── 14. updated_at triggers ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER set_customers_updated_at   BEFORE UPDATE ON customers   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_payments_updated_at    BEFORE UPDATE ON payments    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_services_updated_at    BEFORE UPDATE ON services    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_complaints_updated_at  BEFORE UPDATE ON complaints  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_inventory_updated_at   BEFORE UPDATE ON inventory   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_technicians_updated_at BEFORE UPDATE ON technicians FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 15. Seed: default filter inventory ──────────────────────────────────────
INSERT INTO inventory (name, quantity, minimum_stock) VALUES
  ('Sediment Filter (PP)',  10, 5),
  ('Pre-Carbon Filter',     10, 5),
  ('Post-Carbon Filter',    10, 5),
  ('RO Membrane',            5, 2),
  ('UF Filter',              5, 2),
  ('Mineral Cartridge',      5, 2),
  ('Alkaline Filter',        5, 2);
