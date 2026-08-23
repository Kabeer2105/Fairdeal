-- ─── Services Redesign Migration ─────────────────────────────────────────────
-- Adds: service_category, installation_id, complaint_id, locked, scheduled_time,
--       started_at, completed_at, parts_used to services
-- Adds: primary_areas, service_types to technicians
-- Adds: filter_interval_days to customer_installations
-- Adds: priority to complaints

-- services
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS service_category text
    CHECK (service_category IN ('troubleshooting', 'installation', 'candle_filter')),
  ADD COLUMN IF NOT EXISTS installation_id uuid
    REFERENCES customer_installations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS complaint_id uuid
    REFERENCES complaints(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheduled_time smallint,   -- hour 8–17
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS parts_used jsonb NOT NULL DEFAULT '[]'::jsonb;

-- index for schedule queries (technician × date × category)
CREATE INDEX IF NOT EXISTS idx_services_schedule
  ON services (technician_id, scheduled_date, service_category);

-- index to find pending candle-filter jobs per installation
CREATE INDEX IF NOT EXISTS idx_services_candle_filter
  ON services (installation_id, service_category, status);

-- technicians
ALTER TABLE technicians
  ADD COLUMN IF NOT EXISTS primary_areas text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS service_types text[] NOT NULL DEFAULT '{}';

-- customer_installations
ALTER TABLE customer_installations
  ADD COLUMN IF NOT EXISTS filter_interval_days integer
    CHECK (filter_interval_days IN (30, 60, 90));

-- complaints
ALTER TABLE complaints
  ADD COLUMN IF NOT EXISTS priority boolean NOT NULL DEFAULT false;
