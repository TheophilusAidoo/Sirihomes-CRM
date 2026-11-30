import Link from "next/link";
import { Users, UserPlus, Sparkles, BadgeCheck, Heart, PhoneCall, PhoneIncoming, Phone, CalendarCheck, CalendarCheck2, CalendarClock, AlarmClockOff, Trophy, XCircle, IdCard, UserCheck, ArrowRight } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db, getSettings } from "@/lib/db";
import { resolveRange } from "@/lib/dates";
import { dashboardStats, dashboardCharts } from "@/lib/q/dashboard";
import { PageHeader, StatCard, Card } from "@/components/server";
import { DateRange } from "@/components/client/filters";
import { SeriesChart, Donut, HBarChart, Funnel } from "@/components/client/charts";
import { Avatar, Badge } from "@/components/ui";
import { fmtMoney, fmtTime, fmtRelative } from "@/lib/utils";
import { qs, type SP } from "@/lib/qs";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const s = await getSettings();
  const tz = s.preferences.timezone, cur = s.company.currency;
  const leadsAccess = me.permissions.some((p) => p.startsWith("leads.view"));
  if (!leadsAccess) return <NonSalesDashboard name={me.fullName} />;
  const r = resolveRange(sp, tz, "this_month");
  const rq = { range: sp.range as string, from: sp.from as string, to: sp.to as string };
  const { stats, charts, today } = await db(me, async (tx) => ({
    stats: await dashboardStats(tx, r),
    charts: await dashboardCharts(tx, r),
    today: {
      fus: await tx`select f.id, f.due_at, f.follow_up_type, l.id lead_id, l.client_name, l.phone, (f.due_at < now()) overdue from follow_ups f join leads l on l.id = f.lead_id and l.deleted_at is null
        where f.status = 'pending' and f.due_at < (current_date + interval 1 day) ${can(me, "leads.view_all", "leads.view_team") ? tx`` : tx`and f.employee_id = ${me.employeeId}`} order by f.due_at limit 6`,
      meetings: await tx`select m.id, m.scheduled_at, m.location, m.meeting_type, l.id lead_id, l.client_name from meetings m join leads l on l.id = m.lead_id and l.deleted_at is null
        where m.status in ('scheduled','confirmed') and m.scheduled_at >= now() ${can(me, "leads.view_all", "leads.view_team") ? tx`` : tx`and m.employee_id = ${me.employeeId}`} order by m.scheduled_at limit 5`,
    },
  }));
  const { cur: c, live, d } = stats;
  const rangeQ = qs(rq);
  const leadsLink = (extra: Record<string, string>) => `/leads${qs({ ...rq }, extra)}`;
  const cards = [
    { label: "Total Leads", value: c.total_leads, icon: Users, tone: "blue", delta: d("total_leads"), href: leadsLink({}) },
    { label: "New Leads Today", value: live.new_today, icon: UserPlus, tone: "sky", delta: stats.newTodayDelta, hint: "vs yesterday", href: "/leads?range=today" },
    { label: "Fresh Leads", value: c.fresh, icon: Sparkles, tone: "teal", delta: d("fresh"), href: leadsLink({ status: "fresh" }) },
    { label: "Qualified Leads", value: c.qualified, icon: BadgeCheck, tone: "purple", delta: d("qualified"), href: `/qualified${rangeQ}`, highlight: true },
    { label: "Interested Leads", value: live.interested, icon: Heart, tone: "green", hint: "current pipeline", href: "/leads?status=interested&range=all" },
    { label: "Calling Leads", value: live.calling, icon: PhoneCall, tone: "amber", hint: "calling + call again", href: "/leads?status=calling,call_again&range=all" },
    { label: "Connected Calls", value: c.connected, icon: PhoneIncoming, tone: "green", delta: d("connected"), href: `/calls/history${qs(rq, { connected: "1" })}` },
    { label: "Total Calls Made", value: c.calls, icon: Phone, tone: "blue", delta: d("calls"), href: `/calls/history${rangeQ}` },
    { label: "Meetings Scheduled", value: c.meetings, icon: CalendarClock, tone: "purple", delta: d("meetings"), href: `/meetings${rangeQ}` },
    { label: "Meetings Completed", value: c.meetings_done, icon: CalendarCheck2, tone: "green", delta: d("meetings_done"), href: `/meetings${qs(rq, { status: "completed" })}` },
    { label: "Follow-ups Due Today", value: live.fu_today, icon: CalendarCheck, tone: "amber", hint: "pending today", href: "/follow-ups?tab=today" },
    { label: "Overdue Follow-ups", value: live.fu_overdue, icon: AlarmClockOff, tone: "red", hint: live.fu_overdue ? "needs attention" : "all clear", href: "/follow-ups?tab=overdue" },
    { label: "Won Leads", value: c.won, icon: Trophy, tone: "green", delta: d("won"), href: leadsLink({ status: "won", date: "won" }) },
    { label: "Lost Leads", value: c.lost, icon: XCircle, tone: "red", delta: d("lost"), href: leadsLink({ status: "lost", date: "lost" }) },
    { label: "Total Employees", value: live.employees, icon: IdCard, tone: "slate", hint: "active staff", href: can(me, "employees.view") ? "/employees" : undefined },
    { label: "Present Today", value: live.present, icon: UserCheck, tone: "teal", hint: `of ${live.employees} employees`, href: "/attendance" },
  ] as const;
  const ch = charts;
  return (
    <>
      <PageHeader title={`Good ${greet(tz)}, ${me.fullName.split(" ")[0]}`} subtitle={`Here's what's happening — ${r.label}${r.from ? ` (${r.from} → ${r.to})` : ""}`} />
      <div className="mb-6"><DateRange def="this_month" /></div>

      {(live.fu_overdue > 0 || live.fu_today > 0) && (
        <Link href={live.fu_overdue ? "/follow-ups?tab=overdue" : "/follow-ups?tab=today"} className={`mb-6 flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition hover:shadow-md ${live.fu_overdue ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
          <AlarmClockOff className="h-5 w-5 shrink-0" />
          <span><b>{live.fu_overdue} overdue</b> and <b>{live.fu_today} due today</b> follow-ups need your attention.</span>
          <ArrowRight className="ml-auto h-4 w-4" />
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        {cards.map((x) => <StatCard key={x.label} {...(x as any)} />)}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Lead vs Meeting" subtitle="Last 15 days" className="xl:col-span-2"><SeriesChart data={ch.leadVsMeeting as any} x="label" series={[{ key: "leads", label: "Leads" }, { key: "meetings", label: "Meetings" }]} /></Card>
        <Card title="Lead Status Breakdown" subtitle="Leads created in period, by current status">
          <Donut data={ch.statusBreakdown.map((s: any) => ({ name: s.name, value: s.value, color: s.color, href: `/leads${qs(rq, { status: s.key })}` }))} height={200} centerLabel="Leads" />
        </Card>
        <Card title="Lead Acquisition Trends" subtitle="New leads by source" className="xl:col-span-2">
          <SeriesChart type="area" stacked data={ch.acquisition} x="label" series={[...ch.srcNames.map((n, i) => ({ key: `s${i}`, label: n })), { key: "other", label: "Other sources", color: "#94a3b8" }]} />
        </Card>
        <Card title="Lead Conversion Funnel" subtitle="Leads created in period">
          <Funnel stages={[{ label: "Leads", value: ch.funnel.total }, { label: "Contacted", value: ch.funnel.contacted }, { label: "Connected", value: ch.funnel.connected }, { label: "Qualified", value: ch.funnel.qualified }, { label: "Meeting", value: ch.funnel.meeting }, { label: "Won", value: ch.funnel.won }]} />
        </Card>
        <Card title="Calling Activity Overview" subtitle="Dialed, connected and interested calls" className="xl:col-span-2">
          <SeriesChart type="line" data={ch.calling} x="label" series={[{ key: "dialed", label: "Dialed" }, { key: "connected", label: "Connected" }, { key: "interested", label: "Interested" }]} />
        </Card>
        <Card title="Monthly Sales Performance" subtitle="Won deals per month (12 months)"><SeriesChart data={ch.monthly as any} x="label" series={[{ key: "deals", label: "Deals won" }]} height={260} /></Card>
        <Card title="Revenue Performance" subtitle={`Booked & closed deal value (${cur})`} className="xl:col-span-2">
          <SeriesChart type="area" money currency={cur} data={ch.revenue} x="label" series={[{ key: "revenue", label: "Revenue" }, { key: "commission", label: "Commission" }]} />
        </Card>
        <Card title="Employee Performance" subtitle="Top agents in period" actions={can(me, "performance.view") ? <Link href={`/performance${rangeQ}`} className="text-xs font-semibold text-brand-600 hover:underline">View all</Link> : null}>
          <HBarChart data={ch.employees.map((e: any) => ({ name: e.full_name.split(" ")[0], calls: e.calls, meetings: e.meetings_done, won: e.won }))} y="name" series={[{ key: "calls", label: "Calls" }, { key: "meetings", label: "Meetings" }, { key: "won", label: "Won" }]} />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Today's Follow-ups" subtitle="Pending & overdue" actions={<Link href="/follow-ups" className="text-xs font-semibold text-brand-600 hover:underline">Open follow-ups</Link>} bodyClass="p-0">
          {today.fus.length === 0 ? <p className="p-8 text-center text-sm text-slate-400">No follow-ups due today</p> :
            <ul className="divide-y divide-slate-100">{today.fus.map((f: any) => (
              <li key={f.id}><Link href={`/leads/${f.lead_id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                <Avatar name={f.client_name} size={34} /><div className="min-w-0"><p className="truncate text-sm font-semibold">{f.client_name}</p><p className="text-xs text-slate-500">{f.phone} · {f.follow_up_type.replace("_", " ")}</p></div>
                <span className="ml-auto text-right">{f.overdue ? <Badge color="#dc2626">Overdue · {fmtRelative(f.due_at)}</Badge> : <Badge color="#f59e0b">{fmtTime(f.due_at, tz)}</Badge>}</span>
              </Link></li>))}</ul>}
        </Card>
        <Card title="Upcoming Meetings" actions={<Link href="/meetings" className="text-xs font-semibold text-brand-600 hover:underline">All meetings</Link>} bodyClass="p-0">
          {today.meetings.length === 0 ? <p className="p-8 text-center text-sm text-slate-400">No upcoming meetings scheduled.</p> :
            <ul className="divide-y divide-slate-100">{today.meetings.map((m: any) => (
              <li key={m.id}><Link href={`/leads/${m.lead_id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-violet-50 text-violet-700"><span className="text-[10px] font-bold uppercase">{new Intl.DateTimeFormat("en", { month: "short", timeZone: tz }).format(m.scheduled_at)}</span><span className="text-sm font-extrabold leading-none">{new Intl.DateTimeFormat("en", { day: "numeric", timeZone: tz }).format(m.scheduled_at)}</span></div>
                <div className="min-w-0"><p className="truncate text-sm font-semibold">{m.client_name}</p><p className="truncate text-xs text-slate-500">{fmtTime(m.scheduled_at, tz)} · {m.meeting_type === "online" ? "Online" : m.location}</p></div>
              </Link></li>))}</ul>}
        </Card>
      </div>
      {can(me, "sales.manage") && <p className="mt-6 text-center text-xs text-slate-400">Revenue figures are calculated from recorded deals · <Link href="/sales" className="font-semibold text-brand-600">Sales dashboard</Link> · Total in period {fmtMoney(ch.revenue.reduce((a: number, b: any) => a + b.revenue, 0), cur)}</p>}
    </>
  );
}

function greet(tz: string) { const h = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(new Date())); return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"; }

function NonSalesDashboard({ name }: { name: string }) {
  return (
    <>
      <PageHeader title={`Welcome, ${name.split(" ")[0]}`} subtitle="Your HR workspace" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[["/attendance", "Attendance", "Daily & monthly attendance, check-ins"], ["/leave", "Leave Management", "Review and approve leave requests"], ["/employees", "Employees", "Employee records and profiles"]].map(([h, t, dsc]) => (
          <Link key={h} href={h} className="card p-6 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-pop)]"><p className="font-bold">{t}</p><p className="mt-1 text-sm text-slate-500">{dsc}</p></Link>))}
      </div>
    </>
  );
}
