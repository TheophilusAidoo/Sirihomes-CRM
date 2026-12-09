import "server-only";
import type { Tx } from "./db";
import type { SessionUser } from "./auth";
import { resolveRange, type Range } from "./dates";
import { within } from "./q/common";
import { str, type SP } from "./qs";
import { listLeads } from "./q/leads";
import { employeePerformance } from "./q/dashboard";
import { callWhere, dateWiseCalls } from "./q/calls";
import { fuTabWhere } from "./q/followups";
import { attendanceGrid } from "./q/attendance";
import { CLOSED_STATUS } from "./leads-core";
import { CALL_STATUSES, FOLLOWUP_TYPES, TIMELINES, MEETING_STATUSES, DEAL_STATUSES, PAYMENT_STATUSES, label } from "./constants";
import type { Permission } from "./permissions";

export type ColType = "text" | "date" | "datetime" | "money" | "num" | "pct" | "status" | "duration";
export type RCol = { key: string; label: string; type?: ColType };
export type Filter = "date" | "employee" | "status" | "source" | "search" | "call_status" | "method" | "deal_status" | "payment" | "dept" | "by";
export type Report = {
  title: string; subtitle: string; perms: Permission[]; filters: Filter[]; defaultRange: string; dateLabel?: string; totals?: string[];
  run: (tx: Tx, me: SessionUser, sp: SP, r: Range, page: { limit: number; offset: number }, ctx: { tz: string; weekend: number[] }) => Promise<{ cols: RCol[]; rows: any[]; total: number }>;
};
const LEADS: Permission[] = ["reports.view"];
const emp = (sp: SP) => str(sp, "employee");
const like = (q?: string) => `%${(q ?? "").replace(/[%_]/g, "")}%`;
const count = async (q: Promise<any[]>) => (await q)[0]?.n ?? 0;

const leadCols: RCol[] = [{ key: "lead_code", label: "Lead ID" }, { key: "client_name", label: "Client" }, { key: "phone", label: "Phone" }, { key: "country", label: "Country" },
  { key: "interested_property", label: "Interested Property" }, { key: "status_name", label: "Status", type: "status" }, { key: "assigned_name", label: "Assigned To" }];

