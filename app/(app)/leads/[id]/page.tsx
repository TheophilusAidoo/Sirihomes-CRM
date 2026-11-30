import Link from "next/link";
import { notFound } from "next/navigation";
import { Phone, Mail, MapPin, Globe, Pencil, Clock, PhoneCall, CalendarClock, Handshake, MessageSquare, Tag, UserCog, Banknote, BadgeCheck, Activity, Flag, Building2, Wallet, BedDouble, Target, CalendarRange, MessageCircle } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { PageHeader, Card, Table } from "@/components/server";
import { Avatar, Badge } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";
import { InPageTabs } from "@/components/client/tabs";
import { CALL_COLOR, FOLLOWUP_COLOR, MEETING_COLOR, PRIORITY_COLOR, DEAL_COLOR, TIMELINES, PURPOSES, CONTACT_METHODS, CALL_STATUSES, label } from "@/lib/constants";
import { fmtDate, fmtMoney, fmtDuration, fmtRelative, cn } from "@/lib/utils";

export default async function LeadDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("leads.view_all", "leads.view_team", "leads.view_own");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const lk = await getLookups();
  const tz = lk.tz, cur = lk.currency;
  const d = await db(me, async (tx) => {
    const [lead] = await tx`select l.*, s.key status_key, s.name status_name, s.color status_color, e.full_name assigned_name, e.phone assigned_phone, cb.full_name created_by_name,
        qb.full_name qualified_by_name, src.name source_name, pt.name property_type
      from leads l join lead_statuses s on s.id = l.status_id left join employees e on e.id = l.assigned_to left join employees cb on cb.id = l.created_by
        left join employees qb on qb.id = l.qualified_by left join lead_sources src on src.id = l.source_id left join property_types pt on pt.id = l.property_type_id
      where l.id = ${id} and l.deleted_at is null`;
    if (!lead) return null;
    const [calls, fus, meetings, remarks, timeline, sales, assigns, groups] = await Promise.all([
      tx`select c.*, c.id, e.full_name from call_logs c join employees e on e.id = c.employee_id where c.lead_id = ${id} order by c.called_at desc`,
      tx`select f.*, f.id, e.full_name, (f.status = 'pending' and f.due_at < now()) overdue from follow_ups f join employees e on e.id = f.employee_id where f.lead_id = ${id} order by f.due_at desc`,
      tx`select m.*, m.id, e.full_name from meetings m join employees e on e.id = m.employee_id where m.lead_id = ${id} order by m.scheduled_at desc`,
      tx`select r.*, r.id, e.full_name, e.avatar_url from remarks r left join employees e on e.id = r.employee_id where r.lead_id = ${id} order by r.created_at desc`,
      tx`select a.id, a.action, a.description, a.created_at, a.entity, e.full_name from activity_logs a left join employees e on e.id = a.actor_id where a.lead_id = ${id} order by a.created_at desc limit 200`,
      tx`select s.*, s.id, s.deal_date, e.full_name from sales s left join employees e on e.id = s.employee_id where s.lead_id = ${id} and s.deleted_at is null order by s.deal_date desc`,
      tx`select a.*, a.id, f.full_name from_name, t.full_name to_name, b.full_name by_name from lead_assignments a left join employees f on f.id = a.from_employee
          left join employees t on t.id = a.to_employee left join employees b on b.id = a.assigned_by where a.lead_id = ${id} order by a.created_at desc`,
      tx`select g.id, g.name, g.color from lead_group_members m join lead_groups g on g.id = m.group_id and g.deleted_at is null where m.lead_id = ${id}`,
    ]);
    return { lead, calls, fus, meetings, remarks, timeline, sales, assigns, groups };
  });
  if (!d) notFound();
  const { lead: l } = d;
  const ref = { id: l.id, name: l.client_name, phone: l.phone, property: l.interested_property, assignedTo: l.assigned_to };
  const pendingFu = d.fus.find((f: any) => f.status === "pending");
  const connected = d.calls.filter((c: any) => c.is_connected).length;
  const budget = l.budget_min || l.budget_max ? `${l.budget_min ? fmtMoney(l.budget_min, cur, true) : "?"} – ${l.budget_max ? fmtMoney(l.budget_max, cur, true) : "?"}` : "—";
  const actIcon: Record<string, any> = { call: PhoneCall, follow_up: CalendarClock, meeting: Handshake, remark: MessageSquare, sale: Banknote, lead: Activity };

  const Info = ({ icon: I, k, v }: { icon: any; k: string; v: React.ReactNode }) => (
    <div className="flex items-start gap-3 py-2"><I className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /><div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{k}</p><div className="break-words text-sm font-medium text-navy">{v || "—"}</div></div></div>
  );
  return (
    <>
      <PageHeader title={l.client_name} crumbs={[{ label: "Leads", href: "/leads" }, { label: l.lead_code }]}
        actions={can(me, "leads.edit") ? <Link href={`/leads/${l.id}/edit`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold hover:bg-slate-50"><Pencil className="h-4 w-4" />Edit</Link> : null} />

      <div className="card mb-6 overflow-hidden">
        <div className="flex flex-col gap-5 bg-gradient-to-r from-brand-600 to-indigo-700 p-5 text-white sm:flex-row sm:items-center sm:p-6">
          <Avatar name={l.client_name} size={64} className="ring-4 ring-white/20" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-brand-100">{l.lead_code}</span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold" style={{ color: l.status_color }}>{l.status_name}</span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold capitalize">{l.priority} priority</span>
              {d.groups.map((g: any) => <span key={g.id} className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs">{g.name}</span>)}</div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-brand-50">
              <a href={`tel:${l.phone}`} className="flex items-center gap-1.5 hover:text-white"><Phone className="h-4 w-4" />{l.phone}</a>
              {l.email && <a href={`mailto:${l.email}`} className="flex items-center gap-1.5 hover:text-white"><Mail className="h-4 w-4" />{l.email}</a>}
              {l.country && <span className="flex items-center gap-1.5"><Globe className="h-4 w-4" />{l.country}</span>}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            {[["Calls", d.calls.length], ["Connected", connected], ["Meetings", d.meetings.filter((m: any) => m.status === "completed").length]].map(([k, v]) => (
              <div key={k as string} className="rounded-xl bg-white/10 px-3 py-2"><p className="text-xl font-bold tabular-nums">{v}</p><p className="text-[11px] text-brand-100">{k}</p></div>))}
          </div>
        </div>
        {/* quick action panel */}
        <div className="flex flex-wrap gap-2 border-t border-slate-100 p-4">
          {can(me, "calls.log") && <ActionButton kind="call" lead={ref} label="Log Call" icon="PhoneCall" variant="success" />}
          <a href={`https://wa.me/${l.phone_normalized}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"><MessageCircle className="h-4 w-4" />WhatsApp</a>
          <ActionButton kind="remark" lead={ref} label="Add Remark" icon="MessageSquarePlus" variant="primary" />
          {can(me, "followups.manage") && <ActionButton kind="followup" lead={ref} label="Follow-up" icon="CalendarPlus" variant="outline" className="h-9" />}
          {can(me, "meetings.manage") && <ActionButton kind="meeting" lead={ref} label="Meeting" icon="Handshake" variant="outline" className="h-9" />}
          {can(me, "leads.edit") && <ActionButton kind="status" lead={ref} label="Change Status" icon="Tag" variant="outline" className="h-9" />}
          {can(me, "leads.edit") && l.status_key !== "qualified" && !l.qualified_at && <ActionButton kind="status" lead={ref} extra={{ statusId: lk.statuses.find((s) => s.key === "qualified")?.id }} label="Mark Qualified" icon="BadgeCheck" variant="outline" className="h-9" />}
          {can(me, "leads.assign") && <ActionButton kind="assign" lead={ref} label={l.assigned_to ? "Reassign" : "Assign"} icon="UserCog" variant="outline" className="h-9" />}
          {can(me, "sales.create", "sales.manage") && <ActionButton kind="sale" lead={ref} label="Record Sale" icon="Banknote" variant="outline" className="h-9" />}
        </div>
        {pendingFu && (
          <div className={cn("flex flex-wrap items-center gap-3 border-t px-5 py-3 text-sm", pendingFu.overdue ? "border-red-100 bg-red-50 text-red-800" : "border-amber-100 bg-amber-50 text-amber-800")}>
            <Clock className="h-4 w-4" /><span><b>{pendingFu.overdue ? "Overdue follow-up" : "Next follow-up"}:</b> {fmtDate(pendingFu.due_at, tz, true)} ({fmtRelative(pendingFu.due_at)}) · {pendingFu.follow_up_type.replace("_", " ")}{pendingFu.remarks ? ` — ${pendingFu.remarks}` : ""}</span>
            {can(me, "followups.manage") && <span className="ml-auto flex gap-2"><ActionButton kind="fu_update" lead={ref} extra={{ id: pendingFu.id, action: "complete" }} label="Complete" variant="outline" /><ActionButton kind="fu_update" lead={ref} extra={{ id: pendingFu.id, action: "reschedule" }} label="Reschedule" variant="outline" /></span>}
          </div>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
        <div className="min-w-0 space-y-6">
          <Card title="Client Information" bodyClass="py-2">
            <Info icon={Phone} k="Phone" v={<>{l.phone}{l.alt_phone && <span className="block text-slate-500">Alt: {l.alt_phone}</span>}</>} />
            <Info icon={Mail} k="Email" v={l.email} />
            <Info icon={Flag} k="Nationality" v={l.nationality} />
            <Info icon={MapPin} k="Address" v={l.address} />
            <Info icon={MessageSquare} k="Preferred contact" v={label(CONTACT_METHODS, l.preferred_contact)} />
          </Card>
          <Card title="Property Interest" bodyClass="py-2">
            <Info icon={Building2} k="Interested property" v={<>{l.interested_property}{l.property_type && <span className="block text-slate-500">{l.property_type}</span>}</>} />
            <Info icon={MapPin} k="Preferred location" v={l.preferred_location} />
            <Info icon={Wallet} k="Budget" v={budget} />
            <Info icon={BedDouble} k="Bedrooms" v={l.bedrooms} />
            <Info icon={Target} k="Purpose" v={label(PURPOSES, l.purpose)} />
            <Info icon={CalendarRange} k="Buying timeline" v={label(TIMELINES, l.buying_timeline)} />
          </Card>
          <Card title="Lead Management" bodyClass="py-2">
            <Info icon={UserCog} k="Assigned employee" v={l.assigned_name ?? <span className="text-amber-600">Unassigned (Lead Pool)</span>} />
            <Info icon={Tag} k="Source" v={l.source_name} />
            <Info icon={Flag} k="Priority" v={<Badge color={PRIORITY_COLOR[l.priority]}>{l.priority}</Badge>} />
            <Info icon={Clock} k="Created" v={`${fmtDate(l.created_at, tz, true)}${l.created_by_name ? ` by ${l.created_by_name}` : ""}`} />
            <Info icon={PhoneCall} k="Last contact" v={l.last_contact_at ? `${fmtDate(l.last_contact_at, tz, true)} (${fmtRelative(l.last_contact_at)})` : "Never contacted"} />
            <Info icon={CalendarClock} k="Next follow-up" v={l.next_follow_up_at ? fmtDate(l.next_follow_up_at, tz, true) : ["won", "lost", "invalid_number", "dnd", "not_interested"].includes(l.status_key) ? "Not required (closed)" : <span className="text-red-600">Not scheduled</span>} />
            {l.qualified_at && <Info icon={BadgeCheck} k="Qualified" v={<>{fmtDate(l.qualified_at, tz)} by {l.qualified_by_name ?? "—"}{l.qualification_remarks && <span className="block text-slate-500">{l.qualification_remarks}</span>}</>} />}
            {Object.entries(l.custom_data ?? {}).map(([k, v]) => <Info key={k} icon={Tag} k={lk.customFields.find((f) => f.key === k)?.label ?? k} v={String(v)} />)}
            {l.notes && <div className="mt-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{l.notes}</div>}
          </Card>
        </div>

        <InPageTabs tabs={[
          { key: "timeline", label: "Timeline", count: d.timeline.length, content: (
            d.timeline.length === 0 ? <p className="p-10 text-center text-sm text-slate-400">No activity yet.</p> :
            <ol className="relative space-y-0 p-5">
              {d.timeline.map((t: any, i: number) => { const I = actIcon[t.entity] ?? Activity; return (
                <li key={t.id} className="relative flex gap-4 pb-5">
                  {i < d.timeline.length - 1 && <span className="absolute left-[17px] top-9 h-[calc(100%-28px)] w-px bg-slate-200" />}
                  <span className={cn("relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-4 ring-white", t.entity === "call" ? "bg-emerald-50 text-emerald-600" : t.entity === "follow_up" ? "bg-amber-50 text-amber-600" : t.entity === "meeting" ? "bg-violet-50 text-violet-600" : t.entity === "sale" ? "bg-green-50 text-green-700" : "bg-brand-50 text-brand-600")}><I className="h-4 w-4" /></span>
                  <div className="min-w-0 pt-1"><p className="text-sm text-navy">{t.description}</p><p className="mt-0.5 text-xs text-slate-400">{t.full_name ?? "System"} · {fmtDate(t.created_at, tz, true)}</p></div>
                </li>); })}
            </ol>) },
          { key: "calls", label: "Calls", count: d.calls.length, content: <Table cols={[{ key: "d", label: "Date & Time" }, { key: "s", label: "Status" }, { key: "dur", label: "Duration", align: "right" }, { key: "e", label: "Employee" }, { key: "r", label: "Remarks" }, { key: "n", label: "Next Follow-up" }]}
              rows={d.calls.map((c: any) => ({ d: fmtDate(c.called_at, tz, true), s: <Badge color={CALL_COLOR[c.call_status]}>{label(CALL_STATUSES, c.call_status)}</Badge>, dur: fmtDuration(c.duration_seconds), e: c.full_name, r: <span className="block max-w-xs truncate" title={c.remarks}>{c.remarks ?? "—"}</span>, n: c.next_follow_up_at ? fmtDate(c.next_follow_up_at, tz, true) : "—" }))} /> },
          { key: "fu", label: "Follow-ups", count: d.fus.length, content: <Table cols={[{ key: "d", label: "Due" }, { key: "t", label: "Type" }, { key: "s", label: "Status" }, { key: "e", label: "Employee" }, { key: "r", label: "Remarks / Outcome" }, { key: "a", label: "", align: "right" }]}
              rows={d.fus.map((f: any) => ({ d: fmtDate(f.due_at, tz, true), t: <span className="capitalize">{f.follow_up_type.replace("_", " ")}</span>, s: <Badge color={FOLLOWUP_COLOR[f.overdue ? "overdue" : f.status]}>{f.overdue ? "Overdue" : f.status}</Badge>, e: f.full_name,
                r: <span className="block max-w-xs truncate">{f.outcome ?? f.remarks ?? "—"}</span>, a: ["pending", "missed"].includes(f.status) && can(me, "followups.manage") ? <ActionButton kind="fu_update" lead={ref} extra={{ id: f.id }} label="Update" /> : null }))} /> },
          { key: "meetings", label: "Meetings", count: d.meetings.length, content: <Table cols={[{ key: "d", label: "Date & Time" }, { key: "t", label: "Type" }, { key: "l", label: "Location" }, { key: "s", label: "Status" }, { key: "e", label: "Employee" }, { key: "o", label: "Outcome" }, { key: "a", label: "", align: "right" }]}
              rows={d.meetings.map((m: any) => ({ d: fmtDate(m.scheduled_at, tz, true), t: <span className="capitalize">{m.meeting_type}</span>, l: m.meeting_type === "online" && m.meeting_link ? <a className="text-brand-600 underline" href={m.meeting_link} target="_blank">Join link</a> : m.location ?? "—", s: <Badge color={MEETING_COLOR[m.status]}>{m.status.replace("_", " ")}</Badge>, e: m.full_name,
                o: <span className="block max-w-xs truncate">{m.outcome ?? m.remarks ?? "—"}</span>, a: ["scheduled", "confirmed"].includes(m.status) && can(me, "meetings.manage") ? <ActionButton kind="mt_update" lead={ref} extra={{ id: m.id }} label="Update" /> : null }))} /> },
          { key: "remarks", label: "Remarks", count: d.remarks.length, content: d.remarks.length === 0 ? <p className="p-10 text-center text-sm text-slate-400">No remarks yet.</p> :
              <ul className="divide-y divide-slate-100">{d.remarks.map((r: any) => (<li key={r.id} className="flex gap-3 p-5"><Avatar name={r.full_name ?? "?"} src={r.avatar_url} size={34} /><div><p className="text-sm font-semibold">{r.full_name} <span className="ml-1 text-xs font-normal text-slate-400">{fmtDate(r.created_at, tz, true)}</span></p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{r.body}</p></div></li>))}</ul> },
          { key: "sales", label: "Deals", count: d.sales.length, content: <Table cols={[{ key: "p", label: "Property" }, { key: "v", label: "Value", align: "right" }, { key: "a", label: "Deal Amount", align: "right" }, { key: "c", label: "Commission", align: "right" }, { key: "d", label: "Date" }, { key: "ps", label: "Payment" }, { key: "ds", label: "Status" }, { key: "x", label: "" }]}
              rows={d.sales.map((s: any) => ({ p: s.property_name, v: fmtMoney(s.property_value, cur), a: fmtMoney(s.deal_amount, cur), c: fmtMoney(s.commission, cur), d: fmtDate(s.deal_date, tz), ps: <Badge color={DEAL_COLOR[s.payment_status]}>{s.payment_status}</Badge>, ds: <Badge color={DEAL_COLOR[s.deal_status]}>{s.deal_status}</Badge>,
                x: can(me, "sales.manage") ? <ActionButton kind="sale" lead={ref} extra={{ sale: { ...s, property_value: Number(s.property_value), deal_amount: Number(s.deal_amount), commission: Number(s.commission) } }} label="Edit" /> : null }))} /> },
          { key: "assign", label: "Assignment History", count: d.assigns.length, content: <Table cols={[{ key: "d", label: "Date" }, { key: "f", label: "From" }, { key: "t", label: "To" }, { key: "b", label: "Assigned By" }, { key: "m", label: "Method" }, { key: "n", label: "Note" }]}
              rows={d.assigns.map((a: any) => ({ d: fmtDate(a.created_at, tz, true), f: a.from_name ?? "Lead Pool", t: a.to_name ?? "Lead Pool", b: a.by_name ?? "System", m: <span className="capitalize">{a.method.replace("_", " ")}</span>, n: a.note ?? "—" }))} /> },
        ]} />
      </div>
    </>
  );
}
