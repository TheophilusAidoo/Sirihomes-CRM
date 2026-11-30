import Link from "next/link";
import { CalendarCheck, CalendarClock, AlarmClockOff, CheckCircle2, XCircle } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { resolveRange } from "@/lib/dates";
import { within } from "@/lib/q/common";
import { PageHeader, Table, Pagination, StatCard, Tabs } from "@/components/server";
import { FilterBar, ExportMenu } from "@/components/client/filters";
import { ActionButton } from "@/components/client/action-button";
import { Badge } from "@/components/ui";
import { EmptyState } from "@/components/empty";
import { FOLLOWUP_COLOR, FOLLOWUP_TYPES, label } from "@/lib/constants";
import { fmtDate, fmtTime, fmtRelative, cn } from "@/lib/utils";
import { paging, qs, str, type SP } from "@/lib/qs";
import { FU_TABS, fuTabWhere } from "@/lib/q/followups";

export const metadata = { title: "Follow-up Management" };
export default async function FollowUps({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("leads.view_all", "leads.view_team", "leads.view_own");
  const sp = await searchParams;
  const tab = FU_TABS[str(sp, "tab") ?? ""] ? str(sp, "tab")! : "today";
  const lk = await getLookups();
  const isMgr = can(me, "leads.view_all", "leads.view_team");
  const emp = isMgr ? str(sp, "employee") : str(sp, "employee") ?? me.employeeId;
  const r = resolveRange(sp, lk.tz, "all");
  const { page, pageSize, offset } = paging(sp, 25);
  const q = str(sp, "q");
  const d = await db(me, async (tx) => {
    const base = tx`l.deleted_at is null ${emp ? tx`and f.employee_id = ${emp}` : tx``} ${str(sp, "type") ? tx`and f.follow_up_type = ${str(sp, "type")!}` : tx``}
      ${q ? tx`and (l.client_name like ${"%" + q + "%"} or l.phone_normalized like ${"%" + q.replace(/\D/g, "") + "%"})` : tx``}`;
    const W = tx`${base} and ${fuTabWhere(tx, tab)} ${["completed", "missed", "history"].includes(tab) && r.preset !== "all" ? within(tx, "f.due_at", r) : tx``}`;
    const [counts] = await tx`select count(case when ${fuTabWhere(tx, "today")} then 1 end) today, count(case when ${fuTabWhere(tx, "upcoming")} then 1 end) upcoming,
        count(case when ${fuTabWhere(tx, "overdue")} then 1 end) overdue, count(case when f.status = 'completed' then 1 end) completed, count(case when f.status = 'missed' then 1 end) missed, count(*) history
      from follow_ups f join leads l on l.id = f.lead_id where ${base}`;
    const order = ["completed", "missed", "history"].includes(tab) ? tx`f.due_at desc` : tx`f.due_at asc`;
    const rows = await tx`select f.id, f.due_at, f.follow_up_type, f.status, f.remarks, f.outcome, f.created_at, f.completed_at, (f.status = 'pending' and f.due_at < now()) overdue,
        l.id lead_id, l.client_name, l.phone, l.interested_property, l.assigned_to, e.full_name
      from follow_ups f join leads l on l.id = f.lead_id join employees e on e.id = f.employee_id where ${W} order by ${order} limit ${pageSize} offset ${offset}`;
    return { counts, rows };
  });
  const c = d.counts;
  const tabs = Object.entries(FU_TABS).map(([k, l]) => ({ key: k, label: l, count: c[k], href: `/follow-ups${qs(sp, { tab: k, page: null })}` }));
  return (
    <>
      <PageHeader title="Follow-up Management" subtitle={isMgr ? "Team follow-ups — overdue items are flagged automatically" : "Your follow-ups — overdue items are flagged automatically"} crumbs={[{ label: "Sales Activities" }, { label: "Follow-ups" }]} actions={<ExportMenu report="follow-ups" />} />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-5">
        <StatCard label="Due Today" value={c.today} icon={CalendarCheck} tone="amber" href={`/follow-ups${qs(sp, { tab: "today" })}`} />
        <StatCard label="Upcoming" value={c.upcoming} icon={CalendarClock} tone="blue" href={`/follow-ups${qs(sp, { tab: "upcoming" })}`} />
        <StatCard label="Overdue" value={c.overdue} icon={AlarmClockOff} tone="red" href={`/follow-ups${qs(sp, { tab: "overdue" })}`} highlight={c.overdue > 0} />
        <StatCard label="Completed" value={c.completed} icon={CheckCircle2} tone="green" href={`/follow-ups${qs(sp, { tab: "completed" })}`} />
        <StatCard label="Missed" value={c.missed} icon={XCircle} tone="red" href={`/follow-ups${qs(sp, { tab: "missed" })}`} />
      </div>
      <Tabs tabs={tabs} active={tab} />
      <div className="card mb-4 p-4">
        <FilterBar date={["completed", "missed", "history"].includes(tab)} dateDefault="all" placeholder="Search client or phone…" filters={[
          ...(isMgr ? [{ key: "employee", label: "Employee", options: lk.agents.map((a) => ({ value: a.id, label: a.name })) }] : []),
          { key: "type", label: "Type", options: FOLLOWUP_TYPES }]} />
      </div>
      <div className="card overflow-hidden">
        {d.rows.length === 0 ? <EmptyState icon={CalendarCheck} title={tab === "overdue" ? "No overdue follow-ups" : "No follow-ups here"} message="Follow-ups are created from a lead, a call log, or the quick actions menu." /> :
        <Table cols={[{ key: "c", label: "Client" }, { key: "p", label: "Phone" }, { key: "e", label: "Assigned" }, { key: "d", label: "Date" }, { key: "t", label: "Time" }, { key: "ty", label: "Type" }, { key: "s", label: "Status" }, { key: "r", label: "Remarks / Outcome" }, { key: "cr", label: "Created" }, { key: "a", label: "Actions", align: "right" }]}
          rows={d.rows.map((f: any) => {
            const ref = { id: f.lead_id, name: f.client_name, phone: f.phone, property: f.interested_property, assignedTo: f.assigned_to };
            const open = ["pending", "missed"].includes(f.status) && can(me, "followups.manage");
            return { c: <Link href={`/leads/${f.lead_id}`} className="font-semibold hover:text-brand-600">{f.client_name}</Link>, p: f.phone, e: f.full_name,
              d: <span className={cn(f.overdue && "font-semibold text-red-600")}>{fmtDate(f.due_at, lk.tz)}</span>, t: <span className={cn(f.overdue && "font-semibold text-red-600")}>{fmtTime(f.due_at, lk.tz)}{f.overdue && <span className="block text-[11px]">{fmtRelative(f.due_at)}</span>}</span>,
              ty: label(FOLLOWUP_TYPES, f.follow_up_type), s: <Badge color={FOLLOWUP_COLOR[f.overdue ? "overdue" : f.status]}>{f.overdue ? "Overdue" : f.status}</Badge>,
              r: <span className="block max-w-[240px] truncate" title={f.outcome ?? f.remarks}>{f.outcome ?? f.remarks ?? "—"}</span>, cr: fmtDate(f.created_at, lk.tz),
              a: <span className="flex justify-end gap-1">{can(me, "calls.log") && f.status === "pending" && <ActionButton kind="call" lead={ref} icon="Phone" variant="icon" title="Call" />}
                {open && <ActionButton kind="fu_update" lead={ref} extra={{ id: f.id, action: "complete" }} label="Complete" />}
                {open && <ActionButton kind="fu_update" lead={ref} extra={{ id: f.id, action: "reschedule" }} icon="CalendarClock" variant="icon" title="Reschedule" />}</span> };
          })} />}
        <Pagination sp={sp} page={page} pageSize={pageSize} total={c[tab] ?? 0} />
      </div>
    </>
  );
}
