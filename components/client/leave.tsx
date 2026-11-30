"use client";
import { useState } from "react";
import { Plus, Check, X } from "lucide-react";
import { Button, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { requestLeaveAction, reviewLeaveAction } from "@/app/actions/employees";
import { LEAVE_TYPES } from "@/lib/constants";

export function LeaveRequest({ employees }: { employees?: { id: string; full_name: string }[] }) {
  const [open, setOpen] = useState(false);
  const a = useAction(requestLeaveAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Request leave</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Leave request" size="sm">
        <form onSubmit={submit(a.exec)} className="grid grid-cols-2 gap-4">
          {employees && <Field label="Employee" className="col-span-2" hint="Leave empty to request for yourself"><Select name="employee_id" placeholder="Myself" options={employees.map((e) => ({ value: e.id, label: e.full_name }))} /></Field>}
          <Field label="Leave type" className="col-span-2"><Select name="leave_type" options={LEAVE_TYPES} /></Field>
          <Field label="From" required error={a.errors.start_date}><Input type="date" name="start_date" /></Field>
          <Field label="To" required error={a.errors.end_date}><Input type="date" name="end_date" /></Field>
          <Field label="Reason" className="col-span-2"><Textarea name="reason" /></Field>
          <div className="col-span-2 flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={a.pending}>Submit</Button></div>
        </form>
      </Modal>
    </>
  );
}

export function LeaveReview({ id, canReview, canCancel }: { id: number; canReview: boolean; canCancel: boolean }) {
  const [mode, setMode] = useState<null | "approved" | "rejected" | "cancelled">(null);
  const [note, setNote] = useState("");
  const a = useAction((d: "approved" | "rejected" | "cancelled") => reviewLeaveAction(id, d, note || undefined), { onSuccess: () => setMode(null) });
  return (
    <span className="flex justify-end gap-1">
      {canReview && <><button onClick={() => setMode("approved")} className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"><Check className="h-3.5 w-3.5" />Approve</button>
        <button onClick={() => setMode("rejected")} className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100"><X className="h-3.5 w-3.5" />Reject</button></>}
      {canCancel && <button onClick={() => setMode("cancelled")} className="h-8 rounded-lg px-2.5 text-xs font-semibold text-slate-500 hover:bg-slate-100">Cancel</button>}
      <Modal open={!!mode} onClose={() => setMode(null)} title={`${mode === "approved" ? "Approve" : mode === "rejected" ? "Reject" : "Cancel"} leave request`} size="sm"
        footer={<><Button variant="outline" onClick={() => setMode(null)}>Back</Button><Button variant={mode === "approved" ? "success" : "danger"} loading={a.pending} onClick={() => a.exec(mode!)}>Confirm</Button></>}>
        <Field label="Note (optional)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </Modal>
    </span>
  );
}
