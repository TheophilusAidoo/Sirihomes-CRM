"use client";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, AreaChart, Area, LineChart, Line, PieChart, Pie, Cell, Legend } from "recharts";
import { fmtMoney, fmtNum } from "@/lib/utils";

// Validated categorical order (brand blue first) — fixed order, never cycled.
export const SERIES = ["#0638c9", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const AXIS = { fontSize: 11, fill: "#64748b" };
type S = { key: string; label: string; color?: string };

function Tip({ active, payload, label, money, currency }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-100 bg-white px-3 py-2 text-xs shadow-[var(--shadow-pop)]">
      <p className="mb-1 font-semibold text-navy">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-600"><span className="h-2 w-2 rounded-full" style={{ background: p.color }} />{p.name}<b className="ml-auto pl-3 tabular-nums text-navy">{money ? fmtMoney(p.value, currency) : fmtNum(p.value)}</b></p>
      ))}
    </div>
  );
}
const fmtAxis = (money?: boolean) => (v: number) => (money ? new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(v) : fmtNum(v));

export function SeriesChart({ data, x, series, type = "bar", height = 280, money, currency = "AED", stacked }: { data: any[]; x: string; series: S[]; type?: "bar" | "area" | "line"; height?: number; money?: boolean; currency?: string; stacked?: boolean }) {
  if (!data.length) return <Empty height={height} />;
  const col = (s: S, i: number) => s.color ?? SERIES[i];
  const common = [
      <CartesianGrid key="g" vertical={false} stroke="#eef0f4" />,
      <XAxis key="x" dataKey={x} tick={AXIS} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} minTickGap={12} />,
      <YAxis key="y" tick={AXIS} tickLine={false} axisLine={false} width={money ? 52 : 36} tickFormatter={fmtAxis(money)} allowDecimals={false} />,
      <Tooltip key="t" content={<Tip money={money} currency={currency} />} cursor={type === "bar" ? { fill: "#0638c90d" } : { stroke: "#94a3b8", strokeDasharray: 4 }} />,
      series.length > 1 ? <Legend key="l" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} formatter={(v) => <span className="text-slate-600">{v}</span>} /> : null,
  ];
  return (
    <ResponsiveContainer width="100%" height={height}>
      {type === "bar" ? (
        <BarChart data={data} barGap={2} barCategoryGap="22%">{common}{series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={col(s, i)} radius={stacked ? (i === series.length - 1 ? [4, 4, 0, 0] : 0) : [4, 4, 0, 0]} maxBarSize={28} stackId={stacked ? "a" : undefined} stroke={stacked ? "#fff" : undefined} strokeWidth={stacked ? 1 : 0} />)}</BarChart>
      ) : type === "area" ? (
        <AreaChart data={data}>
          <defs>{series.map((s, i) => <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={col(s, i)} stopOpacity={0.22} /><stop offset="100%" stopColor={col(s, i)} stopOpacity={0} /></linearGradient>)}</defs>
          {common}{series.map((s, i) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={col(s, i)} strokeWidth={2} fill={`url(#g-${s.key})`} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }} stackId={stacked ? "a" : undefined} />)}
        </AreaChart>
      ) : (
        <LineChart data={data}>{common}{series.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={col(s, i)} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }} />)}</LineChart>
      )}
    </ResponsiveContainer>
  );
}

export function HBarChart({ data, y, series, height }: { data: any[]; y: string; series: S[]; height?: number }) {
  if (!data.length) return <Empty height={height ?? 240} />;
  return (
    <ResponsiveContainer width="100%" height={height ?? Math.max(220, data.length * 44 + 60)}>
      <BarChart data={data} layout="vertical" barGap={2} barCategoryGap="24%">
        <CartesianGrid horizontal={false} stroke="#eef0f4" />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey={y} tick={{ ...AXIS, fill: "#334155" }} tickLine={false} axisLine={false} width={110} />
        <Tooltip content={<Tip />} cursor={{ fill: "#0638c90d" }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span className="text-slate-600">{v}</span>} />
        {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color ?? SERIES[i]} radius={[0, 4, 4, 0]} maxBarSize={12} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Donut with a direct-labelled legend (name, value, share) — status colours come from configuration. */
export function Donut({ data, height = 240, centerLabel = "Total", money, currency = "AED", onHref }: { data: { name: string; value: number; color: string; href?: string }[]; height?: number; centerLabel?: string; money?: boolean; currency?: string; onHref?: boolean }) {
  const rows = data.filter((d) => d.value > 0);
  const total = rows.reduce((a, b) => a + b.value, 0);
  if (!total) return <Empty height={height} />;
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="96%" paddingAngle={rows.length > 1 ? 1.5 : 0} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
              {rows.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip content={({ active, payload }: any) => active && payload?.[0] ? (
              <div className="rounded-xl border border-slate-100 bg-white px-3 py-2 text-xs shadow-[var(--shadow-pop)]"><b>{payload[0].name}</b>: {money ? fmtMoney(payload[0].value, currency) : fmtNum(payload[0].value)} ({Math.round((payload[0].value / total) * 100)}%)</div>) : null} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><p suppressHydrationWarning className="text-2xl font-bold tabular-nums">{money ? fmtMoney(total, currency, true) : fmtNum(total)}</p><p className="text-xs text-slate-500">{centerLabel}</p></div>
      </div>
      <ul className="grid w-full grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        {rows.sort((a, b) => b.value - a.value).map((d) => {
          const inner = <><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} /><span className="truncate text-slate-600">{d.name}</span><span className="ml-auto font-semibold tabular-nums">{money ? fmtMoney(d.value, currency, true) : fmtNum(d.value)}</span><span className="w-10 text-right text-xs tabular-nums text-slate-400">{Math.round((d.value / total) * 100)}%</span></>;
          return <li key={d.name}>{d.href && onHref !== false ? <a href={d.href} className="flex items-center gap-2 rounded-lg px-1.5 py-0.5 hover:bg-slate-50">{inner}</a> : <div className="flex items-center gap-2 px-1.5 py-0.5">{inner}</div>}</li>;
        })}
      </ul>
    </div>
  );
}

export function Funnel({ stages }: { stages: { label: string; value: number; href?: string }[] }) {
  const max = Math.max(1, ...stages.map((s) => s.value));
  return (
    <div className="space-y-2.5">
      {stages.map((s, i) => {
        const conv = i > 0 && stages[i - 1].value ? Math.round((s.value / stages[i - 1].value) * 100) : null;
        return (
          <div key={s.label} className="group">
            <div className="mb-1 flex items-baseline justify-between text-xs"><span className="font-semibold text-slate-700">{s.label}</span>
              <span className="tabular-nums text-slate-500"><b className="text-sm text-navy">{fmtNum(s.value)}</b>{conv != null && <span className="ml-2">{conv}% of previous</span>}</span></div>
            <div className="h-7 overflow-hidden rounded-lg bg-slate-100">
              <div className="flex h-full items-center rounded-lg transition-all duration-500 group-hover:brightness-110" style={{ width: `${Math.max(2, (s.value / max) * 100)}%`, background: "#0638c9", opacity: 1 - i * 0.13 }} />
            </div>
          </div>);
      })}
    </div>
  );
}

const Empty = ({ height }: { height: number }) => <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400" style={{ height }}>No data for this period</div>;
