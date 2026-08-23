-- Step 1: Copy area from customers → customer_installations where missing
UPDATE customer_installations ci
SET area = c.area
FROM customers c
WHERE ci.customer_id = c.id
  AND (ci.area IS NULL OR ci.area = '')
  AND c.area IS NOT NULL AND c.area != '';

-- Step 2: Copy address from customers → customer_installations where missing
UPDATE customer_installations ci
SET address = c.address
FROM customers c
WHERE ci.customer_id = c.id
  AND (ci.address IS NULL OR ci.address = '')
  AND c.address IS NOT NULL AND c.address != '';

-- Step 3: Copy installation_date from customers → customer_installations where missing
UPDATE customer_installations ci
SET installation_date = c.installation_date
FROM customers c
WHERE ci.customer_id = c.id
  AND ci.installation_date IS NULL
  AND c.installation_date IS NOT NULL;

-- Step 4: Add latitude and longitude to customer_installations
-- (these belong per-machine since each machine is at a specific address)
ALTER TABLE customer_installations
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

-- Step 5: Copy any existing lat/lng from customers → their installations
-- (currently all NULL, but just in case)
UPDATE customer_installations ci
SET
  latitude  = c.latitude,
  longitude = c.longitude
FROM customers c
WHERE ci.customer_id = c.id
  AND ci.latitude IS NULL
  AND c.latitude IS NOT NULL;
