"use client";
import { useState } from "react";
import { Plus, Pencil, Save, Trash2, Eye, EyeOff } from "lucide-react";
import { Button, Field, Input, Modal, Select, Badge } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { saveSettingsAction, saveLookupAction, toggleLookupAction, saveHolidayAction, deleteHolidayAction, saveCustomFieldAction, toggleCustomFieldAction } from "@/app/actions/settings";
import { COUNTRIES } from "@/lib/countries";
import { cn } from "@/lib/utils";

const TZS = typeof Intl !== "undefined" && (Intl as any).supportedValuesOf ? (Intl as any).supportedValuesOf("timeZone") as string[] : ["Asia/Dubai", "UTC"];
const Save1 = ({ p }: { p: boolean }) => <div className="flex justify-end border-t border-slate-100 pt-4 sm:col-span-2"><Button type="submit" loading={p}><Save className="h-4 w-4" />Save changes</Button></div>;

export function CompanyForm({ v }: { v: any }) {
  const a = useAction(saveSettingsAction.bind(null, "company"));
  const [preview, setPreview] = useState<string | null>(null);
  const e = a.errors;
  const logoSrc = preview || v.logo_url;
  const initials = (v.name || "CO").split(/\s+/).map((w: string) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <form onSubmit={submit(a.exec)} className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        {logoSrc ? (
          <img src={logoSrc} alt="" className="h-16 max-w-[200px] rounded-2xl border border-slate-200 bg-white object-contain px-2.5 py-1.5" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600 text-xl font-bold text-white">{initials}</div>
        )}
        <div className="space-y-1.5">
          <Input type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="h-auto py-1.5"
            onChange={(ev) => { const f = ev.target.files?.[0]; setPreview(f ? URL.createObjectURL(f) : null); }} />
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input type="checkbox" name="logo_only" defaultChecked={!!v.logo_only} className="accent-brand-600" />
              Show logo instead of company name
            </label>
            {v.logo_url && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-500">
                <input type="checkbox" name="remove_logo" />
                Remove logo
              </label>
            )}
          </div>
          <p className="text-xs text-slate-400">PNG, JPG, WEBP or SVG (max 2 MB) — shown in the sidebar and login page</p>
        </div>
      </div>
      <Field label="Company name" required error={e.name}><Input name="name" defaultValue={v.name} /></Field>
      <Field label="Product name"><Input name="product" defaultValue={v.product} /></Field>
      <Field label="Email" error={e.email}><Input name="email" defaultValue={v.email} /></Field>
      <Field label="Phone"><Input name="phone" defaultValue={v.phone} /></Field>
      <Field label="Website"><Input name="website" defaultValue={v.website} /></Field>
      <Field label="Currency" error={e.currency} hint="ISO code used for all money values"><Input name="currency" defaultValue={v.currency} maxLength={3} /></Field>
      <Field label="Address" className="sm:col-span-2"><Input name="address" defaultValue={v.address} /></Field>
      <Save1 p={a.pending} />
    </form>
  );
}
export function PreferencesForm({ v }: { v: any }) {
  const a = useAction(saveSettingsAction.bind(null, "preferences"));
  return (
    <form onSubmit={submit(a.exec)} className="grid gap-4 sm:grid-cols-2">
      <Field label="Time zone" error={a.errors.timezone} hint="All dates, 'today', overdue and attendance use this zone"><Select name="timezone" defaultValue={v.timezone} options={TZS.map((t) => ({ value: t, label: t }))} /></Field>
      <Field label="Default country for new leads"><Select name="default_country" defaultValue={v.default_country} placeholder="—" options={COUNTRIES.map((c) => ({ value: c, label: c }))} /></Field>
      <Field label="Default rows per page"><Input type="number" name="page_size" defaultValue={v.page_size} min={10} max={100} /></Field>
      <Save1 p={a.pending} />
    </form>
  );
}
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function AttendanceForm({ v }: { v: any }) {
  const a = useAction(saveSettingsAction.bind(null, "attendance"));
  return (
    <form onSubmit={submit(a.exec)} className="grid gap-4 sm:grid-cols-2">
      <Field label="Work starts" error={a.errors.work_start}><Input type="time" name="work_start" defaultValue={v.work_start} /></Field>
      <Field label="Work ends" error={a.errors.work_end}><Input type="time" name="work_end" defaultValue={v.work_end} /></Field>
      <Field label="Late grace period (minutes)" hint="Check-in after start + grace is marked Late"><Input type="number" name="grace_minutes" defaultValue={v.grace_minutes} /></Field>
      <Field label="Half-day threshold (hours)" hint="Worked less than this = Half Day"><Input type="number" step="0.5" name="half_day_hours" defaultValue={v.half_day_hours} /></Field>
      <Field label="Weekend days" className="sm:col-span-2"><div className="flex flex-wrap gap-2">{DAYS.map((d, i) => (
        <label key={d} className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50"><input type="checkbox" name="weekend_days[]" value={i} defaultChecked={v.weekend_days?.includes(i)} className="accent-brand-600" />{d}</label>))}</div></Field>
      <Save1 p={a.pending} />
    </form>
  );
}
export function NotificationForm({ v }: { v: any }) {
  const a = useAction(saveSettingsAction.bind(null, "notifications"));
  const T = ({ n, l, d }: { n: string; l: string; d: string }) => <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4 sm:col-span-2"><input type="checkbox" name={n} defaultChecked={v[n]} className="mt-0.5 h-4 w-4 accent-brand-600" /><span><b className="block text-sm">{l}</b><span className="text-xs text-slate-500">{d}</span></span></label>;
  return (
    <form onSubmit={submit(a.exec)} className="grid gap-4 sm:grid-cols-2">
      <T n="assignment" l="Lead assignment & reassignment" d="Notify employees when leads are assigned to or moved away from them." />
      <T n="followup_due" l="Follow-ups due today" d="Daily reminder for each follow-up due today." />
      <T n="followup_overdue" l="Overdue follow-ups" d="Alert when a follow-up passes its due time." />
      <Field label="Meeting reminder (minutes before)"><Input type="number" name="meeting_reminder_minutes" defaultValue={v.meeting_reminder_minutes} /></Field>
      <Field label="Mark follow-up as Missed after (hours overdue)" hint="0 = never auto-mark"><Input type="number" name="missed_after_hours" defaultValue={v.missed_after_hours} /></Field>
      <Save1 p={a.pending} />
    </form>
  );
}

type Row = { id: number; name: string; color?: string; is_active: boolean; is_system?: boolean; used?: number };
export function LookupList({ table, title, rows, color }: { table: any; title: string; rows: Row[]; color?: boolean }) {
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const cur = edit && edit !== "new" ? edit : null;
  const a = useAction((fd: FormData) => saveLookupAction(table, cur?.id ?? null, fd), { onSuccess: () => setEdit(null) });
  const t = useAction((id: number, on: boolean) => toggleLookupAction(table, id, on), { silent: true });
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3"><p className="text-sm font-bold">{title} <span className="ml-1 text-xs font-normal text-slate-400">{rows.length}</span></p><Button size="sm" variant="secondary" onClick={() => setEdit("new")}><Plus className="h-3.5 w-3.5" />Add</Button></div>
      <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
        {rows.map((r) => (
          <li key={r.id} className={cn("flex items-center gap-3 px-5 py-2.5 text-sm", !r.is_active && "opacity-50")}>
            {color ? <Badge color={r.color!}>{r.name}</Badge> : <span className="font-medium">{r.name}</span>}
            {r.is_system && <span className="text-[10px] font-bold uppercase text-slate-400">system</span>}
            {r.used != null && <span className="text-xs text-slate-400">{r.used} in use</span>}
            <span className="ml-auto flex gap-1">
              <button onClick={() => setEdit(r)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-600" title="Edit"><Pencil className="h-3.5 w-3.5" /></button>
              {!r.is_system && <button onClick={() => t.exec(r.id, !r.is_active)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" title={r.is_active ? "Disable" : "Enable"}>{r.is_active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>}
            </span>
          </li>))}
      </ul>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={cur ? `Edit ${cur.name}` : `Add ${title.replace(/s$/, "").toLowerCase()}`} size="sm">
        <form onSubmit={submit(a.exec)} className="space-y-4">
          <Field label="Name" required error={a.errors.name}><Input name="name" defaultValue={cur?.name} autoFocus /></Field>
          {color && <Field label="Colour"><Input type="color" name="color" defaultValue={cur?.color ?? "#0638C9"} className="h-10 p-1" /></Field>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit" loading={a.pending}>Save</Button></div>
        </form>
      </Modal>
    </div>
  );
}

export function Holidays({ rows }: { rows: { id: number; holiday_date: string; name: string }[] }) {
  const a = useAction(saveHolidayAction);
  const del = useAction((id: number) => deleteHolidayAction(id));
  return (
    <div className="space-y-4">
      <form onSubmit={submit(a.exec)} className="flex flex-wrap items-end gap-2">
        <Field label="Date" error={a.errors.holiday_date}><Input type="date" name="holiday_date" /></Field>
        <Field label="Holiday name" error={a.errors.name} className="flex-1"><Input name="name" placeholder="e.g. National Day" /></Field>
        <Button type="submit" loading={a.pending}><Plus className="h-4 w-4" />Add</Button>
      </form>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">{rows.length === 0 ? <li className="p-4 text-center text-sm text-slate-400">No holidays configured</li> : rows.map((h) => (
        <li key={h.id} className="flex items-center justify-between px-4 py-2 text-sm"><span><b>{h.holiday_date}</b> · {h.name}</span><button onClick={() => del.exec(h.id)} className="text-red-500 hover:text-red-700"><Trash2 className="h-4 w-4" /></button></li>))}</ul>
    </div>
  );
}

export function CustomFields({ rows }: { rows: any[] }) {
  const [edit, setEdit] = useState<any>(null);
  const [type, setType] = useState("text");
  const a = useAction((fd: FormData) => saveCustomFieldAction(edit?.id ?? null, fd), { onSuccess: () => setEdit(null) });
  const t = useAction((id: number, on: boolean) => toggleCustomFieldAction(id, on), { silent: true });
  return (
    <div>
      <div className="mb-3 flex justify-between"><p className="text-sm text-slate-500">Extra fields shown on the lead form and lead profile.</p><Button size="sm" onClick={() => { setType("text"); setEdit({}); }}><Plus className="h-3.5 w-3.5" />Add field</Button></div>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">{rows.length === 0 ? <li className="p-4 text-center text-sm text-slate-400">No custom fields yet</li> : rows.map((f) => (
        <li key={f.id} className={cn("flex items-center gap-3 px-4 py-2.5 text-sm", !f.is_active && "opacity-50")}><b>{f.label}</b><span className="rounded-md bg-slate-100 px-1.5 text-xs">{f.field_type}</span>{f.is_required && <span className="text-xs text-red-500">required</span>}
          <span className="ml-auto flex gap-1"><button onClick={() => { setType(f.field_type); setEdit(f); }} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button><button onClick={() => t.exec(f.id, !f.is_active)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">{f.is_active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button></span></li>))}</ul>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit custom field" : "New custom field"} size="sm">
        <form onSubmit={submit(a.exec)} className="space-y-4">
          <Field label="Label" required error={a.errors.label}><Input name="label" defaultValue={edit?.label} /></Field>
          <Field label="Type"><Select name="field_type" value={type} onChange={(e) => setType(e.target.value)} options={[{ value: "text", label: "Text" }, { value: "number", label: "Number" }, { value: "date", label: "Date" }, { value: "select", label: "Dropdown" }]} /></Field>
          {type === "select" && <Field label="Options" error={a.errors.options} hint="Comma separated"><Input name="options" defaultValue={edit?.options?.join(", ")} /></Field>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_required" defaultChecked={edit?.is_required} className="accent-brand-600" />Required</label>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit" loading={a.pending}>Save</Button></div>
        </form>
      </Modal>
    </div>
  );
}
