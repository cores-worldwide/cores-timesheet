-- Rigging identifiers are independent of the existing manufacturer serial.
-- Leave existing values for the office to review; do not guess or backfill.
ALTER TABLE "Cores".tools
  ADD COLUMN IF NOT EXISTS cores_number text,
  ADD COLUMN IF NOT EXISTS inspection_tag_number text;
COMMENT ON COLUMN "Cores".tools.cores_number IS 'Cores internal equipment number, entered for rigging.';
COMMENT ON COLUMN "Cores".tools.inspection_tag_number IS 'Inspection tag identifier, separate from the tool serial number.';
GRANT UPDATE (cores_number, inspection_tag_number) ON "Cores".tools TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
