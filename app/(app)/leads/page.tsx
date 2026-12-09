import Link from "next/link";
import { Plus } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { listLeads } from "@/lib/q/leads";
import { PageHeader, Pagination } from "@/components/server";
import { FilterBar, ExportMenu } from "@/components/client/filters";
import { LeadsTable } from "@/components/client/leads-table";
import { ImportLeadsButton } from "@/components/client/import-leads";
import { EmptyState } from "@/components/empty";
import { PRIORITIES, TIMELINES } from "@/lib/constants";
import { paging, type SP } from "@/lib/qs";

export const metadata = { title: "Lead List" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("leads.view_all", "leads.view_team", "leads.view_own");
  const sp = await searchParams;
  const lk = await getLookups();
  const { page, pageSize, offset } = paging(sp, 25);
  const { rows, total, groups } = await db(me, async (tx) => ({
    ...(await listLeads(tx, me, sp, lk.tz, { limit: pageSize, offset })),
    groups: can(me, "groups.manage") ? await tx`select id, name from lead_groups where deleted_at is null order by name` : [],
  }));
  const scope = can(me, "leads.view_all") ? "all company leads" : can(me, "leads.view_team") ? "your team's leads and the lead pool" : "leads assigned to you";
  return (
    <>
      <PageHeader title="Lead List" subtitle={`${total.toLocaleString()} leads · showing ${scope}`} crumbs={[{ label: "Lead Management" }, { label: "Lead List" }]}
        actions={<>
          {can(me, "leads.export", "leads.view_all") && <ExportMenu report="leads" />}
          {can(me, "leads.create") && <ImportLeadsButton canAssign={can(me, "leads.assign")} />}
          {can(me, "leads.create") && <Link href="/leads/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"><Plus className="h-4 w-4" />Add Lead</Link>}
        </>} />
      <div className="card mb-4 p-4">
        <FilterBar date dateDefault="all" placeholder="Search name, phone, email, lead ID or property…" filters={[
          { key: "status", label: "Status", options: lk.statuses.map((s) => ({ value: s.key, label: s.name })) },
          { key: "source", label: "Source", options: lk.sources.map((s) => ({ value: s.id, label: s.name })) },
          ...(can(me, "leads.view_all", "leads.view_team") ? [{ key: "assigned", label: "Assigned", options: [{ value: "me", label: "Assigned to me" }, { value: "none", label: "Unassigned" }, ...lk.agents.map((a) => ({ value: a.id, label: a.name }))] }] : []),
          { key: "priority", label: "Priority", options: PRIORITIES },
          { key: "ptype", label: "Property type", options: lk.propertyTypes.map((s) => ({ value: s.id, label: s.name })) },
          { key: "followup", label: "Follow-up", options: [{ value: "overdue", label: "Overdue" }, { value: "today", label: "Due today" }, { value: "none", label: "No follow-up" }] },
          { key: "timeline", label: "Timeline", options: TIMELINES },
          ...(groups.length ? [{ key: "group", label: "Group", options: groups.map((g: any) => ({ value: g.id, label: g.name })) }] : []),
        ]} />
      </div>
      <div className="card overflow-hidden">
        {rows.length === 0 ? <EmptyState title="No leads found" message="Try adjusting your filters or add a new lead." action={can(me, "leads.create") ? <Link href="/leads/new" className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Add Lead</Link> : undefined} />
          : <LeadsTable rows={rows as any} groups={groups as any} />}
        <Pagination sp={sp} page={page} pageSize={pageSize} total={total} />
      </div>
    </>
  );
}
