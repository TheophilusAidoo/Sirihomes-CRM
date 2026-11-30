import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/server";
import { RoleEditor, RoleDelete } from "@/components/client/admin";
import { Badge } from "@/components/ui";

export const metadata = { title: "Roles & Permissions" };
export default async function Roles() {
  const me = await requireUser("roles.manage");
  const d = await db(me, async (tx) => ({
    roles: (await tx`select r.*, (select group_concat(rp.permission_key separator ',') from role_permissions rp where rp.role_id = r.id) perm_list, (select count(*) from user_roles u where u.role_id = r.id) users
      from roles r order by r.id`).map((r: any) => ({ ...r, perms: r.perm_list ? String(r.perm_list).split(',') : [] })),
    perms: await tx`select * from permissions order by module, \`key\``,
  }));
  const modules = [...new Set(d.perms.map((p: any) => p.module))];
  return (
    <>
      <PageHeader title="Roles & Permissions" subtitle="Role-based access control, enforced in the application and in the database (scoped views)" crumbs={[{ label: "Administration" }, { label: "Roles & Permissions" }]} actions={<RoleEditor perms={d.perms as any} />} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {d.roles.map((r: any) => (
          <div key={r.id} className="card flex flex-col p-5">
            <div className="flex items-start justify-between gap-2"><div><p className="font-bold">{r.name}</p><p className="text-xs text-slate-500">{r.description}</p></div>{r.is_system && <Badge color="#7c3aed" dot={false}>Built-in</Badge>}</div>
            <div className="mt-4 space-y-1.5 text-xs">{modules.map((m) => { const total = d.perms.filter((p: any) => p.module === m).length; const has = r.key === "super_admin" ? total : d.perms.filter((p: any) => p.module === m && r.perms.includes(p.key)).length; return (
              <div key={m as string} className="flex items-center gap-2"><span className="w-28 shrink-0 text-slate-500">{m as string}</span><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-600" style={{ width: `${(has / total) * 100}%` }} /></div><span className="w-8 text-right tabular-nums text-slate-400">{has}/{total}</span></div>); })}</div>
            <div className="mt-auto flex items-center justify-between pt-4"><span className="text-xs text-slate-500">{r.users} user{r.users === 1 ? "" : "s"}</span><span className="flex gap-1"><RoleEditor role={r} perms={d.perms as any} />{!r.is_system && <RoleDelete id={r.id} />}</span></div>
          </div>))}
      </div>
    </>
  );
}
