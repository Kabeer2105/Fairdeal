-- Migration: app_settings — generic key/value store for admin-tunable config.
-- Run in Supabase SQL editor.

CREATE TABLE IF NOT EXISTS public.app_settings (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read settings (techs need to know the daily quota too).
CREATE POLICY "app_settings_read_all"
  ON public.app_settings FOR SELECT
  TO authenticated
  USING (true);

-- Only admins can write.
CREATE POLICY "app_settings_admin_write"
  ON public.app_settings FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'));

-- Seed the default daily quota.
INSERT INTO public.app_settings (key, value)
  VALUES ('stops_per_day', '10'::jsonb)
  ON CONFLICT (key) DO NOTHING;
