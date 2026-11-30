import "server-only";
import { dbSystem, getSettings } from "./db";
import { notify } from "./activity";
import { refreshNextFollowUp } from "./leads-core";

let last = 0;
/**
 * Generates due / overdue / upcoming-meeting notifications and flags missed follow-ups.
 * Idempotent (dedupe keys). Called from the app layout (throttled) and /api/cron/reminders.
 */
export async function runReminders(force = false) {
  if (!force && Date.now() - last < 5 * 60_000) return null;
  last = Date.now();
  const s = await getSettings();
  const cfg = s.notifications ?? {};
  return dbSystem(async (tx) => {
    let created = 0;
    if (cfg.followup_due !== false) {
      const due = await tx`select f.id, f.employee_id, date_format(f.due_at, '%h:%i %p') as due_txt, l.client_name, l.id lead_id from follow_ups f join leads l on l.id = f.lead_id and l.deleted_at is null
        where f.status = 'pending' and f.due_at >= now() and f.due_at < (current_date + interval 1 day)`;
      for (const f of due) { await notify(tx, [f.employee_id], { type: "followup_due", title: `Follow-up due today: ${f.client_name}`, body: `Scheduled for ${f.due_txt} today`, link: `/leads/${f.lead_id}`, dedupeKey: `fu-due-${f.id}` }); created++; }
    }
    if (cfg.followup_overdue !== false) {
      const od = await tx`select f.id, f.employee_id, l.client_name, l.id lead_id, e.manager_id from follow_ups f join leads l on l.id = f.lead_id and l.deleted_at is null
        join employees e on e.id = f.employee_id where f.status = 'pending' and f.due_at < now()`;
      for (const f of od) { await notify(tx, [f.employee_id], { type: "followup_overdue", title: `Overdue follow-up: ${f.client_name}`, body: "This follow-up is past its due time.", link: `/follow-ups?tab=overdue`, dedupeKey: `fu-od-${f.id}` }); created++; }
    }
    const mins = Number(cfg.meeting_reminder_minutes ?? 60);
    const mt = await tx`select m.id, m.employee_id, m.scheduled_at, l.client_name, l.id lead_id from meetings m join leads l on l.id = m.lead_id and l.deleted_at is null
      where m.status in ('scheduled','confirmed') and m.scheduled_at between now() and now() + interval ${mins} minute`;
    for (const m of mt) { await notify(tx, [m.employee_id], { type: "meeting_upcoming", title: `Upcoming meeting with ${m.client_name}`, body: `Starts within ${mins} minutes`, link: `/leads/${m.lead_id}`, dedupeKey: `mtg-${m.id}` }); created++; }
    // auto-flag missed follow-ups (pending and overdue beyond the grace period)
    const hrs = Number(cfg.missed_after_hours ?? 24);
    const missed = hrs > 0 ? await tx`select id, lead_id from follow_ups where status = 'pending' and due_at < now() - interval ${hrs} hour for update` : [];
    if (missed.length) await tx`update follow_ups set status = 'missed' where id in ${tx(missed.map((m) => m.id))}`;
    for (const m of missed)
      await tx`insert into activity_logs (entity, entity_id, lead_id, action, description) values ('follow_up', ${String(m.id)}, ${m.lead_id}, 'missed', 'Follow-up automatically marked as missed')`;
    if (missed.length)
      for (const id of new Set(missed.map((m) => m.lead_id as string))) await refreshNextFollowUp(tx, id);
    return { notifications: created, missed: missed.length };
  });
}
