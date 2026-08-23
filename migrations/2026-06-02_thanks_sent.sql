-- Track when a payment thank-you WhatsApp message was sent for each payment.
-- Null = not yet sent. Used to visually distinguish thanked vs un-thanked in the Paid tab.

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS thanks_sent_at TIMESTAMPTZ;
