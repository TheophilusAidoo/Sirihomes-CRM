import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db, getSettings } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { PageHeader, Card, Table, Pagination } from "@/components/server";
import { DistributeForm, AutoAssignSettings, AvailabilityToggle } from "@/components/client/assignment";
import { Avatar, Badge } from "@/components/ui";
import { FilterBar } from "@/components/client/filters";
import { fmtDate } from "@/lib/utils";
import { paging, str, type SP } from "@/lib/qs";
import { CLOSED_STATUS } from "@/lib/leads-core";

export const metadata = { title: "Lead Assignment" };
export default async function Assignment({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("leads.assign");
  const sp = await searchParams;
  const lk = await getLookups();
  const s = await getSettings();
  const { page, pageSize, offset } = paging(sp, 15);
  const emp = str(sp, "employee");
  const d = await db(me, async (tx) => ({
    pool: (await tx`select count(*) n from leads where deleted_at is null and assigned_to is null`)[0].n as number,
    load: await tx`select e.id, e.full_name, e.avatar_url, e.is_available,
        exists (select 1 from attendance a where a.employee_id = e.id and a.work_date = current_date and a.check_in_at is not null and a.check_out_at is null) present,
        count(l.id) total, count(case when s.key not in ${tx(CLOSED_STATUS)} then l.id end) open, count(case when l.assigned_at >= current_date then l.id end) today, max(l.assigned_at) last_assigned
      from employees e left join leads l on l.assigned_to = e.id and l.deleted_at is null left join lead_statuses s on s.id = l.status_id
      where e.id in ${tx(lk.agents.map((a) => a.id).concat(["00000000-0000-0000-0000-000000000000"]))} group by e.id order by open desc`,
    history: await tx`select a.id, a.created_at, a.method, a.note, l.id lead_id, l.client_name, l.lead_code, f.full_name from_name, t.full_name to_name, b.full_name by_name
      from lead_assignments a join leads l on l.id = a.lead_id and l.deleted_at is null left join employees f on f.id = a.from_employee left join employees t on t.id = a.to_employee left join employees b on b.id = a.assigned_by
      where true ${emp ? tx`and (a.to_employee = ${emp} or a.from_employee = ${emp})` : tx``} order by a.created_at desc limit ${pageSize} offset ${offset}`,
    total: (await tx`select count(*) n from lead_assignments a join leads l on l.id = a.lead_id and l.deleted_at is null where true ${emp ? tx`and (a.to_employee = ${emp} or a.from_employee = ${emp})` : tx``}`)[0].n as number,
  }));
  return (
    <>
      <PageHeader title="Lead Assignment" subtitle="Distribute leads, balance workload and audit every assignment." crumbs={[{ label: "Lead Management" }, { label: "Lead Assignment" }]}
        actions={<Link href="/leads/pool" className="inline-flex h-10 items-center rounded-xl bg-amber-50 px-4 text-sm font-semibold text-amber-700 ring-1 ring-amber-200">{d.pool} unassigned in pool →</Link>} />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Automatic Distribution" subtitle="Assign leads from the pool in one click" className="xl:col-span-2"><DistributeForm poolCount={d.pool} /></Card>
        <Card title="New Lead Auto-assignment"><AutoAssignSettings enabled={!!s.assignment?.auto_assign_new} method={s.assignment?.method ?? "round_robin"} /></Card>
      </div>
      <Card title="Leads per Employee" subtitle="Workload and availability (available + checked-in agents receive 'by availability' leads)" className="mt-6" bodyClass="p-0">
        <Table cols={[{ key: "n", label: "Employee" }, { key: "o", label: "Open Leads", align: "right" }, { key: "t", label: "Total Assigned", align: "right" }, { key: "td", label: "Assigned Today", align: "right" }, { key: "l", label: "Last Assigned" }, { key: "p", label: "Attendance" }, { key: "a", label: "Available" }, { key: "v", label: "" }]}
          rows={d.load.map((e: any) => ({ n: <span className="flex items-center gap-2.5"><Avatar name={e.full_name} src={e.avatar_url} size={30} /><b>{e.full_name}</b></span>, o: e.open, t: e.total, td: e.today, l: e.last_assigned ? fmtDate(e.last_assigned, lk.tz, true) : "—",
            p: e.present ? <Badge color="#16a34a">Checked in</Badge> : <Badge color="#94a3b8">Not checked in</Badge>, a: <AvailabilityToggle id={e.id} on={e.is_available} />, v: <Link className="text-xs font-semibold text-brand-600" href={`/leads?assigned=${e.id}`}>View leads</Link> }))} />
      </Card>
      <Card title="Assignment History" subtitle="Who assigned each lead, and when" className="mt-6" bodyClass="p-0">
        <div className="border-b border-slate-100 p-4"><FilterBar search={false} filters={[{ key: "employee", label: "Employee", options: lk.agents.map((a) => ({ value: a.id, label: a.name })) }]} /></div>
        <Table cols={[{ key: "d", label: "Date" }, { key: "l", label: "Lead" }, { key: "f", label: "From" }, { key: "t", label: "To" }, { key: "b", label: "Assigned By" }, { key: "m", label: "Method" }, { key: "n", label: "Note" }]}
          rows={d.history.map((a: any) => ({ d: fmtDate(a.created_at, lk.tz, true), l: <Link href={`/leads/${a.lead_id}`} className="font-semibold hover:text-brand-600">{a.client_name} <span className="font-mono text-xs text-slate-400">{a.lead_code}</span></Link>,
            f: a.from_name ?? <span className="text-slate-400">Lead Pool</span>, t: a.to_name ?? <span className="text-slate-400">Lead Pool</span>, b: a.by_name ?? "System", m: <Badge color="#0638C9">{a.method.replace("_", " ")}</Badge>, n: a.note ?? "—" }))} />
        <Pagination sp={sp} page={page} pageSize={pageSize} total={d.total} />
      </Card>
    </>
  );
}
