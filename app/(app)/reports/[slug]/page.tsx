import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser, can } from "@/lib/auth";
import { db, getSettings } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { REPORTS, rangeFor } from "@/lib/reports";
import { cellText } from "@/lib/format-cell";
import { PageHeader, Table, Pagination } from "@/components/server";
import { FilterBar, ExportMenu, type FilterDef } from "@/components/client/filters";
import { Badge } from "@/components/ui";
import { CALL_STATUSES, DEAL_STATUSES, PAYMENT_STATUSES } from "@/lib/constants";
import { fmtNum, fmtMoney } from "@/lib/utils";
import { paging, type SP } from "@/lib/qs";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) { return { title: REPORTS[(await params).slug]?.title ?? "Report" }; }

export default async function ReportPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const { slug } = await params;
  const rep = REPORTS[slug];
  if (!rep) notFound();
  const me = await requireUser();
  if (!can(me, ...rep.perms)) redirect("/forbidden");
  const sp = await searchParams;
  const lk = await getLookups();
  const s = await getSettings();
  const r = rangeFor(rep, sp, lk.tz);
  const { page, pageSize, offset } = paging(sp, 50);
  const out = await db(me, (tx) => rep.run(tx, me, sp, r, { limit: pageSize, offset }, { tz: lk.tz, weekend: s.attendance.weekend_days ?? [0, 6] }));
  const paged = out.total > out.rows.length || page > 1;
  const F: Record<string, FilterDef | null> = {
    employee: can(me, "leads.view_all", "leads.view_team", "attendance.manage") ? { key: "employee", label: "Employee", options: lk.agents.map((a) => ({ value: a.id, label: a.name })) } : null,
    status: { key: "status", label: "Status", options: lk.statuses.map((x) => ({ value: x.key, label: x.name })) },
    source: { key: "source", label: "Source", options: lk.sources.map((x) => ({ value: x.id, label: x.name })) },
    call_status: { key: "status", label: "Call status", options: CALL_STATUSES },
    method: { key: "method", label: "Method", options: ["manual", "bulk", "round_robin", "equal", "availability", "group", "auto"].map((m) => ({ value: m, label: m.replace("_", " ") })) },
    deal_status: { key: "deal_status", label: "Deal status", options: DEAL_STATUSES },
    payment: { key: "payment", label: "Payment", options: PAYMENT_STATUSES },
    dept: { key: "dept", label: "Department", options: lk.departments.map((x) => ({ value: x.id, label: x.name })) },
    by: { key: "by", label: "Group by", options: [{ value: "source", label: "Source" }, { value: "agent", label: "Agent" }, { value: "type", label: "Property type" }, { value: "month", label: "Month" }] },
  };
  const filters = rep.filters.map((f) => F[f]).filter(Boolean) as FilterDef[];
  const right = (t?: string) => ["num", "money", "pct"].includes(t ?? "");
  const footer = rep.totals ? Object.fromEntries([[out.cols[0].key, "Total"], ...rep.totals.map((k) => { const t = out.rows.reduce((a: number, b: any) => a + Number(b[k] ?? 0), 0); const c = out.cols.find((c) => c.key === k); return [k, c?.type === "money" ? fmtMoney(t, lk.currency) : fmtNum(Math.round(t * 10) / 10)]; })]) : undefined;
  return (
    <>
      <PageHeader title={rep.title} subtitle={`${rep.subtitle}${rep.filters.includes("date") ? ` · ${r.label}${r.from ? ` (${r.from} → ${r.to})` : ""}` : ""}`} crumbs={[{ label: "Reports" }, { label: rep.title }]} actions={<ExportMenu report={slug} />} />
      <div className="card mb-4 p-4">
        <FilterBar date={rep.filters.includes("date")} dateDefault={rep.defaultRange} search={rep.filters.includes("search")} filters={filters} />
      </div>
      <div className="mb-3 hidden text-sm print:block"><b>{s.company.name}</b> — {rep.title} · {r.from ?? "All time"} → {r.to}</div>
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 text-xs text-slate-500"><span><b className="text-navy">{fmtNum(out.total)}</b> records</span><span>Data generated live from the CRM database</span></div>
        <Table cols={out.cols.map((c) => ({ key: c.key, label: c.label, align: right(c.type) ? "right" : undefined }))} footer={footer}
          rows={out.rows.map((row: any) => Object.fromEntries(out.cols.map((c, i) => {
            const txt = cellText(row[c.key], c.type, lk.tz, lk.currency) || "—";
            const v = c.type === "status" ? <Badge color={row[c.key + "_color"] ?? "#64748b"}>{txt}</Badge> : i === 0 && row._href ? <Link href={row._href} className="font-semibold text-brand-700 hover:underline">{txt}</Link> : txt;
            return [c.key, v];
          })))} />
        {paged && <Pagination sp={sp} page={page} pageSize={pageSize} total={out.total} />}
      </div>
    </>
  );
}