export const REPORTS: Record<string, Report> = {
  leads: {
    title: "Lead Report", subtitle: "All leads with property interest, status and ownership", perms: ["reports.view", "leads.export"], filters: ["date", "employee", "status", "source", "search"], defaultRange: "this_month",
    async run(tx, me, sp, r, p, { tz }) {
      const { rows, total } = await listLeads(tx, me, { ...sp, assigned: emp(sp) }, tz, { ...p, defaultRange: "this_month" });
      return { total, rows: rows.map((l: any) => ({ ...l, _href: `/leads/${l.id}`, budget: l.budget_min || l.budget_max ? `${l.budget_min ?? "?"} – ${l.budget_max ?? "?"}` : "", timeline: label(TIMELINES, l.buying_timeline) })),
        cols: [{ key: "lead_code", label: "Lead ID" }, { key: "client_name", label: "Client" }, { key: "phone", label: "Phone" }, { key: "email", label: "Email" }, { key: "country", label: "Country" }, { key: "interested_property", label: "Property" },
          { key: "property_type", label: "Type" }, { key: "budget", label: "Budget" }, { key: "timeline", label: "Timeline" }, { key: "source_name", label: "Source" }, { key: "status_name", label: "Status", type: "status" },
          { key: "priority", label: "Priority" }, { key: "assigned_name", label: "Assigned To" }, { key: "created_at", label: "Created", type: "date" }, { key: "last_contact_at", label: "Last Contact", type: "datetime" }, { key: "next_follow_up_at", label: "Next Follow-up", type: "datetime" }] };
    },
  },
  assignments: {
    title: "Assign Lead Report", subtitle: "Every assignment and reassignment, with who made it", perms: LEADS, filters: ["date", "employee", "method", "search"], defaultRange: "this_month",
    async run(tx, _me, sp, r, p) {
      const W = tx`l.deleted_at is null ${within(tx, "a.created_at", r)} ${emp(sp) ? tx`and (a.to_employee = ${emp(sp)!} or a.from_employee = ${emp(sp)!})` : tx``} ${str(sp, "method") ? tx`and a.method = ${str(sp, "method")!}` : tx``}
        ${str(sp, "q") ? tx`and l.client_name like ${like(str(sp, "q"))}` : tx``}`;
      const rows = await tx`select a.created_at, l.id, l.lead_code, l.client_name, l.phone, coalesce(f.full_name, 'Lead Pool') from_name, coalesce(t.full_name, 'Lead Pool') to_name, coalesce(b.full_name, 'System') by_name, a.method, a.note, s.name status_name, s.color status_name_color
        from lead_assignments a join leads l on l.id = a.lead_id join lead_statuses s on s.id = l.status_id left join employees f on f.id = a.from_employee left join employees t on t.id = a.to_employee left join employees b on b.id = a.assigned_by
        where ${W} order by a.created_at desc limit ${p.limit} offset ${p.offset}`;
      return { rows: rows.map((x: any) => ({ ...x, _href: `/leads/${x.id}`, method: x.method.replace("_", " ") })), total: await count(tx`select count(*) n from lead_assignments a join leads l on l.id = a.lead_id where ${W}`),
        cols: [{ key: "created_at", label: "Date", type: "datetime" }, { key: "lead_code", label: "Lead ID" }, { key: "client_name", label: "Client" }, { key: "phone", label: "Phone" }, { key: "from_name", label: "From" }, { key: "to_name", label: "To" }, { key: "by_name", label: "Assigned By" }, { key: "method", label: "Method" }, { key: "status_name", label: "Current Status", type: "status" }, { key: "note", label: "Note" }] };
    },
  },
  "lead-call-activity": {
    title: "Lead & Call Activity", subtitle: "Calls, connections, interest and follow-up activity per employee", perms: LEADS, filters: ["date", "employee"], defaultRange: "this_month",
    totals: ["leads_assigned", "new_assigned", "calls", "connected", "interested", "not_interested", "call_again", "fu_created", "fu_completed", "fu_overdue", "meetings"],
    async run(tx, _me, sp, r) {
      const rows = await tx`
        select e.id, e.full_name,
          (select count(*) from leads l where l.assigned_to = e.id and l.deleted_at is null) leads_assigned,
          (select count(*) from lead_assignments a join leads l on l.id = a.lead_id and l.deleted_at is null where a.to_employee = e.id ${within(tx, "a.created_at", r)}) new_assigned,
          (select count(*) from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where c.employee_id = e.id ${within(tx, "c.called_at", r)}) calls,
          (select count(*) from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where c.employee_id = e.id and c.is_connected ${within(tx, "c.called_at", r)}) connected,
          (select count(*) from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where c.employee_id = e.id and c.call_status = 'interested' ${within(tx, "c.called_at", r)}) interested,
          (select count(*) from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where c.employee_id = e.id and c.call_status = 'not_interested' ${within(tx, "c.called_at", r)}) not_interested,
          (select count(*) from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where c.employee_id = e.id and c.call_status = 'call_again' ${within(tx, "c.called_at", r)}) call_again,
          (select count(*) from follow_ups f join leads l on l.id = f.lead_id and l.deleted_at is null where f.employee_id = e.id ${within(tx, "f.created_at", r)}) fu_created,
          (select count(*) from follow_ups f join leads l on l.id = f.lead_id and l.deleted_at is null where f.employee_id = e.id and f.status = 'completed' ${within(tx, "f.completed_at", r)}) fu_completed,
          (select count(*) from follow_ups f join leads l on l.id = f.lead_id and l.deleted_at is null where f.employee_id = e.id and f.status = 'pending' and f.due_at < now()) fu_overdue,
          (select count(*) from meetings m join leads l on l.id = m.lead_id and l.deleted_at is null where m.employee_id = e.id and m.status = 'completed' ${within(tx, "m.scheduled_at", r)}) meetings
        from employees e join user_roles u on u.employee_id = e.id
        where e.deleted_at is null and exists (select 1 from role_permissions rp where rp.role_id = u.role_id and rp.permission_key = 'leads.view_own') ${emp(sp) ? tx`and e.id = ${emp(sp)!}` : tx``}
        order by calls desc, e.full_name`;
      return { rows: rows.map((x: any) => ({ ...x, _href: `/employees/${x.id}`, rate: x.calls ? Math.round((x.connected / x.calls) * 1000) / 10 : 0 })), total: rows.length,
        cols: [{ key: "full_name", label: "Employee" }, { key: "leads_assigned", label: "Open Leads", type: "num" }, { key: "new_assigned", label: "Newly Assigned", type: "num" }, { key: "calls", label: "Calls", type: "num" }, { key: "connected", label: "Connected", type: "num" },
          { key: "rate", label: "Connect %", type: "pct" }, { key: "interested", label: "Interested", type: "num" }, { key: "not_interested", label: "Not Interested", type: "num" }, { key: "call_again", label: "Call Again", type: "num" },
          { key: "fu_created", label: "Follow-ups Created", type: "num" }, { key: "fu_completed", label: "Follow-ups Done", type: "num" }, { key: "fu_overdue", label: "Overdue Now", type: "num" }, { key: "meetings", label: "Meetings Done", type: "num" }] };
    },
  },
  "missing-follow-up": {
    title: "Missing Follow-up Report", subtitle: "Open leads with no next follow-up, or an overdue follow-up", perms: LEADS, filters: ["employee", "status", "search"], defaultRange: "all",
    async run(tx, _me, sp, _r, p) {
      const W = tx`l.deleted_at is null and s.key not in ${tx(CLOSED_STATUS)} and (l.next_follow_up_at is null or l.next_follow_up_at < now())
        ${emp(sp) ? tx`and l.assigned_to = ${emp(sp)!}` : tx``} ${str(sp, "status") ? tx`and s.key = ${str(sp, "status")!}` : tx``} ${str(sp, "q") ? tx`and (l.client_name like ${like(str(sp, "q"))} or l.phone like ${like(str(sp, "q"))})` : tx``}`;
      const rows = await tx`select l.id, l.lead_code, l.client_name, l.phone, l.country, l.interested_property, s.name status_name, s.color status_name_color, e.full_name assigned_name, l.last_contact_at, l.next_follow_up_at, l.created_at,
          case when l.next_follow_up_at is null then 'No follow-up scheduled' else 'Overdue follow-up' end reason,
          case when l.next_follow_up_at is not null then datediff(now(), l.next_follow_up_at) end days_overdue
        from leads l join lead_statuses s on s.id = l.status_id left join employees e on e.id = l.assigned_to where ${W} order by l.next_follow_up_at asc, l.created_at limit ${p.limit} offset ${p.offset}`;
      return { rows: rows.map((x: any) => ({ ...x, _href: `/leads/${x.id}` })), total: await count(tx`select count(*) n from leads l join lead_statuses s on s.id = l.status_id where ${W}`),
        cols: [...leadCols, { key: "reason", label: "Issue" }, { key: "next_follow_up_at", label: "Follow-up Due", type: "datetime" }, { key: "days_overdue", label: "Days Overdue", type: "num" }, { key: "last_contact_at", label: "Last Contact", type: "datetime" }] };
    },
  },
  "missing-meeting": {
    title: "Missing Meeting Report", subtitle: "Interested, qualified or negotiating leads with no active or completed meeting", perms: LEADS, filters: ["employee", "status", "search"], defaultRange: "all",
    async run(tx, _me, sp, _r, p) {
      const W = tx`l.deleted_at is null and s.key in ('interested','qualified','negotiation','connected') and not exists (select 1 from meetings m where m.lead_id = l.id and m.status in ('scheduled','confirmed','completed'))
        ${emp(sp) ? tx`and l.assigned_to = ${emp(sp)!}` : tx``} ${str(sp, "status") ? tx`and s.key = ${str(sp, "status")!}` : tx``} ${str(sp, "q") ? tx`and l.client_name like ${like(str(sp, "q"))}` : tx``}`;
      const rows = await tx`select l.id, l.lead_code, l.client_name, l.phone, l.country, l.interested_property, s.name status_name, s.color status_name_color, e.full_name assigned_name, l.qualified_at, l.last_contact_at, l.buying_timeline
        from leads l join lead_statuses s on s.id = l.status_id left join employees e on e.id = l.assigned_to where ${W} order by l.qualified_at desc limit ${p.limit} offset ${p.offset}`;
      return { rows: rows.map((x: any) => ({ ...x, _href: `/leads/${x.id}`, timeline: label(TIMELINES, x.buying_timeline) })), total: await count(tx`select count(*) n from leads l join lead_statuses s on s.id = l.status_id where ${W}`),
        cols: [...leadCols, { key: "timeline", label: "Timeline" }, { key: "qualified_at", label: "Qualified", type: "date" }, { key: "last_contact_at", label: "Last Contact", type: "datetime" }] };
    },
  },
  "unclosed-meeting": {
    title: "Unclosed Meeting Report", subtitle: "Past meetings still marked scheduled or confirmed (not completed, cancelled or no-show)", perms: LEADS, filters: ["date", "employee", "search"], defaultRange: "all", dateLabel: "Meeting date",
    async run(tx, _me, sp, r, p) {
      const W = tx`l.deleted_at is null and m.status in ('scheduled','confirmed') and m.scheduled_at < now() ${r.preset !== "all" ? within(tx, "m.scheduled_at", r) : tx``}
        ${emp(sp) ? tx`and m.employee_id = ${emp(sp)!}` : tx``} ${str(sp, "q") ? tx`and l.client_name like ${like(str(sp, "q"))}` : tx``}`;
      const rows = await tx`select l.id, l.client_name, l.phone, l.interested_property, e.full_name employee, m.scheduled_at, m.meeting_type, m.location, m.status, datediff(now(), m.scheduled_at) days_open
        from meetings m join leads l on l.id = m.lead_id join employees e on e.id = m.employee_id where ${W} order by m.scheduled_at limit ${p.limit} offset ${p.offset}`;
      return { rows: rows.map((x: any) => ({ ...x, _href: `/leads/${x.id}`, status: label(MEETING_STATUSES, x.status) })), total: await count(tx`select count(*) n from meetings m join leads l on l.id = m.lead_id where ${W}`),
        cols: [{ key: "client_name", label: "Client" }, { key: "phone", label: "Phone" }, { key: "interested_property", label: "Property" }, { key: "employee", label: "Employee" }, { key: "scheduled_at", label: "Meeting Date", type: "datetime" }, { key: "meeting_type", label: "Type" }, { key: "location", label: "Location" }, { key: "status", label: "Status" }, { key: "days_open", label: "Days Open", type: "num" }] };
    },
  },
  "employee-performance": {
    title: "Employee Performance Report", subtitle: "Calls, qualification, meetings, wins and revenue per agent", perms: ["reports.view", "performance.view"], filters: ["date", "employee"], defaultRange: "this_month",
    totals: ["assigned", "calls", "connected", "interested", "qualified", "meetings_done", "won", "revenue"],
    async run(tx, _me, sp, r) {
      const rows = await employeePerformance(tx, r, 500, emp(sp));
      return { rows: rows.map((x: any) => ({ ...x, _href: `/employees/${x.id}` })), total: rows.length,
        cols: [{ key: "full_name", label: "Employee" }, { key: "assigned", label: "Assigned", type: "num" }, { key: "calls", label: "Calls", type: "num" }, { key: "connected", label: "Connected", type: "num" }, { key: "interested", label: "Interested", type: "num" },
          { key: "qualified", label: "Qualified", type: "num" }, { key: "meetings_done", label: "Meetings", type: "num" }, { key: "won", label: "Won", type: "num" }, { key: "conversion_rate", label: "Conversion", type: "pct" }, { key: "fu_rate", label: "Follow-up Completion", type: "pct" }, { key: "revenue", label: "Revenue", type: "money" }] };
    },
  },
  conversion: {
    title: "Lead Conversion Report", subtitle: "Funnel conversion grouped by source, agent, property type or month (leads created in period)", perms: LEADS, filters: ["date", "employee", "by"], defaultRange: "this_year",
    totals: ["leads", "contacted", "qualified", "meetings", "won", "revenue"],
    async run(tx, _me, sp, r) {
      const by = str(sp, "by") ?? "source";
      const key = by === "agent" ? tx`coalesce(e.full_name, 'Unassigned')` : by === "type" ? tx`coalesce(pt.name, 'Not specified')` : by === "month" ? tx`date_format(l.created_at, '%Y-%m')` : tx`coalesce(src.name, 'Unknown')`;
      const rows = await tx`select ${key} grp, count(*) leads, count(case when l.last_contact_at is not null then 1 end) contacted, count(case when l.qualified_at is not null then 1 end) qualified,
          count(case when exists (select 1 from meetings m where m.lead_id = l.id and m.status = 'completed') then 1 end) meetings, count(case when l.won_at is not null then 1 end) won,
          count(case when l.lost_at is not null then 1 end) lost,
          coalesce(sum((select sum(s.deal_amount) from sales s where s.lead_id = l.id and s.deleted_at is null and s.deal_status in ('booked','closed'))), 0) revenue
        from leads l left join lead_sources src on src.id = l.source_id left join employees e on e.id = l.assigned_to left join property_types pt on pt.id = l.property_type_id
        where l.deleted_at is null ${within(tx, "l.created_at", r)} ${emp(sp) ? tx`and l.assigned_to = ${emp(sp)!}` : tx``} group by 1 order by ${by === "month" ? tx`1` : tx`2 desc`}`;
      const pc = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
      return { rows: rows.map((x: any) => ({ ...x, q_rate: pc(x.qualified, x.leads), win_rate: pc(x.won, x.leads) })), total: rows.length,
        cols: [{ key: "grp", label: by === "agent" ? "Agent" : by === "type" ? "Property Type" : by === "month" ? "Month" : "Source" }, { key: "leads", label: "Leads", type: "num" }, { key: "contacted", label: "Contacted", type: "num" }, { key: "qualified", label: "Qualified", type: "num" },
          { key: "q_rate", label: "Qualified %", type: "pct" }, { key: "meetings", label: "Met", type: "num" }, { key: "won", label: "Won", type: "num" }, { key: "lost", label: "Lost", type: "num" }, { key: "win_rate", label: "Win %", type: "pct" }, { key: "revenue", label: "Revenue", type: "money" }] };
    },
  },
  attendance: {
    title: "Attendance Report", subtitle: "Attendance summary per employee for the period", perms: ["reports.view", "attendance.manage"], filters: ["date", "employee", "dept"], defaultRange: "this_month",
    totals: ["working_days", "present", "late", "absent", "half_day", "on_leave", "hours"],
    async run(tx, _me, sp, r, _p, { weekend }) {
      const from = r.from ?? r.to.slice(0, 8) + "01";
      const grid = await attendanceGrid(tx, from, r.to, weekend, { dept: Number(str(sp, "dept")) || undefined, employee: emp(sp) });
      const m = new Map<string, any>();
      for (const g of grid) {
        const e = m.get(g.employee_id) ?? { id: g.employee_id, _href: `/employees/${g.employee_id}`, full_name: g.full_name, employee_code: g.employee_code, dept: g.dept, working_days: 0, present: 0, late: 0, absent: 0, half_day: 0, on_leave: 0, holiday: 0, early: 0, mins: 0 };
        if (!["weekend", "holiday", "na"].includes(g.status)) e.working_days++;
        if (["present", "late"].includes(g.status)) e.present++;
        if (g.is_late) e.late++;
        if (g.status === "absent") e.absent++;
        if (g.status === "half_day") e.half_day++;
        if (g.status === "on_leave") e.on_leave++;
        if (g.is_early_departure) e.early++;
        e.mins += g.worked_minutes ?? 0;
        m.set(g.employee_id, e);
      }
      const rows = [...m.values()].map((e) => ({ ...e, hours: Math.round(e.mins / 6) / 10, rate: e.working_days ? Math.round(((e.present + e.half_day) / e.working_days) * 1000) / 10 : 0 }));
      return { rows, total: rows.length,
        cols: [{ key: "full_name", label: "Employee" }, { key: "employee_code", label: "ID" }, { key: "dept", label: "Department" }, { key: "working_days", label: "Working Days", type: "num" }, { key: "present", label: "Present", type: "num" }, { key: "late", label: "Late", type: "num" },
          { key: "absent", label: "Absent", type: "num" }, { key: "half_day", label: "Half Day", type: "num" }, { key: "on_leave", label: "Leave", type: "num" }, { key: "early", label: "Early Out", type: "num" }, { key: "hours", label: "Hours", type: "num" }, { key: "rate", label: "Attendance %", type: "pct" }] };
    },
  },
  sales: {
    title: "Sales Report", subtitle: "Recorded deals with value, commission and payment status", perms: ["reports.view", "sales.manage"], filters: ["date", "employee", "deal_status", "payment", "search"], defaultRange: "this_year",
    totals: ["property_value", "deal_amount", "commission"],
    async run(tx, _me, sp, r, p) {
      const W = tx`s.deleted_at is null ${within(tx, "s.deal_date", r)} ${emp(sp) ? tx`and s.employee_id = ${emp(sp)!}` : tx``} ${str(sp, "deal_status") ? tx`and s.deal_status = ${str(sp, "deal_status")!}` : tx``}
        ${str(sp, "payment") ? tx`and s.payment_status = ${str(sp, "payment")!}` : tx``} ${str(sp, "q") ? tx`and (l.client_name like ${like(str(sp, "q"))} or s.property_name like ${like(str(sp, "q"))})` : tx``}`;
      const rows = await tx`select s.id sid, s.deal_date, l.id, l.client_name, l.phone, s.property_name, s.property_value, s.deal_amount, s.commission, e.full_name agent, s.payment_status, s.deal_status
        from sales s join leads l on l.id = s.lead_id left join employees e on e.id = s.employee_id where ${W} order by s.deal_date desc limit ${p.limit} offset ${p.offset}`;
      return { rows: rows.map((x: any) => ({ ...x, _href: `/leads/${x.id}`, payment_status: label(PAYMENT_STATUSES, x.payment_status), deal_status: label(DEAL_STATUSES, x.deal_status) })), total: await count(tx`select count(*) n from sales s join leads l on l.id = s.lead_id where ${W}`),
        cols: [{ key: "deal_date", label: "Deal Date", type: "date" }, { key: "client_name", label: "Client" }, { key: "property_name", label: "Property" }, { key: "property_value", label: "Property Value", type: "money" }, { key: "deal_amount", label: "Deal Amount", type: "money" },
          { key: "commission", label: "Commission", type: "money" }, { key: "agent", label: "Agent" }, { key: "payment_status", label: "Payment" }, { key: "deal_status", label: "Deal Status" }] };
    },
  },
};

