import { notFound } from "next/navigation";
import { Users, PhoneCall, BadgeCheck, Trophy, Banknote, Inbox } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { listLeads } from "@/lib/q/leads";
import { PageHeader, Pagination, StatCard } from "@/components/server";
import { LeadsTable } from "@/components/client/leads-table";
import { GroupEditor, GroupDelete, GroupAssign } from "@/components/client/groups";
import { EmptyState } from "@/components/empty";
import { FilterBar } from "@/components/client/filters";
import { fmtMoney } from "@/lib/utils";
import { paging, type SP } from "@/lib/qs";

export default async function GroupDetail({ params, searchParams }: { params: Promise<{ gid: string }>; searchParams: Promise<SP> }) {
  const me = await requireUser("groups.manage");
  const gid = Number((await params).gid);
  if (!gid) notFound();
  const sp = { ...(await searchParams), group: String(gid) };
  const lk = await getLookups();
  const { page, pageSize, offset } = paging(sp, 25);
  const d = await db(me, async (tx) => {
    const [g] = await tx`select g.*, e.full_name owner from lead_groups g left join employees e on e.id = g.assigned_to where g.id = ${gid} and g.deleted_at is null`;
    if (!g) return null;
    const [k] = await tx`select count(l.id) leads, count(case when l.last_contact_at is not null then l.id end) contacted, count(case when l.qualified_at is not null then l.id end) qualified,
        count(case when l.won_at is not null then l.id end) won, count(case when l.assigned_to is null then l.id end) unassigned,
        coalesce((select sum(s.deal_amount) from sales s join lead_group_members m2 on m2.lead_id = s.lead_id where m2.group_id = ${gid} and s.deleted_at is null and s.deal_status in ('booked','closed')),0) revenue
      from lead_group_members m join leads l on l.id = m.lead_id and l.deleted_at is null where m.group_id = ${gid}`;
    return { g, k, ...(await listLeads(tx, me, sp, lk.tz, { limit: pageSize, offset })) };
  });
  if (!d) notFound();
  return (
    <>
      <PageHeader title={d.g.name} subtitle={d.g.description ?? (d.g.owner ? `Owner: ${d.g.owner}` : undefined)} crumbs={[{ label: "Group Leads", href: "/leads/groups" }, { label: d.g.name }]}
        actions={<><GroupAssign id={gid} /><GroupEditor group={d.g} /><GroupDelete id={gid} /></>} />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Leads" value={d.k.leads} icon={Users} />
        <StatCard label="Contacted" value={d.k.contacted} icon={PhoneCall} tone="teal" />
        <StatCard label="Qualified" value={d.k.qualified} icon={BadgeCheck} tone="purple" />
        <StatCard label="Won" value={d.k.won} icon={Trophy} tone="green" />
        <StatCard label="Revenue" value={fmtMoney(d.k.revenue, lk.currency, true)} icon={Banknote} tone="green" />
        <StatCard label="Unassigned" value={d.k.unassigned} icon={Inbox} tone="amber" />
      </div>
      <div className="card mb-4 p-4"><FilterBar placeholder="Search in group…" filters={[{ key: "status", label: "Status", options: lk.statuses.map((s) => ({ value: s.key, label: s.name })) }]} /></div>
      <div className="card overflow-hidden">
        {d.rows.length === 0 ? <EmptyState title="No leads in this group" message="Go to the Lead List, select leads, and choose “Add to group”." /> : <LeadsTable rows={d.rows as any} compact />}
        <Pagination sp={sp} page={page} pageSize={pageSize} total={d.total} />
      </div>
    </>
  );
}
