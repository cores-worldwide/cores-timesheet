-- Tools tab (Jim, 2026-12-02): forklift is inspected rigging, with
-- Kind: Electric / Propane / Diesel. Specs use existing capacity/lift columns.
ALTER TABLE "Cores".tools DROP CONSTRAINT IF EXISTS tools_tool_type_check;
ALTER TABLE "Cores".tools ADD CONSTRAINT tools_tool_type_check
  CHECK (tool_type IN ('measuring', 'torque', 'bore', 'finger', 'measureOther', 'chain', 'crane', 'forklift', 'rigOther'));
