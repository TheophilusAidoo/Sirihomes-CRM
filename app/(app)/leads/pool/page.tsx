import { Inbox, Clock, AlertTriangle, CalendarDays } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { listLeads } from "@/lib/q/leads";
import { PageHeader, Pagination, StatCard } from "@/components/server";
import { FilterBar } from "@/components/client/filters";
import { LeadsTable } from "@/components/client/leads-table";
import { EmptyState } from "@/components/empty";
import { paging, type SP } from "@/lib/qs";

export const metadata = { title: "Lead Pool" };
export default async function Pool({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("leads.assign");
  const sp = { ...(await searchParams), assigned: "none" };
  const lk = await getLookups();
  const { page, pageSize, offset } = paging(sp, 25);
  const d = await db(me, async (tx) => ({
    ...(await listLeads(tx, me, { sort: "created", dir: "asc", ...sp }, lk.tz, { limit: pageSize, offset })),
    stats: (await tx`select count(*) total, count(case when created_at >= current_date then 1 end) today,
        count(case when created_at < now() - interval 24 hour then 1 end) over24, count(case when created_at < now() - interval 7 day then 1 end) over7,
        coalesce(timestampdiff(hour, min(created_at), now()), 0) oldest_h
      from leads where deleted_at is null and assigned_to is null`)[0],
  }));
  return (
    <>
      <PageHeader title="Lead Pool" subtitle="Unassigned leads waiting for an owner. Oldest first." crumbs={[{ label: "Lead Management" }, { label: "Lead Pool" }]} />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Unassigned leads" value={d.stats.total} icon={Inbox} tone="amber" />
        <StatCard label="Added today" value={d.stats.today} icon={CalendarDays} />
        <StatCard label="Waiting > 24 hours" value={d.stats.over24} icon={Clock} tone="red" />
        <StatCard label="Waiting > 7 days" value={d.stats.over7} icon={AlertTriangle} tone="red" hint={d.stats.total ? `oldest: ${Math.round(d.stats.oldest_h / 24)} days` : "pool is empty"} />
      </div>
      <div className="card mb-4 p-4"><FilterBar placeholder="Search pool…" filters={[{ key: "source", label: "Source", options: lk.sources.map((s) => ({ value: s.id, label: s.name })) }, { key: "priority", label: "Priority", options: [{ value: "urgent", label: "Urgent" }, { value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }] }]} /></div>
      <div className="card overflow-hidden">
        {d.rows.length === 0 ? <EmptyState icon={Inbox} title="The lead pool is empty" message="Every lead has an owner. New unassigned leads will appear here." /> : <LeadsTable rows={d.rows as any} compact />}
        <Pagination sp={sp} page={page} pageSize={pageSize} total={d.total} />
      </div>
      <p className="mt-3 text-xs text-slate-500">Tip: select leads and use <b>Assign</b>, or distribute the whole pool automatically from <a href="/leads/assignment" className="font-semibold text-brand-600">Lead Assignment</a>.</p>
    </>
  );
}
