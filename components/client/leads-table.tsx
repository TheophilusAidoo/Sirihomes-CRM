"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Eye, Pencil, Trash2, Phone, MessageSquarePlus, CalendarPlus, Handshake, Tag, UserCog, MoreVertical, ChevronsUpDown, ChevronUp, ChevronDown, FolderPlus, X, Banknote } from "lucide-react";
import { Badge, ConfirmDialog, Modal, Button, Select, Field } from "@/components/ui";
import { useLeadActions, type LeadRef } from "./lead-actions";
import { useAction } from "./use-action";
import { useApp } from "./shell";
import { deleteLeadsAction, addToGroupAction } from "@/app/actions/leads";
import { PRIORITY_COLOR } from "@/lib/constants";
import { cn, fmtDate, fmtRelative } from "@/lib/utils";

export type LeadRow = {
  id: string; lead_code: string; client_name: string; phone: string; country: string | null; interested_property: string | null; priority: string;
  created_at: string | Date; last_contact_at: string | Date | null; next_follow_up_at: string | Date | null; assigned_to: string | null; assigned_name: string | null;
  status_key: string; status_name: string; status_color: string;
};
const COLS: [string, string, boolean][] = [["code", "Lead ID", true], ["name", "Client", true], ["phone", "Phone", false], ["country", "Country", true], ["property", "Interested Property", true],
  ["status", "Status", true], ["assigned", "Assigned To", true], ["last_contact", "Last Contact", true], ["next_fu", "Next Follow-up", true], ["priority", "Priority", true], ["created", "Created", true]];

