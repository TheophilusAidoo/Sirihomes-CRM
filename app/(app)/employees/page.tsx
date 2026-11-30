import Link from "next/link";
import { UserRoundPlus, Users, UserCheck, Plane, UserX } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { PageHeader, Table, Pagination, StatCard } from "@/components/server";
import { FilterBar, ExportMenu } from "@/components/client/filters";
import { Avatar, Badge } from "@/components/ui";
import { EMPLOYEE_COLOR, EMPLOYEE_STATUSES, label } from "@/lib/constants";
import { fmtDate } from "@/lib/utils";
import { paging, str, type SP } from "@/lib/qs";

export const metadata = { title: "Employees" };
const SORT: Record<string, string> = { name: "e.full_name", code: "e.employee_code", joined: "e.joining_date", dept: "d.name" };
export default async function Employees({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("employees.view");
  const sp = await searchParams;
  const lk = await getLookups();
  const { page, pageSize, offset } = paging(sp, 25);
  const q = str(sp, "q");
  const d = await db(me, async (tx) => {
    const W = tx`e.deleted_at is null ${str(sp, "status") ? tx`and e.status = ${str(sp, "status")!}` : tx``} ${str(sp, "dept") ? tx`and e.department_id = ${Number(str(sp, "dept"))}` : tx``}
      ${str(sp, "role") ? tx`and u.role_id = ${Number(str(sp, "role"))}` : tx``} ${q ? tx`and (e.full_name like ${"%" + q + "%"} or e.email like ${"%" + q + "%"} or e.employee_code like ${"%" + q + "%"} or e.phone like ${"%" + q + "%"})` : tx``}`;
    const sort = SORT[str(sp, "sort") ?? "name"] ?? "e.full_name";
    const rows = await tx`select e.*, d.name dept, p.name position, r.name role, m.full_name manager, u.last_login_at, u.is_active login_active,
        (select a.check_in_at from attendance a where a.employee_id = e.id and a.work_date = current_date) checked_in,
        (select count(*) from leads l where l.assigned_to = e.id and l.deleted_at is null) leads
      from employees e left join departments d on d.id = e.department_id left join job_positions p on p.id = e.position_id left join user_roles u on u.employee_id = e.id
        left join roles r on r.id = u.role_id left join employees m on m.id = e.manager_id
      where ${W} order by ${tx.unsafe(sort)} ${sp.dir === "desc" ? tx`desc` : tx`asc`} limit ${pageSize} offset ${offset}`;
    const [k] = await tx`select count(*) total, count(case when e.status = 'active' then 1 end) active, count(case when e.status = 'on_leave' then 1 end) on_leave,
        count(case when e.status in ('inactive','suspended','resigned') then 1 end) inactive from employees e left join user_roles u on u.employee_id = e.id where ${W}`;
    const roles = await tx`select id, name from roles order by id`;
    return { rows, k, roles };
  });
  return (
    <>
      <PageHeader title="Employees" subtitle="Team directory" crumbs={[{ label: "Employees" }, { label: "Employee List" }]}
        actions={<>{can(me, "employees.manage") && <ExportMenu report="employees" />}{can(me, "employees.manage") && <Link href="/employees/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"><UserRoundPlus className="h-4 w-4" />Add Employee</Link>}</>} />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Employees" value={d.k.total} icon={Users} />
        <StatCard label="Active" value={d.k.active} icon={UserCheck} tone="green" />
        <StatCard label="On Leave" value={d.k.on_leave} icon={Plane} tone="amber" />
        <StatCard label="Inactive / Suspended / Resigned" value={d.k.inactive} icon={UserX} tone="slate" />
      </div>
      <div className="card mb-4 p-4"><FilterBar placeholder="Search name, email, ID or phone…" filters={[{ key: "dept", label: "Department", options: lk.departments.map((x) => ({ value: x.id, label: x.name })) }, { key: "role", label: "Role", options: d.roles.map((x: any) => ({ value: x.id, label: x.name })) }, { key: "status", label: "Status", options: EMPLOYEE_STATUSES }]} /></div>
      <div className="card overflow-hidden">
        <Table sp={sp} cols={[{ key: "name", label: "Employee", sort: true }, { key: "code", label: "ID", sort: true }, { key: "dept", label: "Department", sort: true }, { key: "role", label: "Role" }, { key: "manager", label: "Manager" }, { key: "phone", label: "Phone" }, { key: "leads", label: "Leads", align: "right" }, { key: "today", label: "Today" }, { key: "status", label: "Status" }, { key: "joined", label: "Joined", sort: true }]}
          rows={d.rows.map((e: any) => ({
            name: <Link href={`/employees/${e.id}`} className="flex items-center gap-3"><Avatar name={e.full_name} src={e.avatar_url} size={36} /><span><b className="block text-navy hover:text-brand-600">{e.full_name}</b><span className="text-xs text-slate-500">{e.position ?? "—"} · {e.email}</span></span></Link>,
            code: <span className="font-mono text-xs">{e.employee_code}</span>, dept: e.dept ?? "—", role: e.role ? <Badge color="#0638C9" dot={false}>{e.role}</Badge> : <span className="text-xs text-slate-400">No login</span>, manager: e.manager ?? "—", phone: e.phone ?? "—", leads: e.leads,
            today: e.checked_in ? <Badge color="#16a34a">Present</Badge> : <Badge color="#94a3b8">—</Badge>, status: <Badge color={EMPLOYEE_COLOR[e.status]}>{label(EMPLOYEE_STATUSES, e.status)}</Badge>, joined: e.joining_date ? fmtDate(String(e.joining_date), lk.tz) : "—" }))} />
        <Pagination sp={sp} page={page} pageSize={pageSize} total={d.k.total} />
      </div>
    </>
  );
}
