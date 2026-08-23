-- Add TDS readings and machine photo to services
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS tds_before smallint,
  ADD COLUMN IF NOT EXISTS tds_after  smallint,
  ADD COLUMN IF NOT EXISTS machine_photo_url text;
