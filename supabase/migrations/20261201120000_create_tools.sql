-- Tools tab (Jim, 2026-12-01): the office's calibrated and inspected tools.
-- Two kinds (Jeff's suggestion): Measuring (micrometers, torque wrenches,
-- other) are calibrated; Rigging (chain blocks, cranes, other) are inspected.
-- Same lifecycle for both:
--   active   — in use; in date / due soon / overdue is worked out from expires
--   cal      — sent out for calibration or inspection; reminders stop
--   repair   — out of service at the shop. Jim: the calibration expiry is set
--              to the day it went out (prev_expires keeps the old date) and
--              reminders pause until it's back with a new calibration
--   retired  — off the main list, never reminded; photos and history kept
-- "Delete" in the app is only for a tool added by mistake: it hides the row
-- (deleted_at) and keeps it, like Job Files.
-- Signing tools out to jobs is coming next; it will be its own table
-- (tool_id, job_id, person, out/in times), so nothing here needs to change.
CREATE TABLE IF NOT EXISTS "Cores".tools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('measure', 'rigging')),
  tool_type text NOT NULL CHECK (tool_type IN ('measuring', 'torque', 'measureOther', 'chain', 'crane', 'rigOther')),
  name text NOT NULL CHECK (btrim(name) <> ''),
  make text,
  model text,
  range_text text,                      -- micrometers/torque: range
  resolution text,                      -- "reads to"
  drive_size text,                      -- torque wrenches
  accuracy text,                        -- torque wrenches
  capacity text,                        -- rigging: WLL
  lift text,                            -- rigging: lift height / span / size
  sticker_id text,                      -- ID on the calibration sticker / inspection tag
  done_by text,                         -- who calibrated / inspected it, e.g. Land & Sea (tech DH)
  last_done date,                       -- last calibrated / inspected
  expires date,                         -- calibration / inspection expires
  prev_expires date,                    -- expiry before it went for repair
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cal', 'repair', 'retired')),
  status_date date,                     -- when it went out / was retired
  status_where text,                    -- where it went (lab, shop)
  status_reason text,                   -- why (repair / retire)
  notes text,
  reminded_for_expires date,            -- the expiry date the 1-month reminder was sent for
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  created_by_name text,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_by_name text,
  deleted_at timestamp with time zone,
  deleted_by_name text
);
CREATE INDEX IF NOT EXISTS idx_tools_expires ON "Cores".tools(expires) WHERE deleted_at IS NULL;

-- Photos: case closed, case open, sticker/tag, certificate, plus any extra
-- photos. The original is stored exactly as uploaded and never changed
-- (storage_path); display_path is a smaller copy made for the screen. A
-- replaced photo is kept (replaced_at), never deleted.
CREATE TABLE IF NOT EXISTS "Cores".tool_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tool_id uuid NOT NULL REFERENCES "Cores".tools(id) ON DELETE RESTRICT,
  slot text NOT NULL CHECK (slot IN ('closed', 'open', 'sticker', 'cert', 'extra')),
  storage_path text NOT NULL,           -- original, in the tool-photos bucket
  display_path text,                    -- smaller copy for the screen
  file_name text,
  content_type text,
  size_bytes bigint,
  added_by_name text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  replaced_at timestamp with time zone,
  replaced_by_name text
);
CREATE INDEX IF NOT EXISTS idx_tool_photos_tool ON "Cores".tool_photos(tool_id, created_at);

-- History: one line per event (added, calibrated, sent out, back, repair,
-- retired, photo added...). Append-only.
CREATE TABLE IF NOT EXISTS "Cores".tool_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tool_id uuid NOT NULL REFERENCES "Cores".tools(id) ON DELETE RESTRICT,
  event_date date NOT NULL,
  what text NOT NULL,
  done_by text,                         -- calibrated / inspected by, when it applies
  entered_by_name text,                 -- office name from the login
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tool_history_tool ON "Cores".tool_history(tool_id, event_date);

CREATE OR REPLACE FUNCTION "Cores".tools_touch_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER tools_updated_at BEFORE UPDATE ON "Cores".tools
  FOR EACH ROW EXECUTE FUNCTION "Cores".tools_touch_updated_at();

ALTER TABLE "Cores".tools ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Cores".tool_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Cores".tool_history ENABLE ROW LEVEL SECURITY;

-- Same posture as Job Files until office logins land: the app talks to the
-- database as anon, and nothing can be deleted with the public key. Tools can
-- be edited (every change is in the Audit Log); photos can only be marked
-- replaced; history is insert-only.
REVOKE ALL ON "Cores".tools, "Cores".tool_photos, "Cores".tool_history FROM anon, authenticated;
GRANT SELECT, INSERT ON "Cores".tools, "Cores".tool_photos, "Cores".tool_history TO anon, authenticated;
GRANT UPDATE (category, tool_type, name, make, model, range_text, resolution, drive_size, accuracy, capacity, lift,
  sticker_id, done_by, last_done, expires, prev_expires, status, status_date, status_where, status_reason, notes,
  updated_by_name, deleted_at, deleted_by_name) ON "Cores".tools TO anon, authenticated;
GRANT UPDATE (replaced_at, replaced_by_name) ON "Cores".tool_photos TO anon, authenticated;

CREATE POLICY "tools_select" ON "Cores".tools FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tools_insert" ON "Cores".tools FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tools_update" ON "Cores".tools FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tool_photos_select" ON "Cores".tool_photos FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tool_photos_insert" ON "Cores".tool_photos FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tool_photos_update" ON "Cores".tool_photos FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tool_history_select" ON "Cores".tool_history FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tool_history_insert" ON "Cores".tool_history FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE TRIGGER audit_trg AFTER INSERT OR UPDATE OR DELETE ON "Cores".tools
  FOR EACH ROW EXECUTE FUNCTION "Cores".audit_trigger_fn();
CREATE TRIGGER audit_trg AFTER INSERT OR UPDATE OR DELETE ON "Cores".tool_photos
  FOR EACH ROW EXECUTE FUNCTION "Cores".audit_trigger_fn();
CREATE TRIGGER audit_trg AFTER INSERT OR UPDATE OR DELETE ON "Cores".tool_history
  FOR EACH ROW EXECUTE FUNCTION "Cores".audit_trigger_fn();

-- Private bucket like job-files (the repo and site are public): photos open
-- through short-lived signed links. Images only, up to 30 MB. Insert + select
-- only: photos are never deleted or overwritten from the app.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('tool-photos', 'tool-photos', false, 31457280,
  ARRAY['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "tool_photos_bucket_insert" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'tool-photos');

CREATE POLICY "tool_photos_bucket_select" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'tool-photos');
