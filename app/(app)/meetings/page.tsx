import Link from "next/link";
import { CalendarDays, CalendarClock, CalendarCheck2, CalendarX2, UserX } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db, type Tx } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { resolveRange } from "@/lib/dates";
import { within } from "@/lib/q/common";
import { PageHeader, Table, Pagination, StatCard, Tabs } from "@/components/server";
import { FilterBar, ExportMenu } from "@/components/client/filters";
import { ActionButton } from "@/components/client/action-button";
import { Badge } from "@/components/ui";
import { EmptyState } from "@/components/empty";
import { MEETING_COLOR, MEETING_TYPES, MEETING_STATUSES, label } from "@/lib/constants";
import { fmtDate, fmtTime } from "@/lib/utils";
import { paging, qs, str, type SP } from "@/lib/qs";

export const metadata = { title: "Meetings" };
const TABS: Record<string, string> = { today: "Today", upcoming: "Upcoming", missed: "Missed / No-show", completed: "Completed", cancelled: "Cancelled", all: "All" };
function tabWhere(tx: Tx, t: string) {
  switch (t) {
    case "today": return tx`m.scheduled_at >= current_date and m.scheduled_at < (current_date + interval 1 day) and m.status <> 'rescheduled'`;
    case "upcoming": return tx`m.status in ('scheduled','confirmed') and m.scheduled_at >= now()`;
    case "missed": return tx`(m.status = 'no_show' or (m.status in ('scheduled','confirmed') and m.scheduled_at < now()))`;
    case "completed": return tx`m.status = 'completed'`;
    case "cancelled": return tx`m.status = 'cancelled'`;
    default: return tx`true`;
  }
}

