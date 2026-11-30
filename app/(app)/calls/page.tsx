import Link from "next/link";
import { PhoneCall, Hourglass, CalendarDays, PhoneOutgoing, PhoneIncoming, Heart, ThumbsDown, RotateCcw, PhoneOff, Ban, Timer } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { resolveRange } from "@/lib/dates";
import { within } from "@/lib/q/common";
import { empFilter, dateWiseCalls } from "@/lib/q/calls";
import { PageHeader, StatCard, Card, Table } from "@/components/server";
import { FilterBar, ExportMenu } from "@/components/client/filters";
import { Donut, SeriesChart } from "@/components/client/charts";
import { ActionButton } from "@/components/client/action-button";
import { Badge } from "@/components/ui";
import { CALL_COLOR } from "@/lib/constants";
import { fmtDate, fmtNum, fmtRelative, pct, fmtDuration } from "@/lib/utils";
import { qs, str, type SP } from "@/lib/qs";

export const metadata = { title: "Calling Dashboard" };
export default async function Calling({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("leads.view_all", "leads.view_team", "leads.view_own");
  const sp = await searchParams;
  const lk = await getLookups();
  const r = resolveRange(sp, lk.tz, "today");
  const isMgr = can(me, "leads.view_all", "leads.view_team");
  const emp = isMgr ? str(sp, "employee") : me.employeeId;
  const d = await db(me, async (tx) => {
    const [k] = await tx`select
      (select count(*) from leads l join lead_statuses s on s.id = l.status_id where l.deleted_at is null and s.key in ('calling','call_again') ${empFilter(tx, "l.assigned_to", emp)}) calling_leads,
      (select count(*) from leads l join lead_statuses s on s.id = l.status_id where l.deleted_at is null and s.key in ('fresh','new') and not exists (select 1 from call_logs c where c.lead_id = l.id) ${empFilter(tx, "l.assigned_to", emp)}) pending,
      (select count(*) from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where c.called_at >= current_date ${empFilter(tx, "c.employee_id", emp)}) today`;
    const [c] = await tx`select count(*) dialed, count(case when c.is_connected then 1 end) connected, count(case when c.call_status='interested' then 1 end) interested,
        count(case when c.call_status='not_interested' then 1 end) not_interested, count(case when c.call_status='call_again' then 1 end) call_again,
        count(case when c.call_status='invalid_number' then 1 end) invalid, count(case when c.call_status='dnd' then 1 end) dnd,
        count(case when c.call_status in ('no_answer','busy','switched_off') then 1 end) unanswered, coalesce(avg(case when c.is_connected then c.duration_seconds end),0) avg_talk
      from call_logs c join leads l on l.id = c.lead_id and l.deleted_at is null where true ${within(tx, "c.called_at", r)} ${empFilter(tx, "c.employee_id", emp)}`;
    const daily = await dateWiseCalls(tx, r, emp);
    const queue = await tx`select l.id, l.client_name, l.phone, l.interested_property, l.next_follow_up_at, l.assigned_to, s.name status_name, s.color status_color,
        case when l.next_follow_up_at < now() then 'overdue' when l.next_follow_up_at < (current_date + interval 1 day) then 'today' else 'new' end reason
      from leads l join lead_statuses s on s.id = l.status_id where l.deleted_at is null and l.assigned_to = ${emp ?? me.employeeId}
        and ((l.next_follow_up_at < (current_date + interval 1 day)) or (s.key in ('fresh','new') and not exists (select 1 from call_logs c where c.lead_id = l.id)))
      order by (l.next_follow_up_at is null), l.next_follow_up_at, l.created_at limit 8`;
    return { k, c, daily, queue };
  });
  const c = d.c;
  const rq = { range: sp.range as string ?? "today", from: sp.from as string, to: sp.to as string, employee: emp && isMgr ? emp : undefined } as any;
  const H = (extra: any) => `/calls/history${qs(rq, extra)}`;
  return (
    <>
      <PageHeader title="Calling Dashboard" subtitle={`${r.label}${emp && isMgr ? ` · ${lk.agents.find((a) => a.id === emp)?.name ?? ""}` : isMgr ? " · all employees" : " · your calls"}`} crumbs={[{ label: "Sales Activities" }, { label: "Calling Dashboard" }]}
        actions={<Link href={H({})} className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold hover:bg-slate-50">Call history</Link>} />
      <div className="mb-6"><FilterBar date dateDefault="today" search={false} filters={isMgr ? [{ key: "employee", label: "Employee", options: lk.agents.map((a) => ({ value: a.id, label: a.name })) }] : []} /></div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total Calling Leads" value={d.k.calling_leads} icon={PhoneCall} tone="amber" hint="calling + call again" href="/leads?status=calling,call_again" />
        <StatCard label="Pending Leads" value={d.k.pending} icon={Hourglass} tone="slate" hint="never called" href="/leads?status=fresh,new" />
        <StatCard label="Today's Calls" value={d.k.today} icon={CalendarDays} tone="sky" hint="since midnight" href="/calls/history?range=today" />
        <StatCard label="Total Dialed" value={c.dialed} icon={PhoneOutgoing} tone="blue" hint={r.label} href={H({})} />
        <StatCard label="Connected" value={c.connected} icon={PhoneIncoming} tone="teal" hint={`${pct(c.connected, c.dialed)}% connect rate`} href={H({ connected: "1" })} highlight />
        <StatCard label="Interested" value={c.interested} icon={Heart} tone="green" href={H({ status: "interested" })} hint={`${pct(c.interested, c.connected)}% of connected`} />
        <StatCard label="Not Interested" value={c.not_interested} icon={ThumbsDown} tone="slate" href={H({ status: "not_interested" })} hint="in period" />
        <StatCard label="Call Again" value={c.call_again} icon={RotateCcw} tone="amber" href={H({ status: "call_again" })} hint="in period" />
        <StatCard label="Invalid Numbers" value={c.invalid} icon={PhoneOff} tone="red" href={H({ status: "invalid_number" })} hint="in period" />
        <StatCard label="DND" value={c.dnd} icon={Ban} tone="red" href={H({ status: "dnd" })} hint="do not disturb" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Call Status Breakdown" subtitle={`${fmtNum(c.dialed)} calls · avg talk ${fmtDuration(c.avg_talk)}`}>
          <Donut height={200} centerLabel="Calls" data={[
            { name: "Interested", value: c.interested, color: CALL_COLOR.interested, href: H({ status: "interested" }) },
            { name: "Not Interested", value: c.not_interested, color: CALL_COLOR.not_interested, href: H({ status: "not_interested" }) },
            { name: "Call Again", value: c.call_again, color: CALL_COLOR.call_again, href: H({ status: "call_again" }) },
            { name: "DND", value: c.dnd, color: CALL_COLOR.dnd, href: H({ status: "dnd" }) },
            { name: "Invalid Number", value: c.invalid, color: CALL_COLOR.invalid_number, href: H({ status: "invalid_number" }) },
            { name: "Connected (other)", value: c.connected - c.interested - c.not_interested - c.call_again - c.dnd, color: CALL_COLOR.connected },
            { name: "No answer / busy", value: c.unanswered, color: "#cbd5e1" },
          ]} />
        </Card>
        <Card title="Call Queue" subtitle={emp && emp !== me.employeeId ? "Selected agent's queue" : "Your leads to call now"} className="xl:col-span-2" bodyClass="p-0">
          {d.queue.length === 0 ? <p className="p-10 text-center text-sm text-slate-400">Queue is clear — no overdue, due-today or uncalled leads.</p> :
            <ul className="divide-y divide-slate-100">{d.queue.map((l: any) => (
              <li key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1"><Link href={`/leads/${l.id}`} className="font-semibold hover:text-brand-600">{l.client_name}</Link><p className="text-xs text-slate-500">{l.phone} · {l.interested_property ?? "—"}</p></div>
                <Badge color={l.status_color}>{l.status_name}</Badge>
                {l.reason === "overdue" ? <Badge color="#dc2626">Overdue {fmtRelative(l.next_follow_up_at)}</Badge> : l.reason === "today" ? <Badge color="#f59e0b">Due {fmtDate(l.next_follow_up_at, lk.tz, true)}</Badge> : <Badge color="#0ea5e9">Never called</Badge>}
                {can(me, "calls.log") && <ActionButton kind="call" lead={{ id: l.id, name: l.client_name, phone: l.phone, property: l.interested_property, assignedTo: l.assigned_to }} label="Call" icon="Phone" variant="success" />}
              </li>))}</ul>}
        </Card>
      </div>
      <Card title="Calling Trend" className="mt-6"><SeriesChart data={[...d.daily].reverse().map((x: any) => ({ label: fmtDate(x.d, lk.tz), dialed: x.dialed, connected: x.connected, interested: x.interested }))} x="label" series={[{ key: "dialed", label: "Dialed" }, { key: "connected", label: "Connected" }, { key: "interested", label: "Interested" }]} height={240} /></Card>
      <Card title="Date-wise Calling Report" className="mt-6" bodyClass="p-0" actions={<ExportMenu report="calls-daily" />}>
        <Table cols={[{ key: "d", label: "Date" }, { key: "dialed", label: "Total Dialed", align: "right" }, { key: "connected", label: "Connected", align: "right" }, { key: "leads", label: "Unique Leads", align: "right" }, { key: "interested", label: "Interested", align: "right" }, { key: "not_interested", label: "Not Interested", align: "right" }, { key: "call_again", label: "Call Again", align: "right" }, { key: "dnd", label: "DND", align: "right" }, { key: "invalid", label: "Invalid", align: "right" }, { key: "talk", label: "Talk Time", align: "right" }]}
          rows={d.daily.map((x: any) => ({ ...x, d: <Link href={H({ range: "custom", from: x.d, to: x.d })} className="font-semibold hover:text-brand-600">{fmtDate(x.d, lk.tz)}</Link>, talk: <span className="inline-flex items-center gap-1"><Timer className="h-3 w-3 text-slate-400" />{fmtDuration(x.talk)}</span> }))}
          footer={{ d: "Total", ...Object.fromEntries(["dialed", "connected", "leads", "interested", "not_interested", "call_again", "dnd", "invalid"].map((k) => [k, fmtNum(d.daily.reduce((a: number, b: any) => a + b[k], 0))])), talk: fmtDuration(d.daily.reduce((a: number, b: any) => a + b.talk, 0)) }} />
      </Card>
    </>
  );
}
