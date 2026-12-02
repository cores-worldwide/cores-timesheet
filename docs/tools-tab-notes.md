# Tools tab notes

Office tab for calibrated and inspected tools (top bar, next to Admin). Built 2026-12-01/02 with Jim. This file is the handoff for any agent continuing the work. Code is the authority; this explains state and decisions.

## Where things are (as of 2026-12-02)

- **Live on production:** PR #192 (the tab, tables, bucket, reminder email) and PR #193 (column heading "Serial Number").
- **Open PR #194, branch `quarantined-wording`:** wording changes. Not merged.
- **Branch `tools-kind`** (pushed, no PR yet) is built on `quarantined-wording` and contains everything from #194 plus the later changes below. **Tested on dev only. Jim has not approved it for production.** Ship #194 and `tools-kind` together: open a PR for `tools-kind`, or retarget #194 to it.
- Work happened in the worktree `~/developer/cores/timesheets-tools`. The main checkout `~/developer/cores/timesheets` is on an older branch and holds uncommitted bot edits that aren't ours. Don't touch them.

### On `tools-kind`, not live yet

1. Expired tools say **Quarantined** instead of Overdue: status pill, count card, PDF.
2. The edit and add forms have separate **Make**, **Model** and **Serial Number** boxes. The list and PDF have separate Make and Model columns. Subtitles, Needs-action text and the reminder email say "S/N" instead of "ID".
3. **No typed tool name** for most types. Type comes first, then **Kind**; the name is built and stored in `name`:
   - Micrometer: Outside / Inside / Depth, plus a **Digital / analog** dropdown, e.g. "Outside micrometer, digital"
   - Torque wrench: Click / Dial / Digital
   - Chain block: Manual / Electric
   - Bore gauge (new type): Dial / Digital
   - "Finger fucker" (new type, Jim's shop name for now; he'll rename it later): no Kind box, the name is the type
   - Crane, Other measuring and Other rigging keep a typed **Description**
   - The Add screen's Measuring/Rigging choice is called **Group**. Type is a dropdown there too.
4. **+ Add certification** accepts PDF, Word, Excel, CSV, text or a photo. A file that isn't a photo shows as a card that opens the original in a new tab.
5. The **Needs action** box is removed from the Tools list. The PDF still has its Needs action section; Jim hasn't said to remove it.
6. The "Calibrated by" and "Inspected by" boxes have no example text. Jim said "e.g. Land & Sea" looked already filled in.

### Migrations on `tools-kind` (all applied to dev, NONE to production yet)

- `20261202120000_tools_kind_readout.sql`: adds `kind` and `readout`, fills them from existing names, and rebuilds `name`. On production this renames the 23 live tools. "Inside micrometer set" becomes "Inside micrometer, analog". Micrometers without "digital" in the name become analog. The CDI wrench becomes Click; the chain block becomes Manual.
- `20261202130000_tool_photos_cert_files.sql`: the bucket accepts PDF, Word, Excel, CSV and text.
- `20261202140000_tools_bore_finger_types.sql`: widens the `tool_type` check to include `bore` and `finger`.

### Release order (Jim's rule: his OK first)

1. Get Jim's OK, after he has checked dev in the local app (green banner): `npm run dev` in the worktree, then open `#/tools`.
2. Apply the three migrations to production in timestamp order.
3. Merge the PR(s). Pushing to main publishes GitHub Pages.
4. Redeploy `tool-reminders` to production (`supabase functions deploy tool-reminders --project-ref wgjuflwbkmgirhqoqfgp --no-verify-jwt`). The email wording changed (S/N).
5. One read-only live check: the site's `version.json` matches the merge commit, the tool count and names look right, and no test rows exist.

## How it works

- **Tables (schema "Cores"):** `tools`, `tool_photos`, `tool_history`, plus the private bucket `tool-photos`.
  - Anon can select and insert. Update is limited to specific columns.
  - Nothing can be deleted. "Delete (added by mistake)" sets `deleted_at`.
  - A replaced photo or file sets `replaced_at`; the old one is kept.
  - Every table has the audit trigger.
- **Photos are evidence.** The original is stored byte for byte as `<tool>/<uuid>-original.<ext>`. A display copy of at most 1600 px is stored beside it as `-display.jpg`. Never re-encode or strip originals.
- **Rules** live in `src/utils/tools.js`: types, kinds, `buildName`, `statusOf`, `needsReminder`. It's shared with the PDF (`src/utils/toolsPdf.js`) and the tests (`npm run test:tools`, 8 checks).
  - Statuses: in date, due within 31 days, quarantined (expired), no expiry date, out for calibration/inspection, in repair, retired.
  - Sending a tool for repair sets its expiry to that day and keeps the old date in `prev_expires`.
- **Types** are defined in code (`TYPES` in `src/utils/tools.js`). The database only has a check constraint listing the allowed `tool_type` keys. Adding a type means a code change plus a migration that widens the check.
- **Reminder email:**
  - The `tool-reminders` edge function runs daily from pg_cron `tool-reminders-daily` at 11:00 UTC. That job exists on production only.
  - It emails tools that expire within a month, once per expiry date (`reminded_for_expires`).
  - Recipients come from the `TOOL_REMINDER_TO` secret, which is **Jim only**. Jim said never to email Tracy or Niki until he says so.
  - The shared secret lives only in Vault (`tool_reminders_secret`) and is checked in the database by `Cores.tool_reminders_secret_ok`.
  - Dev has no cron and no email key, so on dev the function only previews.
- **Loading tools from photos:** `scripts/load-tools.mjs <folder>` loads dev by default. Live needs `LOAD_TOOLS_PROD=yes-jim-approved … --prod`.
  - The folder holds `tools.json`, `originals/` and an optional `display/`. It stays outside the repo because the repo is public.
  - Folders used so far: `~/developer/cores/tool-photos-2026-12-01` (18 micrometers), `…-2026-12-02` (torque wrench and chain block), `…-2026-12-02b` (3 micrometers).

## Live data notes (production, 23 tools)

- 2 quarantined (old green stickers), 2 in repair (the Asimeto 6–7 in; the M&W 3–8 in inside set, which has a red QUARANTINE tag, reason unknown), and 2 with no expiry date (a SIM 6–7 in and S/N 111038016; no sticker seen).
- To check with Jim: the 7–8 in Asimeto sticker says due 2029; the chain block's make and model (JET L-90) were read from a worn plate; the chain block's serial is its inspection tag Y015668 (Jim's choice).
- One real reminder was sent to Jim on 2026-12-02. Receipt wasn't confirmed by the agent.

## Open items

- `tool-photos` isn't in the nightly Google Drive backup.
- Signing tools out to jobs. Planned as its own table (tool_id, job_id, person, out/in).
- Serial-number uniqueness isn't enforced. It was offered to Jim; he hasn't decided.
- Rename "Finger fucker" when Jim gives the proper name. That's one label in `TYPES`.
- About 8 small test files are left in dev's `tool-photos` storage. Deleting them needs the storage API with dev's service key, which the agent's permissions blocked.
