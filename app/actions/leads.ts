"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { actionUser, can, type SessionUser } from "@/lib/auth";
import { db, getSettings, type Tx } from "@/lib/db";
import { run, formObject, UserError } from "@/lib/action";
import { logActivity, diff, notify } from "@/lib/activity";
import { normalizePhone } from "@/lib/utils";
import { assignLeads, distribute, setLeadStatus, statusId, refreshNextFollowUp } from "@/lib/leads-core";
import { getLookups } from "@/lib/lookups";
import { parseLeadImportFile } from "@/lib/import-leads";
import { randomUUID } from "crypto";

const optNum = z.preprocess((v) => (v === undefined || v === "" ? undefined : Number(String(v).replace(/,/g, ""))), z.number({ invalid_type_error: "Must be a number" }).nonnegative().max(1e12).optional());
const optInt = z.preprocess((v) => (v === undefined || v === "" ? undefined : Number(v)), z.number().int().optional());
const phoneRe = /^\+?[0-9 ()\-]{6,20}$/;

const leadSchema = z.object({
  client_name: z.string({ required_error: "Client name is required" }).min(2, "Client name is required").max(120),
  country: z.string().max(80).optional(),
  phone: z.string({ required_error: "Phone number is required" }).regex(phoneRe, "Enter a valid phone number"),
  alt_phone: z.string().regex(phoneRe, "Enter a valid phone number").optional(),
  email: z.string().email("Enter a valid email").max(160).optional(),
  address: z.string().max(300).optional(),
  nationality: z.string().max(80).optional(),
  preferred_contact: z.enum(["phone", "whatsapp", "email", "sms"]).optional(),
  interested_property: z.string().max(160).optional(),
  property_type_id: optInt,
  preferred_location: z.string().max(160).optional(),
  budget_min: optNum, budget_max: optNum,
  bedrooms: z.string().max(10).optional(),
  purpose: z.enum(["investment", "personal"]).optional(),
  buying_timeline: z.enum(["immediately", "1_month", "3_months", "6_months", "12_months", "exploring"]).optional(),
  source_id: optInt,
  status_id: optInt,
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  assigned_to: z.string().uuid().optional(),
  notes: z.string().max(4000).optional(),
  next_follow_up: z.string().optional(), // datetime-local, creates a follow-up
}).refine((v) => v.budget_min == null || v.budget_max == null || v.budget_max >= v.budget_min, { path: ["budget_max"], message: "Max budget must be ≥ min budget" });

async function customData(fd: FormData) {
  const { customFields } = await getLookups();
  const data: Record<string, string> = {};
  for (const f of customFields) {
    const v = String(fd.get(`cf_${f.key}`) ?? "").trim();
    if (f.is_required && !v) throw new z.ZodError([{ code: "custom", path: [`cf_${f.key}`], message: `${f.label} is required` }]);
    if (v && f.field_type === "number" && isNaN(Number(v))) throw new z.ZodError([{ code: "custom", path: [`cf_${f.key}`], message: "Must be a number" }]);
    if (v) data[f.key] = v;
  }
  return data;
}

const localTs = (tx: Tx, v: string) => tx`select timestamp(${v.replace("T", " ") + ":00"}) as t`.then((r) => r[0].t as Date);

export async function createLeadAction(fd: FormData) {
  return run(async () => {
    const me = await actionUser("leads.create");
    const v = leadSchema.parse(formObject(fd));
    const cdata = await customData(fd);
    const s = await getSettings();
    return db(me, async (tx) => {
      const phoneN = normalizePhone(v.phone);
      const dupe = await tx`select id, lead_code from leads where phone_normalized = ${phoneN} and deleted_at is null`;
      if (dupe.length) throw new UserError(`Duplicate: this phone number already belongs to lead ${dupe[0].lead_code}.`);
      let assigned: string | null = v.assigned_to ?? null;
      if (assigned && !can(me, "leads.assign") && assigned !== me.employeeId) assigned = me.employeeId;
      if (!assigned && !can(me, "leads.assign")) assigned = me.employeeId; // agents own the leads they add
      const status = v.status_id ?? (await statusId(tx, "fresh"));
      const { next_follow_up, ...f } = v;
      await tx`update sequences set value = last_insert_id(value + 1) where name = 'lead_code'`;
      const [{ n }] = await tx`select last_insert_id() n`;
      const lead = { id: randomUUID(), client_name: f.client_name };
      await tx`insert into leads ${tx({ ...f, id: lead.id, lead_code: `TLP-${n}`, assigned_to: null, status_id: status, phone_normalized: phoneN, created_by: me.employeeId, custom_data: tx.json(cdata) } as any)}`;
      await logActivity(tx, me, { entity: "lead", entityId: lead.id, leadId: lead.id, action: "created", description: "Lead created" });
      if (!assigned && s.assignment?.auto_assign_new) {
        const plan = await distribute(tx, [lead.id], s.assignment.method ?? "round_robin").catch(() => []);
        await assignLeads(tx, me, plan, "auto");
      } else if (assigned) await assignLeads(tx, me, [{ leadId: lead.id, to: assigned }], "manual");
      if (next_follow_up) {
        const [cur] = await tx`select assigned_to from leads where id = ${lead.id}`;
        await tx`insert into follow_ups (lead_id, employee_id, due_at, follow_up_type, remarks, created_by) values (${lead.id}, ${cur.assigned_to ?? me.employeeId}, ${await localTs(tx, next_follow_up)}, 'call', 'Initial follow-up', ${me.employeeId})`;
        await refreshNextFollowUp(tx, lead.id);
      }
      revalidatePath("/leads"); revalidatePath("/dashboard");
      return { id: lead.id as string };
    });
  }, "Lead created successfully");
}

