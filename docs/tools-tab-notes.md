# Tools tab notes

Office tab for calibrated and inspected tools (top bar, next to Admin). Built 2026-12-01/02 with Jim. This file is the handoff for any agent continuing the work. Code is the authority; this explains state and decisions.

## Reminder change — dev only (2026-12-03)

- Jim requested email **exactly 30 and 7 days before expiry**, once at each milestone, with none for units in repair. He approved dev testing. The daily check remains; no catch-up/overdue emails. Out-for-calibration/inspection, retired, deleted and undated units are also excluded. Recipients are unchanged.
- Branch `tool-reminders-30-7`, worktree `/private/tmp/cores-tool-reminders-30-7`, based on production merge `cd3c660`. Separate pending category-photo-label work was not included. Local dev: http://127.0.0.1:5216/cores-timesheet/#/tools (green DEV banner required).
- Migration `20261203090000_tools_seven_day_reminder.sql` applied **only to cores-timesheets-dev** (`giwexoouqxioxkjhoxoe`). It adds `reminded_7_for_expires`; `reminded_for_expires` retains the 30-day/legacy monthly delivery record. No RLS or project setting changed. This dev database has no migration ledger or cron schema; no scheduled job was added.
- `tool-reminders` deployed **only to dev**. Its `rules.js` is shared with the Tools screen to keep dates/exclusions consistent. Details show both reminder dates and sent states. Forklift email wording uses inspection.
- Validation: 12 Tools tests, the actual edge handler test (5 steps with all delivery/database requests intercepted), Deno type check and Vite build pass (existing bundle-size warning). `node scripts/test-tool-reminders-dev.mjs` passed 8 simulated-date checks against the deployed dev function and the existing 20 tools; repair excluded and database/delivery records unchanged. No synthetic database rows were created and no email was sent. Browser control timed out before the dev page opened, so visual UI review remains for Jim.
- A test email preview was saved as a draft addressed only to Jim, following his standing rule that he clicks Send. This is a content preview, **not a real send-and-receive test**. The simulated date is labelled in the draft. Private generated preview: ignored `supabase/.temp/reminder-email-preview.txt`.
- **Next:** Jim reviews dev and the draft. No code pushed, PR opened, production migration, function deployment or Pages release. Pushing/merging main publishes GitHub Pages and requires Jim's explicit OK. After approval: apply the additive production migration, deploy the production function, merge the app change, then a read-only live check. Retain both reminder columns on rollback; restore the previous function/app if needed.

## Where things are (as of 2026-12-02, end of day)

All of it is **live on production**: PR #192 (the tab), #193 (Serial Number heading), #194 and #195 (Quarantined; Make / Model / Serial Number; Type + Kind + Digital/analog; Bore gauge and "Finger fucker" types; + Add certification for PDF/Word/Excel/photo; Needs action box removed from the list; Type dropdown on Add; no example text in Calibrated/Inspected by). Production has migrations up to `20261202140000_tools_bore_finger_types`, and `tool-reminders` was redeployed after #195.

- The 23 live tools were renamed by the Kind migration: 9 "Outside micrometer, digital", 6 "Outside micrometer, analog", 3 "Depth micrometer, analog", 3 "Inside micrometer, analog" (they were "Inside micrometer set"), 1 "Click torque wrench" and 1 "Manual chain block".
- The status report PDF still has its Needs action section. Jim hasn't said to remove it.
- Merging #195 didn't start the Pages deploy on its own. It was started by hand (`gh workflow run "Deploy to GitHub Pages" --ref main`). If a merge doesn't publish, check `version.json` against the merge commit.
- Development happened in the worktree `~/developer/cores/timesheets-tools`. The main checkout `~/developer/cores/timesheets` is on an older branch and holds uncommitted bot edits that aren't ours. Don't touch them.
- Releases follow Jim's rule: dev first, then his OK, then production migration, merge, and functions, then one read-only live check.

## Forklifts — release prepared, still dev only (2026-12-02)

- Jim requested production release and comparison of new dev data. Preflight found **2 new forklifts, 9 photo records (18 originals/display objects), and 6 history entries** to add. No extra history or photos on matching existing tools. Production's 5 tools absent from dev and 3 newer make corrections must be preserved; no existing production record will be overwritten. Current dev serials, expiry dates and edited capacity will be used, rather than the older import manifests. The Toyota's entered expiry is past, so it will remain Quarantined.
- Prepared private release files in ignored `supabase/.temp/forklift-release/`: comparison/snapshots, hash-verified storage downloads, two-migration transaction with ledger entries, guarded uploader, atomic data import, rollback, and PR description. Upload guard stops if either database's Tools data changes after comparison. Nothing has been pushed or applied to production. Await the final approval of the concrete deploy plan required by the deploy skill.
- Production's prior tools migrations are recorded under server-generated versions with matching names; verify by name and constraint definitions. Apply only the two forklift migrations, not a bulk `db push`. Rollback: revert the app merge and hide the two imported tools (private `rollback-data.sql`); retain evidence/photos and the compatible widened checks. No function or project-level setting change is needed.

