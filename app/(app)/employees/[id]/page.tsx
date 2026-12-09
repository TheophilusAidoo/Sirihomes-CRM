import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil, Mail, Phone, MapPin, Flag, Building, Briefcase, UserCog, CalendarDays, ShieldCheck, LifeBuoy, Users, PhoneCall, PhoneIncoming, Heart, BadgeCheck, CalendarCheck2, Trophy, Percent, ListChecks } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { resolveRange } from "@/lib/dates";
import { employeePerformance } from "@/lib/q/dashboard";
import { PageHeader, Card, StatCard, Table } from "@/components/server";
import { DateRange } from "@/components/client/filters";
import { Avatar, Badge } from "@/components/ui";
import { DeleteEmployee, ChangePassword } from "@/components/client/employee-actions";
import { EMPLOYEE_COLOR, EMPLOYEE_STATUSES, ATTENDANCE_COLOR, ATTENDANCE_STATUSES, label } from "@/lib/constants";
import { fmtDate, fmtTime, fmtMoney } from "@/lib/utils";
import type { SP } from "@/lib/qs";

export default async function EmployeeProfile({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const me = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const self = id === me.employeeId;
  if (!self && !can(me, "employees.view")) redirect("/forbidden");
  const sp = await searchParams;
  const lk = await getLookups();
  const r = resolveRange(sp, lk.tz, "this_month");
  const sensitive = self || can(me, "employees.manage");
  const d = await db(me, async (tx) => {
    const [e] = await tx`select e.*, d.name dept, p.name position, m.full_name manager, m.id manager_id, r.name role, u.last_login_at, u.is_active login_active
      from employees e left join departments d on d.id = e.department_id left join job_positions p on p.id = e.position_id left join employees m on m.id = e.manager_id
        left join user_roles u on u.employee_id = e.id left join roles r on r.id = u.role_id where e.id = ${id} and e.deleted_at is null`;
    if (!e) return null;
    const [perf] = await employeePerformance(tx, r, 1, id);
    const att = await tx`select work_date, check_in_at, check_out_at, worked_minutes, status, is_late, is_early_departure from attendance where employee_id = ${id} order by work_date desc limit 30`;
    const [attSum] = await tx`select count(case when status in ('present','late','half_day') then 1 end) present, count(case when is_late then 1 end) late, count(case when status = 'on_leave' then 1 end) on_leave_n,
        coalesce(round(avg(worked_minutes) / 60.0, 1), 0) avg_hours from attendance where employee_id = ${id} ${r.from ? tx`and work_date >= ${r.from}` : tx``} and work_date <= ${r.to}`;
    const team = await tx`select id, full_name, avatar_url from employees where manager_id = ${id} and deleted_at is null order by full_name`;
    const activity = await tx`select id, description, created_at from activity_logs where actor_id = ${id} order by created_at desc limit 12`;
    return { e, perf, att, attSum, team, activity };
  });
  if (!d) notFound();
  const e = d.e, p = d.perf ?? {};
  const I = ({ icon: Ic, k, v }: any) => <div className="flex items-start gap-3 py-2"><Ic className="mt-0.5 h-4 w-4 text-slate-400" /><div><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{k}</p><p className="text-sm font-medium">{v || "—"}</p></div></div>;
  return (
    <>
      <PageHeader title={e.full_name} crumbs={[{ label: "Employees", href: can(me, "employees.view") ? "/employees" : undefined }, { label: e.full_name }]}
        actions={<>{self && <ChangePassword />}{can(me, "employees.manage") && <Link href={`/employees/${id}/edit`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold hover:bg-slate-50"><Pencil className="h-4 w-4" />Edit</Link>}{can(me, "employees.manage") && !self && <DeleteEmployee id={id} name={e.full_name} />}</>} />
      <div className="grid gap-6 xl:grid-cols-[340px_1fr]">
        <div className="min-w-0 space-y-6">
          <div className="card overflow-hidden">
            <div className="h-20 bg-gradient-to-r from-brand-600 to-indigo-700" />
            <div className="-mt-10 px-5 pb-5 text-center">
              <Avatar name={e.full_name} src={e.avatar_url} size={80} className="mx-auto ring-4" />
              <p className="mt-2 text-lg font-bold">{e.full_name}</p><p className="text-sm text-slate-500">{e.position ?? "—"} · {e.dept ?? "—"}</p>
              <div className="mt-2 flex justify-center gap-2"><Badge color={EMPLOYEE_COLOR[e.status]}>{label(EMPLOYEE_STATUSES, e.status)}</Badge>{e.role && <Badge color="#0638C9" dot={false}>{e.role}</Badge>}</div>
            </div>
          </div>
          <Card title="Personal Information" bodyClass="py-2">
            <I icon={ShieldCheck} k="Employee ID" v={e.employee_code} /><I icon={Mail} k="Email" v={e.email} /><I icon={Phone} k="Phone" v={e.phone} />
            <I icon={Flag} k="Nationality / Gender" v={[e.nationality, e.gender].filter(Boolean).join(" · ")} />
            {sensitive && <><I icon={MapPin} k="Address" v={e.address} /><I icon={LifeBuoy} k="Emergency contact" v={[e.emergency_contact_name, e.emergency_contact_phone].filter(Boolean).join(" · ")} /></>}
          </Card>
          <Card title="Employment" bodyClass="py-2">
            <I icon={Building} k="Department" v={e.dept} /><I icon={Briefcase} k="Position" v={e.position} />
            <I icon={UserCog} k="Manager" v={e.manager_id ? <Link className="text-brand-600" href={`/employees/${e.manager_id}`}>{e.manager}</Link> : null} />
            <I icon={CalendarDays} k="Joined" v={e.joining_date ? fmtDate(String(e.joining_date), lk.tz) : null} />
            <I icon={ShieldCheck} k="Login" v={e.role ? `${e.login_active ? "Active" : "Disabled"} · last sign-in ${e.last_login_at ? fmtDate(e.last_login_at, lk.tz, true) : "never"}` : "No login account"} />
          </Card>
          {d.team.length > 0 && <Card title={`Team (${d.team.length})`} bodyClass="space-y-2">{d.team.map((t: any) => <Link key={t.id} href={`/employees/${t.id}`} className="flex items-center gap-2 rounded-lg p-1 hover:bg-slate-50"><Avatar name={t.full_name} src={t.avatar_url} size={28} /><span className="text-sm font-medium">{t.full_name}</span></Link>)}</Card>}
        </div>
        <div className="min-w-0 space-y-6">
          <div><DateRange def="this_month" /></div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            <StatCard label="Assigned Leads" value={p.assigned ?? 0} icon={Users} hint="currently" href={`/leads?assigned=${id}`} />
            <StatCard label="Calls Made" value={p.calls ?? 0} icon={PhoneCall} tone="sky" hint={r.label} />
            <StatCard label="Connected Calls" value={p.connected ?? 0} icon={PhoneIncoming} tone="teal" hint={r.label} />
            <StatCard label="Interested Clients" value={p.interested ?? 0} icon={Heart} tone="green" hint={r.label} />
            <StatCard label="Qualified Leads" value={p.qualified ?? 0} icon={BadgeCheck} tone="purple" hint={r.label} />
            <StatCard label="Meetings Completed" value={p.meetings_done ?? 0} icon={CalendarCheck2} tone="blue" hint={r.label} />
            <StatCard label="Won Leads" value={p.won ?? 0} icon={Trophy} tone="green" hint={p.revenue ? fmtMoney(p.revenue, lk.currency, true) : r.label} />
            <StatCard label="Conversion Rate" value={`${p.conversion_rate ?? 0}%`} icon={Percent} tone="amber" hint="won / assigned" />
            <StatCard label="Follow-up Completion" value={`${p.fu_rate ?? 0}%`} icon={ListChecks} tone="pink" hint={`${p.fu_done ?? 0} of ${p.fu_due ?? 0} due`} />
            <StatCard label="Days Present" value={d.attSum.present} icon={CalendarDays} tone="teal" hint={`${d.attSum.late} late · ${d.attSum.avg_hours}h avg`} />
          </div>
          <Card title="Attendance History" subtitle="Last 30 records" bodyClass="p-0">
            <Table cols={[{ key: "d", label: "Date" }, { key: "i", label: "Check-in" }, { key: "o", label: "Check-out" }, { key: "h", label: "Hours", align: "right" }, { key: "s", label: "Status" }]}
              rows={d.att.map((a: any) => ({ d: fmtDate(a.work_date, lk.tz), i: a.check_in_at ? fmtTime(a.check_in_at, lk.tz) : "—", o: a.check_out_at ? fmtTime(a.check_out_at, lk.tz) : "—", h: a.worked_minutes != null ? `${Math.floor(a.worked_minutes / 60)}h ${a.worked_minutes % 60}m` : "—",
                s: <span className="flex gap-1"><Badge color={ATTENDANCE_COLOR[a.status]}>{label(ATTENDANCE_STATUSES, a.status)}</Badge>{a.is_early_departure && <Badge color="#ea580c">Early out</Badge>}</span> }))} />
          </Card>
          <Card title="Recent Activity" bodyClass="p-0">
            {d.activity.length === 0 ? <p className="p-6 text-center text-sm text-slate-400">No activity recorded.</p> : <ul className="divide-y divide-slate-100">{d.activity.map((a: any) => <li key={a.id} className="flex justify-between gap-4 px-5 py-2.5 text-sm"><span className="truncate">{a.description}</span><span className="shrink-0 text-xs text-slate-400">{fmtDate(a.created_at, lk.tz, true)}</span></li>)}</ul>}
          </Card>
        </div>
      </div>
    </>
  );
}
