-- Tools tab (Jim, 2026-12-02): no free-typed tool name for the common types.
-- The name is built from Type + Kind (+ Digital/analog for micrometers):
--   Micrometer:    Kind = Outside / Inside / Depth, readout = digital / analog
--                  -> "Outside micrometer, digital"
--   Torque wrench: Kind = Click / Dial / Digital  -> "Click torque wrench"
--   Chain block:   Kind = Manual / Electric       -> "Manual chain block"
-- Crane and the two "Other" types keep a typed description in `name`.
-- `name` is still stored (kept in step by the app) so the list, search, PDF
-- and reminder email work unchanged. Same rule as buildName() in
-- src/utils/tools.js.
ALTER TABLE "Cores".tools ADD COLUMN IF NOT EXISTS kind text;
ALTER TABLE "Cores".tools ADD COLUMN IF NOT EXISTS readout text CHECK (readout IN ('digital', 'analog'));
GRANT UPDATE (kind, readout) ON "Cores".tools TO anon, authenticated;

-- Fill in the tools already on file from their current names.
UPDATE "Cores".tools SET
  kind = CASE WHEN name ILIKE 'outside%' THEN 'Outside' WHEN name ILIKE 'inside%' THEN 'Inside' WHEN name ILIKE 'depth%' THEN 'Depth' END,
  readout = CASE WHEN name ILIKE '%digital%' THEN 'digital' ELSE 'analog' END
WHERE tool_type = 'measuring' AND kind IS NULL;
UPDATE "Cores".tools SET kind = 'Click' WHERE tool_type = 'torque' AND kind IS NULL AND name ILIKE '%click%';
UPDATE "Cores".tools SET kind = 'Manual' WHERE tool_type = 'chain' AND kind IS NULL AND name ILIKE '%manual%';

UPDATE "Cores".tools SET name =
  CASE tool_type
    WHEN 'measuring' THEN coalesce(kind || ' micrometer', 'Micrometer') || coalesce(', ' || readout, '')
    WHEN 'torque' THEN coalesce(kind || ' torque wrench', 'Torque wrench')
    WHEN 'chain' THEN coalesce(kind || ' chain block', 'Chain block')
  END,
  updated_by_name = 'Jim (Kind/readout change)'
WHERE tool_type IN ('measuring', 'torque', 'chain');
