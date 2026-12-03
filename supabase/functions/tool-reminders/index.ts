import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"
import { reminderDue, reminderField } from "./rules.js"

// Tools tab reminder email (Jim, 2026-12-01). Called once a day by pg_cron
// ("Cores".check_tool_reminders, production only). Finds tools in use whose
// calibration / inspection expires in exactly 30 or 7 days. Sends ONE email
// listing the due reminders, then records each milestone for that expiry.
// Tools in repair, out for calibration/inspection or retired are excluded.
//
// Who gets it: the TOOL_REMINDER_TO secret (comma-separated addresses). Jim,
// 2026-12-01: only Jim until he says otherwise — not Tracy or Niki yet.
// Without TOOL_REMINDER_TO or RESEND_API_KEY (e.g. on dev) it never sends: it
// returns what it would have sent. {"dry_run": true} does the same anywhere.
// The cron call sends the secret from Vault (see the migration).
//
// rules.js is also used by needsReminder() and the Tools screen.

const APP_URL = "https://cores-worldwide.github.io/cores-timesheet/#/tools"
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const fmt = (s: string | null) => { if (!s) return "—"; const p = s.split("-"); return `${MONTHS[Number(p[1]) - 1]} ${Number(p[2])}, ${p[0]}` }
const INSPECTED = new Set(["chain", "crane", "rigOther", "forklift"])

// Today in Atlantic time, as YYYY-MM-DD.
function todayAtlantic(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Halifax", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
}
function addDays(s: string, n: number): string {
  const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10)
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body, null, 2), { status, headers: { "Content-Type": "application/json" } })
}

Deno.serve(async (req) => {
  let body: any = {}
  try { body = await req.json() } catch { /* empty body */ }
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { db: { schema: "Cores" } })
  // Caller must send the shared secret: the TOOL_REMINDERS_SECRET function
  // secret if set (dev), otherwise the one in Vault (production), checked in
  // the database so it never has to be copied anywhere.
  const given = typeof body.secret === "string" ? body.secret : ""
  const envSecret = Deno.env.get("TOOL_REMINDERS_SECRET")
  let allowed = false
  if (envSecret) allowed = given === envSecret
  else if (given) {
    const { data } = await supabase.rpc("tool_reminders_secret_ok", { p_secret: given })
    allowed = data === true
  }
  if (!allowed) return json({ ok: false, error: "not allowed" }, 401)
  const today = typeof body.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : todayAtlantic()
  const expiryDates = [addDays(today, 30), addDays(today, 7)]

  const { data, error } = await supabase.from("tools")
    .select("id, tool_type, name, make, model, range_text, capacity, sticker_id, done_by, last_done, expires, status, deleted_at, reminded_for_expires, reminded_7_for_expires")
    .eq("status", "active").is("deleted_at", null).in("expires", expiryDates)
    .order("expires")
  if (error) return json({ ok: false, error: error.message }, 500)
  const due = (data || []).map((t: any) => ({ ...t, reminder_days: reminderDue(t, today) }))
    .filter((t: any) => t.reminder_days !== null)
  if (!due.length) return json({ ok: true, today, sent: false, tools: [] })

  const lines = due.map((t: any) => {
    const check = INSPECTED.has(t.tool_type) ? "inspection" : "calibration"
    const size = INSPECTED.has(t.tool_type) ? t.capacity : t.range_text
    const what = [t.make, size].filter(Boolean).join(" ")
    const expiry = `${check} expires in ${t.reminder_days} days (${fmt(t.expires)})`
    return `• ${t.name}${what ? ` (${what})` : ""}${t.sticker_id ? `, S/N ${t.sticker_id}` : ""}\n  ${expiry}` +
      (t.last_done ? `\n  Last ${check === "calibration" ? "calibrated" : "inspected"} ${fmt(t.last_done)}${t.done_by ? ` by ${t.done_by}` : ""}` : "") +
      `\n  ${APP_URL}?tool=${t.id}`
  })
  const subject = due.length === 1
    ? `${due[0].reminder_days}-day ${INSPECTED.has(due[0].tool_type) ? "inspection" : "calibration"} reminder: ${due[0].name}`
    : `${due.length} tools due for calibration or inspection`
  const text = `These tools are due for their 30-day or 7-day reminder:\n\n${lines.join("\n\n")}\n\n` +
    `When you send one out, click "Sent out for calibration" (or inspection) on the tool in the Tools tab. ` +
    `When it comes back, enter the new dates and the reminders start again from the new expiry.\n\n` +
    `Each tool is reminded only 30 days and 7 days before expiry, once at each date. Tools in repair, out, or retired get no reminders.`

  const to = (Deno.env.get("TOOL_REMINDER_TO") || "").split(",").map((s) => s.trim()).filter(Boolean)
  const apiKey = Deno.env.get("RESEND_API_KEY")
  const preview = { today, to_count: to.length, subject, text, tools: due.map((t: any) => ({ id: t.id, name: t.name, expires: t.expires, reminder_days: t.reminder_days })) }
  if (body.dry_run === true || !to.length || !apiKey) return json({ ok: true, sent: false, dry_run: true, ...preview })

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Cores Timesheets <alerts@bluelightgin.com>", to, subject, text }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    return json({ ok: false, error: `Resend send failed (${res.status}): ${detail.slice(0, 200)}` }, 502)
  }
  // Count it on the Traffic Desk like the bot's emails.
  await supabase.rpc("usage_bump", { p_rows: [{ service: "resend", metric: "emails", value: 1, unit: "emails" }] }).then(() => {}, () => {})
  for (const t of due) {
    const { error } = await supabase.from("tools").update({ [reminderField(t.reminder_days)]: t.expires })
      .eq("id", t.id).eq("expires", t.expires).eq("status", "active").is("deleted_at", null)
    if (error) return json({ ok: false, error: "Email sent but reminder record could not be saved: " + error.message }, 500)
  }
  return json({ ok: true, sent: true, ...preview })
})
