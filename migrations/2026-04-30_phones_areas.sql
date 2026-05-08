-- Migration: add additional_phones array + permit new areas
-- Run this in Supabase SQL editor BEFORE the customer import.

-- 1. Add additional_phones array column to customers
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS additional_phones text[] DEFAULT '{}';

-- 2. Drop any existing CHECK constraint on the area column so new area values are accepted.
-- The TypeScript Area type now enforces valid values at the application layer.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.customers'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%area%'
  LOOP
    EXECUTE 'ALTER TABLE public.customers DROP CONSTRAINT ' || quote_ident(r.conname);
  END LOOP;
END $$;
