# Tools tab notes

Code is authoritative. This is the current handoff for the calibrated/inspected Tools tab.

## Production and development

- Production code includes Forklifts (PR #197, merge `cd3c660`, 2026-12-02). Forklift migrations/data/photo imports are already live; earlier notes calling them dev-only were stale. Later real tool imports are documented in the vault and the separate forklift worktree. Do not reload old import manifests over newer user edits.
- Current work: branch `rigging-identifiers`, worktree `/private/tmp/cores-rigging-identifiers`, based on released merge `4bb14950`. Original checkout `~/developer/cores/timesheets` contains unrelated uncommitted bot work; leave it alone.
- Review: http://127.0.0.1:5217/cores-timesheet/#/tools. Require the green DEV banner. Restart with `npm run dev -- --host 127.0.0.1 --port 5217 --strictPort`; ignored environment/dependency links reuse `~/developer/cores/timesheets-tools`.
- **LIVE 2026-12-03:** [PR #198](https://github.com/cores-worldwide/cores-timesheet/pull/198) merged as `4bb14950c86b97c13a786d6785cd50e7c21a8c9f`; [GitHub Pages build/deploy](https://github.com/cores-worldwide/cores-timesheet/actions/runs/47125522151) succeeded. All three production migrations are verified and reminder function **v4 is ACTIVE**, preserving verify_jwt=false and Vault-secret authentication. Jim approved resuming after the initial staging failure. The corrected function staging contains real, hash-matched source files; do not deploy a symlink outside the staging root. Post-release notes are local only, not another deployment.
- Category photo labels from the earlier `category-photo-labels` work (code commit `3922d16`) are now included here at Jim's request: Overall view / Identification plate for rigging and forklifts. Keep the older branch for its separate historical/data-import notes; no additional label release is needed from it.

## Rigging identifiers — dev only (2026-12-03)

- Jim requested and approved dev-first work for two independent fields: **Cores #** (`cores_number`) and **Inspection Tag #** (`inspection_tag_number`). Both are on Add/Edit for chain blocks, cranes and other rigging, and are separate from Serial Number.
- Add/Edit puts Cores # first beside Serial Number and puts Inspection Tag # beside Inspected by. The Rigging/All tools columns use the same grouping/order. Measuring/Forklift forms do not show these fields; search matches either identifier.
- Capacity fields use editable suggestions from previously saved capacity values, matching the Make and Inspected by fields. A new value can be typed and is available after saving.
- Selected status cards have a pale blue fill and pressed state; non-default type filters and non-empty search fields also get a pale blue fill and blue border so applied filters are easy to spot. Status pills remain blue when selected; category tabs retain their selected underline.
- `20261203150000_tools_rigging_identifiers.sql` applied **only to cores-timesheets-dev**: two nullable text columns and targeted column edit grants. No values guessed/backfilled, no existing serials changed, no project-level setting or RLS policy changed. The existing serial uniqueness rule is retained; no extra uniqueness rule was requested for the new fields.
- Validation: existing 16 Tools/draft tests and Vite build pass (existing bundle-size warning). Real dev UI checked all rigging types, editable Capacity suggestions, requested Add/Edit/list field order, save/reload and independent serial preservation, both list columns/searches, category isolation, paired inputs at 390 px, and active status/type/search highlights. One synthetic tool and two history entries/audit rows removed; photos untouched, original 20 tools/history/photos verified unchanged. Private receipt/screenshot in ignored `supabase/.temp/`.
- **Next:** Jim reviews dev, then approves a production plan. No code pushed, PR opened or production schema/function/app changed for these identifiers. Production #198 remains live. No reminder-function change is required for this Add/Edit/list-only change.

## Released features (2026-12-03)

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

Applied to dev (`giwexoouqxioxkjhoxoe`) and, after Jim's release-plan approval, production (`wgjuflwbkmgirhqoqfgp`):

- `20261203090000_tools_seven_day_reminder.sql`: add `reminded_7_for_expires`; preserve `reminded_for_expires` for 30-day/legacy monthly delivery history.
- `20261203130000_tools_unit_system.sql`: nullable Metric/Imperial classification and column edit grant; existing rows untouched.
- `20261203133000_tools_unique_serial.sql`: unique index. It deliberately fails if unresolved duplicates exist.

`tool-reminders` is updated on dev and production; production v4 was verified ACTIVE before the app merge. Dev has no cron schema or migration ledger; no scheduled job or email credentials were added. No RLS policy or project-level setting changed. All three production migrations are recorded by their source versions: verify rather than rerun them. For an approved rollback, revert the PR merge and restore the downloaded v3 source, retaining verify_jwt=false, existing secrets, additive columns and unique index. Private release receipt, corrected staging and rollback source: `supabase/.temp/release/`.

## Verified

- Final live check was read-only, with record-changing requests blocked: published version matched `4bb14950`, status order/labels, Add/Edit Units and editable dropdowns, field order, extra-photo control, equipment photo labels, four-digit date bound and both reminder-preview dates passed. Zero records saved and zero emails sent.

- 14 Tools unit/PDF tests; 2 serial/draft-retry tests; actual reminder handler test with 5 intercepted-network steps; Deno type check; Vite build (existing large-bundle warning).
- Eight simulated-date checks against the deployed dev function, using existing tools: repair excluded and delivery records unchanged. No real send-and-receive test.
- Real dev browser: Add/Edit unit persistence, new dropdown entries available after save/reload, paired rows on desktop and 390 px phone width, extra-photo removal and two extra uploads, corrected reminder preview. Final Make/Model-before-Kind order and renamed card order checked separately.
- Real dev failure injection: discard successful photo-metadata and original-upload responses, retry Save three times; exactly one tool insert, two photos and two photo-history entries. Duplicate Add and Edit rejected. A rolled-back database transaction independently checked the unique index, case/spaces and blank serials.
- Browser keyboard check typed year/month/day into both Add and Edit without manually advancing; forms were not saved.
- Four synthetic originals downloaded and SHA-256 matched byte-for-byte. Both synthetic tools, 4 photo records, 7 history rows, related audit entries and 4 storage objects removed; all other tools/photos/history verified unchanged. Dev returned to its existing 20 tools. Private receipt/screenshots: ignored `supabase/.temp/`.

## Live failed-save incident and release dependency

A read-only incident audit found one serial on four live Standards records; the earliest had two photos and three copies had none. The release preflight later found no remaining non-deleted duplicates, and the production unique index was applied successfully. No tool records were removed by this release. The exact browser transport failure behind `Failed to fetch` was not established. The dev retry fix was tested against lost-response failures; it does not promise the network cannot fail.

- All live records/photos were preserved. Private IDs, serial and comparison: ignored `supabase/.temp/tool-serial-audit.json`.
- Production uniqueness is now enforced. The incident audit found the calibration-tag photo missing; recheck the current record before any later repair/import. Keep all evidence/history intact.
- All reviewed form, status, extra-photo, uniqueness, retry, label and reminder changes are released. Do not refresh dev from production or copy production-only records into dev without Jim's request.

## Usage measurement

Read-only replay of the production loader on 2026-12-03 (snapshot: 34 tools, 33 visible-list photos): 37 Supabase requests, 18,156,668 response bytes (18,126,472 photos), plus 607,871 bytes from GitHub Pages. No Netlify requests. This is a cold-cache response-payload measurement, excluding protocol overhead/browser runtime; later tool additions increase it. About 18.2 GB per 1,000 comparable uncached visits. No photo-loading optimisation was made. Private measurement: `supabase/.temp/tools-load-measurement.json`.

## Internals and remaining work

- Tables: `Cores.tools`, `tool_photos`, `tool_history`; private bucket `tool-photos`. Application deletion is soft; replacements retain old evidence. Originals must remain byte-for-byte untouched; display copies are separate.
- Repair sets expiry to the sent date and preserves the prior date in `prev_expires`; lifecycle/reminder rules live in `src/utils/tools.js` and shared `supabase/functions/tool-reminders/rules.js`. Draft retry orchestration: `src/utils/toolDraft.js`.
- Live reminder cron: `tool-reminders-daily`, 11:00 UTC (7/8 a.m. Atlantic). Auth uses the existing private Vault secret. Do not print secrets or copy them to the repo/vault.
- Photo imports: `scripts/load-tools.mjs <folder>` uses dev by default; live requires explicit approval and `LOAD_TOOLS_PROD=yes-jim-approved ... --prod`. Keep tool data/photos outside tracked files.
- Still open: nightly Drive backup for tool photos; signing tools out to jobs; confirm uncertain historical stickers/make/model from earlier handoff; rename the temporary Finger type when Jim supplies its proper name. Earlier unrelated dev storage leftovers were not touched.
