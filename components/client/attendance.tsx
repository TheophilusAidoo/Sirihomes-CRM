"use client";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { useApp } from "./shell";
import { saveAttendanceAction } from "@/app/actions/attendance";
import { ATTENDANCE_STATUSES } from "@/lib/constants";

export function AttendanceEditor({ employees, row, date }: { employees: { id: string; full_name: string }[]; row?: { employee_id: string; work_date: string; in?: string; out?: string; status?: string; notes?: string }; date?: string }) {
  const [open, setOpen] = useState(false);
  const a = useAction(saveAttendanceAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      {row ? <button onClick={() => setOpen(true)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-600" title="Edit attendance"><Pencil className="h-4 w-4" /></button>
        : <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Manual entry</Button>}
      <Modal open={open} onClose={() => setOpen(false)} title={row ? "Edit attendance" : "Record attendance"} description="Changes are recorded in the audit log." size="sm">
        <form onSubmit={submit(a.exec)} className="grid grid-cols-2 gap-4">
          <Field label="Employee" required error={a.errors.employee_id} className="col-span-2">
            {row ? <><input type="hidden" name="employee_id" value={row.employee_id} /><p className="text-sm font-semibold">{employees.find((e) => e.id === row.employee_id)?.full_name}</p></>
              : <Select name="employee_id" placeholder="Select…" options={employees.map((e) => ({ value: e.id, label: e.full_name }))} />}
          </Field>
          <Field label="Date" required error={a.errors.work_date} className="col-span-2"><Input type="date" name="work_date" defaultValue={row?.work_date ?? date} readOnly={!!row} /></Field>
          <Field label="Check-in" error={a.errors.check_in}><Input type="time" name="check_in" defaultValue={row?.in ?? ""} /></Field>
          <Field label="Check-out" error={a.errors.check_out}><Input type="time" name="check_out" defaultValue={row?.out ?? ""} /></Field>
          <Field label="Status" hint="Leave on Auto to calculate from times" className="col-span-2"><Select name="status" defaultValue={row?.status && !["present", "late", "half_day"].includes(row.status) ? row.status : ""} placeholder="Auto (from check-in/out)" options={ATTENDANCE_STATUSES} /></Field>
          <Field label="Notes" className="col-span-2"><Textarea name="notes" rows={2} defaultValue={row?.notes ?? ""} /></Field>
          <div className="col-span-2 flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={a.pending}>Save</Button></div>
        </form>
      </Modal>
    </>
  );
}
