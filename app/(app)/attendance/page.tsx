import { Users, UserCheck, UserX, Clock, Plane, CalendarDays } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db, getSettings } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { attendanceGrid } from "@/lib/q/attendance";
import { PageHeader, StatCard, Table, Tabs, Card } from "@/components/server";
import { FilterBar, ExportMenu } from "@/components/client/filters";
import { AttendanceEditor } from "@/components/client/attendance";
import { AttendanceWidget } from "@/components/client/attendance-widget";
import { Avatar, Badge } from "@/components/ui";
import { ATTENDANCE_COLOR, ATTENDANCE_STATUSES, label } from "@/lib/constants";
import { fmtDate, fmtTime, todayIn, toLocalInput, cn } from "@/lib/utils";
import { addDays } from "@/lib/dates";
import { qs, str, type SP } from "@/lib/qs";
import Link from "next/link";

export const metadata = { title: "Attendance" };
const COLOR: Record<string, string> = { ...ATTENDANCE_COLOR, weekend: "#cbd5e1", pending: "#e2e8f0", na: "#f1f5f9" };
const SHORT: Record<string, string> = { present: "P", late: "L", absent: "A", half_day: "H", on_leave: "LV", holiday: "HO", weekend: "–", pending: "·", na: "" };
const hm = (m: number | null) => (m == null ? "—" : `${Math.floor(m / 60)}h ${m % 60}m`);

