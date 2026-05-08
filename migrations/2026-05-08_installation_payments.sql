-- AzamPay Bill Pay integration: extend payments table for machine-level tracking.
-- All new columns are nullable / have defaults so existing rows are untouched.
-- The UNIQUE(customer_id, month_year) constraint stays intact — 1 row per customer per month.

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS installation_id        uuid  REFERENCES customer_installations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS machine_reference      text,   -- FGS number used to pay (e.g. "FGS-2401")
  ADD COLUMN IF NOT EXISTS azampay_transaction_id text,   -- AzamPay FspReferenceId for idempotency
  ADD COLUMN IF NOT EXISTS payment_source         text  NOT NULL DEFAULT 'manual'; -- 'manual' | 'azampay'

-- Prevent the same AzamPay transaction from being processed twice
CREATE UNIQUE INDEX IF NOT EXISTS payments_azampay_txn_uniq
  ON payments(azampay_transaction_id)
  WHERE azampay_transaction_id IS NOT NULL;

-- Fast lookup of all payments tied to a specific machine
CREATE INDEX IF NOT EXISTS payments_installation_id_idx
  ON payments(installation_id)
  WHERE installation_id IS NOT NULL;
