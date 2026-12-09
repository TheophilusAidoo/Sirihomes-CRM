import Link from "next/link";
import { Trophy, Medal } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLookups } from "@/lib/lookups";
import { resolveRange } from "@/lib/dates";
import { employeePerformance } from "@/lib/q/dashboard";
import { PageHeader, Card, Table } from "@/components/server";
import { DateRange, ExportMenu } from "@/components/client/filters";
import { HBarChart, SeriesChart } from "@/components/client/charts";
import { Avatar } from "@/components/ui";
import { fmtMoney, fmtNum, pct, fmtDuration } from "@/lib/utils";
import type { SP } from "@/lib/qs";

export const metadata = { title: "Employee Performance" };
export default async function Performance({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser("performance.view");
  const sp = await searchParams;
  const lk = await getLookups();
  const r = resolveRange(sp, lk.tz, "this_month");
  const rows = await db(me, (tx) => employeePerformance(tx, r));
  const top = [...rows].sort((a: any, b: any) => b.revenue - a.revenue || b.won - a.won).slice(0, 3);
  const sum = (k: string) => rows.reduce((a: number, b: any) => a + Number(b[k]), 0);
  return (
    <>
      <PageHeader title="Employee Performance" subtitle={`Compare sales agents · ${r.label}`} crumbs={[{ label: "Employees" }, { label: "Performance" }]} actions={<ExportMenu report="employee-performance" />} />
      <div className="mb-6"><DateRange def="this_month" /></div>
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {top.map((e: any, i: number) => (
          <Link key={e.id} href={`/employees/${e.id}`} className={`card flex items-center gap-4 p-5 transition hover:-translate-y-0.5 ${i === 0 ? "bg-gradient-to-br from-violet-600 to-indigo-700 text-white" : ""}`}>
            <div className="relative"><Avatar name={e.full_name} src={e.avatar_url} size={52} /><span className={`absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ring-2 ring-white ${["bg-amber-400 text-amber-950", "bg-slate-300 text-slate-800", "bg-orange-300 text-orange-900"][i]}`}>{i + 1}</span></div>
            <div className="min-w-0"><p className="truncate font-bold">{e.full_name}</p><p className={`text-sm ${i === 0 ? "text-violet-100" : "text-slate-500"}`}>{e.won} won · {fmtMoney(e.revenue, lk.currency, true)}</p><p className={`text-xs ${i === 0 ? "text-violet-200" : "text-slate-400"}`}>{e.calls} calls · {e.conversion_rate}% conversion</p></div>
            {i === 0 ? <Trophy className="ml-auto h-8 w-8 text-amber-300" /> : <Medal className="ml-auto h-7 w-7 text-slate-300" />}
          </Link>))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Calling Activity" subtitle="Calls vs connected vs interested"><HBarChart data={rows.map((e: any) => ({ name: e.full_name.split(" ")[0], calls: e.calls, connected: e.connected, interested: e.interested }))} y="name" series={[{ key: "calls", label: "Calls" }, { key: "connected", label: "Connected" }, { key: "interested", label: "Interested" }]} /></Card>
        <Card title="Pipeline Outcomes" subtitle="Qualified, meetings completed and won"><HBarChart data={rows.map((e: any) => ({ name: e.full_name.split(" ")[0], qualified: e.qualified, meetings: e.meetings_done, won: e.won }))} y="name" series={[{ key: "qualified", label: "Qualified" }, { key: "meetings", label: "Meetings" }, { key: "won", label: "Won" }]} /></Card>
      </div>
      <Card title="Revenue by Agent" className="mt-6"><SeriesChart money currency={lk.currency} data={rows.map((e: any) => ({ name: e.full_name.split(" ")[0], revenue: e.revenue }))} x="name" series={[{ key: "revenue", label: "Revenue" }]} height={240} /></Card>
      <Card title="Performance Comparison" className="mt-6" bodyClass="p-0">
        <Table cols={[{ key: "n", label: "Employee" }, { key: "assigned", label: "Assigned", align: "right" }, { key: "calls", label: "Calls", align: "right" }, { key: "connected", label: "Connected", align: "right" }, { key: "cr", label: "Connect %", align: "right" }, { key: "talk", label: "Talk Time", align: "right" }, { key: "interested", label: "Interested", align: "right" }, { key: "qualified", label: "Qualified", align: "right" }, { key: "meetings_done", label: "Meetings", align: "right" }, { key: "won", label: "Won", align: "right" }, { key: "conversion", label: "Conversion", align: "right" }, { key: "fu", label: "Follow-up %", align: "right" }, { key: "rev", label: "Revenue", align: "right" }]}
          rows={rows.map((e: any) => ({ ...e, n: <Link href={`/employees/${e.id}`} className="flex items-center gap-2"><Avatar name={e.full_name} src={e.avatar_url} size={28} /><b>{e.full_name}</b></Link>, cr: `${pct(e.connected, e.calls)}%`, talk: fmtDuration(e.talk), conversion: `${e.conversion_rate}%`, fu: <span className={e.fu_rate < 70 ? "font-semibold text-red-600" : "text-emerald-700"}>{e.fu_rate}%</span>, rev: fmtMoney(e.revenue, lk.currency) }))}
          footer={{ n: "Total", assigned: fmtNum(sum("assigned")), calls: fmtNum(sum("calls")), connected: fmtNum(sum("connected")), cr: `${pct(sum("connected"), sum("calls"))}%`, talk: fmtDuration(sum("talk")), interested: fmtNum(sum("interested")), qualified: fmtNum(sum("qualified")), meetings_done: fmtNum(sum("meetings_done")), won: fmtNum(sum("won")), conversion: `${pct(sum("won"), sum("assigned"))}%`, fu: `${pct(sum("fu_done"), sum("fu_due"))}%`, rev: fmtMoney(sum("revenue"), lk.currency) }} />
      </Card>
    </>
  );
}