export default async function Attendance({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const lk = await getLookups();
  const s = await getSettings();
  const manage = can(me, "attendance.manage");
  const tab = manage ? (str(sp, "tab") ?? "daily") : "mine";
  const today = todayIn(lk.tz);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(str(sp, "date") ?? "") ? str(sp, "date")! : today;
  const month = /^\d{4}-\d{2}$/.test(str(sp, "month") ?? "") ? str(sp, "month")! : today.slice(0, 7);
  const mFrom = `${month}-01`, mTo = addDays(addDays(mFrom, 32).slice(0, 8) + "01", -1);
  const weekend = s.attendance.weekend_days ?? [0, 6];
  const f = { dept: Number(str(sp, "dept")) || undefined, employee: str(sp, "employee") };
  const d = await db(me, async (tx) => {
    const emps = manage ? await tx`select id, full_name from employees where deleted_at is null order by full_name` : [];
    if (tab === "mine") {
      const [rec] = await tx`select * from attendance where employee_id = ${me.employeeId} and work_date = current_date`;
      return { emps, rec, grid: await attendanceGrid(tx, mFrom, mTo, weekend, { employee: me.employeeId }) };
    }
    const [k] = await tx`select (select count(*) from employees where deleted_at is null and status in ('active','on_leave')) total,
      count(case when a.status in ('present','late','half_day') then 1 end) present, count(case when a.is_late then 1 end) late, count(case when a.status = 'on_leave' then 1 end) on_leave_n
      from attendance a join employees e on e.id = a.employee_id and e.deleted_at is null where a.work_date = ${date}`;
    const grid = tab === "daily" ? await attendanceGrid(tx, date, date, weekend, f) : await attendanceGrid(tx, mFrom, mTo, weekend, f);
    return { emps, k, grid };
  });
  const tabs = [{ key: "daily", label: "Daily", href: `/attendance${qs(sp, { tab: "daily" })}` }, { key: "monthly", label: "Monthly", href: `/attendance${qs(sp, { tab: "monthly" })}` }, { key: "mine", label: "My Attendance", href: `/attendance?tab=mine` }];
  const empRows = (grid: any[]) => { const m = new Map<string, any>(); for (const g of grid) { const e = m.get(g.employee_id) ?? { ...g, days: [] as any[] }; e.days.push(g); m.set(g.employee_id, e); } return [...m.values()]; };
  const counts = (days: any[]) => ({ P: days.filter((x) => ["present", "late"].includes(x.status)).length, L: days.filter((x) => x.is_late).length, A: days.filter((x) => x.status === "absent").length, H: days.filter((x) => x.status === "half_day").length, LV: days.filter((x) => x.status === "on_leave").length, mins: days.reduce((a, b) => a + (b.worked_minutes ?? 0), 0) });
  const monthNav = (n: number) => { const [y, mm] = month.split("-").map(Number); const dt = new Date(Date.UTC(y, mm - 1 + n, 1)); return dt.toISOString().slice(0, 7); };
  const daily = tab === "daily" ? (d as any).grid : [];
  const absent = daily.filter((x: any) => x.status === "absent" || (x.status === "pending" && date === today)).length;

  return (
    <>
      <PageHeader title="Attendance" subtitle={`Working hours ${s.attendance.work_start}–${s.attendance.work_end} · ${s.attendance.grace_minutes} min grace`} crumbs={[{ label: "Employees" }, { label: "Attendance" }]}
        actions={manage ? <><ExportMenu report="attendance" /><AttendanceEditor employees={d.emps as any} date={date} /></> : null} />
      {manage && <Tabs tabs={tabs} active={tab} />}

      {tab === "mine" && (
        <>
          <div className="card mb-6 flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><CalendarDays className="h-7 w-7" /></div>
            <div className="flex-1"><p className="text-lg font-bold">{fmtDate(today, lk.tz)}</p>
              <p className="text-sm text-slate-500">{(d as any).rec?.check_in_at ? `Checked in at ${fmtTime((d as any).rec.check_in_at, lk.tz)}${(d as any).rec.check_out_at ? ` · out at ${fmtTime((d as any).rec.check_out_at, lk.tz)} (${hm((d as any).rec.worked_minutes)})` : ""}${(d as any).rec.is_late ? " · Late" : ""}` : "You haven't checked in yet today."}</p></div>
            <AttendanceWidget initial={(d as any).rec ? { checkIn: (d as any).rec.check_in_at?.toISOString() ?? null, checkOut: (d as any).rec.check_out_at?.toISOString() ?? null } : null} />
          </div>
          <MonthBlock month={month} prev={monthNav(-1)} next={monthNav(1)} sp={sp} rows={empRows(d.grid)} tz={lk.tz} counts={counts} single />
        </>
      )}

      {tab === "daily" && (d as any).k && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-5">
            <StatCard label="Total Employees" value={(d as any).k.total} icon={Users} />
            <StatCard label="Present" value={(d as any).k.present} icon={UserCheck} tone="green" />
            <StatCard label={date === today ? "Not checked in" : "Absent"} value={absent} icon={UserX} tone="red" />
            <StatCard label="Late" value={(d as any).k.late} icon={Clock} tone="amber" />
            <StatCard label="On Leave" value={(d as any).k.on_leave_n} icon={Plane} tone="purple" />
          </div>
          <div className="card mb-4 flex flex-wrap items-center gap-3 p-4">
            <form className="flex items-center gap-2"><input type="hidden" name="tab" value="daily" /><input type="date" name="date" defaultValue={date} className="input h-10 w-auto" /><button className="h-10 rounded-xl bg-brand-600 px-3 text-sm font-semibold text-white">Go</button></form>
            <Link href={`/attendance${qs(sp, { date: addDays(date, -1) })}`} className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">← Prev</Link>
            <Link href={`/attendance${qs(sp, { date: addDays(date, 1) })}`} className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Next →</Link>
            <div className="flex-1"><FilterBar search={false} filters={[{ key: "dept", label: "Department", options: lk.departments.map((x) => ({ value: x.id, label: x.name })) }, { key: "employee", label: "Employee", options: (d.emps as any[]).map((e) => ({ value: e.id, label: e.full_name })) }]} /></div>
          </div>
          <div className="card overflow-hidden">
            <Table cols={[{ key: "e", label: "Employee" }, { key: "dept", label: "Department" }, { key: "i", label: "Check-in" }, { key: "o", label: "Check-out" }, { key: "h", label: "Worked", align: "right" }, { key: "s", label: "Status" }, { key: "n", label: "Notes" }, { key: "a", label: "" }]}
              rows={daily.filter((x: any) => x.status !== "na").map((x: any) => ({
                e: <Link href={`/employees/${x.employee_id}`} className="flex items-center gap-2.5"><Avatar name={x.full_name} src={x.avatar_url} size={30} /><b>{x.full_name}</b></Link>, dept: x.dept ?? "—",
                i: x.check_in_at ? <span className={cn(x.is_late && "font-semibold text-amber-600")}>{fmtTime(x.check_in_at, lk.tz)}</span> : "—", o: x.check_out_at ? <span className={cn(x.is_early_departure && "font-semibold text-orange-600")}>{fmtTime(x.check_out_at, lk.tz)}</span> : "—", h: hm(x.worked_minutes),
                s: <span className="flex gap-1"><Badge color={COLOR[x.status]}>{x.status === "pending" ? "Not checked in" : x.status === "weekend" ? "Weekend" : label(ATTENDANCE_STATUSES, x.status)}</Badge>{x.is_early_departure && <Badge color="#ea580c">Early departure</Badge>}</span>, n: x.notes ?? "",
                a: <AttendanceEditor employees={d.emps as any} row={{ employee_id: x.employee_id, work_date: x.work_date, in: x.check_in_at ? toLocalInput(x.check_in_at, lk.tz).slice(11) : "", out: x.check_out_at ? toLocalInput(x.check_out_at, lk.tz).slice(11) : "", status: x.status, notes: x.notes }} /> }))} />
          </div>
        </>
      )}

      {tab === "monthly" && (
        <>
          <div className="card mb-4 p-4"><FilterBar search={false} filters={[{ key: "dept", label: "Department", options: lk.departments.map((x) => ({ value: x.id, label: x.name })) }, { key: "employee", label: "Employee", options: (d.emps as any[]).map((e) => ({ value: e.id, label: e.full_name })) }]} /></div>
          <MonthBlock month={month} prev={monthNav(-1)} next={monthNav(1)} sp={sp} rows={empRows(d.grid)} tz={lk.tz} counts={counts} />
        </>
      )}
    </>
  );
}

