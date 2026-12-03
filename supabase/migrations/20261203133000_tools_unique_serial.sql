-- A nonblank serial identifies one tool, including tools in repair or
-- retired. Soft-deleted mistaken entries do not reserve the serial.
-- Deliberately fails if existing duplicates have not been resolved.
CREATE UNIQUE INDEX IF NOT EXISTS tools_serial_number_unique
  ON "Cores".tools (lower(btrim(sticker_id)))
  WHERE deleted_at IS NULL AND NULLIF(btrim(sticker_id), '') IS NOT NULL;
