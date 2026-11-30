"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Search, CalendarRange, Download, Printer, FileSpreadsheet, FileText, X, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { PRESETS } from "@/lib/dates";
import { Spinner } from "@/components/ui";

function useParams() {
  const router = useRouter(), path = usePathname(), sp = useSearchParams();
  const [pending, start] = useTransition();
  const set = (over: Record<string, string | null>) => {
    const u = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(over)) v == null || v === "" ? u.delete(k) : u.set(k, v);
    if (!("page" in over)) u.delete("page");
    start(() => router.replace(`${path}${u.toString() ? "?" + u : ""}`, { scroll: false }));
  };
  return { sp, set, pending };
}

export type FilterDef = { key: string; label: string; options: { value: string | number; label: string }[] };

export function FilterBar({ search = true, placeholder = "Search…", filters = [], date = false, dateDefault = "all", children }: { search?: boolean; placeholder?: string; filters?: FilterDef[]; date?: boolean; dateDefault?: string; children?: React.ReactNode }) {
  const { sp, set, pending } = useParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => set({ q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const active = filters.filter((f) => sp.get(f.key)).length + (sp.get("q") ? 1 : 0);
  const [open, setOpen] = useState(false);
  return (
    <div className="no-print space-y-3">
      {date && <DateRange def={dateDefault} />}
      <div className="flex flex-wrap items-center gap-2">
        {search && (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="input pl-9" />
            {pending && <Spinner className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2" />}
          </div>
        )}
        {filters.length > 0 && (
          <button onClick={() => setOpen(!open)} className={cn("inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition md:hidden", active ? "border-brand-200 bg-brand-50 text-brand-700" : "border-slate-200 bg-white text-slate-600")}>
            <SlidersHorizontal className="h-4 w-4" />Filters{active > 0 && <span className="rounded-md bg-brand-600 px-1.5 text-[11px] text-white">{active}</span>}
          </button>
        )}
        <div className={cn("w-full flex-wrap gap-2 md:flex md:w-auto", open ? "grid grid-cols-1 sm:grid-cols-2" : "hidden")}>
          {filters.map((f) => (
            <select key={f.key} value={sp.get(f.key) ?? ""} onChange={(e) => set({ [f.key]: e.target.value })}
              className={cn("input w-full appearance-none pr-6 md:w-auto md:min-w-[140px]", sp.get(f.key) && "border-brand-300 bg-brand-50/50 font-semibold text-brand-700")}>
              <option value="">{f.label}: All</option>
              {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ))}
        </div>
        {active > 0 && (
          <button onClick={() => { setQ(""); set(Object.fromEntries([...filters.map((f) => [f.key, null]), ["q", null]])); }} className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-slate-500 hover:bg-slate-100">
            <X className="h-4 w-4" />Clear
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

export function DateRange({ def = "this_month" }: { def?: string }) {
  const { sp, set, pending } = useParams();
  const cur = sp.get("range") ?? def;
  const [from, setFrom] = useState(sp.get("from") ?? ""), [to, setTo] = useState(sp.get("to") ?? "");
  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <div className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 ring-1 ring-slate-200">
        {PRESETS.map(([k, l]) => (
          <button key={k} onClick={() => set({ range: k === def ? (k === "custom" ? k : null) : k, ...(k !== "custom" ? { from: null, to: null } : {}) })}
            className={cn("shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition", cur === k ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100")}>
            {k === "custom" && <CalendarRange className="mr-1 inline h-3.5 w-3.5" />}{l}
          </button>
        ))}
      </div>
      {cur === "custom" && (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="input h-9 min-w-[130px] flex-1 sm:w-auto sm:flex-none" />
          <span className="text-slate-400">→</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="input h-9 min-w-[130px] flex-1 sm:w-auto sm:flex-none" />
          <button onClick={() => set({ range: "custom", from, to })} className="h-9 rounded-xl bg-brand-600 px-3.5 text-xs font-semibold text-white">Apply</button>
        </div>
      )}
      {pending && <Spinner className="h-4 w-4" />}
    </div>
  );
}

export function ExportMenu({ report }: { report: string }) {
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const href = (f: string) => { const u = new URLSearchParams(sp.toString()); u.set("format", f); u.delete("page"); return `/api/export/${report}?${u}`; };
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
        <Download className="h-4 w-4" />Export
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="anim-pop absolute left-0 z-30 mt-1 w-48 overflow-hidden rounded-xl border border-slate-100 bg-white p-1 shadow-[var(--shadow-pop)] sm:left-auto sm:right-0">
            <a href={href("xlsx")} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><FileSpreadsheet className="h-4 w-4 text-emerald-600" />Excel (.xlsx)</a>
            <a href={href("csv")} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><FileText className="h-4 w-4 text-brand-600" />CSV</a>
            <button onClick={() => { setOpen(false); window.print(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><Printer className="h-4 w-4 text-slate-500" />Print</button>
          </div>
        </>
      )}
    </div>
  );
}
