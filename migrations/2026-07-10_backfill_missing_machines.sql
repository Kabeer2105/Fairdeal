-- ─── 1. Fix serial typos in customer_installations ───────────────────────────
-- These installations reference machines that already exist in the machines
-- table under the correct format, but the installation row has a typo.

UPDATE customer_installations SET ro_serial_number = 'FGS 0059' WHERE ro_serial_number = ' FGS 0059';
UPDATE customer_installations SET ro_serial_number = 'FGS 0598' WHERE ro_serial_number = 'F GS 0598';
UPDATE customer_installations SET ro_serial_number = 'FGS 0442' WHERE ro_serial_number = 'FGS0442';
UPDATE customer_installations SET ro_serial_number = 'FGS 0325' WHERE ro_serial_number = 'FGS0325';
UPDATE customer_installations SET ro_serial_number = 'FGS 0607' WHERE ro_serial_number = 'FGS 607';

-- ─── 2. Backfill missing machines ────────────────────────────────────────────
-- Insert every valid-format serial from customer_installations that has no
-- corresponding row in machines. Status is inferred:
--   Active installation (no end_date)  → Rented
--   Only historical installations        → In Stock

INSERT INTO machines (ro_serial_number, status, updated_at)
SELECT DISTINCT
  ci.ro_serial_number,
  CASE
    WHEN EXISTS (
      SELECT 1 FROM customer_installations ci2
      WHERE ci2.ro_serial_number = ci.ro_serial_number
        AND ci2.end_date IS NULL
    ) THEN 'Rented'
    ELSE 'In Stock'
  END AS status,
  now() AS updated_at
FROM customer_installations ci
WHERE ci.ro_serial_number IS NOT NULL
  AND ci.ro_serial_number ~ '^(FGS|TZ) [0-9]{4}$'
  AND NOT EXISTS (
    SELECT 1 FROM machines m WHERE m.ro_serial_number = ci.ro_serial_number
  )
ON CONFLICT (ro_serial_number) DO NOTHING;

-- ─── Note ────────────────────────────────────────────────────────────────────
-- Serial '0000' on customer MUSARRAT FAISAL DEWJI is invalid and was NOT
-- inserted. Go to that customer profile, edit the installation, and enter
-- the correct serial (e.g. FGS 0123).
