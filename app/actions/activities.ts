"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { actionUser, can } from "@/lib/auth";
import { db, type Tx } from "@/lib/db";
import { run, formObject, UserError } from "@/lib/action";
import { logActivity, notify } from "@/lib/activity";
import { refreshNextFollowUp, setLeadStatus, statusId } from "@/lib/leads-core";
import { CONNECTED_CALL } from "@/lib/constants";

const dtLocal = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time");
const toTs = async (tx: Tx, v: string) => (await tx`select timestamp(${v.replace("T", " ") + ":00"}) as t`)[0].t as Date;

async function leadFor(tx: Tx, id: string) {
  const [l] = await tx`select l.id, l.client_name, l.assigned_to, s.\`key\` as status_key from leads l join lead_statuses s on s.id = l.status_id where l.id = ${id} and l.deleted_at is null`;
  if (!l) throw new UserError("Lead not found or access denied.");
  return l;
}
const owner = (l: any, me: { employeeId: string }) => l.assigned_to ?? me.employeeId;

/* ---------------- Calls ---------------- */
const callSchema = z.object({
  call_status: z.enum(["connected", "interested", "not_interested", "call_again", "dnd", "invalid_number", "no_answer", "busy", "switched_off"], { errorMap: () => ({ message: "Select the call outcome" }) }),
  called_at: dtLocal.optional(),
  minutes: z.coerce.number().int().min(0).max(600).default(0),
  seconds: z.coerce.number().int().min(0).max(59).default(0),
  remarks: z.string().max(2000).optional(),
  next_follow_up: dtLocal.optional(),
  follow_up_type: z.enum(["call", "whatsapp", "email", "sms", "meeting", "site_visit", "other"]).default("call"),
  lead_status_id: z.coerce.number().int().optional(),
});
export async function logCallAction(leadId: string, fd: FormData) {
  return run(async () => {
    const me = await actionUser("calls.log");
    const v = callSchema.parse(formObject(fd));
    return db(me, async (tx) => {
      const lead = await leadFor(tx, leadId);
      const calledAt = v.called_at ? await toTs(tx, v.called_at) : new Date();
      if (calledAt.getTime() > Date.now() + 5 * 60_000) throw new UserError("Call time cannot be in the future.");
      const nextAt = v.next_follow_up ? await toTs(tx, v.next_follow_up) : null;
      if (nextAt && nextAt.getTime() < Date.now() - 60_000) throw new UserError("Next follow-up must be in the future.");
      const connected = CONNECTED_CALL.includes(v.call_status);
      const c = { id: (await tx`insert into call_logs (lead_id, employee_id, called_at, duration_seconds, call_status, is_connected, remarks, next_follow_up_at)
        values (${leadId}, ${me.employeeId}, ${calledAt}, ${v.minutes * 60 + v.seconds}, ${v.call_status}, ${connected}, ${v.remarks ?? null}, ${nextAt})`).insertId };
      await tx`update leads set last_contact_at = greatest(coalesce(last_contact_at, ${calledAt}), ${calledAt}) where id = ${leadId}`;
      await logActivity(tx, me, { entity: "call", entityId: c.id, leadId, action: "call_logged", description: `Call logged — ${v.call_status.replace(/_/g, " ")}${v.remarks ? `: ${v.remarks}` : ""}`, meta: { duration: v.minutes * 60 + v.seconds } });
      if (nextAt) {
        // a new follow-up supersedes any pending follow-up(s) on the lead
        const old = await tx`select id from follow_ups where lead_id = ${leadId} and status = 'pending'`;
        const f = { id: (await tx`insert into follow_ups (lead_id, employee_id, due_at, follow_up_type, remarks, created_by) values (${leadId}, ${owner(lead, me)}, ${nextAt}, ${v.follow_up_type}, ${v.remarks ?? "Follow-up after call"}, ${me.employeeId})`).insertId };
        if (old.length) await tx`update follow_ups set status = 'rescheduled', outcome = 'Superseded by call follow-up', rescheduled_to = ${f.id} where id in ${tx(old.map((o) => o.id))}`;
        await logActivity(tx, me, { entity: "follow_up", entityId: f.id, leadId, action: "follow_up_scheduled", description: `Follow-up scheduled (${v.follow_up_type.replace("_", " ")})` });
      }
      await refreshNextFollowUp(tx, leadId);
      if (v.lead_status_id) await setLeadStatus(tx, me, leadId, v.lead_status_id, { remarks: v.remarks || "Updated after call" });
      revalidatePath(`/leads/${leadId}`);
      return { id: String(c.id) };
    });
  }, "Call logged");
}

