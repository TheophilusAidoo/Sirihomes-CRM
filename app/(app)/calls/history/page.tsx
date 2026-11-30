import Link from "next/link";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { resolveRange } from "@/lib/dates";
import { callWhere } from "@/lib/q/calls";
import { PageHeader, Table, Pagination } from "@/components/server";
import { FilterBar, ExportMenu } from "@/components/client/filters";
import { ActionButton } from "@/components/client/action-button";
import { Badge } from "@/components/ui";
import { CALL_COLOR, CALL_STATUSES, label } from "@/lib/constants";
import { fmtDate, fmtTime, fmtDuration } from "@/lib/utils";
import { paging, type SP } from "@/lib/qs";

export const metadata = { title: "Call History" };
export default async function CallHistory({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("leads.view_all", "leads.view_team", "leads.view_own");
  const sp = await searchParams;
  const lk = await getLookups();
  const r = resolveRange(sp, lk.tz, "this_month");
  const { page, pageSize, offset } = paging(sp, 25);
  const d = await db(me, async (tx) => {
    const W = callWhere(tx, sp, r);
    const [rows, [t]] = await Promise.all([
      tx`select c.id, c.called_at, c.duration_seconds, c.call_status, c.remarks, c.next_follow_up_at, c.provider, l.id lead_id, l.client_name, l.phone, l.interested_property, l.assigned_to, e.full_name
        from call_logs c join leads l on l.id = c.lead_id join employees e on e.id = c.employee_id where ${W} order by c.called_at desc limit ${pageSize} offset ${offset}`,
      tx`select count(*) n, count(case when c.is_connected then 1 end) connected, coalesce(sum(c.duration_seconds),0) talk from call_logs c join leads l on l.id = c.lead_id where ${W}`,
    ]);
    return { rows, t };
  });
  return (
    <>
      <PageHeader title="Call History" subtitle={`${d.t.n.toLocaleString()} calls · ${d.t.connected.toLocaleString()} connected · ${fmtDuration(d.t.talk)} talk time`} crumbs={[{ label: "Sales Activities" }, { label: "Call History" }]} actions={<ExportMenu report="calls" />} />
      <div className="card mb-4 p-4">
        <FilterBar date dateDefault="this_month" placeholder="Search client, phone or remarks…" filters={[
          ...(can(me, "leads.view_all", "leads.view_team") ? [{ key: "employee", label: "Employee", options: lk.agents.map((a) => ({ value: a.id, label: a.name })) }] : []),
          { key: "status", label: "Call status", options: CALL_STATUSES }, { key: "connected", label: "Connected", options: [{ value: "1", label: "Connected only" }] },
        ]} />
      </div>
      <div className="card overflow-hidden">
        <Table cols={[{ key: "c", label: "Client" }, { key: "p", label: "Phone" }, { key: "e", label: "Employee" }, { key: "d", label: "Date" }, { key: "t", label: "Time" }, { key: "dur", label: "Duration", align: "right" }, { key: "s", label: "Status" }, { key: "r", label: "Remarks" }, { key: "n", label: "Next Follow-up" }, { key: "a", label: "" }]}
          rows={d.rows.map((c: any) => ({ c: <Link href={`/leads/${c.lead_id}`} className="font-semibold hover:text-brand-600">{c.client_name}</Link>, p: c.phone, e: c.full_name, d: fmtDate(c.called_at, lk.tz), t: fmtTime(c.called_at, lk.tz), dur: fmtDuration(c.duration_seconds),
            s: <Badge color={CALL_COLOR[c.call_status]}>{label(CALL_STATUSES, c.call_status)}</Badge>, r: <span className="block max-w-[260px] truncate" title={c.remarks}>{c.remarks ?? "—"}</span>, n: c.next_follow_up_at ? fmtDate(c.next_follow_up_at, lk.tz, true) : "—",
            a: can(me, "calls.log") ? <ActionButton kind="call" lead={{ id: c.lead_id, name: c.client_name, phone: c.phone, property: c.interested_property, assignedTo: c.assigned_to }} icon="PhoneCall" variant="icon" title="Call again" /> : null }))} />
        <Pagination sp={sp} page={page} pageSize={pageSize} total={d.t.n} />
      </div>
    </>
  );
}
