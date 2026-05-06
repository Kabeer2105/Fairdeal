-- Aggregate yearly revenue in Postgres to avoid PostgREST's 1000-row default cap.
-- Returns the sum of amount for Paid + Partial payments in a given year,
-- excluding soft-deleted customers.

create or replace function yearly_revenue(p_year int)
returns bigint
language sql
security definer
stable
as $$
  select coalesce(sum(py.amount), 0)::bigint
  from payments py
  join customers c on c.id = py.customer_id
  where py.month_year >= (p_year::text || '-01')
    and py.month_year <= (p_year::text || '-12')
    and py.status in ('Paid', 'Partial')
    and c.deleted_at is null;
$$;

-- Allow authenticated users to call it (RLS on the underlying tables still applies
-- for row-level reads, but this function runs as the definer so it can aggregate
-- across all rows — admin-only dashboard usage is enforced at the UI layer).
grant execute on function yearly_revenue(int) to authenticated;
