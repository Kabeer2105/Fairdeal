-- Drop the trigger that auto-set next_service_date when a service was marked Completed.
-- FairDeal only has candle filter cycles — there is no quarterly full-RO service schedule.

DROP TRIGGER IF EXISTS on_service_completed ON services;
DROP FUNCTION IF EXISTS update_next_service_date();
ALTER TABLE customers DROP COLUMN IF EXISTS next_service_date;
