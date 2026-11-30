import Link from "next/link";
import { BadgeCheck, Trophy, Handshake, Percent } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { resolveRange } from "@/lib/dates";
import { within } from "@/lib/q/common";
import { PageHeader, Table, Pagination, StatCard, Card } from "@/components/server";
import { FilterBar, ExportMenu } from "@/components/client/filters";
import { HBarChart } from "@/components/client/charts";
import { Badge } from "@/components/ui";
import { EmptyState } from "@/components/empty";
import { TIMELINES, label } from "@/lib/constants";
import { fmtDate, fmtMoney, pct } from "@/lib/utils";
import { paging, str, type SP } from "@/lib/qs";

export const metadata = { title: "Qualified Leads" };
export default async function Qualified({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("leads.view_all", "leads.view_team", "leads.view_own");
  const sp = await searchParams;
  const lk = await getLookups();
  const r = resolveRange(sp, lk.tz, "this_month");
  const { page, pageSize, offset } = paging(sp, 25);
  const q = str(sp, "q"), emp = str(sp, "employee");
  const d = await db(me, async (tx) => {
    const W = tx`l.deleted_at is null and l.qualified_at is not null ${r.preset !== "all" ? within(tx, "l.qualified_at", r) : tx``} ${emp ? tx`and l.assigned_to = ${emp}` : tx``}
      ${str(sp, "timeline") ? tx`and l.buying_timeline = ${str(sp, "timeline")!}` : tx``} ${q ? tx`and (l.client_name like ${"%" + q + "%"} or l.interested_property like ${"%" + q + "%"})` : tx``}`;
    const [k] = await tx`select count(*) total, count(case when l.won_at is not null then 1 end) won,
        count(case when exists (select 1 from meetings m where m.lead_id = l.id and m.status not in ('cancelled')) then 1 end) with_meeting, coalesce(sum(l.budget_max),0) pipeline from leads l where ${W}`;
    const rows = await tx`select l.id, l.client_name, l.phone, l.interested_property, l.budget_min, l.budget_max, l.buying_timeline, l.qualified_at, l.qualification_remarks,
        e.full_name agent, s.name status_name, s.color status_color from leads l join lead_statuses s on s.id = l.status_id left join employees e on e.id = l.assigned_to
      where ${W} order by l.qualified_at desc limit ${pageSize} offset ${offset}`;
    const perEmp = await tx`select coalesce(e.full_name,'Unassigned') name, count(*) qualified, count(case when l.won_at is not null then 1 end) won
      from leads l left join employees e on e.id = l.assigned_to where ${W} group by 1 order by 2 desc limit 12`;
    return { k, rows, perEmp };
  });
  const money = (v: any) => (v ? fmtMoney(v, lk.currency, true) : "?");
  return (
    <>
      <PageHeader title="Qualified Leads" subtitle="Clients confirmed to have genuine buying interest" crumbs={[{ label: "Sales Activities" }, { label: "Qualified Leads" }]} actions={<ExportMenu report="qualified" />} />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Qualified in period" value={d.k.total} icon={BadgeCheck} tone="purple" highlight />
        <StatCard label="With meeting" value={d.k.with_meeting} icon={Handshake} tone="blue" hint={`${pct(d.k.with_meeting, d.k.total)}% of qualified`} />
        <StatCard label="Converted to won" value={d.k.won} icon={Trophy} tone="green" hint={`${pct(d.k.won, d.k.total)}% conversion`} />
        <StatCard label="Pipeline (max budget)" value={fmtMoney(d.k.pipeline, lk.currency, true)} icon={Percent} tone="teal" hint="sum of max budgets" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <div className="card mb-4 p-4"><FilterBar date dateDefault="this_month" placeholder="Search client or property…" filters={[...(can(me, "leads.view_all", "leads.view_team") ? [{ key: "employee", label: "Agent", options: lk.agents.map((a) => ({ value: a.id, label: a.name })) }] : []), { key: "timeline", label: "Timeline", options: TIMELINES }]} /></div>
          <div className="card overflow-hidden">
            {d.rows.length === 0 ? <EmptyState icon={BadgeCheck} title="No qualified leads in this period" message="Mark a lead as qualified from its profile or the status menu." /> :
            <Table cols={[{ key: "c", label: "Client" }, { key: "p", label: "Phone" }, { key: "pr", label: "Interested Property" }, { key: "b", label: "Budget" }, { key: "t", label: "Timeline" }, { key: "a", label: "Agent" }, { key: "q", label: "Qualified On" }, { key: "s", label: "Current Status" }, { key: "r", label: "Qualification Remarks" }]}
              rows={d.rows.map((l: any) => ({ c: <Link href={`/leads/${l.id}`} className="font-semibold hover:text-brand-600">{l.client_name}</Link>, p: l.phone, pr: l.interested_property ?? "—", b: l.budget_min || l.budget_max ? `${money(l.budget_min)} – ${money(l.budget_max)}` : "—",
                t: label(TIMELINES, l.buying_timeline), a: l.agent ?? "—", q: fmtDate(l.qualified_at, lk.tz), s: <Badge color={l.status_color}>{l.status_name}</Badge>, r: <span className="block max-w-[240px] truncate" title={l.qualification_remarks}>{l.qualification_remarks ?? "—"}</span> }))} />}
            <Pagination sp={sp} page={page} pageSize={pageSize} total={d.k.total} />
          </div>
        </div>
        <Card title="Qualified Leads per Employee"><HBarChart data={d.perEmp as any} y="name" series={[{ key: "qualified", label: "Qualified" }, { key: "won", label: "Won" }]} /></Card>
      </div>
    </>
  );
}