/* ---------------- Follow-ups ---------------- */
const fuSchema = z.object({
  due_at: dtLocal,
  follow_up_type: z.enum(["call", "whatsapp", "email", "sms", "meeting", "site_visit", "other"]).default("call"),
  remarks: z.string().max(2000).optional(),
  employee_id: z.string().uuid().optional(),
});
export async function scheduleFollowUpAction(leadId: string, fd: FormData) {
  return run(async () => {
    const me = await actionUser("followups.manage");
    const v = fuSchema.parse(formObject(fd));
    return db(me, async (tx) => {
      const lead = await leadFor(tx, leadId);
      const due = await toTs(tx, v.due_at);
      if (due.getTime() < Date.now() - 60_000) throw new UserError("Follow-up date must be in the future.");
      const emp = v.employee_id && can(me, "leads.assign") ? v.employee_id : owner(lead, me);
      const f = { id: (await tx`insert into follow_ups (lead_id, employee_id, due_at, follow_up_type, remarks, created_by) values (${leadId}, ${emp}, ${due}, ${v.follow_up_type}, ${v.remarks ?? null}, ${me.employeeId})`).insertId };
      await refreshNextFollowUp(tx, leadId);
      await logActivity(tx, me, { entity: "follow_up", entityId: f.id, leadId, action: "follow_up_scheduled", description: `Follow-up scheduled (${v.follow_up_type.replace("_", " ")})${v.remarks ? `: ${v.remarks}` : ""}` });
      if (emp !== me.employeeId) await notify(tx, [emp], { type: "followup_assigned", title: `New follow-up: ${lead.client_name}`, body: v.remarks, link: `/leads/${leadId}` });
      return { id: String(f.id) };
    });
  }, "Follow-up scheduled");
}

const fuUpdate = z.object({
  action: z.enum(["complete", "reschedule", "cancel", "missed"]),
  outcome: z.string().max(2000).optional(),
  due_at: dtLocal.optional(),
});
export async function updateFollowUpAction(id: number, fd: FormData) {
  return run(async () => {
    const me = await actionUser("followups.manage");
    const v = fuUpdate.parse(formObject(fd));
    return db(me, async (tx) => {
      const [f] = await tx`select * from follow_ups where id = ${id}`;
      if (!f) throw new UserError("Follow-up not found or access denied.");
      if (!["pending", "missed"].includes(f.status)) throw new UserError(`This follow-up is already ${f.status}.`);
      if (v.action === "complete") {
        if (!v.outcome) throw new z.ZodError([{ code: "custom", path: ["outcome"], message: "Describe the outcome" }]);
        await tx`update follow_ups set status = 'completed', completed_at = now(), outcome = ${v.outcome} where id = ${id}`;
        await tx`update leads set last_contact_at = now() where id = ${f.lead_id}`;
        await logActivity(tx, me, { entity: "follow_up", entityId: id, leadId: f.lead_id, action: "follow_up_completed", description: `Follow-up completed: ${v.outcome}` });
      } else if (v.action === "reschedule") {
        if (!v.due_at) throw new z.ZodError([{ code: "custom", path: ["due_at"], message: "Pick the new date and time" }]);
        const due = await toTs(tx, v.due_at);
        if (due.getTime() < Date.now() - 60_000) throw new UserError("New date must be in the future.");
        const n = { id: (await tx`insert into follow_ups (lead_id, employee_id, due_at, follow_up_type, remarks, created_by) values (${f.lead_id}, ${f.employee_id}, ${due}, ${f.follow_up_type}, ${v.outcome ?? f.remarks}, ${me.employeeId})`).insertId };
        await tx`update follow_ups set status = 'rescheduled', rescheduled_to = ${n.id}, outcome = ${v.outcome ?? "Rescheduled"} where id = ${id}`;
        await logActivity(tx, me, { entity: "follow_up", entityId: id, leadId: f.lead_id, action: "follow_up_rescheduled", description: `Follow-up rescheduled${v.outcome ? `: ${v.outcome}` : ""}` });
      } else {
        const st = v.action === "cancel" ? "cancelled" : "missed";
        await tx`update follow_ups set status = ${st}, outcome = ${v.outcome ?? null} where id = ${id}`;
        await logActivity(tx, me, { entity: "follow_up", entityId: id, leadId: f.lead_id, action: `follow_up_${st}`, description: `Follow-up ${st}${v.outcome ? `: ${v.outcome}` : ""}` });
      }
      await refreshNextFollowUp(tx, f.lead_id);
    });
  }, "Follow-up updated");
}

