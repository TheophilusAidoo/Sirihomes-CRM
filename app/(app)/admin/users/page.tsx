import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { PageHeader, Table, Pagination } from "@/components/server";
import { FilterBar } from "@/components/client/filters";
import { UserEditor, UserToggle } from "@/components/client/admin";
import { Avatar, Badge } from "@/components/ui";
import { fmtDate, fmtRelative } from "@/lib/utils";
import { paging, str, type SP } from "@/lib/qs";

export const metadata = { title: "User Management" };
export default async function Users({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("users.manage");
  const sp = await searchParams;
  const lk = await getLookups();
  const { page, pageSize, offset } = paging(sp, 25);
  const q = str(sp, "q");
  const d = await db(me, async (tx) => {
    const W = tx`e.deleted_at is null ${str(sp, "role") ? tx`and u.role_id = ${Number(str(sp, "role"))}` : tx``} ${str(sp, "active") ? tx`and u.is_active = ${str(sp, "active") === "1"}` : tx``} ${q ? tx`and (e.full_name like ${"%" + q + "%"} or u.email like ${"%" + q + "%"})` : tx``}`;
    const rows = await tx`select u.id, u.employee_id, u.email, u.is_active, u.last_login_at, u.role_id, u.locked_until, u.created_at, e.full_name, e.avatar_url, e.status, r.name role
      from user_roles u join employees e on e.id = u.employee_id join roles r on r.id = u.role_id where ${W} order by e.full_name limit ${pageSize} offset ${offset}`;
    const [{ n }] = await tx`select count(*) n from user_roles u join employees e on e.id = u.employee_id where ${W}`;
    const roles = await tx`select id, name from roles order by id`;
    const noLogin = await tx`select e.id, e.full_name, e.email from employees e where e.deleted_at is null and not exists (select 1 from user_roles u where u.employee_id = e.id) order by e.full_name`;
    return { rows, n, roles, noLogin };
  });
  return (
    <>
      <PageHeader title="User Management" subtitle="Login accounts, roles and access" crumbs={[{ label: "Administration" }, { label: "User Management" }]} actions={<UserEditor employees={d.noLogin as any} roles={d.roles as any} />} />
      <div className="card mb-4 p-4"><FilterBar placeholder="Search name or email…" filters={[{ key: "role", label: "Role", options: d.roles.map((r: any) => ({ value: r.id, label: r.name })) }, { key: "active", label: "Status", options: [{ value: "1", label: "Active" }, { value: "0", label: "Deactivated" }] }]} /></div>
      <div className="card overflow-hidden">
        <Table cols={[{ key: "u", label: "User" }, { key: "r", label: "Role" }, { key: "s", label: "Account" }, { key: "l", label: "Last Sign-in" }, { key: "c", label: "Created" }, { key: "a", label: "", align: "right" }]}
          rows={d.rows.map((u: any) => ({ u: <Link href={`/employees/${u.employee_id}`} className="flex items-center gap-3"><Avatar name={u.full_name} src={u.avatar_url} size={34} /><span><b className="block">{u.full_name}</b><span className="text-xs text-slate-500">{u.email}</span></span></Link>,
            r: <Badge color="#0638C9" dot={false}>{u.role}</Badge>, s: u.locked_until && new Date(u.locked_until) > new Date() ? <Badge color="#f59e0b">Locked (failed logins)</Badge> : u.is_active ? <Badge color="#16a34a">Active</Badge> : <Badge color="#dc2626">Deactivated</Badge>,
            l: u.last_login_at ? <span title={fmtDate(u.last_login_at, lk.tz, true)}>{fmtRelative(u.last_login_at)}</span> : "Never", c: fmtDate(u.created_at, lk.tz),
            a: u.id === me.id ? <span className="text-xs text-slate-400">You</span> : <span className="flex justify-end gap-2"><UserEditor employees={[]} roles={d.roles as any} user={{ employee_id: u.employee_id, role_id: u.role_id, full_name: u.full_name }} /><UserToggle id={u.id} active={u.is_active} /></span> }))} />
        <Pagination sp={sp} page={page} pageSize={pageSize} total={d.n} />
      </div>
    </>
  );
}
