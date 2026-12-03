BEGIN;

ALTER TABLE "Cores".tools DROP CONSTRAINT tools_tool_type_check;
ALTER TABLE "Cores".tools ADD CONSTRAINT tools_tool_type_check
  CHECK (tool_type IN ('measuring', 'torque', 'bore', 'finger', 'measureOther', 'chain', 'crane', 'forklift', 'rigOther', 'electricHoist'));
ALTER TABLE "Cores".tools ADD COLUMN jib_tool_id uuid REFERENCES "Cores".tools(id);
ALTER TABLE "Cores".tools ADD CONSTRAINT tools_hoist_link_check
  CHECK (jib_tool_id IS NULL OR (tool_type = 'electricHoist' AND jib_tool_id <> id));
GRANT UPDATE (jib_tool_id) ON "Cores".tools TO anon, authenticated;

CREATE FUNCTION "Cores".undo_tool_repair(p_tool_id uuid, p_updated_at timestamptz, p_actor text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  prior jsonb;
  recorded jsonb;
BEGIN
  SELECT old_data, new_data INTO prior, recorded
  FROM "Cores".audit_log
  WHERE table_name = 'tools' AND record_id = p_tool_id::text AND action = 'UPDATE'
    AND new_data->>'status' = 'repair' AND old_data->>'status' IN ('active', 'cal')
  ORDER BY id DESC LIMIT 1;
  IF prior IS NULL THEN
    RAISE EXCEPTION 'The prior tool status could not be verified.';
  END IF;
  UPDATE "Cores".tools SET
    status = prior->>'status',
    status_date = (prior->>'status_date')::date,
    status_where = prior->>'status_where',
    status_reason = prior->>'status_reason',
    expires = (prior->>'expires')::date,
    prev_expires = (prior->>'prev_expires')::date,
    updated_by_name = p_actor
  WHERE id = p_tool_id AND status = 'repair' AND deleted_at IS NULL AND updated_at = p_updated_at
    AND status_date IS NOT DISTINCT FROM (recorded->>'status_date')::date
    AND expires IS NOT DISTINCT FROM (recorded->>'expires')::date
    AND prev_expires IS NOT DISTINCT FROM (recorded->>'prev_expires')::date;
  IF NOT FOUND THEN RAISE EXCEPTION 'The repair details have changed. Refresh the tool before undoing.'; END IF;
  INSERT INTO "Cores".tool_history (tool_id, event_date, what, entered_by_name)
  VALUES (p_tool_id, CURRENT_DATE, 'Undid mistaken repair status and restored the previous expiry', p_actor);
END;
$$;
REVOKE ALL ON FUNCTION "Cores".undo_tool_repair(uuid,timestamptz,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION "Cores".undo_tool_repair(uuid,timestamptz,text) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
