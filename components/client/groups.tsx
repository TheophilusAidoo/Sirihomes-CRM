"use client";
import { useState } from "react";
import { Plus, Pencil, Trash2, UserCog } from "lucide-react";
import { Button, Field, Input, Modal, Select, Textarea, ConfirmDialog } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { useApp } from "./shell";
import { saveGroupAction, deleteGroupAction, assignGroupAction, removeFromGroupAction } from "@/app/actions/leads";
import { useRouter } from "next/navigation";

export function GroupEditor({ group }: { group?: any }) {
  const { lookups } = useApp();
  const [open, setOpen] = useState(false);
  const a = useAction(saveGroupAction.bind(null, group?.id ?? null), { onSuccess: () => setOpen(false) });
  return (
    <>
      {group ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Pencil className="h-3.5 w-3.5" />Edit</Button> : <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New Group</Button>}
      <Modal open={open} onClose={() => setOpen(false)} title={group ? "Edit Group" : "Create Lead Group"}>
        <form onSubmit={submit(a.exec)} className="space-y-4">
          <Field label="Group name" required error={a.errors.name}><Input name="name" defaultValue={group?.name} placeholder="e.g. Palm Jumeirah Investors Q4" /></Field>
          <Field label="Description"><Textarea name="description" defaultValue={group?.description ?? ""} /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Colour"><Input type="color" name="color" defaultValue={group?.color ?? "#0638C9"} className="h-10 p-1" /></Field>
            <Field label="Owner (employee / team lead)"><Select name="assigned_to" defaultValue={group?.assigned_to ?? ""} placeholder="—" options={lookups.agents.map((x) => ({ value: x.id, label: x.name }))} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={a.pending}>Save</Button></div>
        </form>
      </Modal>
    </>
  );
}

export function GroupDelete({ id }: { id: number }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const a = useAction(() => deleteGroupAction(id), { onSuccess: () => router.push("/leads/groups") });
  return (<><Button size="sm" variant="outline" onClick={() => setOpen(true)} className="text-red-600"><Trash2 className="h-3.5 w-3.5" />Delete</Button>
    <ConfirmDialog open={open} onClose={() => setOpen(false)} onConfirm={() => a.exec()} loading={a.pending} title="Delete group?" message="The group is removed; its leads are not deleted." /></>);
}

export function GroupAssign({ id }: { id: number }) {
  const { lookups } = useApp();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("employee");
  const a = useAction(assignGroupAction.bind(null, id), { onSuccess: () => setOpen(false) });
  const managers = lookups.agents.filter((x) => lookups.agents.some((y) => y.managerId === x.id));
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><UserCog className="h-3.5 w-3.5" />Assign group</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Assign all leads in this group" size="sm">
        <form onSubmit={submit(a.exec)} className="space-y-4">
          <Field label="Assign to"><Select name="mode" value={mode} onChange={(e) => setMode(e.target.value)} options={[{ value: "employee", label: "One employee" }, { value: "team", label: "A manager's team (round-robin)" }]} /></Field>
          <Field label={mode === "team" ? "Manager" : "Employee"} error={a.errors.employee_id}>
            <Select name="employee_id" placeholder="Select…" options={(mode === "team" ? managers : lookups.agents).map((x) => ({ value: x.id, label: x.name }))} />
          </Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={a.pending}>Assign</Button></div>
        </form>
      </Modal>
    </>
  );
}

export function RemoveFromGroup({ groupId, leadId }: { groupId: number; leadId: string }) {
  const a = useAction(() => removeFromGroupAction(groupId, [leadId]));
  return <button onClick={() => a.exec()} disabled={a.pending} className="text-xs font-semibold text-red-600 hover:underline">Remove</button>;
}