/** Export-only datasets backing list pages */
export const EXPORTS: Record<string, Report> = {
  ...REPORTS,
  calls: { title: "Call History", subtitle: "", perms: [], filters: [], defaultRange: "this_month", async run(tx, _me, sp, r, p) {
    const rows = await tx`select c.called_at, l.client_name, l.phone, e.full_name employee, c.duration_seconds, c.call_status, c.remarks, c.next_follow_up_at from call_logs c join leads l on l.id = c.lead_id join employees e on e.id = c.employee_id where ${callWhere(tx, sp, r)} order by c.called_at desc limit ${p.limit}`;
    return { total: rows.length, rows: rows.map((x: any) => ({ ...x, call_status: label(CALL_STATUSES, x.call_status) })), cols: [{ key: "client_name", label: "Client" }, { key: "phone", label: "Phone" }, { key: "employee", label: "Employee" }, { key: "called_at", label: "Date & Time", type: "datetime" }, { key: "duration_seconds", label: "Duration (s)", type: "num" }, { key: "call_status", label: "Status" }, { key: "remarks", label: "Remarks" }, { key: "next_follow_up_at", label: "Next Follow-up", type: "datetime" }] };
  } },
  "calls-daily": { title: "Date-wise Calling Report", subtitle: "", perms: [], filters: [], defaultRange: "today", async run(tx, me, sp, r) {
    const rows = await dateWiseCalls(tx, r, me.permissions.some((x) => ["leads.view_all", "leads.view_team"].includes(x)) ? emp(sp) : me.employeeId);
    return { total: rows.length, rows: [...rows], cols: [{ key: "d", label: "Date", type: "date" }, { key: "dialed", label: "Total Dialed", type: "num" }, { key: "connected", label: "Connected", type: "num" }, { key: "interested", label: "Interested", type: "num" }, { key: "not_interested", label: "Not Interested", type: "num" }, { key: "call_again", label: "Call Again", type: "num" }, { key: "dnd", label: "DND", type: "num" }, { key: "invalid", label: "Invalid", type: "num" }] };
  } },
  "follow-ups": { title: "Follow-ups", subtitle: "", perms: [], filters: [], defaultRange: "all", async run(tx, me, sp, r, p) {
    const tab = str(sp, "tab") ?? "today";
    const rows = await tx`select l.client_name, l.phone, e.full_name employee, f.due_at, f.follow_up_type, f.status, f.remarks, f.outcome, f.created_at from follow_ups f join leads l on l.id = f.lead_id and l.deleted_at is null join employees e on e.id = f.employee_id
      where ${fuTabWhere(tx, tab)} ${emp(sp) ? tx`and f.employee_id = ${emp(sp)!}` : me.permissions.some((x) => ["leads.view_all", "leads.view_team"].includes(x)) ? tx`` : tx`and f.employee_id = ${me.employeeId}`} ${r.preset !== "all" ? within(tx, "f.due_at", r) : tx``} order by f.due_at limit ${p.limit}`;
    return { total: rows.length, rows: rows.map((x: any) => ({ ...x, follow_up_type: label(FOLLOWUP_TYPES, x.follow_up_type) })), cols: [{ key: "client_name", label: "Client" }, { key: "phone", label: "Phone" }, { key: "employee", label: "Assigned" }, { key: "due_at", label: "Due", type: "datetime" }, { key: "follow_up_type", label: "Type" }, { key: "status", label: "Status" }, { key: "remarks", label: "Remarks" }, { key: "outcome", label: "Outcome" }, { key: "created_at", label: "Created", type: "date" }] };
  } },
  meetings: { title: "Meetings", subtitle: "", perms: [], filters: [], defaultRange: "all", async run(tx, _me, sp, r, p) {
    const rows = await tx`select l.client_name, l.phone, l.interested_property, e.full_name employee, m.scheduled_at, m.location, m.meeting_type, m.status, m.remarks, m.outcome from meetings m join leads l on l.id = m.lead_id and l.deleted_at is null join employees e on e.id = m.employee_id
      where true ${emp(sp) ? tx`and m.employee_id = ${emp(sp)!}` : tx``} ${r.preset !== "all" ? within(tx, "m.scheduled_at", r) : tx``} order by m.scheduled_at desc limit ${p.limit}`;
    return { total: rows.length, rows: [...rows], cols: [{ key: "client_name", label: "Client" }, { key: "phone", label: "Phone" }, { key: "interested_property", label: "Property" }, { key: "employee", label: "Employee" }, { key: "scheduled_at", label: "Date & Time", type: "datetime" }, { key: "location", label: "Location" }, { key: "meeting_type", label: "Type" }, { key: "status", label: "Status" }, { key: "remarks", label: "Remarks" }, { key: "outcome", label: "Outcome" }] };
  } },
  qualified: { title: "Qualified Leads", subtitle: "", perms: [], filters: [], defaultRange: "this_month", async run(tx, _me, sp, r, p) {
    const rows = await tx`select l.client_name, l.phone, l.interested_property, l.budget_min, l.budget_max, l.buying_timeline, e.full_name agent, l.qualified_at, l.qualification_remarks from leads l left join employees e on e.id = l.assigned_to
      where l.deleted_at is null and l.qualified_at is not null ${r.preset !== "all" ? within(tx, "l.qualified_at", r) : tx``} ${emp(sp) ? tx`and l.assigned_to = ${emp(sp)!}` : tx``} order by l.qualified_at desc limit ${p.limit}`;
    return { total: rows.length, rows: rows.map((x: any) => ({ ...x, buying_timeline: label(TIMELINES, x.buying_timeline) })), cols: [{ key: "client_name", label: "Client" }, { key: "phone", label: "Phone" }, { key: "interested_property", label: "Property" }, { key: "budget_min", label: "Budget Min", type: "money" }, { key: "budget_max", label: "Budget Max", type: "money" }, { key: "buying_timeline", label: "Timeline" }, { key: "agent", label: "Agent" }, { key: "qualified_at", label: "Qualified", type: "date" }, { key: "qualification_remarks", label: "Remarks" }] };
  } },
  employees: { title: "Employees", subtitle: "", perms: ["employees.manage"], filters: [], defaultRange: "all", async run(tx, _me, _sp, _r, p) {
    const rows = await tx`select e.employee_code, e.full_name, e.email, e.phone, e.gender, e.nationality, d.name dept, jp.name position, m.full_name manager, e.joining_date joining_date, e.status, r.name role from employees e
      left join departments d on d.id = e.department_id left join job_positions jp on jp.id = e.position_id left join employees m on m.id = e.manager_id left join user_roles u on u.employee_id = e.id left join roles r on r.id = u.role_id where e.deleted_at is null order by e.full_name limit ${p.limit}`;
    return { total: rows.length, rows: [...rows], cols: [{ key: "employee_code", label: "ID" }, { key: "full_name", label: "Name" }, { key: "email", label: "Email" }, { key: "phone", label: "Phone" }, { key: "gender", label: "Gender" }, { key: "nationality", label: "Nationality" }, { key: "dept", label: "Department" }, { key: "position", label: "Position" }, { key: "manager", label: "Manager" }, { key: "joining_date", label: "Joined", type: "date" }, { key: "status", label: "Status" }, { key: "role", label: "Role" }] };
  } },
};
export const rangeFor = (rep: Report, sp: SP, tz: string) => resolveRange(sp, tz, rep.defaultRange);
