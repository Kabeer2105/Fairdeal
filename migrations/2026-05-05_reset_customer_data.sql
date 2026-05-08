-- DESTRUCTIVE: deletes ALL customer data so we can re-import fresh.
-- Wipes customers + everything that references them.
-- Run in Supabase SQL editor.

BEGIN;

-- Order matters: child tables first, then customers, then service_rounds.
-- (Even if you have ON DELETE CASCADE, being explicit is safer.)

DELETE FROM public.customer_installations;
DELETE FROM public.payments;
DELETE FROM public.services;
DELETE FROM public.complaints;
DELETE FROM public.customers;

-- Auto-rounds reference services that are now gone — clear them too so the
-- next regenerate produces a clean schedule.
DELETE FROM public.service_rounds;

COMMIT;

-- Sanity check: all should return 0
SELECT
  (SELECT COUNT(*) FROM public.customers)              AS customers,
  (SELECT COUNT(*) FROM public.payments)               AS payments,
  (SELECT COUNT(*) FROM public.services)               AS services,
  (SELECT COUNT(*) FROM public.complaints)             AS complaints,
  (SELECT COUNT(*) FROM public.customer_installations) AS installations,
  (SELECT COUNT(*) FROM public.service_rounds)         AS rounds;
