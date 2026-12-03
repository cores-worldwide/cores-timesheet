// Shared by the mailer and Tools screen. Dates are Atlantic calendar dates.
export const REMINDER_DAYS = [30, 7]
export const reminderField = (days) => days === 30 ? 'reminded_for_expires' : 'reminded_7_for_expires'

export function reminderSchedule(tool) {
  if (tool.deleted_at || tool.status !== 'active' || !tool.expires) return []
  return REMINDER_DAYS.map((days) => {
    const date = new Date(tool.expires + 'T12:00:00Z')
    date.setUTCDate(date.getUTCDate() - days)
    return { days, date: date.toISOString().slice(0, 10), sent: tool[reminderField(days)] === tool.expires }
  })
}

export function reminderDue(tool, today) {
  return reminderSchedule(tool).find((reminder) => reminder.date === today && !reminder.sent)?.days ?? null
}
