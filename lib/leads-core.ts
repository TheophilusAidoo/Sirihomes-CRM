import "server-only";
import type { Tx } from "./db";
import { getSettings } from "./db";
import type { SessionUser } from "./auth";
import { logActivity, notify } from "./activity";
import { UserError } from "./action";

export const CLOSED_STATUS = ["won", "lost", "invalid_number", "dnd", "not_interested"];

export async function statusId(tx: Tx, key: string) {
  const [r] = await tx`select id from lead_statuses where \`key\` = ${key}`;
  if (!r) throw new UserError(`Lead status "${key}" is not configured.`);
  return r.id as number;
}

export async function refreshNextFollowUp(tx: Tx, leadId: string) {
  const [r] = await tx`select min(due_at) d from follow_ups where lead_id = ${leadId} and status = 'pending'`;
  await tx`update leads set next_follow_up_at = ${r?.d ?? null} where id = ${leadId}`;
}

/** Change a lead's status with side effects (qualified/won/lost timestamps) + audit log. */
export async function setLeadStatus(tx: Tx, me: SessionUser, leadId: string, newStatusId: number, extra: { remarks?: string; budget?: [number | null, number | null]; timeline?: string } = {}) {
  const [cur] = await tx`select l.id, l.client_name, l.status_id, s.key, s.name from leads l join lead_statuses s on s.id = l.status_id where l.id = ${leadId} and l.deleted_at is null`;
  if (!cur) throw new UserError("Lead not found or you do not have access to it.");
  const [ns] = await tx`select id, \`key\`, name from lead_statuses where id = ${newStatusId}`;
  if (!ns) throw new UserError("Invalid status.");
  if (ns.key === "qualified" && !extra.remarks && cur.key !== "qualified") throw new UserError("Qualification remarks are required to mark a lead as qualified.");
  if (cur.status_id === ns.id && ns.key !== "qualified") return cur;
  await tx`update leads set status_id = ${ns.id},
      qualified_at = case when ${ns.key} = 'qualified' and qualified_at is null then now() else qualified_at end,
      qualified_by = case when ${ns.key} = 'qualified' and qualified_at is null then ${me.employeeId} else qualified_by end,
      qualification_remarks = case when ${ns.key} = 'qualified' then coalesce(${extra.remarks ?? null}, qualification_remarks) else qualification_remarks end,
      budget_min = coalesce(${extra.budget?.[0] ?? null}, budget_min), budget_max = coalesce(${extra.budget?.[1] ?? null}, budget_max),
      buying_timeline = coalesce(${extra.timeline ?? null}, buying_timeline),
      won_at = case when ${ns.key} = 'won' then coalesce(won_at, now()) else won_at end,
      lost_at = case when ${ns.key} = 'lost' then coalesce(lost_at, now()) else lost_at end
    where id = ${leadId}`;
  await logActivity(tx, me, { entity: "lead", entityId: leadId, leadId, action: ns.key === "qualified" ? "qualified" : "status_changed",
    description: `Status changed from ${cur.name} to ${ns.name}${extra.remarks ? ` — ${extra.remarks}` : ""}`, meta: { from: cur.key, to: ns.key } });
  return cur;
}

