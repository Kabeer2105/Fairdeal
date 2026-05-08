-- Backfill customer_installations.monthly_rent from customers.monthly_rent
-- for all installations where rent was never set (= 0).
-- Run once after 2026-05-08_installation_payments.sql

UPDATE customer_installations ci
SET    monthly_rent = c.monthly_rent
FROM   customers c
WHERE  ci.customer_id = c.id
  AND  ci.monthly_rent = 0
  AND  c.monthly_rent IS NOT NULL
  AND  c.monthly_rent > 0;