- Branch `add-forklift-tool`, from `origin/main` at `cb54a17`; worktree `/private/tmp/cores-timesheets-forklift`. The original checkout and its uncommitted bot edits were left untouched.
- Adds a separate **Forklifts** section beside **Measuring** and **Rigging** (Jim's follow-up), still inspected, with **Kind: Electric / Propane / Diesel**, **Capacity** and **Lift height**. Names are built automatically, e.g. "Propane forklift". Add defaults, group switching, type filters and sorting use the three groups. `scripts/load-tools.mjs` now gets categories from the shared type definitions.
- `20261202150000_tools_forklift_type.sql` widens `tools_tool_type_check`, keeping all existing types. `20261202160000_tools_forklift_group.sql` widens `tools_category_check` and moves existing forklifts into their own group. Both applied in transactions to **dev only** (`cores-timesheets-dev`); production still has neither change. Dev uses direct SQL and has no `supabase_migrations.schema_migrations` ledger.
- Verified: `npm run test:tools` (10 passing checks, including all three forklift names, inspection/spec metadata and sorting across three groups); `npm run build` (passes, existing large-bundle warning); loader syntax check; real local UI save/reload of a synthetic Propane forklift, retained specs/inspection dates and history. The synthetic tool, its history and audit rows were physically removed from dev; SQL counts were zero and a fresh UI reload confirmed removal. Later UI checks with the green DEV banner confirmed Yale/Toyota in Forklifts, neither in Rigging, correct Add defaults and group switching at desktop and 390 px phone width, with no dialog content overflow. Real photo imports below remain for Jim's review.
- Review: [local Tools tab](http://127.0.0.1:5215/cores-timesheet/#/tools). Restart from this worktree with `npm run dev -- --host 127.0.0.1 --port 5215 --strictPort`; require the green DEV banner. Local dev environment and dependencies are reused from `~/developer/cores/timesheets-tools` through ignored links. If the temporary worktree is removed, recreate it from `add-forklift-tool` and restore those local links.
- **Stop here until Jim approves production.** No push, PR, merge, production migration or deployment performed. After approval: push branch/prepare PR, apply the two migrations above in timestamp order to production, then merge (publishes GitHub Pages) and do one read-only live check. Real forklift data/photo loading to production also requires Jim's approval. No edge-function change is needed.
- **Yale photo follow-up (dev only):** Jim supplied `Downloads/IMG_6793.JPG` through `IMG_6796.JPG`. A real Yale forklift preview, distinct from the removed synthetic test, is saved on dev with all four photos. [Open its dev record](http://127.0.0.1:5215/cores-timesheet/#/tools?tool=16f8c623-349f-49df-95c8-3484e0267f73). All four uploaded originals were downloaded again and their SHA-256 hashes matched the supplied files; all four display images loaded in the local app. Serial and inspection dates were initially left blank because the plate/sticker needed confirmation; serial and expiry have since been entered directly on dev and were preserved. The original private manifest still holds blank fields: do not overwrite subsequent dev edits from it. Private manifest, dev-only loader and untouched source copies are in the ignored worktree folder `supabase/.temp/yale-forklift-2026-12-02/`; keep them out of commits. No Yale data or photos have been loaded to production.
- **Toyota photo follow-up (dev only):** Jim supplied `Downloads/IMG_6797.JPG` through `IMG_6801.JPG`. [Open its dev record](http://127.0.0.1:5215/cores-timesheet/#/tools?tool=ef08a620-7d92-4fe1-b003-26d97dcf6ed9). All five originals were uploaded, downloaded and SHA-256 verified; all five display images loaded after a fresh local app reload. Capacity retains both load-centre ratings from the plate. Dates are blank pending the meaning of the tag's October 2026 punch (inspection done or due). Private manifest, dev-only loader and source copies are in ignored `supabase/.temp/next-forklift-2026-12-02/`. Neither data nor photos have been loaded to production.

## How it works

- **Tables (schema "Cores"):** `tools`, `tool_photos`, `tool_history`, plus the private bucket `tool-photos`.
  - Anon can select and insert. Update is limited to specific columns.
  - Nothing can be deleted. "Delete (added by mistake)" sets `deleted_at`.
  - A replaced photo or file sets `replaced_at`; the old one is kept.
  - Every table has the audit trigger.
- **Photos are evidence.** The original is stored byte for byte as `<tool>/<uuid>-original.<ext>`. A display copy of at most 1600 px is stored beside it as `-display.jpg`. Never re-encode or strip originals.
- **Rules** live in `src/utils/tools.js`: types, kinds, `buildName`, `statusOf`, `needsReminder`. It's shared with the PDF (`src/utils/toolsPdf.js`) and the tests (`npm run test:tools`, 10 checks on this branch).
  - Statuses: in date, due within 31 days, quarantined (expired), no expiry date, out for calibration/inspection, in repair, retired.
  - Sending a tool for repair sets its expiry to that day and keeps the old date in `prev_expires`.
- **Types** are defined in code (`TYPES` in `src/utils/tools.js`). The database only has a check constraint listing the allowed `tool_type` keys. Adding a type means a code change plus a migration that widens the check.
- **Reminder email:**
  - The following describes the current production behaviour; the 30/7-day change above is dev-only.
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
