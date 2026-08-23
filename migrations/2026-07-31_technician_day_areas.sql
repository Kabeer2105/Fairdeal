-- Stores the area each technician is assigned to work on a given day.
-- Ephemeral scheduling config — no business data, just daily routing aid.
-- One row per technician per date; clearing the area deletes the row.

create table if not exists technician_day_areas (
  id           uuid primary key default gen_random_uuid(),
  technician_id uuid not null references technicians(id) on delete cascade,
  date         date not null,
  area         text not null,
  updated_at   timestamptz not null default now(),
  constraint unique_tech_day unique (technician_id, date)
);

alter table technician_day_areas enable row level security;

-- Admin: full read/write
create policy "admin_all" on technician_day_areas
  for all
  using (is_admin())
  with check (is_admin());

-- Technician: read own area assignment (so they can see which area they've been given)
create policy "tech_read_own" on technician_day_areas
  for select
  using (
    technician_id in (
      select id from technicians where profile_id = auth.uid()
    )
  );
