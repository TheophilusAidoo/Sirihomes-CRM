"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Save, Camera } from "lucide-react";
import { Button, Field, Input, Select, Textarea, Avatar } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { useApp } from "./shell";
import { saveEmployeeAction } from "@/app/actions/employees";
import { GENDERS, EMPLOYEE_STATUSES } from "@/lib/constants";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="card p-5 sm:p-6"><h2 className="mb-5 text-sm font-bold">{title}</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div></section>;
}

export function EmployeeForm({ emp, managers, roles, hasLogin }: { emp?: any; managers: { id: string; full_name: string }[]; roles: { id: number; name: string }[]; hasLogin?: boolean }) {
  const { lookups, me } = useApp();
  const router = useRouter();
  const [preview, setPreview] = useState<string | null>(emp?.avatar_url ?? null);
  const [login, setLogin] = useState(!emp);
  const a = useAction(saveEmployeeAction.bind(null, emp?.id ?? null), { refresh: false, onSuccess: (d) => router.push(`/employees/${d.id}`) });
  const e = a.errors, v = (k: string) => emp?.[k] ?? "";
  const canUsers = me.permissions.includes("users.manage");
  return (
    <form onSubmit={submit(a.exec)} className="space-y-5" noValidate>
      <Section title="Personal Information">
        <div className="flex items-center gap-4 sm:col-span-2 lg:col-span-3">
          <label className="group relative cursor-pointer">
            {preview ? <img src={preview} alt="" className="h-20 w-20 rounded-2xl object-cover" /> : <Avatar name={v("full_name") || "New"} size={80} className="rounded-2xl" />}
            <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-navy/50 text-white opacity-0 transition group-hover:opacity-100"><Camera className="h-5 w-5" /></span>
            <input type="file" name="avatar" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(ev) => { const f = ev.target.files?.[0]; if (f) setPreview(URL.createObjectURL(f)); }} />
          </label>
          <div className="text-sm text-slate-500"><p className="font-semibold text-navy">Profile picture</p>PNG, JPG or WEBP up to 2 MB</div>
        </div>
        <Field label="Full name" required error={e.full_name}><Input name="full_name" defaultValue={v("full_name")} invalid={!!e.full_name} /></Field>
        <Field label="Employee ID" hint={emp ? undefined : "Auto-generated if empty"}><Input name="employee_code" defaultValue={v("employee_code")} /></Field>
        <Field label="Gender"><Select name="gender" defaultValue={v("gender")} placeholder="—" options={GENDERS} /></Field>
        <Field label="Nationality"><Input name="nationality" defaultValue={v("nationality")} /></Field>
        <Field label="Phone number" error={e.phone}><Input name="phone" type="tel" defaultValue={v("phone")} /></Field>
        <Field label="Email address" required error={e.email}><Input name="email" type="email" defaultValue={v("email")} invalid={!!e.email} /></Field>
        <Field label="Residential address" className="sm:col-span-2 lg:col-span-3"><Textarea name="address" rows={2} defaultValue={v("address")} /></Field>
        <Field label="Emergency contact name"><Input name="emergency_contact_name" defaultValue={v("emergency_contact_name")} /></Field>
        <Field label="Emergency contact phone"><Input name="emergency_contact_phone" defaultValue={v("emergency_contact_phone")} /></Field>
      </Section>
      <Section title="Employment">
        <Field label="Department"><Select name="department_id" defaultValue={v("department_id")} placeholder="—" options={lookups.departments.map((d) => ({ value: d.id, label: d.name }))} /></Field>
        <Field label="Job position"><Select name="position_id" defaultValue={v("position_id")} placeholder="—" options={lookups.positions.map((d) => ({ value: d.id, label: d.name }))} /></Field>
        <Field label="Assigned manager"><Select name="manager_id" defaultValue={v("manager_id")} placeholder="—" options={managers.filter((m) => m.id !== emp?.id).map((m) => ({ value: m.id, label: m.full_name }))} /></Field>
        <Field label="Joining date"><Input type="date" name="joining_date" defaultValue={v("joining_date")} /></Field>
        <Field label="Employment status"><Select name="status" defaultValue={v("status") || "active"} options={EMPLOYEE_STATUSES} /></Field>
      </Section>
      {canUsers && !hasLogin && (
        <section className="card p-5 sm:p-6">
          <label className="flex items-center gap-3 text-sm font-bold"><input type="checkbox" name="create_login" checked={login} onChange={(ev) => setLogin(ev.target.checked)} className="h-4 w-4 accent-brand-600" />Create login credentials</label>
          {login && <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Role" required error={e.role_id}><Select name="role_id" placeholder="Select role" options={roles.map((r) => ({ value: r.id, label: r.name }))} /></Field>
            <Field label="Temporary password" required error={e.password} hint="Min 8 chars, an uppercase letter and a number"><Input name="password" type="text" autoComplete="new-password" /></Field>
            <p className="self-end text-xs text-slate-500">The login email is the employee's email address.</p>
          </div>}
        </section>)}
      <div className="sticky bottom-0 z-10 flex justify-end gap-2 rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 backdrop-blur">
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
        <Button type="submit" loading={a.pending}><Save className="h-4 w-4" />{emp ? "Save changes" : "Create employee"}</Button>
      </div>
    </form>
  );
}
