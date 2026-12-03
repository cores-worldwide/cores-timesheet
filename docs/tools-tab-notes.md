# Tools tab notes

Code is authoritative. This is the current handoff for the calibrated/inspected Tools tab.

## Production and development

- Production code includes Forklifts (PR #197, merge `cd3c660`, 2026-12-02). Forklift migrations/data/photo imports are already live; earlier notes calling them dev-only were stale. Later real tool imports are documented in the vault and the separate forklift worktree. Do not reload old import manifests over newer user edits.
- Current work: branch `tool-reminders-30-7`, worktree `/private/tmp/cores-tool-reminders-30-7`, based on `cd3c660`. Original checkout `~/developer/cores/timesheets` contains unrelated uncommitted bot work; leave it alone.
- Review: http://127.0.0.1:5216/cores-timesheet/#/tools. Require the green DEV banner. Restart with `npm run dev -- --host 127.0.0.1 --port 5216 --strictPort`; ignored environment/dependency links reuse `~/developer/cores/timesheets-tools`.
- No changes from this branch have been pushed or promoted to production. Merging main publishes GitHub Pages. Jim's dev review and explicit production OK are required.
- Category photo labels from the earlier `category-photo-labels` work (code commit `3922d16`) are now included here at Jim's request: Overall view / Identification plate for rigging and forklifts. Keep the older branch for its separate historical/data-import notes; no additional label release is needed from it.

## Built on dev (2026-12-03)

- Reminder emails exactly **30 and 7 days before expiry**, once at each date; no other-day/overdue catch-up. Repair, out-for-calibration/inspection, retired, deleted and undated tools are excluded. The daily check remains. Recipients are unchanged (Jim only); no email was sent during this work. A labelled simulated-date draft is in Jim's mailbox, respecting his standing no-send rule.
- **Metric / Imperial** saved per tool in both Add and Edit, across all groups. It changes input examples; it does not convert existing readings or guess/backfill a unit system. Existing free-text units are preserved.
- Shared Add/Edit fields: Serial Number first; Type/Units; Make/Model; Kind/Digital-analog when applicable; Range/Reads to; Last calibrated/Expires; Calibrated by after the dates. Date fields use a four-digit year limit so native Chrome entry advances from year to month and then day.
- **Make** and **Calibrated/Inspected by** are editable dropdowns populated from saved tool values in the current database. Type a new value and save the tool to reuse it later. Dev and production options may differ; these are not a separate lookup catalogue.
- **+ Add another photo** in Add Tool accepts multiple extras, lets users remove draft extras, and saves originals through the existing evidence-preserving photo flow.
- Rigging/forklift photos use **Overall view / Identification plate / Inspection tag** in Add and Details. Measuring retains Case closed / Case open / Calibration sticker. Stored slot keys and existing attachments are preserved.
- Summary cards: In service first, Quarantined, Due within a month, Out for calibration/repair, Req's Repair. Filters and status badges use the new wording. Stored lifecycle codes and attention-first tool sorting are unchanged.
- Serial uniqueness: database index on `lower(btrim(sticker_id))`, excluding blank and soft-deleted mistaken entries. Applies across all types, including retired/repair tools. Add/Edit show a useful duplicate error; the database also protects concurrent writes.
- Failed-save recovery: a stable draft UUID prevents another tool insert when Save is retried. Each selected file has stable upload/photo/history IDs; completed files are skipped. A lost response after a committed upload/metadata insert can be resumed without duplicate photos/history. File selections survive an upload failure while the popup stays open.

## Database and function deployment

Applied only to `cores-timesheets-dev` (`giwexoouqxioxkjhoxoe`):

- `20261203090000_tools_seven_day_reminder.sql`: add `reminded_7_for_expires`; preserve `reminded_for_expires` for 30-day/legacy monthly delivery history.
- `20261203130000_tools_unit_system.sql`: nullable Metric/Imperial classification and column edit grant; existing rows untouched.
- `20261203133000_tools_unique_serial.sql`: unique index. It deliberately fails if unresolved duplicates exist.

`tool-reminders` was deployed only to dev. Dev has no cron schema or migration ledger; no scheduled job or email credentials were added. No RLS policy or project-level setting changed. Production still uses the prior one-month reminder function. When approved, apply these additive migrations in order, deploy the production reminder function, then merge the app change and check live read-only. Compare older migration history by name/actual constraints; do not bulk-push mismatched history.

## Verified

- 14 Tools unit/PDF tests; 2 serial/draft-retry tests; actual reminder handler test with 5 intercepted-network steps; Deno type check; Vite build (existing large-bundle warning).
- Eight simulated-date checks against the deployed dev function, using existing tools: repair excluded and delivery records unchanged. No real send-and-receive test.
- Real dev browser: Add/Edit unit persistence, new dropdown entries available after save/reload, paired rows on desktop and 390 px phone width, extra-photo removal and two extra uploads, corrected reminder preview. Final Make/Model-before-Kind order and renamed card order checked separately.
- Real dev failure injection: discard successful photo-metadata and original-upload responses, retry Save three times; exactly one tool insert, two photos and two photo-history entries. Duplicate Add and Edit rejected. A rolled-back database transaction independently checked the unique index, case/spaces and blank serials.
- Browser keyboard check typed year/month/day into both Add and Edit without manually advancing; forms were not saved.
- Four synthetic originals downloaded and SHA-256 matched byte-for-byte. Both synthetic tools, 4 photo records, 7 history rows, related audit entries and 4 storage objects removed; all other tools/photos/history verified unchanged. Dev returned to its existing 20 tools. Private receipt/screenshots: ignored `supabase/.temp/`.

## Live failed-save incident and release dependency

A read-only audit found one serial on four live Standards records. The earliest record has closed/open photo records; three later copies have none. This confirms partial-save retries can leave extra records. The exact browser transport failure behind `Failed to fetch` was not established. The dev retry fix was tested against lost-response failures; it does not promise the network cannot fail.

- All live records/photos were preserved. Private IDs, serial and comparison: ignored `supabase/.temp/tool-serial-audit.json`.
- Before production uniqueness can be applied, re-audit and resolve those duplicates with Jim's approval, preserving the earliest record/photos and history. Prefer reversible soft-deletion of verified empty copies, never deletion of evidence. The missing calibration-tag photo still needs attaching to the retained real record.
- Pending review/release includes the form, status, extra-photo, uniqueness and retry changes above plus the earlier reminder change. Do not refresh dev from production or copy production-only records into dev.

## Usage measurement

Read-only replay of the production loader on 2026-12-03 (snapshot: 34 tools, 33 visible-list photos): 37 Supabase requests, 18,156,668 response bytes (18,126,472 photos), plus 607,871 bytes from GitHub Pages. No Netlify requests. This is a cold-cache response-payload measurement, excluding protocol overhead/browser runtime; later tool additions increase it. About 18.2 GB per 1,000 comparable uncached visits. No photo-loading optimisation was made. Private measurement: `supabase/.temp/tools-load-measurement.json`.

## Internals and remaining work

- Tables: `Cores.tools`, `tool_photos`, `tool_history`; private bucket `tool-photos`. Application deletion is soft; replacements retain old evidence. Originals must remain byte-for-byte untouched; display copies are separate.
- Repair sets expiry to the sent date and preserves the prior date in `prev_expires`; lifecycle/reminder rules live in `src/utils/tools.js` and shared `supabase/functions/tool-reminders/rules.js`. Draft retry orchestration: `src/utils/toolDraft.js`.
- Live reminder cron: `tool-reminders-daily`, 11:00 UTC (7/8 a.m. Atlantic). Auth uses the existing private Vault secret. Do not print secrets or copy them to the repo/vault.
- Photo imports: `scripts/load-tools.mjs <folder>` uses dev by default; live requires explicit approval and `LOAD_TOOLS_PROD=yes-jim-approved ... --prod`. Keep tool data/photos outside tracked files.
- Still open: nightly Drive backup for tool photos; signing tools out to jobs; confirm uncertain historical stickers/make/model from earlier handoff; rename the temporary Finger type when Jim supplies its proper name. Earlier unrelated dev storage leftovers were not touched.