export async function updateLeadAction(id: string, fd: FormData) {
  return run(async () => {
    const me = await actionUser("leads.edit");
    const v = leadSchema.parse(formObject(fd));
    const cdata = await customData(fd);
    return db(me, async (tx) => {
      const [before] = await tx`select * from leads where id = ${id} and deleted_at is null`;
      if (!before) throw new UserError("Lead not found or access denied.");
      const { next_follow_up, assigned_to, status_id, ...f } = v;
      const phoneN = normalizePhone(v.phone);
      const fields = { ...f, phone_normalized: phoneN };
      const changes = diff(before, fields);
      await tx`update leads set ${tx(fields as any)}, custom_data = ${tx.json(cdata)} where id = ${id}`;
      if (Object.keys(changes).length) await logActivity(tx, me, { entity: "lead", entityId: id, leadId: id, action: "updated", description: `Lead details updated (${Object.keys(changes).join(", ")})`, meta: { changes } });
      if (status_id && status_id !== before.status_id) await setLeadStatus(tx, me, id, status_id, { remarks: "Updated from lead form" });
      if (can(me, "leads.assign") && (assigned_to ?? null) !== before.assigned_to) await assignLeads(tx, me, [{ leadId: id, to: assigned_to ?? null }], "manual");
      revalidatePath(`/leads/${id}`);
      return { id };
    });
  }, "Lead updated");
}

export async function deleteLeadsAction(ids: string[]) {
  return run(async () => {
    const me = await actionUser("leads.delete");
    const list = z.array(z.string().uuid()).min(1).parse(ids);
    return db(me, async (tx) => {
      const rows = await tx`select id, client_name, lead_code from leads where id in ${tx(list)} and deleted_at is null`;
      if (rows.length) await tx`update leads set deleted_at = now() where id in ${tx(rows.map((r) => r.id))}`;
      for (const r of rows) await logActivity(tx, me, { entity: "lead", entityId: r.id, action: "deleted", description: `Lead ${r.lead_code} (${r.client_name}) deleted` });
      revalidatePath("/leads");
      return rows.length;
    });
  }, "Lead(s) deleted");
}

const statusSchema = z.object({
  status_id: z.coerce.number({ invalid_type_error: "Select a status" }).int().positive("Select a status"),
  remarks: z.string().max(2000).optional(), budget_min: optNum, budget_max: optNum,
  buying_timeline: z.enum(["immediately", "1_month", "3_months", "6_months", "12_months", "exploring"]).optional(),
});
export async function changeStatusAction(ids: string[], fd: FormData) {
  return run(async () => {
    const me = await actionUser("leads.edit");
    const v = statusSchema.parse(formObject(fd));
    return db(me, async (tx) => {
      for (const id of ids) await setLeadStatus(tx, me, id, v.status_id, { remarks: v.remarks, budget: [v.budget_min ?? null, v.budget_max ?? null], timeline: v.buying_timeline });
      if (v.remarks && ids.length === 1) await tx`insert into remarks (lead_id, employee_id, body) values (${ids[0]}, ${me.employeeId}, ${v.remarks})`;
      return ids.length;
    });
  }, "Status updated");
}

