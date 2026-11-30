"use client";
import { useRouter } from "next/navigation";
import { User, Building, ClipboardList, Save } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { useApp } from "./shell";
import { createLeadAction, updateLeadAction } from "@/app/actions/leads";
import { PRIORITIES, TIMELINES, PURPOSES, CONTACT_METHODS, BEDROOMS } from "@/lib/constants";
import { COUNTRIES } from "@/lib/countries";

function Section({ icon: I, title, children }: any) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="mb-5 flex items-center gap-2 text-sm font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><I className="h-4 w-4" /></span>{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

export function LeadForm({ lead }: { lead?: any }) {
  const { lookups, me } = useApp();
  const router = useRouter();
  const canAssign = me.permissions.includes("leads.assign");
  const a = useAction(lead ? updateLeadAction.bind(null, lead.id) : createLeadAction, {
    refresh: false,
    onSuccess: (d) => router.push(`/leads/${d.id}`),
  });
  const e = a.errors;
  const v = (k: string) => lead?.[k] ?? "";
  return (
    <form onSubmit={submit(a.exec)} className="space-y-5" noValidate>
      <Section icon={User} title="Personal Information">
        <Field label="Client name" required error={e.client_name}><Input name="client_name" defaultValue={v("client_name")} invalid={!!e.client_name} autoFocus={!lead} /></Field>
        <Field label="Phone number" required error={e.phone} hint="Include country code, e.g. +971 50 123 4567"><Input name="phone" type="tel" defaultValue={v("phone")} invalid={!!e.phone} /></Field>
        <Field label="Alternative phone" error={e.alt_phone}><Input name="alt_phone" type="tel" defaultValue={v("alt_phone")} /></Field>
        <Field label="Email address" error={e.email}><Input name="email" type="email" defaultValue={v("email")} invalid={!!e.email} /></Field>
        <Field label="Country"><Select name="country" defaultValue={v("country") || lookups.defaultCountry} placeholder="Select country" options={COUNTRIES.map((c) => ({ value: c, label: c }))} /></Field>
        <Field label="Nationality"><Input name="nationality" defaultValue={v("nationality")} list="nationalities" /></Field>
        <Field label="Preferred contact method"><Select name="preferred_contact" defaultValue={v("preferred_contact")} placeholder="—" options={CONTACT_METHODS} /></Field>
        <Field label="Residential address" className="sm:col-span-2"><Input name="address" defaultValue={v("address")} /></Field>
      </Section>
      <Section icon={Building} title="Property Interest">
        <Field label="Interested property / project"><Input name="interested_property" defaultValue={v("interested_property")} /></Field>
        <Field label="Property type"><Select name="property_type_id" defaultValue={v("property_type_id")} placeholder="—" options={lookups.propertyTypes.map((p) => ({ value: p.id, label: p.name }))} /></Field>
        <Field label="Preferred location"><Input name="preferred_location" defaultValue={v("preferred_location")} /></Field>
        <Field label={`Budget min (${lookups.currency})`} error={e.budget_min}><Input name="budget_min" inputMode="numeric" defaultValue={v("budget_min") ? Number(v("budget_min")) : ""} /></Field>
        <Field label={`Budget max (${lookups.currency})`} error={e.budget_max}><Input name="budget_max" inputMode="numeric" defaultValue={v("budget_max") ? Number(v("budget_max")) : ""} /></Field>
        <Field label="Bedrooms"><Select name="bedrooms" defaultValue={v("bedrooms")} placeholder="—" options={BEDROOMS} /></Field>
        <Field label="Purpose"><Select name="purpose" defaultValue={v("purpose")} placeholder="—" options={PURPOSES} /></Field>
        <Field label="When does the client plan to buy?"><Select name="buying_timeline" defaultValue={v("buying_timeline")} placeholder="—" options={TIMELINES} /></Field>
      </Section>
      <Section icon={ClipboardList} title="Lead Management">
        <Field label="Lead source"><Select name="source_id" defaultValue={v("source_id")} placeholder="—" options={lookups.sources.map((p) => ({ value: p.id, label: p.name }))} /></Field>
        <Field label="Lead status"><Select name="status_id" defaultValue={v("status_id") || lookups.statuses.find((s) => s.key === "fresh")?.id} options={lookups.statuses.map((p) => ({ value: p.id, label: p.name }))} /></Field>
        <Field label="Priority"><Select name="priority" defaultValue={v("priority") || "medium"} options={PRIORITIES} /></Field>
        {canAssign && <Field label="Assigned employee" hint={lead ? undefined : "Leave empty to place in the Lead Pool (or auto-assign if enabled)"}><Select name="assigned_to" defaultValue={v("assigned_to")} placeholder="Lead Pool (unassigned)" options={lookups.agents.map((p) => ({ value: p.id, label: `${p.name} — ${p.role}` }))} /></Field>}
        {!lead && <Field label="First follow-up" hint="Optional — creates a follow-up task"><Input type="datetime-local" name="next_follow_up" /></Field>}
        {lookups.customFields.map((f) => (
          <Field key={f.key} label={f.label} required={f.is_required} error={e[`cf_${f.key}`]}>
            {f.field_type === "select" ? <Select name={`cf_${f.key}`} defaultValue={lead?.custom_data?.[f.key] ?? ""} placeholder="—" options={f.options.map((o) => ({ value: o, label: o }))} />
              : <Input name={`cf_${f.key}`} type={f.field_type === "number" ? "number" : f.field_type === "date" ? "date" : "text"} defaultValue={lead?.custom_data?.[f.key] ?? ""} />}
          </Field>))}
        <Field label="Remarks / notes" className="sm:col-span-2 lg:col-span-3"><Textarea name="notes" defaultValue={v("notes")} rows={3} /></Field>
      </Section>
      <div className="sticky bottom-0 z-10 -mx-4 flex justify-end gap-2 border-t border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
        <Button type="submit" loading={a.pending}><Save className="h-4 w-4" />{lead ? "Save changes" : "Create lead"}</Button>
      </div>
    </form>
  );
}
