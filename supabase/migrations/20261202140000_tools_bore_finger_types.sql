-- Tools tab (Jim, 2026-12-02): two more measuring types. "bore" = bore gauge
-- (Kind: Dial / Digital); "finger" = the shop's name for a tool Jim will
-- rename later (label lives in src/utils/tools.js, so renaming is code only).
ALTER TABLE "Cores".tools DROP CONSTRAINT IF EXISTS tools_tool_type_check;
ALTER TABLE "Cores".tools ADD CONSTRAINT tools_tool_type_check
  CHECK (tool_type IN ('measuring', 'torque', 'bore', 'finger', 'measureOther', 'chain', 'crane', 'rigOther'));
