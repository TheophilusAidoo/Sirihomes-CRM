"use client";
import { useState } from "react";
import { Plus, KeyRound, Power, ShieldCheck, Trash2 } from "lucide-react";
import { Button, Field, Input, Modal, Select, ConfirmDialog } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { saveUserAction, setUserActiveAction, saveRoleAction, deleteRoleAction } from "@/app/actions/employees";
import { cn } from "@/lib/utils";

export function UserEditor({ employees, roles, user }: { employees: { id: string; full_name: string; email: string }[]; roles: { id: number; name: string }[]; user?: { employee_id: string; role_id: number; full_name: string } }) {
  const [open, setOpen] = useState(false);
  const a = useAction(saveUserAction, { onSuccess: () => setOpen(false) });
  return (<>
    {user ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}><KeyRound className="h-3.5 w-3.5" />Role / password</Button> : <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Create account</Button>}
    <Modal open={open} onClose={() => setOpen(false)} title={user ? `Account: ${user.full_name}` : "Create login account"} size="sm">
      <form onSubmit={submit(a.exec)} className="space-y-4">
        {user ? <input type="hidden" name="employee_id" value={user.employee_id} /> :
          <Field label="Employee" required error={a.errors.employee_id} hint="Employees without a login account"><Select name="employee_id" placeholder="Select…" options={employees.map((e) => ({ value: e.id, label: `${e.full_name} (${e.email})` }))} /></Field>}
        <Field label="Role" required error={a.errors.role_id}><Select name="role_id" defaultValue={user?.role_id ?? ""} placeholder="Select…" options={roles.map((r) => ({ value: r.id, label: r.name }))} /></Field>
        <Field label={user ? "Reset password (optional)" : "Password"} required={!user} error={a.errors.password} hint="Min 8 chars, an uppercase letter and a number. Resetting signs the user out everywhere."><Input name="password" type="text" autoComplete="new-password" /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={a.pending}>Save</Button></div>
      </form>
    </Modal></>);
}
export function UserToggle({ id, active }: { id: string; active: boolean }) {
  const [c, setC] = useState(false);
  const a = useAction(() => setUserActiveAction(id, !active), { onSuccess: () => setC(false) });
  return (<><Button size="sm" variant="outline" className={active ? "text-red-600" : "text-emerald-700"} onClick={() => setC(true)}><Power className="h-3.5 w-3.5" />{active ? "Deactivate" : "Activate"}</Button>
    <ConfirmDialog open={c} onClose={() => setC(false)} loading={a.pending} onConfirm={() => a.exec()} tone={active ? "danger" : "primary"} confirmLabel={active ? "Deactivate" : "Activate"} title={active ? "Deactivate account?" : "Activate account?"} message={active ? "The user is signed out immediately and cannot log in until reactivated." : "The user will be able to sign in again."} /></>);
}

type Perm = { key: string; module: string; description: string };
export function RoleEditor({ role, perms }: { role?: { id: number; name: string; description: string | null; key: string; perms: string[]; is_system: boolean }; perms: Perm[] }) {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string[]>(role?.perms ?? []);
  const a = useAction(saveRoleAction.bind(null, role?.id ?? null), { onSuccess: () => setOpen(false) });
  const locked = role?.key === "super_admin";
  const modules = [...new Set(perms.map((p) => p.module))];
  return (<>
    {role ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}><ShieldCheck className="h-3.5 w-3.5" />{locked ? "View" : "Edit permissions"}</Button> : <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New role</Button>}
    <Modal open={open} onClose={() => setOpen(false)} title={role ? role.name : "New role"} size="lg">
      <form onSubmit={submit(a.exec)} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Role name" required error={a.errors.name}><Input name="name" defaultValue={role?.name} disabled={locked} /></Field>
          <Field label="Description"><Input name="description" defaultValue={role?.description ?? ""} disabled={locked} /></Field>
        </div>
        {locked && <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-800">Super Admin always has every permission.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          {modules.map((m) => (
            <fieldset key={m} className="rounded-2xl border border-slate-200 p-4">
              <legend className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{m}</legend>
              {perms.filter((p) => p.module === m).map((p) => (
                <label key={p.key} className={cn("flex cursor-pointer items-start gap-2.5 rounded-lg p-1.5 hover:bg-slate-50", locked && "cursor-default")}>
                  <input type="checkbox" name="perms[]" value={p.key} disabled={locked} checked={locked || sel.includes(p.key)} onChange={() => setSel(sel.includes(p.key) ? sel.filter((x) => x !== p.key) : [...sel, p.key])} className="mt-0.5 h-4 w-4 accent-brand-600" />
                  <span><span className="block font-mono text-[11px] text-brand-700">{p.key}</span><span className="text-sm text-slate-600">{p.description}</span></span>
                </label>))}
            </fieldset>))}
        </div>
        <p className="text-xs text-slate-500">Lead visibility: <b>view_all</b> → every lead · <b>view_team</b> → own team + lead pool · <b>view_own</b> → own leads. Enforced in the database through scoped views.</p>
        {!locked && <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={a.pending}>Save role</Button></div>}
      </form>
    </Modal></>);
}
export function RoleDelete({ id }: { id: number }) {
  const [c, setC] = useState(false);
  const a = useAction(() => deleteRoleAction(id), { onSuccess: () => setC(false) });
  return (<><Button size="sm" variant="ghost" className="text-red-600" onClick={() => setC(true)}><Trash2 className="h-3.5 w-3.5" /></Button>
    <ConfirmDialog open={c} onClose={() => setC(false)} loading={a.pending} onConfirm={() => a.exec()} title="Delete role?" message="Roles with assigned users cannot be deleted." /></>);
}
