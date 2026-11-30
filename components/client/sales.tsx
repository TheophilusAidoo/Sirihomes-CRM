"use client";
import { useEffect, useState } from "react";
import { Plus, Search, Pencil, Trash2 } from "lucide-react";
import { Button, Modal, Spinner, ConfirmDialog } from "@/components/ui";
import { useLeadActions } from "./lead-actions";
import { useAction } from "./use-action";
import { deleteSaleAction } from "@/app/actions/activities";

export function LeadPicker({ open, onClose, onPick, title }: { open: boolean; onClose: () => void; onPick: (l: any) => void; title: string }) {
  const [q, setQ] = useState(""), [rows, setRows] = useState<any[]>([]), [loading, setLoading] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) { setRows([]); return; }
    setLoading(true);
    const t = setTimeout(() => fetch(`/api/leads/search?q=${encodeURIComponent(q)}`).then((r) => r.json()).then(setRows).finally(() => setLoading(false)), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <Modal open={open} onClose={onClose} title={title} size="md">
      <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client name, phone or lead ID…" className="input pl-9" />{loading && <Spinner className="absolute right-3 top-2.5 h-4 w-4" />}</div>
      <ul className="mt-3 max-h-80 divide-y divide-slate-100 overflow-y-auto">
        {rows.map((l) => <li key={l.id}><button onClick={() => onPick(l)} className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left hover:bg-brand-50"><span><b className="text-sm">{l.client_name}</b><span className="block text-xs text-slate-500">{l.phone} · {l.interested_property ?? "—"}</span></span><span className="font-mono text-xs text-slate-400">{l.lead_code}</span></button></li>)}
        {q.length >= 2 && !loading && rows.length === 0 && <li className="py-6 text-center text-sm text-slate-400">No matching leads</li>}
      </ul>
    </Modal>
  );
}

export function RecordDeal() {
  const [open, setOpen] = useState(false);
  const act = useLeadActions();
  return (<><Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Record deal</Button>
    <LeadPicker open={open} onClose={() => setOpen(false)} title="Select the client (lead)" onPick={(l) => { setOpen(false); act({ kind: "sale", leads: [{ id: l.id, name: l.client_name, phone: l.phone, property: l.interested_property, assignedTo: l.assigned_to }] }); }} /></>);
}

export function DealActions({ sale, lead }: { sale: any; lead: any }) {
  const act = useLeadActions();
  const [del, setDel] = useState(false);
  const a = useAction(() => deleteSaleAction(Number(sale.id)), { onSuccess: () => setDel(false) });
  return (
    <span className="flex justify-end gap-1">
      <button onClick={() => act({ kind: "sale", leads: [lead], extra: { sale } })} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-600" title="Edit"><Pencil className="h-4 w-4" /></button>
      <button onClick={() => setDel(true)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Delete"><Trash2 className="h-4 w-4" /></button>
      <ConfirmDialog open={del} onClose={() => setDel(false)} loading={a.pending} onConfirm={() => a.exec()} title="Delete this deal?" message="Revenue figures will be recalculated without this deal. The action is logged." />
    </span>
  );
}
