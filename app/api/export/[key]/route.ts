import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { getSession, can } from "@/lib/auth";
import { db, getSettings } from "@/lib/db";
import { EXPORTS, rangeFor } from "@/lib/reports";
import { cellText } from "@/lib/format-cell";
import { logActivity } from "@/lib/activity";

export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const me = await getSession();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { key } = await params;
  const rep = EXPORTS[key];
  if (!rep) return NextResponse.json({ error: "Unknown export" }, { status: 404 });
  const leadAccess = me.permissions.some((p) => p.startsWith("leads.view"));
  if (rep.perms.length ? !can(me, ...rep.perms) : !leadAccess) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const url = new URL(req.url);
  const sp = Object.fromEntries(url.searchParams.entries());
  const format = sp.format === "csv" ? "csv" : "xlsx";
  const s = await getSettings();
  const tz = s.preferences.timezone, cur = s.company.currency;
  const r = rangeFor(rep, sp, tz);
  const { cols, rows } = await db(me, async (tx) => {
    const out = await rep.run(tx, me, sp, r, { limit: 50000, offset: 0 }, { tz, weekend: s.attendance.weekend_days ?? [0, 6] });
    await logActivity(tx, me, { entity: "export", entityId: key, action: "exported", description: `Exported ${rep.title} (${out.rows.length} rows, ${format.toUpperCase()})` });
    return out;
  });
  const fname = `${rep.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${r.from ?? "all"}-to-${r.to}`;
  if (format === "csv") {
    const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    // numbers stay raw in CSV so spreadsheets can sum them
    const raw = (v: any, t?: string) => (["num", "money", "pct"].includes(t ?? "") ? (v ?? "") + "" : cellText(v, t as any, tz, cur));
    const csv = "﻿" + [cols.map((c) => esc(c.label)).join(","), ...rows.map((row) => cols.map((c) => esc(raw(row[c.key], c.type).replace(/^([=+\-@])/, "'$1"))).join(","))].join("\r\n");
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${fname}.csv"` } });
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = s.company.name;
  const ws = wb.addWorksheet(rep.title.slice(0, 31));
  ws.addRow([`${s.company.name} — ${rep.title}`]).font = { bold: true, size: 14, color: { argb: "FF0638C9" } };
  ws.addRow([`Period: ${r.from ?? "All time"} → ${r.to} · Generated ${new Date().toLocaleString("en-GB", { timeZone: tz })} by ${me.fullName}`]).font = { italic: true, color: { argb: "FF64748B" } };
  ws.addRow([]);
  const header = ws.addRow(cols.map((c) => c.label));
  header.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0638C9" } }; c.alignment = { vertical: "middle" }; });
  for (const row of rows)
    ws.addRow(cols.map((c) => (["num", "money"].includes(c.type ?? "") ? (row[c.key] == null ? null : Number(row[c.key])) : c.type === "pct" ? (row[c.key] == null ? null : Number(row[c.key]) / 100) : cellText(row[c.key], c.type, tz, cur))));
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.min(45, Math.max(c.label.length + 4, 14));
    if (c.type === "money") col.numFmt = `#,##0 "${cur}"`;
    if (c.type === "pct") col.numFmt = "0.0%";
  });
  ws.views = [{ state: "frozen", ySplit: 4 }];
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: cols.length } };
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${fname}.xlsx"` } });
}
