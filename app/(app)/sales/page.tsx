import Link from "next/link";
import { Banknote, CalendarDays, CalendarRange, CalendarClock, Calendar, TrendingUp, Trophy, Calculator } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { PageHeader, StatCard, Card, Table } from "@/components/server";
import { SeriesChart, Donut, HBarChart } from "@/components/client/charts";
import { RecordDeal, DealActions } from "@/components/client/sales";
import { Badge } from "@/components/ui";
import { DEAL_COLOR, REVENUE_DEAL } from "@/lib/constants";
import { fmtDate, fmtMoney, todayIn } from "@/lib/utils";
import { monthList, monthLabel, addMonths } from "@/lib/q/common";

export const metadata = { title: "Sales & Revenue" };
export default async function Sales() {
  const me = await requireUser("sales.manage", "sales.create");
  const lk = await getLookups();
  const cur = lk.currency;
  const d = await db(me, async (tx) => {
    const R = tx`s.deleted_at is null and s.deal_status in ${tx(REVENUE_DEAL)}`;
    const [k] = await tx`select coalesce(sum(s.deal_amount),0) total,
        coalesce(sum(case when s.deal_date = current_date then s.deal_amount end),0) today,
        coalesce(sum(case when s.deal_date > (current_date - interval 7 day) then s.deal_amount end),0) d7,
        coalesce(sum(case when s.deal_date > (current_date - interval 30 day) then s.deal_amount end),0) d30,
        coalesce(sum(case when s.deal_date >= makedate(year(current_date), 1) + interval (quarter(current_date) - 1) quarter then s.deal_amount end),0) \`quarter\`,
        coalesce(sum(case when s.deal_date >= makedate(year(current_date), 1) then s.deal_amount end),0) \`year\`,
        count(*) deals, coalesce(avg(s.deal_amount),0) avg, coalesce(sum(s.commission),0) commission
      from sales s join leads l on l.id = s.lead_id where ${R}`;
    const months = monthList(addMonths(todayIn(lk.tz), -11), todayIn(lk.tz));
    const mrows = await tx`select date_format(s.deal_date, '%Y-%m-01') m, sum(s.deal_amount) revenue, sum(s.commission) commission from sales s join leads l on l.id = s.lead_id
      where ${R} and s.deal_date >= ${months[0]} group by 1`;
    const monthly = months.map((m) => { const x = mrows.find((r) => r.m === m); return { label: monthLabel(m), revenue: x?.revenue ?? 0, commission: x?.commission ?? 0 }; });
    const byAgent = await tx`select coalesce(e.full_name,'—') name, count(*) deals, sum(s.deal_amount) revenue from sales s join leads l on l.id = s.lead_id left join employees e on e.id = s.employee_id where ${R} and s.deal_date >= makedate(year(current_date), 1) group by e.full_name order by 3 desc limit 10`;
    const pay = await tx`select s.payment_status k, sum(s.deal_amount) value from sales s join leads l on l.id = s.lead_id where ${R} group by s.payment_status`;
    const recent = await tx`select s.*, s.id, s.property_value, s.deal_amount, s.commission, l.client_name, l.phone, l.interested_property, l.assigned_to, e.full_name agent
      from sales s join leads l on l.id = s.lead_id left join employees e on e.id = s.employee_id where s.deleted_at is null order by s.deal_date desc, s.created_at desc limit 25`;
    return { k, monthly, byAgent, pay, recent };
  });
  const k = d.k;
  const M = (v: number) => fmtMoney(v, cur, v >= 1e6);
  return (
    <>
      <PageHeader title="Sales & Revenue" subtitle="Calculated from recorded booked & closed deals" crumbs={[{ label: "Sales Activities" }, { label: "Sales & Revenue" }]}
        actions={<><Link href="/reports/sales" className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold hover:bg-slate-50">Sales report</Link><RecordDeal /></>} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <StatCard label="Total Revenue" value={M(k.total)} icon={Banknote} tone="green" highlight hint={`${fmtMoney(k.commission, cur, true)} commission`} />
        <StatCard label="Revenue Today" value={M(k.today)} icon={CalendarDays} tone="sky" hint="deals dated today" />
        <StatCard label="Last 7 Days" value={M(k.d7)} icon={CalendarRange} tone="blue" hint="rolling" />
        <StatCard label="Last 30 Days" value={M(k.d30)} icon={CalendarClock} tone="teal" hint="rolling" />
        <StatCard label="This Quarter" value={M(k.quarter)} icon={Calendar} tone="purple" hint="quarter to date" />
        <StatCard label="This Year" value={M(k.year)} icon={TrendingUp} tone="green" hint="year to date" />
        <StatCard label="Total Won Deals" value={k.deals} icon={Trophy} tone="amber" hint="booked + closed" href="/reports/sales?range=all" />
        <StatCard label="Average Deal Value" value={M(k.avg)} icon={Calculator} tone="slate" hint="per deal" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Monthly Revenue" subtitle="Last 12 months" className="xl:col-span-2"><SeriesChart money currency={cur} data={d.monthly as any} x="label" series={[{ key: "revenue", label: "Revenue" }, { key: "commission", label: "Commission" }]} /></Card>
        <Card title="Payment Status" subtitle="Deal value by payment state"><Donut money currency={cur} centerLabel="Deal value" height={190} data={d.pay.map((p: any) => ({ name: p.k, value: p.value, color: DEAL_COLOR[p.k] ?? "#64748b" }))} /></Card>
      </div>
      <Card title="Deals Won by Agent" subtitle="Year to date" className="mt-6"><HBarChart data={d.byAgent as any} y="name" series={[{ key: "deals", label: "Deals" }]} /></Card>
      <Card title="Recent Deals" className="mt-6" bodyClass="p-0">
        <Table cols={[{ key: "d", label: "Date" }, { key: "c", label: "Client" }, { key: "p", label: "Property" }, { key: "v", label: "Value", align: "right" }, { key: "a", label: "Deal Amount", align: "right" }, { key: "cm", label: "Commission", align: "right" }, { key: "ag", label: "Agent" }, { key: "ps", label: "Payment" }, { key: "ds", label: "Status" }, { key: "x", label: "" }]}
          rows={d.recent.map((s: any) => ({ d: fmtDate(s.deal_date, lk.tz), c: <Link href={`/leads/${s.lead_id}`} className="font-semibold hover:text-brand-600">{s.client_name}</Link>, p: s.property_name, v: fmtMoney(s.property_value, cur), a: <b>{fmtMoney(s.deal_amount, cur)}</b>, cm: fmtMoney(s.commission, cur), ag: s.agent ?? "—",
            ps: <Badge color={DEAL_COLOR[s.payment_status]}>{s.payment_status}</Badge>, ds: <Badge color={DEAL_COLOR[s.deal_status]}>{s.deal_status}</Badge>,
            x: can(me, "sales.manage") ? <DealActions sale={s} lead={{ id: s.lead_id, name: s.client_name, phone: s.phone, property: s.interested_property, assignedTo: s.assigned_to }} /> : null }))} />
      </Card>
    </>
  );
}
