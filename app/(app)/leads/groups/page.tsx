import Link from "next/link";
import { FolderKanban } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { PageHeader } from "@/components/server";
import { GroupEditor } from "@/components/client/groups";
import { Avatar } from "@/components/ui";
import { EmptyState } from "@/components/empty";
import { fmtMoney, pct } from "@/lib/utils";

export const metadata = { title: "Group Leads" };
export default async function Groups() {
  const me = await requireUser("groups.manage");
  const lk = await getLookups();
  const groups = await db(me, (tx) => tx`
    select g.*, e.full_name owner, count(l.id) leads,
      count(case when l.last_contact_at is not null then l.id end) contacted, count(case when l.qualified_at is not null then l.id end) qualified,
      count(case when l.won_at is not null then l.id end) won, count(case when l.assigned_to is null then l.id end) unassigned,
      coalesce((select sum(s.deal_amount) from sales s join lead_group_members m2 on m2.lead_id = s.lead_id where m2.group_id = g.id and s.deleted_at is null and s.deal_status in ('booked','closed')), 0) revenue
    from lead_groups g left join employees e on e.id = g.assigned_to left join lead_group_members m on m.group_id = g.id left join leads l on l.id = m.lead_id and l.deleted_at is null
    where g.deleted_at is null group by g.id, e.full_name order by g.created_at desc`);
  return (
    <>
      <PageHeader title="Group Leads" subtitle="Organise leads into campaigns, projects or segments and track each group's performance." crumbs={[{ label: "Lead Management" }, { label: "Group Leads" }]} actions={<GroupEditor />} />
      {groups.length === 0 ? <div className="card"><EmptyState icon={FolderKanban} title="No lead groups yet" message="Create a group, then add leads from the Lead List using bulk selection → Add to group." /></div> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((g: any) => (
            <Link key={g.id} href={`/leads/groups/${g.id}`} className="card group block overflow-hidden transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-pop)]">
              <div className="h-1.5" style={{ background: g.color }} />
              <div className="p-5">
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-bold group-hover:text-brand-700">{g.name}</p><p className="line-clamp-1 text-xs text-slate-500">{g.description || "No description"}</p></div>
                  {g.owner && <Avatar name={g.owner} size={30} />}</div>
                <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                  {[["Leads", g.leads], ["Contacted", g.contacted], ["Qualified", g.qualified], ["Won", g.won]].map(([k, v]) => <div key={k} className="rounded-xl bg-slate-50 py-2"><p className="font-bold tabular-nums">{v}</p><p className="text-[10px] font-semibold uppercase text-slate-400">{k}</p></div>)}
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct(g.won, g.leads)}%` }} /></div>
                <div className="mt-2 flex justify-between text-xs text-slate-500"><span>Conversion {pct(g.won, g.leads)}%</span><span className="font-semibold text-navy">{fmtMoney(g.revenue, lk.currency, true)}</span></div>
              </div>
            </Link>))}
        </div>)}
    </>
  );
}
