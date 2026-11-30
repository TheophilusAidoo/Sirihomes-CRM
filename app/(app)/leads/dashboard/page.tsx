import { Users, Inbox, AlarmClockOff, CalendarX, Flame, BadgeCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { resolveRange, bucketFor } from "@/lib/dates";
import { within, buckets, trunc } from "@/lib/q/common";
import { PageHeader, StatCard, Card } from "@/components/server";
import { DateRange } from "@/components/client/filters";
import { SeriesChart, Donut, HBarChart } from "@/components/client/charts";
import { TIMELINES, PRIORITY_COLOR, label } from "@/lib/constants";
import { qs, type SP } from "@/lib/qs";

export const metadata = { title: "Lead Dashboard" };
const PT = ["#0638c9", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];

export default async function LeadDashboard({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("leads.view_all", "leads.view_team", "leads.view_own");
  const sp = await searchParams;
  const lk = await getLookups();
  const r = resolveRange(sp, lk.tz, "this_month");
  const rq = { range: sp.range as string, from: sp.from as string, to: sp.to as string };
  const d = await db(me, async (tx) => {
    const W = within(tx, "l.created_at", r);
    const [k] = await tx`select count(*) total, count(case when l.assigned_to is null then 1 end) unassigned, count(case when l.priority in ('high','urgent') then 1 end) hot,
        count(case when l.qualified_at is not null then 1 end) qualified from leads l where l.deleted_at is null ${W}`;
    const [live] = await tx`select count(case when l.next_follow_up_at < now() then 1 end) overdue,
        count(case when l.next_follow_up_at is null and s.key not in ('won','lost','invalid_number','dnd','not_interested') then 1 end) no_fu
      from leads l join lead_statuses s on s.id = l.status_id where l.deleted_at is null`;
    const byStatus = await tx`select s.key, s.name, s.color, count(l.id) value from lead_statuses s left join leads l on l.status_id = s.id and l.deleted_at is null ${W} group by s.id order by s.sort_order`;
    const bySource = await tx`select coalesce(src.name,'Unknown') name, count(*) leads, count(case when l.won_at is not null then 1 end) won from leads l left join lead_sources src on src.id = l.source_id where l.deleted_at is null ${W} group by 1 order by 2 desc limit 10`;
    const byType = await tx`select coalesce(pt.name,'Not specified') name, count(*) value from leads l left join property_types pt on pt.id = l.property_type_id where l.deleted_at is null ${W} group by 1 order by 2 desc`;
    const byCountry = await tx`select coalesce(l.country,'Unknown') name, count(*) leads from leads l where l.deleted_at is null ${W} group by 1 order by 2 desc limit 8`;
    const byPriority = await tx`select l.priority name, count(*) value from leads l where l.deleted_at is null ${W} group by 1`;
    const byTimeline = await tx`select coalesce(l.buying_timeline,'unknown') k, count(*) value from leads l where l.deleted_at is null ${W} group by 1 order by 2 desc`;
    const unit = bucketFor(r);
    const b = await buckets(tx, r, unit);
    const tr = await tx`select ${trunc(tx, unit, "l.created_at")} d, count(*) leads, count(case when l.qualified_at is not null then 1 end) qualified from leads l where l.deleted_at is null ${W} group by 1`;
    const trend = b.map((x) => { const t = tr.find((y) => y.d === x.d); return { label: x.label, leads: t?.leads ?? 0, qualified: t?.qualified ?? 0 }; });
    return { k, live, byStatus, bySource, byType, byCountry, byPriority, byTimeline, trend };
  });
  return (
    <>
      <PageHeader title="Lead Dashboard" subtitle={`Lead pipeline analytics · ${r.label}`} crumbs={[{ label: "Lead Management" }, { label: "Lead Dashboard" }]} />
      <div className="mb-6"><DateRange def="this_month" /></div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Leads in period" value={d.k.total} icon={Users} href={`/leads${qs(rq)}`} />
        <StatCard label="Qualified" value={d.k.qualified} icon={BadgeCheck} tone="purple" href={`/qualified${qs(rq)}`} />
        <StatCard label="Hot (high/urgent)" value={d.k.hot} icon={Flame} tone="pink" href={`/leads${qs(rq, { priority: "urgent" })}`} />
        <StatCard label="Unassigned" value={d.k.unassigned} icon={Inbox} tone="amber" href="/leads/pool" />
        <StatCard label="Overdue follow-ups" value={d.live.overdue} icon={AlarmClockOff} tone="red" href="/leads?followup=overdue" />
        <StatCard label="No follow-up set" value={d.live.no_fu} icon={CalendarX} tone="slate" href="/reports/missing-follow-up" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Lead Trend" subtitle="New vs qualified" className="xl:col-span-2"><SeriesChart type="area" data={d.trend} x="label" series={[{ key: "leads", label: "New leads" }, { key: "qualified", label: "Qualified" }]} /></Card>
        <Card title="Status Breakdown"><Donut data={d.byStatus.map((s: any) => ({ name: s.name, value: s.value, color: s.color, href: `/leads${qs(rq, { status: s.key })}` }))} height={200} /></Card>
        <Card title="Leads by Source" subtitle="With won deals" className="xl:col-span-2"><SeriesChart data={d.bySource as any} x="name" series={[{ key: "leads", label: "Leads" }, { key: "won", label: "Won" }]} /></Card>
        <Card title="Property Type"><Donut data={d.byType.map((s: any, i: number) => ({ name: s.name, value: s.value, color: PT[Math.min(i, 7)] }))} height={200} /></Card>
        <Card title="Top Countries"><HBarChart data={d.byCountry as any} y="name" series={[{ key: "leads", label: "Leads" }]} /></Card>
        <Card title="Priority"><Donut data={d.byPriority.map((s: any) => ({ name: s.name, value: s.value, color: PRIORITY_COLOR[s.name] }))} height={200} /></Card>
        <Card title="Buying Timeline"><Donut data={d.byTimeline.map((s: any, i: number) => ({ name: label(TIMELINES, s.k === "unknown" ? null : s.k) === "—" ? "Unknown" : label(TIMELINES, s.k), value: s.value, color: PT[Math.min(i, 7)] }))} height={200} /></Card>
      </div>
    </>
  );
}
