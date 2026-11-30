import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, ChevronsUpDown, ChevronUp, ChevronDown } from "lucide-react";
import { cn, fmtNum } from "@/lib/utils";
import { qs, type SP } from "@/lib/qs";

export function PageHeader({ title, subtitle, actions, crumbs }: { title: string; subtitle?: string; actions?: React.ReactNode; crumbs?: { label: string; href?: string }[] }) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div className="min-w-0">
        {crumbs && <nav className="mb-1.5 flex flex-wrap items-center gap-1 text-xs font-medium text-slate-400">{crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1">{i > 0 && <ChevronRight className="h-3 w-3" />}{c.href ? <Link href={c.href} className="hover:text-brand-600">{c.label}</Link> : <span className="text-slate-500">{c.label}</span>}</span>))}</nav>}
        <h1 className="text-xl font-bold leading-tight tracking-tight text-navy sm:truncate sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, subtitle, actions, children, className, bodyClass }: { title?: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cn("card min-w-0", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0"><h3 className="text-sm font-bold text-navy">{title}</h3>{subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}</div>{actions}
        </div>
      )}
      <div className={cn("p-4 sm:p-5", bodyClass)}>{children}</div>
    </section>
  );
}

export const TONES = {
  blue: ["#0638C9", "bg-brand-50 text-brand-600"], green: ["#16a34a", "bg-emerald-50 text-emerald-600"], amber: ["#f59e0b", "bg-amber-50 text-amber-600"],
  red: ["#dc2626", "bg-red-50 text-red-600"], purple: ["#7c3aed", "bg-violet-50 text-violet-600"], teal: ["#0d9488", "bg-teal-50 text-teal-600"],
  slate: ["#475569", "bg-slate-100 text-slate-600"], pink: ["#db2777", "bg-pink-50 text-pink-600"], sky: ["#0284c7", "bg-sky-50 text-sky-600"],
} as const;
export type Tone = keyof typeof TONES;

export function StatCard({ label, value, icon: Icon, tone = "blue", delta, href, hint, highlight }: { label: string; value: React.ReactNode; icon: LucideIcon; tone?: Tone; delta?: number | null; href?: string; hint?: string; highlight?: boolean }) {
  const body = (
    <div className={cn("group card relative h-full overflow-hidden p-3.5 transition-all duration-200 sm:p-4", href && "hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[var(--shadow-pop)]",
      highlight && "border-transparent bg-gradient-to-br from-violet-600 to-indigo-700 text-white")}>
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <p className={cn("line-clamp-2 text-[11px] font-semibold uppercase leading-snug tracking-wide sm:text-xs", highlight ? "text-violet-100" : "text-slate-500")}>{label}</p>
          <p className={cn("mt-1.5 truncate text-xl font-bold tabular-nums tracking-tight sm:mt-2 sm:text-2xl", highlight ? "text-white" : "text-navy")}>{typeof value === "number" ? fmtNum(value) : value}</p>
        </div>
        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition group-hover:scale-105 sm:h-10 sm:w-10", highlight ? "bg-white/15 text-white" : TONES[tone][1])}><Icon className="h-4 w-4 sm:h-5 sm:w-5" /></span>
      </div>
      {(delta != null || hint) && (
        <div className="mt-3 flex items-center gap-1.5 text-xs">
          {delta != null && (
            <span className={cn("inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold", highlight ? "bg-white/15 text-white" : delta >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600")}>
              {delta >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}{Math.abs(delta)}%
            </span>)}
          <span className={highlight ? "text-violet-100" : "text-slate-400"}>{hint ?? "vs previous period"}</span>
        </div>
      )}
      <span className="absolute inset-x-0 bottom-0 h-0.5 opacity-0 transition group-hover:opacity-100" style={{ background: TONES[tone][0] }} />
    </div>
  );
  return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}

export type Col = { key: string; label: string; align?: "left" | "right" | "center"; sort?: boolean; className?: string };
export function Table({ cols, rows, sp, empty, rowKey, footer }: { cols: Col[]; rows: Record<string, React.ReactNode>[]; sp?: SP; empty?: React.ReactNode; rowKey?: (i: number) => string; footer?: Record<string, React.ReactNode> }) {
  const sort = sp?.sort, dir = sp?.dir === "asc" ? "asc" : "desc";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max">
        <thead className="border-b border-slate-100 bg-slate-50/60">
          <tr>{cols.map((c) => (
            <th key={c.key} className={cn("th", c.align === "right" && "text-right", c.align === "center" && "text-center", c.className)}>
              {c.sort && sp ? (
                <Link href={qs(sp, { sort: c.key, dir: sort === c.key && dir === "desc" ? "asc" : "desc", page: null })} className="inline-flex items-center gap-1 hover:text-brand-600">
                  {c.label}{sort === c.key ? (dir === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />) : <ChevronsUpDown className="h-3 w-3 opacity-40" />}
                </Link>) : c.label}
            </th>))}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => (
            <tr key={rowKey?.(i) ?? i} className="transition-colors hover:bg-brand-50/40">
              {cols.map((c) => <td key={c.key} className={cn("td", c.align === "right" && "text-right tabular-nums", c.align === "center" && "text-center", c.className)}>{r[c.key] ?? "—"}</td>)}
            </tr>))}
        </tbody>
        {footer && rows.length > 0 && <tfoot className="border-t-2 border-slate-200 bg-slate-50/80 font-semibold"><tr>{cols.map((c) => <td key={c.key} className={cn("td font-bold text-navy", c.align === "right" && "text-right tabular-nums")}>{footer[c.key] ?? ""}</td>)}</tr></tfoot>}
      </table>
      {rows.length === 0 && (empty ?? <p className="py-12 text-center text-sm text-slate-400">No records match the current filters.</p>)}
    </div>
  );
}

