-- Migration: machines — master inventory of every RO unit (FGS XXXX) we own.
-- Lets the admin see at a glance how many machines are rented vs in stock.
-- Run AFTER the customer reset.

CREATE TABLE IF NOT EXISTS public.machines (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ro_serial_number   text UNIQUE NOT NULL,
  status             text NOT NULL DEFAULT 'In Stock'
                      CHECK (status IN ('In Stock', 'Rented', 'Maintenance', 'Retired')),
  notes              text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS machines_status_idx ON public.machines(status);

ALTER TABLE public.machines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "machines_admin_all" ON public.machines
  FOR ALL TO authenticated
  USING     (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK(EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'));

CREATE POLICY "machines_tech_read" ON public.machines
  FOR SELECT TO authenticated
  USING (true);