export function LeadsTable({ rows, groups = [], compact }: { rows: LeadRow[]; groups?: { id: number; name: string }[]; compact?: boolean }) {
  const { lookups, me } = useApp();
  const can = (p: string) => me.permissions.includes(p);
  const open = useLeadActions();
  const sp = useSearchParams();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string[] | null>(null);
  const [groupOpen, setGroupOpen] = useState(false);
  const del = useAction(deleteLeadsAction, { onSuccess: () => { setConfirm(null); setSel(new Set()); } });
  const ref = (r: LeadRow): LeadRef => ({ id: r.id, name: r.client_name, phone: r.phone, property: r.interested_property, assignedTo: r.assigned_to });
  const selected = rows.filter((r) => sel.has(r.id));
  const clear = () => setSel(new Set());
  const allOn = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const sortHref = (k: string) => { const u = new URLSearchParams(sp.toString()); u.set("sort", k); u.set("dir", sp.get("sort") === k && sp.get("dir") !== "asc" ? "asc" : "desc"); u.delete("page"); return `?${u}`; };
  const tz = lookups.tz;
  const overdue = (d: any) => d && new Date(d).getTime() < Date.now();

  const actions = (r: LeadRow) => [
    { icon: Eye, label: "View details", href: `/leads/${r.id}` },
    can("leads.edit") && { icon: Pencil, label: "Edit lead", href: `/leads/${r.id}/edit` },
    can("calls.log") && { icon: Phone, label: "Call / log call", run: () => open({ kind: "call", leads: [ref(r)] }) },
    { icon: MessageSquarePlus, label: "Add remark", run: () => open({ kind: "remark", leads: [ref(r)] }) },
    can("followups.manage") && { icon: CalendarPlus, label: "Schedule follow-up", run: () => open({ kind: "followup", leads: [ref(r)] }) },
    can("meetings.manage") && { icon: Handshake, label: "Schedule meeting", run: () => open({ kind: "meeting", leads: [ref(r)] }) },
    can("leads.edit") && { icon: Tag, label: "Change status", run: () => open({ kind: "status", leads: [ref(r)] }) },
    can("leads.assign") && { icon: UserCog, label: r.assigned_to ? "Reassign lead" : "Assign lead", run: () => open({ kind: "assign", leads: [ref(r)] }) },
    (can("sales.create") || can("sales.manage")) && { icon: Banknote, label: "Record sale", run: () => open({ kind: "sale", leads: [ref(r)] }) },
    can("leads.delete") && { icon: Trash2, label: "Delete", danger: true, run: () => setConfirm([r.id]) },
  ].filter(Boolean) as { icon: any; label: string; href?: string; run?: () => void; danger?: boolean }[];

  const Menu = ({ r }: { r: LeadRow }) => (
    <div className="relative">
      <button onClick={() => setMenu(menu === r.id ? null : r.id)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Actions"><MoreVertical className="h-4 w-4" /></button>
      {menu === r.id && (<>
        <div className="fixed inset-0 z-20" onClick={() => setMenu(null)} />
        <div className="anim-pop absolute right-0 z-30 mt-1 w-52 rounded-xl border border-slate-100 bg-white p-1 text-left shadow-[var(--shadow-pop)]">
          {actions(r).map((a) => a.href
            ? <Link key={a.label} href={a.href} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"><a.icon className="h-4 w-4 text-slate-400" />{a.label}</Link>
            : <button key={a.label} onClick={() => { setMenu(null); a.run!(); }} className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-slate-50", a.danger ? "text-red-600 hover:bg-red-50" : "text-slate-700")}><a.icon className={cn("h-4 w-4", a.danger ? "text-red-500" : "text-slate-400")} />{a.label}</button>)}
        </div></>)}
    </div>
  );

  return (
    <>
      {sel.size > 0 && (
        <div className="anim-pop sticky top-16 z-20 flex flex-wrap items-center gap-2 border-b border-brand-100 bg-brand-50 px-4 py-2.5">
          <span className="text-sm font-semibold text-brand-800">{sel.size} selected</span>
          <button onClick={clear} className="rounded-lg p-1 text-brand-700 hover:bg-brand-100"><X className="h-4 w-4" /></button>
          <div className="ml-auto flex flex-wrap gap-2">
            {can("leads.assign") && <Button size="sm" onClick={() => open({ kind: "assign", leads: selected.map(ref), onDone: clear })}><UserCog className="h-4 w-4" />Assign</Button>}
            {can("leads.edit") && <Button size="sm" variant="outline" onClick={() => open({ kind: "status", leads: selected.map(ref), onDone: clear })}><Tag className="h-4 w-4" />Change status</Button>}
            {can("groups.manage") && groups.length > 0 && <Button size="sm" variant="outline" onClick={() => setGroupOpen(true)}><FolderPlus className="h-4 w-4" />Add to group</Button>}
            {can("leads.delete") && <Button size="sm" variant="danger" onClick={() => setConfirm([...sel])}><Trash2 className="h-4 w-4" />Delete</Button>}
          </div>
        </div>
      )}
      {/* desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-max">
          <thead className="border-b border-slate-100 bg-slate-50/60"><tr>
            <th className="th w-10"><input type="checkbox" className="h-4 w-4 rounded accent-brand-600" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(rows.map((r) => r.id)))} aria-label="Select all" /></th>
            {COLS.filter(([k]) => !compact || !["country", "last_contact"].includes(k)).map(([k, l, s]) => (
              <th key={k} className="th">{s ? <Link href={sortHref(k)} className="inline-flex items-center gap-1 hover:text-brand-600">{l}{sp.get("sort") === k ? (sp.get("dir") === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />) : <ChevronsUpDown className="h-3 w-3 opacity-40" />}</Link> : l}</th>))}
            <th className="th text-right">Actions</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id} className={cn("group transition-colors hover:bg-brand-50/40", sel.has(r.id) && "bg-brand-50/60")}>
                <td className="td"><input type="checkbox" className="h-4 w-4 rounded accent-brand-600" checked={sel.has(r.id)} onChange={() => { const n = new Set(sel); n.has(r.id) ? n.delete(r.id) : n.add(r.id); setSel(n); }} aria-label={`Select ${r.client_name}`} /></td>
                <td className="td"><Link href={`/leads/${r.id}`} className="font-mono text-xs font-semibold text-brand-600 hover:underline">{r.lead_code}</Link></td>
                <td className="td"><Link href={`/leads/${r.id}`} className="font-semibold text-navy hover:text-brand-600">{r.client_name}</Link></td>
                <td className="td tabular-nums">{can("calls.log") ? <button onClick={() => open({ kind: "call", leads: [ref(r)] })} className="inline-flex items-center gap-1.5 hover:text-brand-600" title="Call"><Phone className="h-3.5 w-3.5 text-emerald-600" />{r.phone}</button> : r.phone}</td>
                {!compact && <td className="td">{r.country ?? "—"}</td>}
                <td className="td max-w-[180px] truncate">{r.interested_property ?? "—"}</td>
                <td className="td">{can("leads.edit") ? <button onClick={() => open({ kind: "status", leads: [ref(r)] })} title="Change status"><Badge color={r.status_color}>{r.status_name}</Badge></button> : <Badge color={r.status_color}>{r.status_name}</Badge>}</td>
                <td className="td">{r.assigned_name ?? <span className="text-xs font-semibold text-amber-600">Unassigned</span>}</td>
                {!compact && <td className="td text-xs">{r.last_contact_at ? fmtRelative(r.last_contact_at) : "Never"}</td>}
                <td className={cn("td text-xs", overdue(r.next_follow_up_at) && "font-semibold text-red-600")}>{r.next_follow_up_at ? fmtDate(r.next_follow_up_at, tz, true) : <span className="text-slate-400">—</span>}</td>
                <td className="td"><Badge color={PRIORITY_COLOR[r.priority]}>{r.priority}</Badge></td>
                <td className="td text-xs">{fmtDate(r.created_at, tz)}</td>
                <td className="td text-right"><Menu r={r} /></td>
              </tr>))}
          </tbody>
        </table>
      </div>
      {/* mobile cards */}
      <ul className="divide-y divide-slate-100 md:hidden">
        {rows.map((r) => (
          <li key={r.id} className={cn("flex gap-3 px-4 py-3", sel.has(r.id) && "bg-brand-50/60")}>
            <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" checked={sel.has(r.id)} onChange={() => { const n = new Set(sel); n.has(r.id) ? n.delete(r.id) : n.add(r.id); setSel(n); }} />
            <Link href={`/leads/${r.id}`} className="min-w-0 flex-1">
              <div className="flex items-center gap-2"><p className="truncate font-semibold">{r.client_name}</p><span className="font-mono text-[10px] text-slate-400">{r.lead_code}</span></div>
              <p className="text-xs text-slate-500">{r.phone} · {r.interested_property ?? "—"}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5"><Badge color={r.status_color}>{r.status_name}</Badge><Badge color={PRIORITY_COLOR[r.priority]}>{r.priority}</Badge>
                {r.next_follow_up_at && <span className={cn("text-[11px]", overdue(r.next_follow_up_at) ? "font-semibold text-red-600" : "text-slate-500")}>FU {fmtDate(r.next_follow_up_at, tz, true)}</span>}</div>
              <p className="mt-1 text-[11px] text-slate-400">{r.assigned_name ?? "Unassigned"}</p>
            </Link>
            <div className="flex flex-col items-end gap-1">
              {can("calls.log") && <button onClick={() => open({ kind: "call", leads: [ref(r)] })} className="rounded-lg bg-emerald-50 p-2 text-emerald-700" aria-label="Call"><Phone className="h-4 w-4" /></button>}
              <Menu r={r} />
            </div>
          </li>))}
      </ul>
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} loading={del.pending} onConfirm={() => del.exec(confirm!)}
        title={`Delete ${confirm?.length === 1 ? "lead" : `${confirm?.length} leads`}?`} message="Deleted leads are removed from lists, reports and dashboards. Their history is kept in the audit log and can be restored by a database administrator." />
      <GroupPicker open={groupOpen} onClose={() => setGroupOpen(false)} groups={groups} ids={[...sel]} onDone={() => { setGroupOpen(false); clear(); }} />
    </>
  );
}

function GroupPicker({ open, onClose, groups, ids, onDone }: { open: boolean; onClose: () => void; groups: { id: number; name: string }[]; ids: string[]; onDone: () => void }) {
  const [g, setG] = useState("");
  const a = useAction((gid: number) => addToGroupAction(gid, ids), { onSuccess: onDone });
  return (
    <Modal open={open} onClose={onClose} title="Add to lead group" description={`${ids.length} leads selected`} size="sm"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!g} loading={a.pending} onClick={() => a.exec(Number(g))}>Add</Button></>}>
      <Field label="Group"><Select value={g} onChange={(e) => setG(e.target.value)} placeholder="Select group…" options={groups.map((x) => ({ value: x.id, label: x.name }))} /></Field>
    </Modal>
  );
}
