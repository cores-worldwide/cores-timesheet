-- Separate delivery records for the 30-day and 7-day reminders. Preserve
-- existing monthly reminder history in reminded_for_expires.
ALTER TABLE "Cores".tools ADD COLUMN IF NOT EXISTS reminded_7_for_expires date;
COMMENT ON COLUMN "Cores".tools.reminded_for_expires IS 'Expiry date for which the 30-day reminder was sent (includes legacy monthly reminders).';
COMMENT ON COLUMN "Cores".tools.reminded_7_for_expires IS 'Expiry date for which the 7-day reminder was sent.';
NOTIFY pgrst, 'reload schema';
