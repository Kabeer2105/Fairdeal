# Supabase Schema & RLS Review

Review Supabase table definitions, RLS policies, and TypeScript types for correctness and security.

## Checks to perform
1. Every table has RLS enabled
2. `is_admin()` function used consistently in admin-only policies
3. Technicians cannot read payment or export data
4. UNIQUE constraints present where required (e.g., payments: customer_id + month_year)
5. Soft delete pattern correct: queries filter `WHERE deleted_at IS NULL`
6. TypeScript interfaces in `src/types/index.ts` match the DB schema exactly
7. Foreign keys are correctly defined
8. Triggers for `next_service_date` and `on_auth_user_created` are present

## Usage
/supabase-review

## Output
List any issues found with the table name, issue type, and suggested fix. If no issues, confirm "Schema looks good."