/** Assign / reassign leads with full history and notifications. */
export async function assignLeads(tx: Tx, me: SessionUser | null, plan: { leadId: string; to: string | null }[], method: string, note?: string) {
  if (!plan.length) return 0;
  const notifyOn = (await getSettings()).notifications?.assignment !== false;
  const byTarget = new Map<string, string[]>();
  let n = 0;
  for (const { leadId, to } of plan) {
    const [cur] = await tx`select id, client_name, assigned_to from leads where id = ${leadId} and deleted_at is null`;
    if (!cur || cur.assigned_to === to) continue;
    await tx`update leads set assigned_to = ${to}, assigned_at = ${to ? new Date() : null} where id = ${leadId}`;
    await tx`insert into lead_assignments (lead_id, from_employee, to_employee, assigned_by, method, note) values (${leadId}, ${cur.assigned_to}, ${to}, ${me?.employeeId ?? null}, ${method}, ${note ?? null})`;
    // open follow-ups & meetings move with the lead
    if (to) {
      await tx`update follow_ups set employee_id = ${to} where lead_id = ${leadId} and status = 'pending'`;
      await tx`update meetings set employee_id = ${to} where lead_id = ${leadId} and status in ('scheduled','confirmed')`;
    }
    const [toName] = to ? await tx`select full_name from employees where id = ${to}` : [{ full_name: "Lead Pool" }];
    await logActivity(tx, me, { entity: "lead", entityId: leadId, leadId, action: cur.assigned_to ? "reassigned" : "assigned", description: `${cur.assigned_to ? "Reassigned" : "Assigned"} to ${toName?.full_name ?? "—"} (${method.replace("_", " ")})`, meta: { from: cur.assigned_to, to, method } });
    if (to && to !== me?.employeeId) byTarget.set(to, [...(byTarget.get(to) ?? []), cur.client_name]);
    if (notifyOn && cur.assigned_to && cur.assigned_to !== me?.employeeId)
      await notify(tx, [cur.assigned_to], { type: "lead_reassigned", title: `Lead reassigned: ${cur.client_name}`, body: `This lead was moved to ${toName?.full_name ?? "the lead pool"}.`, link: "/leads" });
    n++;
  }
  if (notifyOn)
    for (const [emp, names] of byTarget)
      await notify(tx, [emp], { type: "lead_assigned", title: names.length === 1 ? `New lead assigned: ${names[0]}` : `${names.length} new leads assigned to you`,
        body: names.slice(0, 5).join(", ") + (names.length > 5 ? "…" : ""), link: names.length === 1 ? undefined : "/leads?mine=1" });
  return n;
}

/** Distribution plan for automatic assignment. */
export async function distribute(tx: Tx, leadIds: string[], method: "round_robin" | "equal" | "availability", employeeIds?: string[]) {
  let cands = await tx`
    select e.id, e.full_name, e.is_available,
      exists (select 1 from attendance a where a.employee_id = e.id and a.work_date = current_date and a.check_in_at is not null and a.check_out_at is null) as present,
      exists (select 1 from leave_requests lr where lr.employee_id = e.id and lr.status = 'approved' and current_date between lr.start_date and lr.end_date) as on_leave,
      (select count(*) from leads l join lead_statuses s on s.id = l.status_id where l.assigned_to = e.id and l.deleted_at is null and s.key not in ${tx(CLOSED_STATUS)}) as open_load
    from employees e join user_roles u on u.employee_id = e.id
    where e.deleted_at is null and e.status = 'active' and u.is_active
      and exists (select 1 from role_permissions rp where rp.role_id = u.role_id and rp.permission_key = 'leads.view_own')
      ${employeeIds?.length ? tx`and e.id in ${tx(employeeIds)}` : tx``}
    order by e.id`;
  if (method === "availability") cands = cands.filter((c) => c.is_available && c.present && !c.on_leave) as any;
  else cands = cands.filter((c) => !c.on_leave) as any;
  if (!cands.length) throw new UserError(method === "availability" ? "No available agents are checked in right now." : "No eligible sales agents found.");
  const plan: { leadId: string; to: string }[] = [];
  if (method === "round_robin") {
    const s = await getSettings();
    const ptr = s.assignment?.rr_pointer as string | null;
    let i = Math.max(0, cands.findIndex((c) => c.id === ptr) + 1) % cands.length;
    for (const id of leadIds) { plan.push({ leadId: id, to: cands[i].id }); i = (i + 1) % cands.length; }
    const lastTo = plan.at(-1)?.to ?? ptr;
    await tx`update system_settings set value = json_set(value, '$.rr_pointer', ${lastTo ?? null}) where \`key\` = 'assignment'`;
  } else {
    const load = new Map(cands.map((c) => [c.id as string, c.open_load as number]));
    for (const id of leadIds) {
      const [to] = [...load.entries()].sort((a, b) => a[1] - b[1])[0];
      plan.push({ leadId: id, to }); load.set(to, load.get(to)! + 1);
    }
  }
  return plan;
}