function MonthBlock({ month, prev, next, sp, rows, counts, single }: { month: string; prev: string; next: string; sp: SP; rows: any[]; tz: string; counts: (d: any[]) => any; single?: boolean }) {
  const days = rows[0]?.days ?? [];
  const title = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(month + "-01T00:00:00Z"));
  return (
    <Card title={title} subtitle="P present · L late · A absent · H half day · LV leave · HO holiday" bodyClass="p-0"
      actions={<div className="flex gap-1"><Link href={`/attendance${qs(sp, { month: prev })}`} className="rounded-lg px-2.5 py-1 text-sm font-semibold hover:bg-slate-100">←</Link><Link href={`/attendance${qs(sp, { month: next })}`} className="rounded-lg px-2.5 py-1 text-sm font-semibold hover:bg-slate-100">→</Link></div>}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-xs">
          <thead className="bg-slate-50/60"><tr><th className="th sticky left-0 z-10 bg-slate-50">{single ? "Day" : "Employee"}</th>
            {days.map((x: any) => <th key={x.work_date} className="px-1 py-2 text-center font-semibold text-slate-500">{Number(x.work_date.slice(8))}</th>)}
            {["P", "L", "A", "H", "LV", "Hours"].map((h) => <th key={h} className="px-2 py-2 text-center font-bold text-slate-600">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((e) => { const c = counts(e.days); return (
              <tr key={e.employee_id} className="hover:bg-brand-50/30">
                <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-4 py-2 font-semibold">{single ? "Status" : <Link href={`/employees/${e.employee_id}`} className="hover:text-brand-600">{e.full_name}</Link>}</td>
                {e.days.map((x: any) => (
                  <td key={x.work_date} className="px-0.5 py-1.5 text-center" title={`${x.work_date}: ${x.status}`}>
                    <span className="inline-flex h-6 w-7 items-center justify-center rounded-md text-[10px] font-bold" style={{ background: COLOR[x.status] + (["weekend", "pending", "na"].includes(x.status) ? "" : "22"), color: ["weekend", "pending", "na"].includes(x.status) ? "#94a3b8" : COLOR[x.status] }}>{x.is_late && x.status === "late" ? "L" : SHORT[x.status]}</span>
                  </td>))}
                {[c.P, c.L, c.A, c.H, c.LV].map((v, i) => <td key={i} className="px-2 text-center font-bold tabular-nums">{v}</td>)}
                <td className="px-2 text-center tabular-nums">{Math.round(c.mins / 60)}</td>
              </tr>); })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
