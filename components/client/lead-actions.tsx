"use client";
import { createContext, useContext, useState } from "react";
import { Phone, PhoneOutgoing, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Modal, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { useApp } from "./shell";
import { CALL_STATUSES, CALL_TO_LEAD_STATUS, FOLLOWUP_TYPES, MEETING_TYPES, TIMELINES, PAYMENT_STATUSES, DEAL_STATUSES } from "@/lib/constants";
import { toLocalInput, todayIn } from "@/lib/utils";
import { logCallAction, scheduleFollowUpAction, updateFollowUpAction, scheduleMeetingAction, updateMeetingAction, saveSaleAction } from "@/app/actions/activities";
import { addRemarkAction, changeStatusAction, assignAction } from "@/app/actions/leads";

export type LeadRef = { id: string; name: string; phone?: string; property?: string | null; assignedTo?: string | null };
type Kind = "call" | "remark" | "followup" | "meeting" | "status" | "assign" | "sale" | "fu_update" | "mt_update";
type Open = { kind: Kind; leads: LeadRef[]; extra?: any; onDone?: () => void };
const Ctx = createContext<(o: Open) => void>(() => {});
export const useLeadActions = () => useContext(Ctx);

export function LeadActionsProvider({ children }: { children: React.ReactNode }) {
  const [st, setSt] = useState<Open | null>(null);
  const close = () => setSt(null);
  const done = () => { st?.onDone?.(); close(); };
  const p = { leads: st?.leads ?? [], extra: st?.extra, close, done };
  const titles: Record<Kind, string> = { call: "Log Call", remark: "Add Remark", followup: "Schedule Follow-up", meeting: "Schedule Meeting", status: "Change Lead Status",
    assign: "Assign / Reassign Lead", sale: st?.extra?.sale ? "Edit Deal" : "Record Sale / Deal", fu_update: "Update Follow-up", mt_update: "Update Meeting" };
  const desc = st ? (st.leads.length > 1 ? `${st.leads.length} leads selected` : st.leads[0] ? `${st.leads[0].name}${st.leads[0].phone ? " · " + st.leads[0].phone : ""}` : undefined) : undefined;
  return (
    <Ctx.Provider value={setSt}>
      {children}
      <Modal open={!!st} onClose={close} title={st ? titles[st.kind] : ""} description={desc} size={st?.kind === "sale" ? "lg" : "md"}>
        {st?.kind === "call" && <CallForm {...p} />}
        {st?.kind === "remark" && <RemarkForm {...p} />}
        {st?.kind === "followup" && <FollowUpForm {...p} />}
        {st?.kind === "meeting" && <MeetingForm {...p} />}
        {st?.kind === "status" && <StatusForm {...p} />}
        {st?.kind === "assign" && <AssignForm {...p} />}
        {st?.kind === "sale" && <SaleForm {...p} />}
        {st?.kind === "fu_update" && <FollowUpUpdate {...p} />}
        {st?.kind === "mt_update" && <MeetingUpdate {...p} />}
      </Modal>
    </Ctx.Provider>
  );
}

type P = { leads: LeadRef[]; extra?: any; close: () => void; done: () => void };
const Footer = ({ close, pending, label = "Save" }: { close: () => void; pending: boolean; label?: string }) => (
  <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4"><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button type="submit" loading={pending}>{label}</Button></div>
);
const inHours = (tz: string, h: number) => toLocalInput(new Date(Date.now() + h * 3600000), tz);

function CallForm({ leads, done, close }: P) {
  const { lookups } = useApp();
  const lead = leads[0];
  const [cs, setCs] = useState("");
  const [dialing, setDialing] = useState(false);
  const a = useAction(logCallAction.bind(null, lead.id), { onSuccess: done });
  const suggested = lookups.statuses.find((s) => s.key === CALL_TO_LEAD_STATUS[cs])?.id;
  const dial = async () => {
    setDialing(true);
    const r = await fetch("/api/telephony/call", { method: "POST", body: JSON.stringify({ leadId: lead.id }) }).then((r) => r.json()).catch(() => null);
    setDialing(false);
    if (r?.mode === "provider") toast.success("Call initiated via telephony provider — your phone will ring shortly.");
    else window.location.href = `tel:${(lead.phone ?? "").replace(/[^\d+]/g, "")}`;
  };
  const wa = `https://wa.me/${(lead.phone ?? "").replace(/\D/g, "")}`;
  return (
    <form onSubmit={submit(a.exec)}>
      {lead.phone && (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl bg-brand-50 p-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white"><Phone className="h-5 w-5" /></span>
          <div className="mr-auto"><p className="text-xs font-medium text-brand-700">Client phone</p><p className="font-bold tabular-nums">{lead.phone}</p></div>
          <Button type="button" size="sm" loading={dialing} onClick={dial}><PhoneOutgoing className="h-4 w-4" />Dial</Button>
          <a href={wa} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"><MessageCircle className="h-4 w-4" />WhatsApp</a>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Call outcome" required error={a.errors.call_status} className="sm:col-span-2">
          <div className="grid grid-cols-3 gap-1.5">
            {CALL_STATUSES.map((s) => (
              <label key={s.value} className={`cursor-pointer rounded-xl border px-2 py-2 text-center text-xs font-semibold transition ${cs === s.value ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 text-slate-600 hover:border-brand-300"}`}>
                <input type="radio" name="call_status" value={s.value} className="sr-only" onChange={() => setCs(s.value)} />{s.label}
              </label>))}
          </div>
        </Field>
        <Field label="Call date & time" hint="Leave as-is for a call made now"><Input type="datetime-local" name="called_at" defaultValue={inHours(lookups.tz, 0)} /></Field>
        <Field label="Duration" error={a.errors.minutes}>
          <div className="flex gap-2"><Input type="number" name="minutes" min={0} placeholder="min" defaultValue={0} /><Input type="number" name="seconds" min={0} max={59} placeholder="sec" defaultValue={0} /></div>
        </Field>
        <Field label="Remarks" className="sm:col-span-2"><Textarea name="remarks" placeholder="What was discussed?" /></Field>
        <Field label="Next follow-up" error={a.errors.next_follow_up}><Input type="datetime-local" name="next_follow_up" defaultValue={["call_again", "interested", "connected", "no_answer", "busy", "switched_off"].includes(cs) ? inHours(lookups.tz, 24) : ""} key={cs} /></Field>
        <Field label="Follow-up type"><Select name="follow_up_type" options={FOLLOWUP_TYPES} /></Field>
        <Field label="Update lead status" className="sm:col-span-2" hint="Suggested from the call outcome">
          <Select name="lead_status_id" key={suggested} defaultValue={suggested ?? ""} placeholder="Keep current status" options={lookups.statuses.map((s) => ({ value: s.id, label: s.name }))} />
        </Field>
      </div>
      <Footer close={close} pending={a.pending} label="Save Call Log" />
    </form>
  );
}

function RemarkForm({ leads, done, close }: P) {
  const a = useAction(addRemarkAction.bind(null, leads[0].id), { onSuccess: done });
  return <form onSubmit={submit(a.exec)}><Field label="Remark" required error={a.errors.body}><Textarea name="body" rows={5} autoFocus placeholder="Add a note about this client…" /></Field><Footer close={close} pending={a.pending} label="Add Remark" /></form>;
}

function FollowUpForm({ leads, done, close }: P) {
  const { lookups } = useApp();
  const a = useAction(scheduleFollowUpAction.bind(null, leads[0].id), { onSuccess: done });
  return (
    <form onSubmit={submit(a.exec)} className="grid gap-4 sm:grid-cols-2">
      <Field label="Date & time" required error={a.errors.due_at}><Input type="datetime-local" name="due_at" defaultValue={inHours(lookups.tz, 24)} /></Field>
      <Field label="Follow-up type"><Select name="follow_up_type" options={FOLLOWUP_TYPES} /></Field>
      <div className="flex flex-wrap gap-1.5 sm:col-span-2">
        {[["In 1 hour", 1], ["Tomorrow", 24], ["In 3 days", 72], ["Next week", 168]].map(([l, h]) => (
          <button key={l} type="button" onClick={(e) => { const f = (e.currentTarget.closest("form") as HTMLFormElement).elements.namedItem("due_at") as HTMLInputElement; f.value = inHours(lookups.tz, h as number); }}
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-brand-50 hover:text-brand-700">{l}</button>))}
      </div>
      <Field label="Remarks" className="sm:col-span-2"><Textarea name="remarks" placeholder="Purpose of this follow-up" /></Field>
      <div className="sm:col-span-2"><Footer close={close} pending={a.pending} label="Schedule" /></div>
    </form>
  );
}

function MeetingForm({ leads, done, close }: P) {
  const { lookups } = useApp();
  const [type, setType] = useState("physical");
  const a = useAction(scheduleMeetingAction.bind(null, leads[0].id), { onSuccess: done });
  return (
    <form onSubmit={submit(a.exec)} className="grid gap-4 sm:grid-cols-2">
      <Field label="Date & time" required error={a.errors.scheduled_at}><Input type="datetime-local" name="scheduled_at" defaultValue={inHours(lookups.tz, 48)} /></Field>
      <Field label="Meeting type"><Select name="meeting_type" options={MEETING_TYPES} value={type} onChange={(e) => setType(e.target.value)} /></Field>
      {type === "physical"
        ? <Field label="Location" required error={a.errors.location} className="sm:col-span-2"><Input name="location" placeholder={`Sales gallery, site visit${leads[0].property ? " — " + leads[0].property : ""}…`} /></Field>
        : <Field label="Meeting link" error={a.errors.meeting_link} className="sm:col-span-2"><Input name="meeting_link" placeholder="https://meet.google.com/…" /></Field>}
      <Field label="Remarks / agenda" className="sm:col-span-2"><Textarea name="remarks" /></Field>
      <div className="sm:col-span-2"><Footer close={close} pending={a.pending} label="Schedule Meeting" /></div>
    </form>
  );
}

function StatusForm({ leads, done, close, extra }: P) {
  const { lookups } = useApp();
  const [sid, setSid] = useState<string>(extra?.statusId ? String(extra.statusId) : "");
  const key = lookups.statuses.find((s) => String(s.id) === sid)?.key;
  const a = useAction(changeStatusAction.bind(null, leads.map((l) => l.id)), { onSuccess: done });
  return (
    <form onSubmit={submit(a.exec)} className="grid gap-4 sm:grid-cols-2">
      <Field label="New status" required error={a.errors.status_id} className="sm:col-span-2">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {lookups.statuses.map((s) => (
            <label key={s.id} className="cursor-pointer rounded-xl border px-2 py-2 text-xs font-semibold transition" style={String(s.id) === sid ? { background: s.color, color: "#fff", borderColor: s.color } : { borderColor: "#e2e8f0", color: s.color }}>
              <input type="radio" name="status_id" value={s.id} className="sr-only" checked={String(s.id) === sid} onChange={() => setSid(String(s.id))} />{s.name}
            </label>))}
        </div>
      </Field>
      {key === "qualified" && (<>
        <div className="rounded-xl bg-violet-50 p-3 text-xs text-violet-800 sm:col-span-2">Confirm the client has genuine buying interest. Budget and timeline will be saved to the lead.</div>
        <Field label="Budget min"><Input name="budget_min" inputMode="numeric" /></Field>
        <Field label="Budget max" error={a.errors.budget_max}><Input name="budget_max" inputMode="numeric" /></Field>
        <Field label="Buying timeline" className="sm:col-span-2"><Select name="buying_timeline" options={TIMELINES} placeholder="Keep current" /></Field>
      </>)}
      <Field label={key === "qualified" ? "Qualification remarks" : "Remarks"} required={key === "qualified"} className="sm:col-span-2"><Textarea name="remarks" /></Field>
      <div className="sm:col-span-2"><Footer close={close} pending={a.pending} label="Update Status" /></div>
    </form>
  );
}

function AssignForm({ leads, done, close }: P) {
  const { lookups } = useApp();
  const a = useAction(assignAction.bind(null, leads.map((l) => l.id)), { onSuccess: done });
  return (
    <form onSubmit={submit(a.exec)} className="space-y-4">
      <Field label="Assign to" required error={a.errors.employee_id}>
        <Select name="employee_id" placeholder="Select employee…" defaultValue={leads.length === 1 ? leads[0].assignedTo ?? "" : ""}
          options={[{ value: "__pool", label: "↩ Return to Lead Pool (unassigned)" }, ...lookups.agents.map((e) => ({ value: e.id, label: `${e.name} — ${e.role}` }))]} />
      </Field>
      <Field label="Note (optional)"><Input name="note" placeholder="Reason for assignment" /></Field>
      <p className="text-xs text-slate-500">Open follow-ups and meetings move to the new owner. Both employees are notified.</p>
      <Footer close={close} pending={a.pending} label={leads.length > 1 ? `Assign ${leads.length} leads` : "Assign"} />
    </form>
  );
}

function SaleForm({ leads, done, close, extra }: P) {
  const { lookups, me } = useApp();
  const s = extra?.sale;
  const a = useAction(saveSaleAction.bind(null, leads[0].id, s?.id ?? null), { onSuccess: done });
  const manage = me.permissions.includes("sales.manage");
  return (
    <form onSubmit={submit(a.exec)} className="grid gap-4 sm:grid-cols-3">
      <Field label="Property / unit" required error={a.errors.property_name} className="sm:col-span-3"><Input name="property_name" defaultValue={s?.property_name ?? leads[0].property ?? ""} /></Field>
      <Field label={`Property value (${lookups.currency})`} required error={a.errors.property_value}><Input name="property_value" inputMode="decimal" defaultValue={s?.property_value ?? ""} /></Field>
      <Field label={`Deal amount (${lookups.currency})`} required error={a.errors.deal_amount}><Input name="deal_amount" inputMode="decimal" defaultValue={s?.deal_amount ?? ""} /></Field>
      <Field label={`Commission (${lookups.currency})`} error={a.errors.commission}><Input name="commission" inputMode="decimal" defaultValue={s?.commission ?? ""} /></Field>
      <Field label="Deal date" required error={a.errors.deal_date}><Input type="date" name="deal_date" defaultValue={s?.deal_date ?? todayIn(lookups.tz)} /></Field>
      <Field label="Payment status"><Select name="payment_status" options={PAYMENT_STATUSES} defaultValue={s?.payment_status ?? "pending"} /></Field>
      <Field label="Deal status"><Select name="deal_status" options={DEAL_STATUSES} defaultValue={s?.deal_status ?? "booked"} /></Field>
      {manage && <Field label="Agent credited" className="sm:col-span-3"><Select name="employee_id" placeholder="Lead owner" defaultValue={s?.employee_id ?? ""} options={lookups.agents.map((e) => ({ value: e.id, label: e.name }))} /></Field>}
      <Field label="Notes" className="sm:col-span-3"><Textarea name="notes" defaultValue={s?.notes ?? ""} /></Field>
      <p className="text-xs text-slate-500 sm:col-span-3">Booked or closed deals mark the lead as <b>Won</b> and count toward revenue.</p>
      <div className="sm:col-span-3"><Footer close={close} pending={a.pending} label="Save Deal" /></div>
    </form>
  );
}

function FollowUpUpdate({ done, close, extra }: P) {
  const { lookups } = useApp();
  const [act, setAct] = useState<string>(extra?.action ?? "complete");
  const a = useAction(updateFollowUpAction.bind(null, Number(extra.id)), { onSuccess: done });
  return (
    <form onSubmit={submit(a.exec)} className="space-y-4">
      <div className="grid grid-cols-3 gap-1.5">
        {[["complete", "Complete"], ["reschedule", "Reschedule"], ["cancel", "Cancel"]].map(([v, l]) => (
          <label key={v} className={`cursor-pointer rounded-xl border py-2 text-center text-sm font-semibold ${act === v ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 text-slate-600"}`}>
            <input type="radio" name="action" value={v} checked={act === v} onChange={() => setAct(v)} className="sr-only" />{l}
          </label>))}
      </div>
      {act === "reschedule" && <Field label="New date & time" required error={a.errors.due_at}><Input type="datetime-local" name="due_at" defaultValue={inHours(lookups.tz, 24)} /></Field>}
      <Field label={act === "complete" ? "Outcome" : "Reason"} required={act === "complete"} error={a.errors.outcome}><Textarea name="outcome" placeholder={act === "complete" ? "What happened?" : ""} /></Field>
      <Footer close={close} pending={a.pending} />
    </form>
  );
}

function MeetingUpdate({ done, close, extra }: P) {
  const { lookups } = useApp();
  const [st, setSt] = useState<string>(extra?.status ?? "completed");
  const a = useAction(updateMeetingAction.bind(null, Number(extra.id)), { onSuccess: done });
  return (
    <form onSubmit={submit(a.exec)} className="space-y-4">
      <div className="grid grid-cols-3 gap-1.5">
        {[["confirmed", "Confirm"], ["completed", "Completed"], ["rescheduled", "Reschedule"], ["cancelled", "Cancel"], ["no_show", "No Show"]].map(([v, l]) => (
          <label key={v} className={`cursor-pointer rounded-xl border py-2 text-center text-xs font-semibold ${st === v ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 text-slate-600"}`}>
            <input type="radio" name="status" value={v} checked={st === v} onChange={() => setSt(v)} className="sr-only" />{l}
          </label>))}
      </div>
      {st === "rescheduled" && (<>
        <Field label="New date & time" required error={a.errors.scheduled_at}><Input type="datetime-local" name="scheduled_at" defaultValue={inHours(lookups.tz, 48)} /></Field>
        <Field label="Location (optional)"><Input name="location" /></Field>
      </>)}
      <Field label={st === "completed" ? "Meeting outcome" : "Remarks"} required={st === "completed"} error={a.errors.outcome}><Textarea name="outcome" /></Field>
      <Footer close={close} pending={a.pending} />
    </form>
  );
}