export function Pagination({ sp, page, pageSize, total }: { sp: SP; page: number; pageSize: number; total: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0, to = Math.min(total, page * pageSize);
  const nums = [...new Set([1, page - 1, page, page + 1, pages].filter((n) => n >= 1 && n <= pages))].sort((a, b) => a - b);
  const btn = "inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-semibold transition sm:h-8 sm:min-w-8";
  return (
    <div className="no-print flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:px-5">
      <p className="text-xs text-slate-500">Showing <b className="text-navy">{fmtNum(from)}–{fmtNum(to)}</b> of <b className="text-navy">{fmtNum(total)}</b></p>
      <div className="flex items-center gap-1">
        <Link aria-disabled={page <= 1} href={qs(sp, { page: Math.max(1, page - 1) })} className={cn(btn, "text-slate-500 hover:bg-slate-100", page <= 1 && "pointer-events-none opacity-40")}><ChevronLeft className="h-4 w-4" /></Link>
        {nums.map((n, i) => (
          <span key={n} className="flex items-center">{i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-slate-300">…</span>}
            <Link href={qs(sp, { page: n })} className={cn(btn, n === page ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100")}>{n}</Link></span>))}
        <Link aria-disabled={page >= pages} href={qs(sp, { page: Math.min(pages, page + 1) })} className={cn(btn, "text-slate-500 hover:bg-slate-100", page >= pages && "pointer-events-none opacity-40")}><ChevronRight className="h-4 w-4" /></Link>
      </div>
    </div>
  );
}

export function Tabs({ tabs, active }: { tabs: { key: string; label: string; href: string; count?: number; tone?: Tone }[]; active: string }) {
  return (
    <div className="no-print no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:mb-5">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} className={cn("inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition",
          t.key === active ? "bg-brand-600 text-white shadow-sm shadow-brand-600/25" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-brand-700 hover:ring-brand-200")}>
          {t.label}{t.count != null && <span className={cn("rounded-md px-1.5 py-0.5 text-[11px]", t.key === active ? "bg-white/20" : "bg-slate-100 text-slate-500")}>{fmtNum(t.count)}</span>}
        </Link>))}
    </div>
  );
}
