"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, KeyRound } from "lucide-react";
import { Button, ConfirmDialog, Modal, Field, Input } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { deleteEmployeeAction, changeOwnPasswordAction } from "@/app/actions/employees";

export function DeleteEmployee({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const a = useAction(() => deleteEmployeeAction(id), { onSuccess: () => router.push("/employees") });
  return (<><Button variant="outline" className="text-red-600" onClick={() => setOpen(true)}><Trash2 className="h-4 w-4" />Delete</Button>
    <ConfirmDialog open={open} onClose={() => setOpen(false)} loading={a.pending} onConfirm={() => a.exec()} title={`Delete ${name}?`} message="The employee is archived and their login is disabled. Historical calls, attendance and reports are preserved." /></>);
}
export function ChangePassword() {
  const [open, setOpen] = useState(false);
  const a = useAction(changeOwnPasswordAction, { onSuccess: () => setOpen(false) });
  return (<><Button variant="outline" onClick={() => setOpen(true)}><KeyRound className="h-4 w-4" />Change password</Button>
    <Modal open={open} onClose={() => setOpen(false)} title="Change password" size="sm">
      <form onSubmit={submit(a.exec)} className="space-y-4">
        <Field label="Current password" error={a.errors.current}><Input type="password" name="current" autoComplete="current-password" /></Field>
        <Field label="New password" error={a.errors.password} hint="Min 8 chars, an uppercase letter and a number"><Input type="password" name="password" autoComplete="new-password" /></Field>
        <Field label="Confirm new password" error={a.errors.confirm}><Input type="password" name="confirm" autoComplete="new-password" /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={a.pending}>Update</Button></div>
      </form>
    </Modal></>);
}