/* ---------------- Meetings ---------------- */
const mtSchema = z.object({
  scheduled_at: dtLocal,
  meeting_type: z.enum(["physical", "online"]).default("physical"),
  location: z.string().max(300).optional(),
  meeting_link: z.string().url("Enter a valid URL").max(500).optional(),
  remarks: z.string().max(2000).optional(),
  employee_id: z.string().uuid().optional(),
}).refine((v) => v.meeting_type === "online" || !!v.location, { path: ["location"], message: "Location is required for physical meetings" });
export async function scheduleMeetingAction(leadId: string, fd: FormData) {
  return run(async () => {
    const me = await actionUser("meetings.manage");
    const v = mtSchema.parse(formObject(fd));
    return db(me, async (tx) => {
      const lead = await leadFor(tx, leadId);
      const at = await toTs(tx, v.scheduled_at);
      if (at.getTime() < Date.now() - 60_000) throw new UserError("Meeting time must be in the future.");
      const emp = v.employee_id && can(me, "leads.assign") ? v.employee_id : owner(lead, me);
      const clash = await tx`select 1 from meetings where employee_id = ${emp} and status in ('scheduled','confirmed') and scheduled_at between ${at} - interval 59 minute and ${at} + interval 59 minute`;
      if (clash.length) throw new UserError("This employee already has a meeting within an hour of that time.");
      const m = { id: (await tx`insert into meetings (lead_id, employee_id, scheduled_at, meeting_type, location, meeting_link, remarks, created_by)
        values (${leadId}, ${emp}, ${at}, ${v.meeting_type}, ${v.location ?? null}, ${v.meeting_link ?? null}, ${v.remarks ?? null}, ${me.employeeId})`).insertId };
      if (!["won", "negotiation", "meeting_completed"].includes(lead.status_key)) await setLeadStatus(tx, me, leadId, await statusId(tx, "meeting_scheduled"));
      await logActivity(tx, me, { entity: "meeting", entityId: m.id, leadId, action: "meeting_scheduled", description: `${v.meeting_type === "online" ? "Online" : "Physical"} meeting scheduled${v.location ? ` at ${v.location}` : ""}` });
      if (emp !== me.employeeId) await notify(tx, [emp], { type: "meeting_scheduled", title: `Meeting scheduled with ${lead.client_name}`, body: v.location ?? v.meeting_link ?? "", link: `/leads/${leadId}` });
      return { id: String(m.id) };
    });
  }, "Meeting scheduled");
}

const mtUpdate = z.object({
  status: z.enum(["scheduled", "confirmed", "completed", "rescheduled", "cancelled", "no_show"]),
  scheduled_at: dtLocal.optional(),
  location: z.string().max(300).optional(),
  outcome: z.string().max(2000).optional(),
});
export async function updateMeetingAction(id: number, fd: FormData) {
  return run(async () => {
    const me = await actionUser("meetings.manage");
    const v = mtUpdate.parse(formObject(fd));
    return db(me, async (tx) => {
      const [m] = await tx`select m.*, l.client_name from meetings m join leads l on l.id = m.lead_id where m.id = ${id}`;
      if (!m) throw new UserError("Meeting not found or access denied.");
      if (["completed", "cancelled", "no_show", "rescheduled"].includes(m.status)) throw new UserError(`This meeting is already closed (${m.status.replace("_", " ")}).`);
      if (v.status === "completed" && !v.outcome) throw new z.ZodError([{ code: "custom", path: ["outcome"], message: "Add the meeting outcome" }]);
      if (v.status === "rescheduled") {
        if (!v.scheduled_at) throw new z.ZodError([{ code: "custom", path: ["scheduled_at"], message: "Pick the new date and time" }]);
        const at = await toTs(tx, v.scheduled_at);
        if (at.getTime() < Date.now() - 60_000) throw new UserError("New time must be in the future.");
        await tx`update meetings set status = 'rescheduled', outcome = ${v.outcome ?? "Rescheduled"} where id = ${id}`;
        await tx`insert into meetings (lead_id, employee_id, scheduled_at, meeting_type, location, meeting_link, remarks, created_by)
          values (${m.lead_id}, ${m.employee_id}, ${at}, ${m.meeting_type}, ${v.location ?? m.location}, ${m.meeting_link}, ${m.remarks}, ${me.employeeId})`;
      } else {
        await tx`update meetings set status = ${v.status}, outcome = coalesce(${v.outcome ?? null}, outcome), location = coalesce(${v.location ?? null}, location),
          completed_at = case when ${v.status} = 'completed' then now() else completed_at end where id = ${id}`;
        if (v.status === "completed") {
          await tx`update leads set last_contact_at = now() where id = ${m.lead_id}`;
          const [l] = await tx`select s.\`key\` from leads l join lead_statuses s on s.id = l.status_id where l.id = ${m.lead_id}`;
          if (!["won", "negotiation"].includes(l.key)) await setLeadStatus(tx, me, m.lead_id, await statusId(tx, "meeting_completed"));
        }
      }
      await logActivity(tx, me, { entity: "meeting", entityId: id, leadId: m.lead_id, action: `meeting_${v.status}`, description: `Meeting ${v.status.replace("_", " ")}${v.outcome ? `: ${v.outcome}` : ""}` });
      if (m.employee_id !== me.employeeId) await notify(tx, [m.employee_id], { type: "meeting_changed", title: `Meeting ${v.status.replace("_", " ")}: ${m.client_name}`, body: v.outcome, link: `/leads/${m.lead_id}` });
    });
  }, "Meeting updated");
}

