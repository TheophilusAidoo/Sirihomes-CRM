"use client";
import { useState } from "react";
import { Shuffle, Repeat, Scale, UserCheck, Zap } from "lucide-react";
import { Button, Field, Input, Select } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { useApp } from "./shell";
import { autoDistributeAction, saveAutoAssignAction, setAvailabilityAction } from "@/app/actions/leads";
import { cn } from "@/lib/utils";

const METHODS = [
  { v: "round_robin", l: "Round-robin", d: "Rotate through agents in a fixed order, continuing where the last run stopped.", i: Repeat },
  { v: "equal", l: "Equal distribution", d: "Give each lead to the agent with the fewest open leads, balancing workload.", i: Scale },
  { v: "availability", l: "By availability", d: "Only agents marked available and currently checked in, balanced by workload.", i: UserCheck },
];

export function DistributeForm({ poolCount }: { poolCount: number }) {
  const { lookups } = useApp();
  const [m, setM] = useState("round_robin");
  const [sel, setSel] = useState<string[]>([]);
  const a = useAction(autoDistributeAction);
  return (
    <form onSubmit={submit(a.exec)} className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-3">
        {METHODS.map((x) => (
          <label key={x.v} className={cn("cursor-pointer rounded-2xl border p-4 transition", m === x.v ? "border-brand-600 bg-brand-50 ring-4 ring-brand-100" : "border-slate-200 hover:border-brand-300")}>
            <input type="radio" name="method" value={x.v} checked={m === x.v} onChange={() => setM(x.v)} className="sr-only" />
            <x.i className={cn("mb-2 h-5 w-5", m === x.v ? "text-brand-600" : "text-slate-400")} /><p className="text-sm font-bold">{x.l}</p><p className="mt-1 text-xs text-slate-500">{x.d}</p>
          </label>))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Number of leads to distribute" hint={`${poolCount} leads in the pool (oldest first)`}><Input type="number" name="limit" min={1} max={5000} defaultValue={Math.min(poolCount || 1, 100)} /></Field>
        <Field label="Only leads from source"><Select name="source_id" placeholder="All sources" options={lookups.sources.map((s) => ({ value: s.id, label: s.name }))} /></Field>
      </div>
      <Field label="Agents" hint={sel.length ? `${sel.length} selected` : "None selected = all eligible sales agents"}>
        <div className="flex flex-wrap gap-1.5">
          {lookups.agents.filter((x) => x.role === "Sales Agent" || true).map((x) => (
            <label key={x.id} className={cn("cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition", sel.includes(x.id) ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 text-slate-600 hover:border-brand-300")}>
              <input type="checkbox" name="employees[]" value={x.id} className="sr-only" checked={sel.includes(x.id)} onChange={() => setSel(sel.includes(x.id) ? sel.filter((y) => y !== x.id) : [...sel, x.id])} />{x.name}
            </label>))}
        </div>
      </Field>
      <Button type="submit" loading={a.pending} disabled={!poolCount}><Shuffle className="h-4 w-4" />Distribute now</Button>
    </form>
  );
}

export function AutoAssignSettings({ enabled, method }: { enabled: boolean; method: string }) {
  const a = useAction(saveAutoAssignAction);
  return (
    <form onSubmit={submit(a.exec)} className="space-y-4">
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4">
        <input type="checkbox" name="auto_assign_new" defaultChecked={enabled} className="mt-0.5 h-5 w-5 accent-brand-600" />
        <span><span className="flex items-center gap-1.5 text-sm font-bold"><Zap className="h-4 w-4 text-amber-500" />Auto-assign new leads</span><span className="text-xs text-slate-500">Leads created without an owner are assigned instantly instead of waiting in the pool.</span></span>
      </label>
      <Field label="Method"><Select name="method" defaultValue={method} options={METHODS.map((x) => ({ value: x.v, label: x.l }))} /></Field>
      <Button type="submit" variant="secondary" loading={a.pending}>Save</Button>
    </form>
  );
}

export function AvailabilityToggle({ id, on }: { id: string; on: boolean }) {
  const a = useAction((v: boolean) => setAvailabilityAction(id, v), { silent: true });
  return (
    <button onClick={() => a.exec(!on)} disabled={a.pending} className={cn("relative h-6 w-11 rounded-full transition", on ? "bg-emerald-500" : "bg-slate-300")} aria-label="Toggle availability">
      <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}