export async function assignAction(ids: string[], fd: FormData) {
  return run(async () => {
    const me = await actionUser("leads.assign");
    const o = formObject(fd);
    const to = o.employee_id === "__pool" ? null : z.string().uuid("Select an employee").parse(o.employee_id);
    const list = z.array(z.string().uuid()).min(1, "Select at least one lead").parse(ids);
    return db(me, async (tx) => assignLeads(tx, me, list.map((leadId) => ({ leadId, to })), list.length > 1 ? "bulk" : "manual", o.note));
  }, "Assignment updated");
}

export async function autoDistributeAction(fd: FormData) {
  return run(async () => {
    const me = await actionUser("leads.assign");
    const o = formObject(fd);
    const method = z.enum(["round_robin", "equal", "availability"]).parse(o.method);
    const limit = z.coerce.number().int().min(1).max(5000).parse(o.limit ?? 100);
    const employees = (o.employees as string[] | undefined)?.filter(Boolean);
    return db(me, async (tx) => {
      const pool = await tx`select id from leads where assigned_to is null and deleted_at is null ${o.source_id ? tx`and source_id = ${Number(o.source_id)}` : tx``} order by created_at limit ${limit}`;
      if (!pool.length) throw new UserError("There are no unassigned leads in the pool.");
      const plan = await distribute(tx, pool.map((p) => p.id), method, employees);
      return assignLeads(tx, me, plan, method, "Automatic distribution");
    });
  }, "Leads distributed");
}

export async function addRemarkAction(leadId: string, fd: FormData) {
  return run(async () => {
    const me = await actionUser("leads.edit", "calls.log");
    const body = z.string().min(1, "Remark cannot be empty").max(4000).parse(formObject(fd).body);
    return db(me, async (tx) => {
      const [l] = await tx`select id from leads where id = ${leadId} and deleted_at is null`;
      if (!l) throw new UserError("Lead not found or access denied.");
      await tx`insert into remarks (lead_id, employee_id, body) values (${leadId}, ${me.employeeId}, ${body})`;
      await logActivity(tx, me, { entity: "remark", leadId, action: "remark_added", description: body.length > 140 ? body.slice(0, 140) + "…" : body });
    });
  }, "Remark added");
}

