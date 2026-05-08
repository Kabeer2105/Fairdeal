-- Remove payment records that were created for months before a customer's installation date.
-- This fixes revenue overcounting and prevents pre-installation months from appearing in the UI.
-- Run once; safe to re-run (deletes nothing if already clean).

DELETE FROM payments p
USING customers c
WHERE p.customer_id = c.id
  AND c.installation_date IS NOT NULL
  AND p.month_year < TO_CHAR(c.installation_date, 'YYYY-MM');