/* ---------------- Sales ---------------- */
const money = z.preprocess((v) => (v === undefined ? undefined : Number(String(v).replace(/,/g, ""))), z.number({ required_error: "Required", invalid_type_error: "Must be a number" }).nonnegative().max(1e12));
const saleSchema = z.object({
  property_name: z.string().min(2, "Property name is required").max(200),
  property_value: money, deal_amount: money,
  commission: z.preprocess((v) => (v === undefined ? 0 : Number(String(v).replace(/,/g, ""))), z.number().nonnegative().max(1e12)),
  deal_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Deal date is required"),
  payment_status: z.enum(["pending", "partial", "paid", "refunded"]).default("pending"),
  deal_status: z.enum(["pending", "booked", "closed", "cancelled"]).default("booked"),
  employee_id: z.string().uuid().optional(),
  notes: z.string().max(2000).optional(),
});
export async function saveSaleAction(leadId: string, saleId: number | null, fd: FormData) {
  return run(async () => {
    const me = await actionUser("sales.create", "sales.manage");
    const v = saleSchema.parse(formObject(fd));
    if (saleId && !can(me, "sales.manage")) throw new UserError("Only authorised staff can edit recorded deals.");
    return db(me, async (tx) => {
      const lead = await leadFor(tx, leadId);
      const emp = v.employee_id && can(me, "sales.manage") ? v.employee_id : lead.assigned_to ?? me.employeeId;
      const row = { ...v, employee_id: emp };
      let id = saleId;
      if (saleId) await tx`update sales set ${tx(row as any)} where id = ${saleId} and deleted_at is null`;
      else id = (await tx`insert into sales ${tx({ ...row, lead_id: leadId, created_by: me.employeeId } as any)}`).insertId!;
      if (["booked", "closed"].includes(v.deal_status) && lead.status_key !== "won") await setLeadStatus(tx, me, leadId, await statusId(tx, "won"));
      await logActivity(tx, me, { entity: "sale", entityId: id, leadId, action: saleId ? "sale_updated" : "sale_recorded", description: `Deal ${saleId ? "updated" : "recorded"}: ${v.property_name} — ${v.deal_amount.toLocaleString()} (${v.deal_status})` });
      if (!saleId && emp !== me.employeeId) await notify(tx, [emp], { type: "sale", title: `Deal recorded: ${lead.client_name}`, body: v.property_name, link: `/leads/${leadId}` });
      revalidatePath("/sales");
      return { id };
    });
  }, "Deal saved");
}
export async function deleteSaleAction(id: number) {
  return run(async () => {
    const me = await actionUser("sales.manage");
    return db(me, async (tx) => {
      const [s] = await tx`select lead_id, property_name from sales where id = ${id} and deleted_at is null`;
      if (!s) throw new UserError("Deal not found.");
      await tx`update sales set deleted_at = now() where id = ${id}`;
      await logActivity(tx, me, { entity: "sale", entityId: id, leadId: s.lead_id, action: "sale_deleted", description: `Deal deleted: ${s.property_name}` });
    });
  }, "Deal deleted");
}