/* ---------------- Lead groups ---------------- */
const groupSchema = z.object({ name: z.string().min(2, "Group name is required").max(80), description: z.string().max(400).optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0638C9"), assigned_to: z.string().uuid().optional() });
export async function saveGroupAction(id: number | null, fd: FormData) {
  return run(async () => {
    const me = await actionUser("groups.manage");
    const v = groupSchema.parse(formObject(fd));
    return db(me, async (tx) => {
      if (id) await tx`update lead_groups set ${tx({ ...v, assigned_to: v.assigned_to ?? null } as any)} where id = ${id} and deleted_at is null`;
      else id = (await tx`insert into lead_groups ${tx({ ...v, assigned_to: v.assigned_to ?? null, created_by: me.employeeId } as any)}`).insertId!;
      await logActivity(tx, me, { entity: "lead_group", entityId: id, action: "saved", description: `Lead group "${v.name}" saved` });
      revalidatePath("/leads/groups");
      return { id };
    });
  }, "Group saved");
}
export async function deleteGroupAction(id: number) {
  return run(async () => {
    const me = await actionUser("groups.manage");
    return db(me, async (tx) => { await tx`update lead_groups set deleted_at = now() where id = ${id}`; await logActivity(tx, me, { entity: "lead_group", entityId: id, action: "deleted", description: "Lead group deleted" }); });
  }, "Group deleted");
}
export async function addToGroupAction(groupId: number, ids: string[]) {
  return run(async () => {
    const me = await actionUser("groups.manage");
    return db(me, async (tx) => {
      const visible = (await tx`select id from leads where id in ${tx(ids)} and deleted_at is null`).map((r) => r.id as string);
      if (!visible.length) return 0;
      return (await tx`insert ignore into lead_group_members ${tx(visible.map((lead_id) => ({ group_id: groupId, lead_id, added_by: me.employeeId })))}`).affectedRows;
    });
  }, "Leads added to group");
}
export async function removeFromGroupAction(groupId: number, ids: string[]) {
  return run(async () => {
    const me = await actionUser("groups.manage");
    return db(me, async (tx) => { await tx`delete from lead_group_members where group_id = ${groupId} and lead_id in ${tx(ids)}`; });
  }, "Removed from group");
}
/** Assign every lead in a group: to one employee, or distribute across a manager's team */
export async function assignGroupAction(groupId: number, fd: FormData) {
  return run(async () => {
    const me = await actionUser("groups.manage");
    const o = formObject(fd);
    if (!can(me, "leads.assign")) throw new UserError("You need lead assignment permission.");
    return db(me, async (tx) => {
      const leads = (await tx`select m.lead_id from lead_group_members m join leads l on l.id = m.lead_id and l.deleted_at is null where m.group_id = ${groupId}`).map((r) => r.lead_id as string);
      if (!leads.length) throw new UserError("This group has no leads.");
      let plan;
      if (o.mode === "team") {
        const mgr = z.string().uuid("Select a manager").parse(o.employee_id);
        const team = (await tx`select id from employees where manager_id = ${mgr} and deleted_at is null and status = 'active'`).map((r) => r.id as string);
        if (!team.length) throw new UserError("That manager has no active team members.");
        plan = await distribute(tx, leads, "round_robin", team);
      } else {
        const to = z.string().uuid("Select an employee").parse(o.employee_id);
        plan = leads.map((leadId) => ({ leadId, to }));
        await tx`update lead_groups set assigned_to = ${to} where id = ${groupId}`;
      }
      return assignLeads(tx, me, plan, "group", `Group assignment`);
    });
  }, "Group leads assigned");
}

export async function sendAnnouncementAction(fd: FormData) {
  return run(async () => {
    const me = await actionUser("announcements.send");
    const v = z.object({ title: z.string().min(3, "Title is required").max(120), body: z.string().min(3, "Message is required").max(2000) }).parse(formObject(fd));
    return db(me, async (tx) => {
      const a = { id: (await tx`insert into announcements (title, body, created_by) values (${v.title}, ${v.body}, ${me.employeeId})`).insertId };
      const emps = await tx`select id from employees where deleted_at is null and status in ('active','on_leave')`;
      await notify(tx, emps.map((e) => e.id), { type: "announcement", title: `📢 ${v.title}`, body: v.body, link: "/notifications", dedupeKey: `ann-${a.id}` });
      await logActivity(tx, me, { entity: "announcement", entityId: a.id, action: "sent", description: `Announcement sent: ${v.title}` });
      return emps.length;
    });
  }, "Announcement sent to all employees");
}
export type { SessionUser };

export async function saveAutoAssignAction(fd: FormData) {
  return run(async () => {
    const me = await actionUser("leads.assign");
    const o = formObject(fd);
    const method = z.enum(["round_robin", "equal", "availability"]).parse(o.method);
    return db(me, async (tx) => {
      await tx`update system_settings set value = json_merge_patch(value, ${tx.json({ auto_assign_new: o.auto_assign_new === "on", method })}), updated_by = ${me.employeeId} where \`key\` = 'assignment'`;
      await logActivity(tx, me, { entity: "settings", entityId: "assignment", action: "updated", description: `Auto-assignment ${o.auto_assign_new === "on" ? "enabled" : "disabled"} (${method})` });
    });
  }, "Assignment settings saved");
}
export async function setAvailabilityAction(employeeId: string, available: boolean) {
  return run(async () => {
    const me = await actionUser("leads.assign");
    return db(me, (tx) => tx`update employees set is_available = ${available} where id = ${employeeId}`);
  }, "Availability updated");
}

const phoneOk = (p: string) => phoneRe.test(p);
const emailOk = (e: string) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** Bulk-import leads from an Excel (.xlsx) or CSV upload. */
export async function importLeadsAction(fd: FormData) {
  return run(async () => {
    const me = await actionUser("leads.create");
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("Choose an Excel (.xlsx) or CSV file to upload.");
    const assignMode = String(fd.get("assign_mode") || "auto"); // auto | me | pool
    const parsed = await parseLeadImportFile(file).catch((e) => { throw new UserError(e.message); });
    if (!parsed.rows.length) throw new UserError("No lead rows found in the file.");
    if (parsed.rows.length > 2000) throw new UserError("Import is limited to 2,000 leads at a time.");
    const s = await getSettings();
    return db(me, async (tx) => {
      const [sources, statuses, types, agents] = await Promise.all([
        tx`select id, name from lead_sources where is_active = 1`,
        tx`select id, name, \`key\` from lead_statuses where is_active = 1`,
        tx`select id, name from property_types where is_active = 1`,
        can(me, "leads.assign") ? tx`select e.id, e.full_name from employees e join user_roles u on u.employee_id = e.id where e.deleted_at is null and e.status in ('active','on_leave')` : Promise.resolve([] as any[]),
      ]);
      const byName = <T extends { id: any; name: string }>(list: T[], name?: string) => {
        if (!name) return undefined;
        const n = name.toLowerCase().trim();
        return list.find((x) => x.name.toLowerCase() === n) ?? list.find((x) => x.name.toLowerCase().includes(n) || n.includes(x.name.toLowerCase()));
      };
      const freshId = await statusId(tx, "fresh");
      const seen = new Set<string>();
      const errors: { row: number; reason: string }[] = [];
      const toCreate: { row: typeof parsed.rows[number]; status_id: number; source_id?: number; property_type_id?: number; assigned?: string | null }[] = [];

      for (const r of parsed.rows) {
        if (!r.client_name || r.client_name.length < 2) { errors.push({ row: r.row, reason: "Client name is required" }); continue; }
        if (!r.phone || !phoneOk(r.phone)) { errors.push({ row: r.row, reason: "Valid phone number is required" }); continue; }
        if (!r.phone_normalized) { errors.push({ row: r.row, reason: "Phone number is invalid" }); continue; }
        if (r.email && !emailOk(r.email)) { errors.push({ row: r.row, reason: "Invalid email" }); continue; }
        if (seen.has(r.phone_normalized)) { errors.push({ row: r.row, reason: "Duplicate phone in this file" }); continue; }
        seen.add(r.phone_normalized);
        const dupe = await tx`select lead_code from leads where phone_normalized = ${r.phone_normalized} and deleted_at is null limit 1`;
        if (dupe.length) { errors.push({ row: r.row, reason: `Phone already exists (${dupe[0].lead_code})` }); continue; }
        const status = byName(statuses, r.status);
        const source = byName(sources, r.source);
        const ptype = byName(types, r.property_type);
        let assigned: string | null | undefined;
        if (assignMode === "me") assigned = me.employeeId;
        else if (assignMode === "pool") assigned = null;
        else if (r.assigned_to && can(me, "leads.assign")) {
          const ag = agents.find((a: any) => a.full_name.toLowerCase() === r.assigned_to!.toLowerCase())
            ?? agents.find((a: any) => a.full_name.toLowerCase().includes(r.assigned_to!.toLowerCase()));
          assigned = ag?.id ?? undefined;
        }
        if (assigned === undefined && !can(me, "leads.assign")) assigned = me.employeeId;
        toCreate.push({ row: r, status_id: status?.id ?? freshId, source_id: source?.id, property_type_id: ptype?.id, assigned });
      }

      let created = 0;
      const createdIds: string[] = [];
      for (const item of toCreate) {
        const r = item.row;
        await tx`update sequences set value = last_insert_id(value + 1) where name = 'lead_code'`;
        const [{ n }] = await tx`select last_insert_id() n`;
        const id = randomUUID();
        await tx`insert into leads ${tx({
          id, lead_code: `TLP-${n}`, client_name: r.client_name.slice(0, 120), phone: r.phone.slice(0, 30), phone_normalized: r.phone_normalized,
          email: r.email?.slice(0, 160) || null, country: r.country?.slice(0, 80) || null,
          interested_property: r.interested_property?.slice(0, 160) || null, property_type_id: item.property_type_id ?? null,
          budget_min: r.budget_min ?? null, budget_max: r.budget_max ?? null, buying_timeline: r.buying_timeline ?? null,
          source_id: item.source_id ?? null, status_id: item.status_id, priority: r.priority,
          assigned_to: null, notes: r.notes?.slice(0, 4000) || null, created_by: me.employeeId, custom_data: tx.json({}),
        } as any)}`;
        await logActivity(tx, me, { entity: "lead", entityId: id, leadId: id, action: "created", description: "Lead imported from spreadsheet", meta: { import_row: r.row, file: file.name } });
        if (item.assigned) await assignLeads(tx, me, [{ leadId: id, to: item.assigned }], "import");
        else if (item.assigned === undefined && s.assignment?.auto_assign_new) createdIds.push(id);
        created++;
      }
      if (createdIds.length && s.assignment?.auto_assign_new) {
        const plan = await distribute(tx, createdIds, s.assignment.method ?? "round_robin").catch(() => []);
        if (plan.length) await assignLeads(tx, me, plan, "auto");
      }
      await logActivity(tx, me, { entity: "leads", action: "imported", description: `Imported ${created} lead(s) from ${file.name}`, meta: { created, errors: errors.length, file: file.name } });
      revalidatePath("/leads"); revalidatePath("/dashboard");
      return { created, skipped: errors.length, errors: errors.slice(0, 50), empty: parsed.skippedEmpty };
    });
  }, "Leads imported");
}
