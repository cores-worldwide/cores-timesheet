-- Forklifts have their own section beside Measuring and Rigging (Jim, 2026-12-02).
ALTER TABLE "Cores".tools DROP CONSTRAINT IF EXISTS tools_category_check;
ALTER TABLE "Cores".tools ADD CONSTRAINT tools_category_check
  CHECK (category IN ('measure', 'rigging', 'forklift'));

UPDATE "Cores".tools SET category = 'forklift'
WHERE tool_type = 'forklift' AND category <> 'forklift';
