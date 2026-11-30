"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Megaphone, CheckCheck } from "lucide-react";
import { Button, Field, Input, Modal, Textarea } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { sendAnnouncementAction } from "@/app/actions/leads";

export function Announce() {
  const [open, setOpen] = useState(false);
  const a = useAction(sendAnnouncementAction, { onSuccess: () => setOpen(false) });
  return (<><Button onClick={() => setOpen(true)}><Megaphone className="h-4 w-4" />Send announcement</Button>
    <Modal open={open} onClose={() => setOpen(false)} title="Admin announcement" description="Delivered to every active employee's notification bell.">
      <form onSubmit={submit(a.exec)} className="space-y-4">
        <Field label="Title" required error={a.errors.title}><Input name="title" /></Field>
        <Field label="Message" required error={a.errors.body}><Textarea name="body" rows={5} /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={a.pending}>Send to all</Button></div>
      </form>
    </Modal></>);
}
export function MarkAllRead() {
  const router = useRouter();
  const [p, setP] = useState(false);
  return <Button variant="outline" loading={p} onClick={async () => { setP(true); await fetch("/api/notifications", { method: "POST", body: JSON.stringify({ all: true }) }); setP(false); router.refresh(); }}><CheckCheck className="h-4 w-4" />Mark all read</Button>;
}
