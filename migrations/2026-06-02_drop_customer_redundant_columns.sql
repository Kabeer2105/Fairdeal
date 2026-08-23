-- Drop the sync trigger (no longer needed — these columns are being removed)
DROP TRIGGER IF EXISTS sync_customer_installations_trigger ON customer_installations;
DROP FUNCTION IF EXISTS sync_customer_from_installations();

-- Remove all per-machine / per-location columns from customers.
-- customer_installations is now the single source of truth for:
--   area, address, monthly_rent, installation_date,
--   ro_serial_number, ro_model, latitude, longitude
ALTER TABLE customers
  DROP COLUMN IF EXISTS area,
  DROP COLUMN IF EXISTS address,
  DROP COLUMN IF EXISTS monthly_rent,
  DROP COLUMN IF EXISTS installation_date,
  DROP COLUMN IF EXISTS ro_serial_number,
  DROP COLUMN IF EXISTS ro_model,
  DROP COLUMN IF EXISTS latitude,
  DROP COLUMN IF EXISTS longitude;
