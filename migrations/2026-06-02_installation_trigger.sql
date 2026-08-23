-- Auto-sync customers.monthly_rent and customers.installation_date from
-- customer_installations whenever installations are inserted, updated, or deleted.
-- This makes customer_installations the single source of truth for rent and install date.

CREATE OR REPLACE FUNCTION sync_customer_from_installations()
RETURNS TRIGGER AS $$
DECLARE
  v_customer_id UUID;
BEGIN
  v_customer_id := COALESCE(NEW.customer_id, OLD.customer_id);

  UPDATE customers SET
    monthly_rent = COALESCE((
      SELECT SUM(monthly_rent)
      FROM customer_installations
      WHERE customer_id = v_customer_id
        AND status = 'Active'
        AND (end_date IS NULL OR end_date > CURRENT_DATE)
    ), 0),
    installation_date = (
      SELECT MIN(installation_date)
      FROM customer_installations
      WHERE customer_id = v_customer_id
    )
  WHERE id = v_customer_id;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS sync_customer_installations_trigger ON customer_installations;
CREATE TRIGGER sync_customer_installations_trigger
AFTER INSERT OR UPDATE OR DELETE ON customer_installations
FOR EACH ROW EXECUTE FUNCTION sync_customer_from_installations();

-- One-time backfill: sync all existing customers from their current installation records
UPDATE customers c SET
  monthly_rent = COALESCE((
    SELECT SUM(ci.monthly_rent)
    FROM customer_installations ci
    WHERE ci.customer_id = c.id
      AND ci.status = 'Active'
      AND (ci.end_date IS NULL OR ci.end_date > CURRENT_DATE)
  ), 0),
  installation_date = (
    SELECT MIN(ci.installation_date)
    FROM customer_installations ci
    WHERE ci.customer_id = c.id
  );
