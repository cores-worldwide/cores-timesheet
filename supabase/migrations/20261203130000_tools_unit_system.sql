-- Per-tool classification chosen in Add/Edit. Existing readings and unit
-- strings stay untouched; no conversion or guessed backfill.
ALTER TABLE "Cores".tools ADD COLUMN IF NOT EXISTS unit_system text
  CHECK (unit_system IN ('metric', 'imperial'));
GRANT UPDATE (unit_system) ON "Cores".tools TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
