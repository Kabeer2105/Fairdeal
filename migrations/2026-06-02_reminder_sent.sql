-- Track when a payment reminder WhatsApp message was sent per customer per month.
-- Null = no reminder sent yet. Lets the Unpaid tab show sent vs un-sent indicators.

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;
