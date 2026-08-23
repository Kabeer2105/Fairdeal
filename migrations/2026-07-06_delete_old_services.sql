-- ─── Hard delete all services from the old quarterly-round system ─────────────
-- Old system services have service_category IS NULL (column was added with the
-- 2026-07-06_services_redesign.sql migration; any existing rows kept NULL).
-- New system services always have service_category set.
-- Run this AFTER running 2026-07-06_services_redesign.sql.

DELETE FROM services
WHERE service_category IS NULL;

-- Also clear the service_rounds table (quarterly scheduling data no longer used)
DELETE FROM service_rounds;