export default async function Meetings({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("leads.view_all", "leads.view_team", "leads.view_own");
  const sp = await searchParams;
  const status = str(sp, "status");
  const tab = TABS[str(sp, "tab") ?? ""] ? str(sp, "tab")! : status ? "all" : "upcoming";
  const lk = await getLookups();
  const isMgr = can(me, "leads.view_all", "leads.view_team");
  const emp = isMgr ? str(sp, "employee") : str(sp, "employee") ?? me.employeeId;
  const r = resolveRange(sp, lk.tz, "all");
  const { page, pageSize, offset } = paging(sp, 25);
  const q = str(sp, "q");
  const d = await db(me, async (tx) => {
    const base = tx`l.deleted_at is null ${emp ? tx`and m.employee_id = ${emp}` : tx``} ${str(sp, "type") ? tx`and m.meeting_type = ${str(sp, "type")!}` : tx``} ${status ? tx`and m.status = ${status}` : tx``}
      ${q ? tx`and (l.client_name like ${"%" + q + "%"} or m.location like ${"%" + q + "%"})` : tx``} ${r.preset !== "all" ? within(tx, "m.scheduled_at", r) : tx``}`;
    const cols = Object.keys(TABS).map((t) => tx`count(case when ${tabWhere(tx, t)} then 1 end) ${tx(t)}`).reduce((a, b) => tx`${a}, ${b}`);
    const [c] = await tx`select ${cols} from meetings m join leads l on l.id = m.lead_id where ${base}`;
    const rows = await tx`select m.id, m.scheduled_at, m.location, m.meeting_type, m.meeting_link, m.status, m.remarks, m.outcome, l.id lead_id, l.client_name, l.phone, l.interested_property, l.assigned_to, e.full_name,
        (m.status in ('scheduled','confirmed') and m.scheduled_at < now()) overdue
      from meetings m join leads l on l.id = m.lead_id join employees e on e.id = m.employee_id where ${base} and ${tabWhere(tx, tab)}
      order by ${["upcoming", "today"].includes(tab) ? tx`m.scheduled_at asc` : tx`m.scheduled_at desc`} limit ${pageSize} offset ${offset}`;
    return { c, rows };
  });
  const tabs = Object.entries(TABS).map(([k, l]) => ({ key: k, label: l, count: d.c[k], href: `/meetings${qs(sp, { tab: k, page: null })}` }));
  return (
    <>
      <PageHeader title="Meetings" subtitle="Client meetings and site visits" crumbs={[{ label: "Sales Activities" }, { label: "Meetings" }]} actions={<ExportMenu report="meetings" />} />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-5">
        <StatCard label="Meetings Today" value={d.c.today} icon={CalendarDays} tone="blue" href={`/meetings${qs(sp, { tab: "today" })}`} />
        <StatCard label="Upcoming" value={d.c.upcoming} icon={CalendarClock} tone="purple" href={`/meetings${qs(sp, { tab: "upcoming" })}`} />
        <StatCard label="Completed" value={d.c.completed} icon={CalendarCheck2} tone="green" href={`/meetings${qs(sp, { tab: "completed" })}`} />
        <StatCard label="Cancelled" value={d.c.cancelled} icon={CalendarX2} tone="slate" href={`/meetings${qs(sp, { tab: "cancelled" })}`} />
        <StatCard label="Missed" value={d.c.missed} icon={UserX} tone="red" hint="no-show or not closed" href={`/meetings${qs(sp, { tab: "missed" })}`} />
      </div>
      <Tabs tabs={tabs} active={tab} />
      <div className="card mb-4 p-4">
        <FilterBar date dateDefault="all" placeholder="Search client or location…" filters={[...(isMgr ? [{ key: "employee", label: "Employee", options: lk.agents.map((a) => ({ value: a.id, label: a.name })) }] : []), { key: "type", label: "Type", options: MEETING_TYPES }, { key: "status", label: "Status", options: MEETING_STATUSES }]} />
      </div>
      <div className="card overflow-hidden">
        {d.rows.length === 0 ? <EmptyState icon={CalendarDays} title="No meetings here" message="Schedule meetings from a lead's profile or the lead list actions." /> :
        <Table cols={[{ key: "c", label: "Client" }, { key: "p", label: "Phone" }, { key: "pr", label: "Property" }, { key: "e", label: "Employee" }, { key: "d", label: "Date" }, { key: "t", label: "Time" }, { key: "l", label: "Location" }, { key: "ty", label: "Type" }, { key: "s", label: "Status" }, { key: "r", label: "Remarks" }, { key: "a", label: "", align: "right" }]}
          rows={d.rows.map((m: any) => ({ c: <Link href={`/leads/${m.lead_id}`} className="font-semibold hover:text-brand-600">{m.client_name}</Link>, p: m.phone, pr: m.interested_property ?? "—", e: m.full_name, d: fmtDate(m.scheduled_at, lk.tz), t: fmtTime(m.scheduled_at, lk.tz),
            l: m.meeting_type === "online" && m.meeting_link ? <a href={m.meeting_link} target="_blank" className="text-brand-600 underline">Join</a> : <span className="block max-w-[180px] truncate">{m.location ?? "—"}</span>, ty: label(MEETING_TYPES, m.meeting_type),
            s: m.overdue ? <Badge color="#dc2626">Not closed</Badge> : <Badge color={MEETING_COLOR[m.status]}>{label(MEETING_STATUSES, m.status)}</Badge>, r: <span className="block max-w-[200px] truncate">{m.outcome ?? m.remarks ?? "—"}</span>,
            a: ["scheduled", "confirmed"].includes(m.status) && can(me, "meetings.manage") ? <ActionButton kind="mt_update" lead={{ id: m.lead_id, name: m.client_name, phone: m.phone, property: m.interested_property, assignedTo: m.assigned_to }} extra={{ id: m.id, status: m.overdue ? "completed" : "confirmed" }} label="Update" /> : null }))} />}
        <Pagination sp={sp} page={page} pageSize={pageSize} total={d.c[tab] ?? 0} />
      </div>
    </>
  );
}
